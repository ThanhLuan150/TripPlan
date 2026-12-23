import {PASSWORD, del, get, idOf, makeUser, patch, post, put, saveTrip, signIn, signInAdmin, stored, update} from '../support/api';

describe('admin access', () => {
  const pages = [
    '/admin/dashboard', '/admin/users', '/admin/trips', '/admin/challenges', '/admin/roles', '/admin/logs', '/admin/settings',
    '/admin/alerts', '/admin/ai', '/admin/reports', '/admin/reports?period=7d', '/admin/reports?period=90d',
    '/admin/analytics', '/admin/analytics?from=2026-01-01&to=2026-01-31',
    '/admin/moderation', '/admin/moderation/history', '/admin/videos', '/admin/showcase', '/admin/announcements',
    '/admin/travel-assistant', '/admin/travel-assistant?days=30',
  ];

  pages.forEach(path => {
    it(`GET ${path}: 401 without a token, 403 for a user, 200 for an admin`, () => {
      signIn().then(user => {
        signInAdmin().then(admin => {
          get(path).its('status').should('eq', 401);
          get(path, user.token).its('status').should('eq', 403);
          get(path, admin.token).its('status').should('eq', 200);
        });
      });
    });
  });

  it('blocks a user from every write', () => {
    signIn().then(({token}) => {
      const id = '64b000000000000000000001';
      post('/admin/users', token, {}).its('status').should('eq', 403);
      patch(`/admin/users/${id}`, token, {}).its('status').should('eq', 403);
      patch(`/admin/users/${id}/role`, token, {role: 'admin'}).its('status').should('eq', 403);
      del(`/admin/users/${id}`, token).its('status').should('eq', 403);
      del(`/admin/trips/${id}`, token).its('status').should('eq', 403);
      put('/admin/settings', token, {}).its('status').should('eq', 403);
      post('/admin/videos', token, {}).its('status').should('eq', 403);
    });
  });
});

describe('admin: permissions', () => {
  const USER_PERMISSIONS = ['planTrips', 'chatAi', 'completeChallenges', 'viewRanking', 'deleteOwnAccount'];
  const without = (name: string) => USER_PERMISSIONS.filter(item => item !== name);

  it('refuses a user and no token, and changes nothing', () => {
    signIn().then(({token}) => {
      put('/admin/roles/user/permissions', undefined, {permissions: without('chatAi'), confirm: true}).its('status').should('eq', 401);
      put('/admin/roles/user/permissions', token, {permissions: without('chatAi'), confirm: true}).its('status').should('eq', 403);
      get('/admin/roles/user/permissions', token).its('status').should('eq', 403);
    });
  });

  it('asks for a confirmation, then really blocks the permission on the backend, and gives it back', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        const url = '/admin/roles/user/permissions';
        put(url, admin.token, {permissions: without('chatAi')}).then(res => {
          expect(res.status).to.eq(409);
          expect(res.body.code).to.eq('CONFIRMATION_REQUIRED');
        });
        put(url, admin.token, {permissions: without('chatAi'), confirm: true}).its('status').should('eq', 200);
        get('/chat', user.token).its('status').should('eq', 403);
        get('/chat', admin.token).its('status').should('eq', 200);
        put(url, admin.token, {permissions: USER_PERMISSIONS}).its('status').should('eq', 200);
        get('/chat', user.token).its('status').should('eq', 200);
      });
    });
  });

  it('refuses to grant an admin-only permission, to change the admin role or to send bad data', () => {
    signInAdmin().then(admin => {
      const body = (permissions: unknown) => ({permissions, confirm: true});
      put('/admin/roles/user/permissions', admin.token, body([...USER_PERMISSIONS, 'manageSettings'])).its('status').should('eq', 403);
      put('/admin/roles/admin/permissions', admin.token, body([])).its('status').should('eq', 403);
      put('/admin/roles/user/permissions', admin.token, body(['fly'])).its('status').should('eq', 400);
      put('/admin/roles/root/permissions', admin.token, body([])).its('status').should('eq', 404);
      put('/admin/roles/user/permissions', admin.token, body(USER_PERMISSIONS)).its('status').should('eq', 409);
    });
  });
});

describe('admin: users', () => {
  it('creates an account that can sign in, and lists it', () => {
    signInAdmin().then(admin => {
      const body = {fullname: 'New Member', username: 'member.one', email: 'member.one@example.com', password: 'longenough1'};
      post('/admin/users', admin.token, body).then(res => {
        expect(res.status).to.eq(200);
        expect(JSON.stringify(res.body)).not.to.contain('longenough1');
      });
      post('/auth/login', undefined, {username: 'member.one', password: 'longenough1'}).its('status').should('eq', 200);
      get('/admin/users', admin.token).then(list => expect(JSON.stringify(list.body)).to.contain('member.one@example.com'));
    });
  });

  it('validates the new account and refuses duplicates', () => {
    signInAdmin().then(admin => {
      const send = (body: object) => post('/admin/users', admin.token, body);
      const ok = {fullname: 'A B', username: 'dup.user', email: 'dup.user@example.com', password: 'longenough1'};
      send({...ok, password: 'short'}).its('status').should('eq', 400);
      send({...ok, email: 'not-an-email'}).its('status').should('eq', 400);
      send({...ok, username: 'x'}).its('status').should('eq', 400);
      send({...ok, role: 'owner'}).its('status').should('eq', 400);
      send(ok).its('status').should('eq', 200);
      send(ok).its('status').should('eq', 409);
    });
  });

  it('suspends an account (it can no longer sign in) and restores it', () => {
    signInAdmin().then(admin => {
      makeUser().then(target => {
        const change = (body: object) => patch(`/admin/users/${target.id}`, admin.token, body);
        change({status: 'suspended', suspendReason: 'spam'}).its('status').should('eq', 200);
        post('/auth/login', undefined, {username: target.username, password: PASSWORD}).then(blocked => {
          expect(blocked.status).to.eq(403);
          expect(blocked.body.reason).to.eq('spam');
        });
        change({status: 'active'}).its('status').should('eq', 200);
        post('/auth/login', undefined, {username: target.username, password: PASSWORD}).its('status').should('eq', 200);
      });
    });
  });

  it('does not let an admin change their own account', () => {
    signInAdmin().then(admin => {
      patch(`/admin/users/${admin.user.id}`, admin.token, {role: 'user'}).its('status').should('eq', 400);
    });
  });

  it('changes a role on its own route: refuses yourself, a normal user, unknown roles and no-ops', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        const role = (id: string, token: string | undefined, value: unknown) => patch(`/admin/users/${id}/role`, token, {role: value});
        // nobody raises their own rights
        role(user.user.id, user.token, 'admin').its('status').should('eq', 403);
        role(admin.user.id, admin.token, 'user').its('status').should('eq', 403);
        role(user.user.id, undefined, 'admin').its('status').should('eq', 401);
        stored(user.user.id).its('role').should('eq', 'user');

        role(user.user.id, admin.token, 'root').its('status').should('eq', 400);
        role(user.user.id, admin.token, undefined).its('status').should('eq', 400);
        role(user.user.id, admin.token, 'user').its('status').should('eq', 409);
        role('64b0000000000000000000ff', admin.token, 'admin').its('status').should('eq', 404);

        role(user.user.id, admin.token, 'admin').then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.role).to.eq('admin');
        });
        stored(user.user.id).its('role').should('eq', 'admin');
        // the new admin works at once; the history keeps who changed what
        get('/admin/users', user.token).its('status').should('eq', 200);
        get('/admin/logs', admin.token).then(res => {
          expect(JSON.stringify(res.body)).to.contain('changeRole');
        });

        role(user.user.id, admin.token, 'user').its('status').should('eq', 200);
        get('/admin/users', user.token).its('status').should('eq', 403);
      });
    });
  });

  it('bulk-suspends, skipping the admin\'s own account and other admins', () => {
    signInAdmin().then(admin => {
      signInAdmin().then(other => {
        makeUser().then(a => {
          makeUser().then(b => {
            post('/admin/users/bulk-status', admin.token, {
              ids: [a.id, b.id, admin.user.id, other.user.id], status: 'suspended', suspendReason: 'spam',
            }).then(res => {
              expect(res.status).to.eq(200);
              expect([...res.body.updated].sort()).to.deep.eq([a.id, b.id].sort());
              expect([...res.body.skipped].sort()).to.deep.eq([admin.user.id, other.user.id].sort());
            });
            post('/admin/users/bulk-status', admin.token, {ids: [], status: 'active'}).its('status').should('eq', 400);
            post('/admin/users/bulk-status', admin.token, {ids: [a.id], status: 'weird'}).its('status').should('eq', 400);
          });
        });
      });
    });
  });

  it('soft-deletes an account', () => {
    signInAdmin().then(admin => {
      makeUser().then(target => {
        del(`/admin/users/${target.id}`, admin.token).its('status').should('eq', 200);
        post('/auth/login', undefined, {username: target.username, password: PASSWORD}).its('status').should('eq', 400);
      });
    });
  });

  it('answers 404 for an unknown user or an id that is not an id', () => {
    signInAdmin().then(admin => {
      get('/admin/users/64b000000000000000000001', admin.token).its('status').should('eq', 404);
      get('/admin/users/not-an-id', admin.token).its('status').should('eq', 404);
      patch('/admin/users/not-an-id', admin.token, {fullname: 'x'}).its('status').should('eq', 404);
    });
  });

  it('shows an account with its trips', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        saveTrip(user.token, 'Detail trip');
        get(`/admin/users/${user.user.id}`, admin.token).then(detail => {
          expect(detail.status).to.eq(200);
          expect(JSON.stringify(detail.body)).to.contain('Detail trip');
        });
      });
    });
  });

  it('edits the profile fields of an account', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        const change = (body: object) => patch(`/admin/users/${user.user.id}`, admin.token, body);
        change({fullname: 'Edited Name', phone: '0912345678', role: 'admin'}).its('status').should('eq', 200);
        change({fullname: ''}).its('status').should('eq', 400);
        change({email: 'nope'}).its('status').should('eq', 400);
        change({role: 'root'}).its('status').should('eq', 400);
        stored(user.user.id).its('fullname').should('eq', 'Edited Name');
      });
    });
  });
});

describe('admin: suspension and account moderation (ADMIN-006)', () => {
  const login = (username: string) => post('/auth/login', undefined, {username, password: PASSWORD});

  it('only an admin may suspend, restore or read the history; nothing changes for others', () => {
    signIn().then(user => {
      makeUser().then(target => {
        post(`/admin/users/${target.id}/suspend`, undefined, {reason: 'spam'}).its('status').should('eq', 401);
        post(`/admin/users/${target.id}/suspend`, user.token, {reason: 'spam'}).its('status').should('eq', 403);
        post(`/admin/users/${target.id}/restore`, user.token, {}).its('status').should('eq', 403);
        get(`/admin/users/${target.id}/suspensions`, user.token).its('status').should('eq', 403);
        login(target.username).its('status').should('eq', 200);
      });
    });
  });

  it('suspends for some days: sign-in is refused with the reason and end date, the token stops working, the history records it', () => {
    signInAdmin().then(admin => {
      signIn().then(victim => {
        post(`/admin/users/${victim.user.id}/suspend`, admin.token, {reason: 'Spam links', days: 7}).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.status).to.eq('suspended');
          expect(new Date(res.body.suspendedUntil).getTime()).to.be.greaterThan(Date.now() + 6 * 86_400_000);
        });
        login(victim.user.username).then(res => {
          expect(res.status).to.eq(403);
          expect(res.body).to.include({code: 'ACCOUNT_SUSPENDED', reason: 'Spam links'});
          expect(res.body.until).to.be.a('string');
        });
        // the session that was open is cut on its next request, whatever the role or permission of the route
        get('/user/preferences', victim.token).then(res => {
          expect(res.status).to.eq(403);
          expect(res.body.code).to.eq('ACCOUNT_SUSPENDED');
        });
        get(`/admin/users/${victim.user.id}/suspensions`, admin.token).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body).to.have.length(1);
          expect(res.body[0]).to.include({kind: 'suspend', reason: 'Spam links', days: 7});
        });
        // the data of the account is kept
        stored(victim.user.id).then(row => expect(row.email).to.eq(victim.user.email));
      });
    });
  });

  it('tells the reason and the end date only to whoever knows the password', () => {
    signInAdmin().then(admin => {
      makeUser().then(target => {
        post(`/admin/users/${target.id}/suspend`, admin.token, {reason: 'Secret reason', days: 2}).its('status').should('eq', 200);
        post('/auth/login', undefined, {username: target.username, password: 'wrong-password'}).then(res => {
          expect(res.status).to.eq(401);
          expect(JSON.stringify(res.body)).not.to.contain('Secret reason');
        });
        login(target.username).then(res => {
          expect(res.status).to.eq(403);
          expect(res.body.reason).to.eq('Secret reason');
        });
      });
    });
  });

  it('an indefinite suspension has no end date, and restoring it lets the user in again and adds a history row', () => {
    signInAdmin().then(admin => {
      makeUser().then(target => {
        post(`/admin/users/${target.id}/suspend`, admin.token, {reason: 'Harassment'}).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.suspendedUntil).to.eq(null);
        });
        login(target.username).then(res => expect(res.body.until).to.eq(null));
        post(`/admin/users/${target.id}/restore`, admin.token, {note: 'Appeal accepted'}).its('body.status').should('eq', 'active');
        login(target.username).its('status').should('eq', 200);
        get(`/admin/users/${target.id}/suspensions`, admin.token).then(res => {
          expect(res.body.map((row: {kind: string}) => row.kind)).to.deep.eq(['restore', 'suspend']);
          expect(res.body[0].reason).to.eq('Appeal accepted');
        });
        get(`/admin/users/${target.id}`, admin.token).its('body.suspensions').should('have.length', 2);
        post(`/admin/users/${target.id}/restore`, admin.token, {}).its('status').should('eq', 409);
      });
    });
  });

  it('ends a temporary suspension on its own: the next sign-in works and the history says "expire"', () => {
    signInAdmin().then(admin => {
      makeUser().then(target => {
        post(`/admin/users/${target.id}/suspend`, admin.token, {reason: 'Spam', days: 1}).its('status').should('eq', 200);
        login(target.username).its('status').should('eq', 403);

        update(target.id, {suspendedUntil: new Date(Date.now() - 60_000).toISOString()});

        login(target.username).its('status').should('eq', 200);
        get(`/admin/users/${target.id}/suspensions`, admin.token).then(res => {
          expect(res.body.map((row: {kind: string}) => row.kind)).to.deep.eq(['expire', 'suspend']);
          expect(res.body[0].actor).to.eq('system');
        });
        get(`/admin/users/${target.id}`, admin.token).its('body.user.status').should('eq', 'active');
      });
    });
  });

  it('the admin list restores the accounts whose time is up, and an open session works again', () => {
    signInAdmin().then(admin => {
      signIn().then(victim => {
        post(`/admin/users/${victim.user.id}/suspend`, admin.token, {reason: 'Spam', days: 1}).its('status').should('eq', 200);
        update(victim.user.id, {suspendedUntil: new Date(Date.now() - 60_000).toISOString()});

        get('/admin/users', admin.token).then(res => {
          const row = res.body.find((item: {id: string}) => item.id === victim.user.id);
          expect(row.status).to.eq('active');
        });
        login(victim.user.username).its('status').should('eq', 200);
      });
    });
  });

  it('validates the request and protects admins: no self-suspension, no other admin, no wrong length', () => {
    signInAdmin().then(admin => {
      signInAdmin().then(other => {
        makeUser().then(target => {
          const suspend = (id: string, body: object) => post(`/admin/users/${id}/suspend`, admin.token, body);
          suspend(admin.user.id, {reason: 'spam'}).its('status').should('eq', 403);
          suspend(other.user.id, {reason: 'spam'}).its('status').should('eq', 409);
          suspend(target.id, {days: 3}).its('status').should('eq', 400);
          suspend(target.id, {reason: 'spam', days: 0}).its('status').should('eq', 400);
          suspend(target.id, {reason: 'spam', days: 99999}).its('status').should('eq', 400);
          suspend('not-an-id', {reason: 'spam'}).its('status').should('eq', 404);
          login(target.username).its('status').should('eq', 200);
          suspend(target.id, {reason: 'spam', days: 2}).its('status').should('eq', 200);
          suspend(target.id, {reason: 'spam again'}).its('status').should('eq', 409);
        });
      });
    });
  });

  it('a suspended admin loses the admin routes too (roles and permissions come after the account check)', () => {
    signInAdmin().then(boss => {
      signInAdmin().then(sub => {
        update(sub.user.id, {isActive: 'suspended', suspendReason: 'Policy'});
        get('/admin/users', sub.token).then(res => {
          expect(res.status).to.eq(403);
          expect(res.body.code).to.eq('ACCOUNT_SUSPENDED');
        });
        get('/admin/users', boss.token).its('status').should('eq', 200);
      });
    });
  });
});

describe('admin: trips and challenges', () => {
  it('sees a user\'s trip and deleting it removes it from the user\'s list', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        saveTrip(user.token, 'Seen by admin').then(({tripId, chaId}) => {
          get('/admin/trips', admin.token).then(trips => expect(JSON.stringify(trips.body)).to.contain('Seen by admin'));
          get(`/admin/trips/${tripId}`, admin.token).its('status').should('eq', 200);
          get('/admin/challenges', admin.token).then(res => expect(JSON.stringify(res.body)).to.contain(chaId));
          del(`/admin/trips/${tripId}`, admin.token).its('status').should('eq', 200);
          get('/trip-plan/get-trip', user.token).its('body.dataTrip').should('deep.eq', []);
        });
      });
    });
  });

  it('edits and deletes a challenge', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        saveTrip(user.token).then(({chaId}) => {
          patch(`/admin/challenges/${chaId}`, admin.token, {points: 99}).its('status').should('eq', 200);
          del(`/admin/challenges/${chaId}`, admin.token).its('status').should('eq', 200);
          post('/challenge/checkProgress', user.token, {chaId, lat: 1, lng: 1}).its('status').should('eq', 404);
        });
      });
    });
  });

  it('answers 404 for an unknown id', () => {
    signInAdmin().then(admin => {
      const id = '64b000000000000000000001';
      del(`/admin/trips/${id}`, admin.token).its('status').should('eq', 404);
      del(`/admin/challenges/${id}`, admin.token).its('status').should('eq', 404);
    });
  });

  it('the dashboard counts what the users did and the roles list their members', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        saveTrip(user.token);
        get('/admin/dashboard', admin.token).then(res => expect(JSON.stringify(res.body)).to.match(/trip/i));
        get('/admin/roles', admin.token).then(res => {
          expect(res.body.members).not.to.eq(undefined);
          expect(res.body.permissions).not.to.eq(undefined);
        });
      });
    });
  });
});

describe('admin: announcements, settings, videos', () => {
  it('manages announcements, which signed-in users then see', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        post('/admin/announcements', admin.token, {title: 'Maintenance', message: 'Tonight at 22:00', status: 'published'}).then(created => {
          expect(created.status).to.eq(200);
          get('/announcements', user.token).then(seen => expect(JSON.stringify(seen.body)).to.contain('Maintenance'));
          del(`/admin/announcements/${idOf(created.body)}`, admin.token).its('status').should('eq', 200);
          get('/announcements', user.token).then(seen => expect(JSON.stringify(seen.body)).not.to.contain('Maintenance'));
        });
      });
    });
  });

  it('saves the app settings, which are then public', () => {
    signInAdmin().then(admin => {
      put('/admin/settings', admin.token, {appName: 'ALOCA QA', supportEmail: 'qa@example.com', hotline: '1900 1234'}).its('status').should('eq', 200);
      get('/settings').then(res => expect(JSON.stringify(res.body)).to.contain('ALOCA QA'));
    });
  });

  it('manages videos shown on the public list, and hides a hidden one', () => {
    signInAdmin().then(admin => {
      post('/admin/videos', admin.token, {
        title: 'Hoi An at night', location: 'Quảng Nam', youtubeLink: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', status: 'published',
      }).then(created => {
        expect(created.status).to.eq(200);
        const id = idOf(created.body);
        get('/videos').then(res => expect(JSON.stringify(res.body)).to.contain('Hoi An at night'));
        patch(`/admin/videos/${id}`, admin.token, {status: 'hidden'}).its('status').should('eq', 200);
        get('/videos').then(res => expect(JSON.stringify(res.body)).not.to.contain('Hoi An at night'));
        del(`/admin/videos/${id}`, admin.token).its('status').should('eq', 200);
        del(`/admin/videos/${id}`, admin.token).its('status').should('eq', 404);
      });
      post('/admin/videos', admin.token, {title: 'x', location: 'y', youtubeLink: 'not a link'}).its('status').should('eq', 400);
    });
  });

  it('records activity in the log', () => {
    signInAdmin().then(admin => {
      post('/admin/users', admin.token, {fullname: 'Logged', username: 'logged.user', email: 'logged.user@example.com', password: 'longenough1'});
      get('/admin/logs', admin.token).then(logs => expect(JSON.stringify(logs.body)).to.contain('createUser'));
    });
  });
});

describe('admin: moderation history', () => {
  it('a decided report appears in the history with its admin and time; a user cannot read it', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        post('/reports', user.token, {type: 'video', reason: 'spam', content: 'history check!!!', authorName: 'Bot'}).its('status').should('eq', 201);
        get('/admin/moderation', admin.token).then(list => {
          const id = idOf((list.body as any[]).find(r => JSON.stringify(r).includes('history check!!!')));
          // still pending: not in the history yet
          get(`/admin/moderation/history/${id}`, admin.token).its('status').should('eq', 404);
          patch(`/admin/moderation/${id}`, admin.token, {status: 'rejected'}).its('status').should('eq', 200);

          get('/admin/moderation/history?status=rejected', admin.token).then(history => {
            const item = (history.body as any[]).find(r => JSON.stringify(r).includes('history check!!!'));
            expect(item, 'the decided report').to.exist;
            expect(item.status).to.eq('rejected');
            expect(item.decidedBy.name, 'who decided').to.be.a('string').and.not.be.empty;
            expect(item.decidedAt, 'when').to.be.a('string');
            expect(JSON.stringify(item)).not.to.contain('reporterId');
          });
          get('/admin/moderation/history?status=approved', admin.token).then(history => {
            expect(JSON.stringify(history.body)).not.to.contain('history check!!!');
          });
          get(`/admin/moderation/history/${id}`, admin.token).then(detail => {
            expect(detail.status).to.eq(200);
            expect((detail.body as any).activity.some((log: any) => log.action === 'moderate')).to.eq(true);
          });
          get('/admin/moderation/history', user.token).its('status').should('eq', 403);
          get(`/admin/moderation/history/${id}`, user.token).its('status').should('eq', 403);
          get('/admin/moderation/history?status=pending', admin.token).its('status').should('eq', 400);
          get('/admin/moderation/history?from=nope', admin.token).its('status').should('eq', 400);
        });
      });
    });
  });
});

describe('admin: moderation of reported content', () => {
  it('a user\'s report waits for an admin, who can approve or reject it', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        post('/reports', user.token, {type: 'video', reason: 'spam', content: 'buy now!!!', authorName: 'Bot'}).its('status').should('eq', 201);
        get('/admin/moderation', admin.token).then(list => {
          const item = (list.body as any[]).find(r => JSON.stringify(r).includes('buy now!!!'));
          expect(item, 'the report').to.exist;
          const id = idOf(item);
          patch(`/admin/moderation/${id}`, admin.token, {status: 'maybe'}).its('status').should('eq', 400);
          patch(`/admin/moderation/${id}`, admin.token, {status: 'rejected'}).its('status').should('eq', 200);
          patch(`/admin/moderation/${id}`, user.token, {status: 'approved'}).its('status').should('eq', 403);
          patch('/admin/moderation/not-an-id', admin.token, {status: 'approved'}).its('status').should('eq', 404);
        });
      });
    });
  });

  it('validates what a user reports', () => {
    signIn().then(({token}) => {
      const send = (body: object) => post('/reports', token, body);
      send({type: 'nonsense', reason: 'spam', content: 'x'}).its('status').should('eq', 400);
      send({type: 'video', reason: 'nonsense', content: 'x'}).its('status').should('eq', 400);
      send({type: 'video', reason: 'spam', content: ''}).its('status').should('eq', 400);
      send({type: 'video', reason: 'spam', content: 'x'.repeat(501)}).its('status').should('eq', 400);
    });
  });
});

describe('admin: showcase (home page pictures)', () => {
  it('creates, edits and deletes a banner, which the public home page then shows', () => {
    signInAdmin().then(admin => {
      post('/admin/showcase', admin.token, {
        kind: 'banner', imageUrl: 'https://example.com/banner.jpg', title: 'Summer sale', status: 'published', sortOrder: 1,
      }).then(created => {
        expect(created.status).to.eq(200);
        const id = idOf(created.body);
        get('/home').then(home => expect(JSON.stringify(home.body)).to.contain('banner.jpg'));
        patch(`/admin/showcase/${id}`, admin.token, {title: 'Winter sale'}).its('status').should('eq', 200);
        get('/admin/showcase', admin.token).then(list => expect(JSON.stringify(list.body)).to.contain('Winter sale'));
        del(`/admin/showcase/${id}`, admin.token).its('status').should('eq', 200);
        get('/home').then(home => expect(JSON.stringify(home.body)).not.to.contain('banner.jpg'));
      });
    });
  });

  it('refuses an invalid picture and answers 404 for an unknown one', () => {
    signInAdmin().then(admin => {
      post('/admin/showcase', admin.token, {kind: 'poster', imageUrl: ''}).its('status').should('eq', 400);
      patch('/admin/showcase/64b000000000000000000001', admin.token, {title: 'x'}).its('status').should('eq', 404);
    });
  });
});
