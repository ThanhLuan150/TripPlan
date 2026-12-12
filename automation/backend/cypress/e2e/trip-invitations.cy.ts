import {del, get, post, saveTrip, signIn, signInAdmin} from '../support/api';

// TRIP-002: the whole life of an invitation to a trip, over HTTP against the real backend:
// send -> notify -> list -> accept / decline / revoke / expire -> member, and what the admin may do about it.
const MISSING = '64b0000000000000000000ff';

const invite = (token: string | undefined, tripId: string, identifier: string, role?: string) =>
  post(`/trip-plan/${tripId}/invitations`, token, {identifier, ...(role ? {role} : {})});
const mine = (token: string | undefined) => get('/trip-plan/invitations', token);
const accept = (token: string | undefined, id: string) => post(`/trip-plan/invitations/${id}/accept`, token);
const decline = (token: string | undefined, id: string) => post(`/trip-plan/invitations/${id}/decline`, token);
const sent = (token: string | undefined, tripId: string) => get(`/trip-plan/${tripId}/invitations`, token);
const members = (token: string | undefined, tripId: string) => get(`/trip-plan/${tripId}/members`, token);
const statusOf = (token: string, tripId: string, id: string) =>
  sent(token, tripId).then(res => (res.body.items as any[]).find(item => item.id === id)?.status as string);

describe('Trip invitations: accept', () => {
  it('invite -> pending (not a member) -> the invitee sees and accepts it -> member with the invited role', () => {
    signIn({fullname: 'Chủ Nhà'}).then(owner => {
      signIn({fullname: 'Lan Anh'}).then(lan => {
        saveTrip(owner.token, 'Chuyến Hội An').then(({tripId}) => {
          invite(owner.token, tripId, lan.user.username, 'edit').then(res => {
            expect(res.status).to.eq(201);
            const id = res.body.invitation.id as string;
            expect(res.body.invitation).to.include({status: 'pending', role: 'edit'});

            // not a member yet: no access to the trip and not in the member list
            get(`/trip-plan/get-trip/${tripId}`, lan.token).its('status').should('eq', 404);
            members(owner.token, tripId).its('body.members').should('have.length', 0);
            sent(owner.token, tripId).its('body.items.0').should('include', {id, status: 'pending'});

            // the invitee sees it, with the trip and who invited
            mine(lan.token).its('body.items.0').should(item => {
              expect(item).to.include({id, role: 'edit', status: 'pending'});
              expect(item.trip).to.include({id: tripId, nameTrip: 'Chuyến Hội An'});
              expect(item.inviter).to.include({id: owner.user.id});
            });
            get('/trip-plan/invitations/count', lan.token).its('body.count').should('eq', 1);

            accept(lan.token, id).then(done => {
              expect(done.status).to.eq(200);
              expect(done.body).to.include({status: 'accepted', tripId, role: 'edit'});
            });
            members(owner.token, tripId).its('body.members.0').should('include', {id: lan.user.id, role: 'edit'});
            get(`/trip-plan/get-trip/${tripId}`, lan.token).its('status').should('eq', 200);
            mine(lan.token).its('body.items').should('have.length', 0);
            get('/trip-plan/invitations/count', lan.token).its('body.count').should('eq', 0);
            statusOf(owner.token, tripId, id).should('eq', 'accepted');
            get('/trip-plan/shared-with-me', lan.token).its('body.items.0').should('include', {id: tripId, role: 'edit'});
          });
        });
      });
    });
  });

  it('notifies the invitee on the invitation and the owner on the answer', () => {
    signIn({fullname: 'Chủ Nhà'}).then(owner => {
      signIn({fullname: 'Lan Anh'}).then(lan => {
        signIn({fullname: 'Minh Khoa'}).then(minh => {
          saveTrip(owner.token, 'Chuyến Đà Lạt').then(({tripId}) => {
            invite(owner.token, tripId, lan.user.username, 'view').then(res => accept(lan.token, res.body.invitation.id));
            invite(owner.token, tripId, minh.user.username, 'edit').then(res => decline(minh.token, res.body.invitation.id));

            get('/notifications', lan.token).its('body.items.0').should(item => {
              expect(item).to.include({type: 'trip_invite', tripId});
              expect(item.data).to.include({tripName: 'Chuyến Đà Lạt', role: 'view'});
              expect(item.data.invitationId).to.be.a('string');
            });
            get('/notifications', owner.token).its('body.items').should(items => {
              const types = items.map((item: any) => item.type).sort();
              expect(types).to.deep.eq(['trip_invite_accepted', 'trip_invite_declined']);
              const accepted = items.find((item: any) => item.type === 'trip_invite_accepted');
              expect(accepted.actor).to.deep.include({id: lan.user.id});
              expect(accepted.data).to.include({tripName: 'Chuyến Đà Lạt', role: 'view'});
            });
          });
        });
      });
    });
  });
});

describe('Trip invitations: decline, revoke, repeat', () => {
  it('declining leaves the person out; the owner sees the status and may invite again', () => {
    signIn().then(owner => {
      signIn().then(lan => {
        saveTrip(owner.token).then(({tripId}) => {
          invite(owner.token, tripId, lan.user.username, 'edit').then(res => {
            const id = res.body.invitation.id as string;
            decline(lan.token, id).its('body.status').should('eq', 'declined');
            statusOf(owner.token, tripId, id).should('eq', 'declined');
            members(owner.token, tripId).its('body.members').should('have.length', 0);
            get(`/trip-plan/get-trip/${tripId}`, lan.token).its('status').should('eq', 404);
            // an answered invitation is final
            accept(lan.token, id).then(again => {
              expect(again.status).to.eq(409);
              expect(again.body.code).to.eq('INVITATION_NOT_PENDING');
            });
          });
          invite(owner.token, tripId, lan.user.username, 'view').its('status').should('eq', 201);
        });
      });
    });
  });

  it('the owner revokes a pending invitation: it can no longer be answered', () => {
    signIn().then(owner => {
      signIn().then(lan => {
        saveTrip(owner.token).then(({tripId}) => {
          invite(owner.token, tripId, lan.user.username, 'edit').then(res => {
            const id = res.body.invitation.id as string;
            del(`/trip-plan/${tripId}/invitations/${id}`, owner.token).its('body.status').should('eq', 'revoked');
            statusOf(owner.token, tripId, id).should('eq', 'revoked');
            mine(lan.token).its('body.items').should('have.length', 0);
            accept(lan.token, id).its('status').should('eq', 409);
            decline(lan.token, id).its('status').should('eq', 409);
            // a second revoke has nothing left to revoke
            del(`/trip-plan/${tripId}/invitations/${id}`, owner.token).its('status').should('eq', 409);
            members(owner.token, tripId).its('body.members').should('have.length', 0);
          });
        });
      });
    });
  });

  it('refuses a second open invitation and a person who is already a member', () => {
    signIn().then(owner => {
      signIn().then(lan => {
        saveTrip(owner.token).then(({tripId}) => {
          invite(owner.token, tripId, lan.user.username).its('status').should('eq', 201);
          invite(owner.token, tripId, lan.user.username).then(res => {
            expect(res.status).to.eq(409);
            expect(res.body.code).to.eq('ALREADY_INVITED');
          });
          mine(lan.token).its('body.items.0.id').then(id => accept(lan.token, id as string).its('status').should('eq', 200));
          invite(owner.token, tripId, lan.user.username).then(res => {
            expect(res.status).to.eq(409);
            expect(res.body.code).to.eq('ALREADY_MEMBER');
          });
        });
      });
    });
  });

  it('a member who left can be invited again', () => {
    signIn().then(owner => {
      signIn().then(lan => {
        saveTrip(owner.token).then(({tripId}) => {
          invite(owner.token, tripId, lan.user.username, 'view').then(res => accept(lan.token, res.body.invitation.id));
          del(`/trip-plan/${tripId}/members/${lan.user.id}`, lan.token).its('status').should('eq', 200);
          invite(owner.token, tripId, lan.user.username, 'edit').its('status').should('eq', 201);
          mine(lan.token).its('body.items.0.role').should('eq', 'edit');
        });
      });
    });
  });
});

describe('Trip invitations: authorization and validation', () => {
  it('only the invited person answers; only the owner sends, lists and revokes', () => {
    signIn().then(owner => {
      signIn().then(lan => {
        signIn().then(other => {
          saveTrip(owner.token).then(({tripId}) => {
            invite(owner.token, tripId, lan.user.username, 'edit').then(res => {
              const id = res.body.invitation.id as string;

              // somebody else cannot answer it (404: its existence is not revealed), nor can the owner
              accept(other.token, id).its('status').should('eq', 404);
              decline(other.token, id).its('status').should('eq', 404);
              accept(owner.token, id).its('status').should('eq', 404);
              // a stranger and the invitee cannot manage the invitations of the trip
              sent(other.token, tripId).its('status').should('eq', 404);
              sent(lan.token, tripId).its('status').should('eq', 404);
              invite(lan.token, tripId, other.user.username).its('status').should('eq', 404);
              del(`/trip-plan/${tripId}/invitations/${id}`, lan.token).its('status').should('eq', 404);
              del(`/trip-plan/${tripId}/invitations/${id}`, other.token).its('status').should('eq', 404);
              statusOf(owner.token, tripId, id).should('eq', 'pending');
              mine(other.token).its('body.items').should('have.length', 0);
            });
          });
        });
      });
    });
  });

  it('an EDIT member cannot invite or revoke either', () => {
    signIn().then(owner => {
      signIn().then(editor => {
        signIn().then(other => {
          saveTrip(owner.token).then(({tripId}) => {
            invite(owner.token, tripId, editor.user.username, 'edit').then(res => accept(editor.token, res.body.invitation.id));
            invite(editor.token, tripId, other.user.username).its('status').should('eq', 404);
            sent(editor.token, tripId).its('status').should('eq', 404);
          });
        });
      });
    });
  });

  it('answers 401 without a token and 404 for an unknown invitation', () => {
    signIn().then(user => {
      mine(undefined).its('status').should('eq', 401);
      get('/trip-plan/invitations/count', undefined).its('status').should('eq', 401);
      accept(undefined, MISSING).its('status').should('eq', 401);
      accept(user.token, MISSING).its('status').should('eq', 404);
      decline(user.token, 'not-an-id').its('status').should('eq', 404);
    });
  });

  it('answers 404 when the trip was deleted before the answer', () => {
    signIn().then(owner => {
      signIn().then(lan => {
        saveTrip(owner.token).then(({tripId}) => {
          invite(owner.token, tripId, lan.user.username).then(res => {
            del(`/trip-plan/${tripId}`, owner.token).its('status').should('eq', 200);
            mine(lan.token).its('body.items').should('have.length', 0);
            accept(lan.token, res.body.invitation.id).then(done => {
              expect(done.status).to.eq(404);
              expect(done.body.code).to.eq('TRIP_NOT_FOUND');
            });
          });
        });
      });
    });
  });
});

describe('Trip invitations: admin', () => {
  it('an admin lists the invitations of any trip and revokes a pending one; a user cannot', () => {
    signInAdmin().then(admin => {
      signIn().then(owner => {
        signIn().then(lan => {
          signIn().then(minh => {
            saveTrip(owner.token).then(({tripId}) => {
              invite(owner.token, tripId, minh.user.username, 'view').then(res => accept(minh.token, res.body.invitation.id));
              invite(owner.token, tripId, lan.user.username, 'edit').then(res => {
                const id = res.body.invitation.id as string;

                get(`/admin/trips/${tripId}/invitations`, owner.token).its('status').should('eq', 403);
                get(`/admin/trips/${tripId}/invitations`).its('status').should('eq', 401);
                del(`/admin/trips/${tripId}/invitations/${id}`, owner.token).its('status').should('eq', 403);

                get(`/admin/trips/${tripId}/invitations`, admin.token).its('body.items').should(items => {
                  expect(items.map((item: any) => item.status).sort()).to.deep.eq(['accepted', 'pending']);
                  expect(JSON.stringify(items)).not.to.contain('@'); // no e-mail address
                });

                del(`/admin/trips/${tripId}/invitations/${id}`, admin.token).its('body.status').should('eq', 'revoked');
                del(`/admin/trips/${tripId}/invitations/${id}`, admin.token).its('status').should('eq', 409); // nothing left to revoke
                accept(lan.token, id).its('status').should('eq', 409);
                get(`/admin/trips/${tripId}/history`, admin.token).its('body.items.0').should('include', {action: 'revokeInvitation', actorRole: 'admin'});
                get('/admin/logs', admin.token).its('body').should(body => {
                  const rows = Array.isArray(body) ? body : body.items;
                  expect(rows.some((row: any) => row.action === 'revokeInvitation')).to.eq(true);
                });
              });
            });
          });
        });
      });
    });
  });
});
