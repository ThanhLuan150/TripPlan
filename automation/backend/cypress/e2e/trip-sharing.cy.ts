import {del, get, patch, post, saveTrip, signIn, signInAdmin} from '../support/api';

// TRIP-001: editable trip sharing. The owner invites people (VIEW or EDIT), changes the role, revokes access and
// reads the change history. Everything is checked over HTTP against the real backend.
const MISSING = '64b0000000000000000000ff';

const detail = (token: string | undefined, tripId: string) => get(`/trip-plan/get-trip/${tripId}`, token);
const dayId = (token: string, tripId: string) => detail(token, tripId).then(res => res.body.tripDatas.dataTripDays[1]._id as string);
const invite = (token: string | undefined, tripId: string, identifier: string, role?: string) =>
  post(`/trip-plan/${tripId}/invitations`, token, {identifier, ...(role ? {role} : {})});
// the owner invites and the person accepts: only then is the person a member (TRIP-002)
const join = (ownerToken: string, person: {token: string; user: {username: string}}, tripId: string, role: string) =>
  invite(ownerToken, tripId, person.user.username, role).then(res => {
    expect(res.status).to.eq(201);
    return post(`/trip-plan/invitations/${res.body.invitation.id}/accept`, person.token).its('status').should('eq', 200);
  });
const addPlace = (token: string | undefined, tripId: string, day: string, name = 'Bà Nà Hills') =>
  post(`/trip-plan/${tripId}/places`, token, {name, dayId: day, province: 'Đà Nẵng'});
const members = (token: string | undefined, tripId: string) => get(`/trip-plan/${tripId}/members`, token);
const history = (token: string | undefined, tripId: string) => get(`/trip-plan/${tripId}/history`, token);

describe('Trip sharing: roles and members', () => {
  it('the owner invites a person by username or e-mail; the list shows every role', () => {
    signIn({fullname: 'Chủ Nhà'}).then(owner => {
      signIn({fullname: 'Lan Anh'}).then(lan => {
        signIn({fullname: 'Minh Khoa'}).then(minh => {
          saveTrip(owner.token).then(({tripId}) => {
            invite(owner.token, tripId, lan.user.username, 'edit').then(res => {
              expect(res.status).to.eq(201);
              expect(res.body.invitation).to.include({role: 'edit', status: 'pending'});
              expect(res.body.invitation.invitee).to.include({id: lan.user.id});
              post(`/trip-plan/invitations/${res.body.invitation.id}/accept`, lan.token).its('status').should('eq', 200);
            });
            // default role, e-mail in any case
            invite(owner.token, tripId, minh.user.email.toUpperCase()).then(res => {
              expect(res.body.invitation.role).to.eq('view');
              post(`/trip-plan/invitations/${res.body.invitation.id}/accept`, minh.token).its('status').should('eq', 200);
            });

            for (const who of [owner, lan, minh]) {
              members(who.token, tripId).then(res => {
                expect(res.status).to.eq(200);
                expect(res.body.owner).to.include({id: owner.user.id, role: 'owner'});
                expect(res.body.members.map((m: any) => [m.id, m.role])).to.deep.eq([[lan.user.id, 'edit'], [minh.user.id, 'view']]);
                expect(JSON.stringify(res.body)).not.to.contain('@'); // no e-mail address leaves the server
              });
            }
          });
        });
      });
    });
  });

  it('refuses a bad invitation: unknown account, the owner, a repeat, a bad role, a missing field', () => {
    signIn().then(owner => {
      signIn().then(lan => {
        saveTrip(owner.token).then(({tripId}) => {
          invite(owner.token, tripId, 'nobody.at.all').its('status').should('eq', 404);
          invite(owner.token, tripId, owner.user.username).its('status').should('eq', 400);
          invite(owner.token, tripId, lan.user.username, 'owner').its('status').should('eq', 400);
          invite(owner.token, tripId, lan.user.username, 'admin').its('status').should('eq', 400);
          invite(owner.token, tripId, '   ').its('status').should('eq', 400);
          invite(owner.token, tripId, lan.user.username).its('status').should('eq', 201);
          // an invitation is open: no second one, and the person is not a member until they accept
          invite(owner.token, tripId, lan.user.username).then(res => {
            expect(res.status).to.eq(409);
            expect(res.body.code).to.eq('ALREADY_INVITED');
          });
          members(owner.token, tripId).its('body.members').should('have.length', 0);
          get('/trip-plan/invitations', lan.token).its('body.items.0.id').then(id => post(`/trip-plan/invitations/${id}/accept`, lan.token).its('status').should('eq', 200));
          invite(owner.token, tripId, lan.user.username).then(res => {
            expect(res.status).to.eq(409);
            expect(res.body.code).to.eq('ALREADY_MEMBER');
          });
          members(owner.token, tripId).its('body.members').should('have.length', 1);
        });
      });
    });
  });

  it('the person invited is notified, with who invited them and the role', () => {
    signIn({fullname: 'Chủ Nhà'}).then(owner => {
      signIn().then(lan => {
        saveTrip(owner.token, 'Chuyến Hội An').then(({tripId}) => {
          invite(owner.token, tripId, lan.user.username, 'edit').its('status').should('eq', 201);

          get('/notifications', lan.token).its('body').then(body => {
            expect(body.unreadCount).to.eq(1);
            expect(body.items[0]).to.include({type: 'trip_invite', tripId, isRead: false});
            expect(body.items[0].actor).to.deep.include({id: owner.user.id, fullname: 'Chủ Nhà'});
            expect(body.items[0].data).to.include({tripName: 'Chuyến Hội An', role: 'edit'});
            expect(body.items[0].data.invitationId).to.be.a('string');
          });
          // the owner is not notified about their own invitation
          get('/notifications', owner.token).its('body.items').should('have.length', 0);
        });
      });
    });
  });

  it('the owner changes a role, and cannot change their own', () => {
    signIn().then(owner => {
      signIn().then(lan => {
        saveTrip(owner.token).then(({tripId}) => {
          join(owner.token, lan, tripId, 'view');

          patch(`/trip-plan/${tripId}/members/${lan.user.id}`, owner.token, {role: 'edit'}).its('status').should('eq', 200);
          members(owner.token, tripId).its('body.members.0.role').should('eq', 'edit');

          patch(`/trip-plan/${tripId}/members/${owner.user.id}`, owner.token, {role: 'view'}).its('status').should('eq', 403);
          patch(`/trip-plan/${tripId}/members/${lan.user.id}`, owner.token, {role: 'owner'}).its('status').should('eq', 400);
          patch(`/trip-plan/${tripId}/members/${MISSING}`, owner.token, {role: 'view'}).its('status').should('eq', 404);
          patch(`/trip-plan/${tripId}/members/not-an-id`, owner.token, {role: 'view'}).its('status').should('eq', 404);
        });
      });
    });
  });

  it('the owner revokes access: the person loses the trip at once', () => {
    signIn().then(owner => {
      signIn().then(lan => {
        saveTrip(owner.token).then(({tripId}) => {
          join(owner.token, lan, tripId, 'edit');
          detail(lan.token, tripId).its('status').should('eq', 200);

          del(`/trip-plan/${tripId}/members/${lan.user.id}`, owner.token).its('status').should('eq', 200);

          detail(lan.token, tripId).its('status').should('eq', 404);
          dayId(owner.token, tripId).then(day => addPlace(lan.token, tripId, day).its('status').should('eq', 404));
          get('/trip-plan/shared-with-me', lan.token).its('body.items').should('have.length', 0);
          del(`/trip-plan/${tripId}/members/${lan.user.id}`, owner.token).its('status').should('eq', 404); // already gone
        });
      });
    });
  });

  it('a member may leave, but cannot remove somebody else or the owner', () => {
    signIn().then(owner => {
      signIn().then(lan => {
        signIn().then(minh => {
          saveTrip(owner.token).then(({tripId}) => {
            join(owner.token, lan, tripId, 'edit');
            join(owner.token, minh, tripId, 'view');

            del(`/trip-plan/${tripId}/members/${minh.user.id}`, lan.token).its('status').should('eq', 403);
            del(`/trip-plan/${tripId}/members/${owner.user.id}`, lan.token).its('status').should('eq', 403);
            del(`/trip-plan/${tripId}/members/${owner.user.id}`, owner.token).its('status').should('eq', 403);
            members(owner.token, tripId).its('body.members').should('have.length', 2);

            del(`/trip-plan/${tripId}/members/${minh.user.id}`, minh.token).its('status').should('eq', 200);
            members(owner.token, tripId).its('body.members').should('have.length', 1);
            detail(minh.token, tripId).its('status').should('eq', 404);
          });
        });
      });
    });
  });

  it('lists the trips shared with a person, with their role and the owner', () => {
    signIn({fullname: 'Chủ Nhà'}).then(owner => {
      signIn().then(lan => {
        saveTrip(owner.token, 'Trip chia sẻ').then(({tripId}) => {
          join(owner.token, lan, tripId, 'view');

          get('/trip-plan/shared-with-me', lan.token).its('body.items').then(items => {
            expect(items).to.have.length(1);
            expect(items[0]).to.include({id: tripId, nameTrip: 'Trip chia sẻ', role: 'view'});
            expect(items[0].owner).to.include({id: owner.user.id, fullname: 'Chủ Nhà'});
          });
          // it is not in the person's own trips
          get('/trip-plan/get-trip', lan.token).its('body.dataTrip').should('have.length', 0);
          get('/trip-plan/shared-with-me').its('status').should('eq', 401);
        });
      });
    });
  });
});

describe('Trip sharing: what each role may do', () => {
  it('a VIEW member reads the trip but every editing endpoint refuses (403) and nothing changes', () => {
    signIn().then(owner => {
      signIn().then(viewer => {
        saveTrip(owner.token).then(({tripId}) => {
          join(owner.token, viewer, tripId, 'view');
          dayId(owner.token, tripId).then(day => {
            detail(viewer.token, tripId).then(res => {
              expect(res.status).to.eq(200);
              expect(res.body.role).to.eq('view');
            });
            get(`/trip-plan/location/${tripId}`, viewer.token).its('status').should('eq', 200);

            const attempts: [string, string, unknown][] = [
              ['post', `/trip-plan/${tripId}/places`, {name: 'Bà Nà Hills', dayId: day}],
              ['post', `/trip-plan/${tripId}/ai-edit`, {instruction: 'thêm một ngày ăn uống'}],
              ['post', `/trip-plan/${tripId}/ai-edit/apply`, {proposalId: MISSING}],
              ['delete', `/trip-plan/${tripId}/ai-edit/${MISSING}`, undefined],
              ['post', `/trip-plan/${tripId}/route-optimization`, {dayId: day}],
              ['post', `/trip-plan/${tripId}/route-optimization/apply`, {proposalId: MISSING}],
              ['post', `/trip-plan/${tripId}/day-regeneration`, {dayId: day}],
              ['post', `/trip-plan/${tripId}/day-regeneration/apply`, {proposalId: MISSING}],
            ];
            for (const [method, url, body] of attempts) {
              cy.request({method: method.toUpperCase(), url, body: body as Cypress.RequestBody, headers: {Authorization: `Bearer ${viewer.token}`}, failOnStatusCode: false})
                .its('status')
                .should('eq', 403);
            }
            dayId(owner.token, tripId).then(() => detail(owner.token, tripId).its('body.tripDatas.dataTripDays.1.challenges').should('have.length', 0));
          });
        });
      });
    });
  });

  it('an EDIT member changes the plan; the owner sees it', () => {
    signIn().then(owner => {
      signIn().then(editor => {
        saveTrip(owner.token).then(({tripId}) => {
          join(owner.token, editor, tripId, 'edit');
          dayId(owner.token, tripId).then(day => {
            addPlace(editor.token, tripId, day).its('status').should('eq', 201);

            detail(owner.token, tripId).its('body.tripDatas.dataTripDays.1.challenges.0.nameLocation').should('eq', 'Bà Nà Hills');
            detail(editor.token, tripId).its('body.role').should('eq', 'edit');
          });
        });
      });
    });
  });

  it('a member never reaches what only the owner may do (404, as if the trip was not theirs)', () => {
    signIn().then(owner => {
      signIn().then(editor => {
        signIn().then(stranger => {
          saveTrip(owner.token).then(({tripId}) => {
            join(owner.token, editor, tripId, 'edit');

            const ownerOnly: [string, string, unknown][] = [
              ['post', `/trip-plan/${tripId}/members`, {identifier: stranger.user.username, role: 'edit'}],
              ['patch', `/trip-plan/${tripId}/members/${editor.user.id}`, {role: 'edit'}],
              ['get', `/trip-plan/${tripId}/history`, undefined],
              ['get', `/trip-plan/${tripId}/share`, undefined],
              ['post', `/trip-plan/${tripId}/share`, undefined],
              ['put', `/trip-plan/${tripId}/visibility`, {visibility: 'public'}],
              ['post', `/trip-plan/${tripId}/duplicate`, undefined],
              ['get', `/trip-plan/${tripId}/notes`, undefined],
              ['get', `/trip-plan/${tripId}/expenses`, undefined],
              ['delete', `/trip-plan/${tripId}`, undefined],
            ];
            for (const [method, url, body] of ownerOnly) {
              cy.request({method: method.toUpperCase(), url, body: body as Cypress.RequestBody, headers: {Authorization: `Bearer ${editor.token}`}, failOnStatusCode: false})
                .its('status')
                .should('eq', 404);
            }
            // nothing happened: still one member, trip not shared, not deleted
            members(owner.token, tripId).its('body.members').should('have.length', 1);
            get(`/trip-plan/${tripId}/share`, owner.token).its('body.isShared').should('eq', false);
            detail(owner.token, tripId).its('status').should('eq', 200);
          });
        });
      });
    });
  });

  it('a stranger and a signed-out visitor get nothing', () => {
    signIn().then(owner => {
      signIn().then(stranger => {
        saveTrip(owner.token).then(({tripId}) => {
          dayId(owner.token, tripId).then(day => {
            detail(stranger.token, tripId).its('status').should('eq', 404);
            members(stranger.token, tripId).its('status').should('eq', 404);
            addPlace(stranger.token, tripId, day).its('status').should('eq', 404);
            detail(undefined, tripId).its('status').should('eq', 401);
            members(undefined, tripId).its('status').should('eq', 401);
            addPlace(undefined, tripId, day).its('status').should('eq', 401);
          });
        });
      });
    });
  });

  it('a deleted trip is closed to its members', () => {
    signIn().then(owner => {
      signIn().then(editor => {
        saveTrip(owner.token).then(({tripId}) => {
          join(owner.token, editor, tripId, 'edit');
          del(`/trip-plan/${tripId}`, owner.token).its('status').should('eq', 200);

          detail(editor.token, tripId).its('status').should('eq', 404);
          get('/trip-plan/shared-with-me', editor.token).its('body.items').should('have.length', 0);
        });
      });
    });
  });
});

describe('Trip sharing: change history', () => {
  it('records who changed what, and only the owner can read it', () => {
    signIn({fullname: 'Chủ Nhà'}).then(owner => {
      signIn({fullname: 'Lan Anh'}).then(editor => {
        saveTrip(owner.token).then(({tripId}) => {
          join(owner.token, editor, tripId, 'edit');
          dayId(owner.token, tripId).then(day => {
            addPlace(editor.token, tripId, day, 'Bà Nà Hills').its('status').should('eq', 201);
            addPlace(owner.token, tripId, day, 'Chợ Hàn').its('status').should('eq', 201);
          });
          patch(`/trip-plan/${tripId}/members/${editor.user.id}`, owner.token, {role: 'view'});

          // a line of history is written just after its request is answered
          cy.wait(300);
          history(owner.token, tripId).then(res => {
            expect(res.status).to.eq(200);
            expect(res.headers['cache-control']).to.contain('no-store');
            // newest first: role change, owner's place, editor's place, acceptance, invitation
            expect(res.body.items.map((i: any) => i.action)).to.deep.eq(['changeMemberRole', 'addPlace', 'addPlace', 'acceptInvitation', 'inviteMember']);
            const [roleChange, ownerPlace, editorPlace, , invitation] = res.body.items;
            expect(editorPlace).to.include({summary: 'Bà Nà Hills', actorRole: 'edit'});
            expect(editorPlace.actor).to.deep.include({id: editor.user.id, fullname: 'Lan Anh'});
            expect(ownerPlace).to.include({summary: 'Chợ Hàn', actorRole: 'owner'});
            expect(roleChange.summary).to.contain('edit → view');
            expect(invitation.actor).to.deep.include({id: owner.user.id});
            for (const item of res.body.items) {
              expect(new Date(item.createdAt).getTime()).to.be.greaterThan(0);
            }
          });
          history(owner.token, tripId).then(res => expect(res.body.items).to.have.length(5));
          get(`/trip-plan/${tripId}/history?limit=2&page=2`, owner.token).its('body').should(body => {
            expect(body.items).to.have.length(2);
            expect(body.page).to.eq(2);
          });
          history(editor.token, tripId).its('status').should('eq', 404);
          history(undefined, tripId).its('status').should('eq', 401);
        });
      });
    });
  });

  it('a refused edit leaves no trace in the history', () => {
    signIn().then(owner => {
      signIn().then(viewer => {
        saveTrip(owner.token).then(({tripId}) => {
          join(owner.token, viewer, tripId, 'view');
          dayId(owner.token, tripId).then(day => addPlace(viewer.token, tripId, day).its('status').should('eq', 403));

          history(owner.token, tripId).its('body.items').should(items => {
            expect(items.map((i: any) => i.action)).to.deep.eq(['acceptInvitation', 'inviteMember']);
          });
        });
      });
    });
  });
});

describe('Trip sharing: admin', () => {
  it('only an admin sees the members and history of any trip, and can remove a member (never the owner)', () => {
    signInAdmin().then(admin => {
      signIn().then(owner => {
        signIn().then(viewer => {
          saveTrip(owner.token).then(({tripId}) => {
            join(owner.token, viewer, tripId, 'view');

            get(`/admin/trips/${tripId}/members`, owner.token).its('status').should('eq', 403);
            get(`/admin/trips/${tripId}/members`).its('status').should('eq', 401);

            get(`/admin/trips/${tripId}/members`, admin.token).then(res => {
              expect(res.status).to.eq(200);
              expect(res.body.owner.id).to.eq(owner.user.id);
              expect(res.body.members.map((m: any) => m.id)).to.deep.eq([viewer.user.id]);
            });
            get(`/admin/trips/${tripId}/history`, admin.token).its('body.items.0.action').should('eq', 'acceptInvitation');

            del(`/admin/trips/${tripId}/members/${owner.user.id}`, admin.token).its('status').should('eq', 403);
            del(`/admin/trips/${tripId}/members/${viewer.user.id}`, owner.token).its('status').should('eq', 403);
            del(`/admin/trips/${tripId}/members/${viewer.user.id}`, admin.token).its('body.removed').should('eq', true);
            del(`/admin/trips/${tripId}/members/${viewer.user.id}`, admin.token).its('body.removed').should('eq', false); // idempotent

            detail(viewer.token, tripId).its('status').should('eq', 404);
            get('/admin/logs', admin.token).its('body').should(body => {
              const rows = Array.isArray(body) ? body : body.items;
              expect(rows.some((row: any) => row.action === 'removeMember')).to.eq(true);
            });
          });
        });
      });
    });
  });
});
