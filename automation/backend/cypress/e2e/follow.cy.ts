import {del, get, post, makeUser, saveTrip, signIn, signInAdmin, update} from '../support/api';

const profile = (id: string, token?: string) => get(`/user/${id}/profile`, token);
const follow = (id: string, token?: string) => post(`/user/${id}/follow`, token);
const unfollow = (id: string, token?: string) => del(`/user/${id}/follow`, token);
const MISSING = '64b0000000000000000000ff';

describe('Follow user', () => {
  it('requires sign-in', () => {
    signIn().then(({user}) => {
      profile(user.id).its('status').should('eq', 401);
      follow(user.id).its('status').should('eq', 401);
      unfollow(user.id).its('status').should('eq', 401);
    });
  });

  it('follows an account, shows Following and updates the followers count', () => {
    signIn().then(({token}) => {
      signIn().then(({user: target}) => {
        profile(target.id, token).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.user).to.include({following: false, followersCount: 0, isSelf: false});
          // nothing private is exposed
          expect(res.body.user).not.to.have.property('email');
        });

        follow(target.id, token).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body).to.include({following: true, followersCount: 1});
        });
        profile(target.id, token).its('body.user').should('include', {following: true, followersCount: 1});
      });
    });
  });

  it('counts each follower once and keeps the relation per account', () => {
    signIn().then(({user: target}) => {
      signIn().then(({token: first}) => {
        signIn().then(({token: second}) => {
          follow(target.id, first);
          follow(target.id, second);
          profile(target.id, first).its('body.user.followersCount').should('eq', 2);
          // each follower sees only their own state
          unfollow(target.id, second);
          profile(target.id, first).its('body.user').should('include', {following: true, followersCount: 1});
          profile(target.id, second).its('body.user').should('include', {following: false, followersCount: 1});
        });
      });
    });
  });

  it('does not create a duplicate relation', () => {
    signIn().then(({token}) => {
      signIn().then(({user: target}) => {
        follow(target.id, token).its('status').should('eq', 200);
        follow(target.id, token).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.followersCount).to.eq(1);
        });
        profile(target.id, token).its('body.user.followersCount').should('eq', 1);
      });
    });
  });

  it('unfollows and updates the count (and unfollowing again is harmless)', () => {
    signIn().then(({token}) => {
      signIn().then(({user: target}) => {
        follow(target.id, token);
        unfollow(target.id, token).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body).to.include({following: false, followersCount: 0});
        });
        unfollow(target.id, token).its('status').should('eq', 200);
        profile(target.id, token).its('body.user').should('include', {following: false, followersCount: 0});
      });
    });
  });

  it('unfollow keeps the other relations and updates both counts', () => {
    signIn().then(({token, user}) => {
      signIn().then(({user: target}) => {
        signIn().then(({user: third}) => {
          follow(target.id, token);
          follow(third.id, token);
          unfollow(target.id, token).its('body').should('include', {following: false, followersCount: 0});
          profile(third.id, token).its('body.user').should('include', {following: true, followersCount: 1});
          profile('me', token).its('body.user').should('include', {id: user.id, followingCount: 1});
        });
      });
    });
  });

  it('never removes the relation of another account', () => {
    signIn().then(({token: fan, user: fanUser}) => {
      signIn().then(({token: caller}) => {
        follow(fanUser.id, fan);
        signIn().then(({user: target}) => {
          follow(target.id, fan);
          // the caller never followed target: the call is harmless and fan keeps the relation
          unfollow(target.id, caller).its('status').should('eq', 200);
          profile(target.id, fan).its('body.user').should('include', {following: true});
        });
      });
    });
  });

  it('unfollow answers 404 for a missing account or malformed id, and works for a suspended account', () => {
    signIn().then(({token}) => {
      [MISSING, 'not-an-id'].forEach(id => unfollow(id, token).its('status').should('eq', 404));
      signIn().then(({user: blocked}) => {
        follow(blocked.id, token);
        update(blocked.id, {isActive: 'suspended'});
        unfollow(blocked.id, token).its('status').should('eq', 200);
        update(blocked.id, {isActive: 'active'});
        profile(blocked.id, token).its('body.user').should('include', {following: false, followersCount: 0});
      });
    });
  });

  it('returns your own profile with your followers at /user/me/profile', () => {
    signIn().then(({token, user}) => {
      signIn().then(({token: fan}) => {
        follow(user.id, fan);
        profile('me', token).its('body.user').should('include', {id: user.id, isSelf: true, followersCount: 1});
      });
    });
  });

  it('refuses to follow yourself', () => {
    signIn().then(({token, user}) => {
      follow(user.id, token).its('status').should('eq', 400);
      profile(user.id, token).its('body.user').should('include', {isSelf: true, followersCount: 0});
    });
  });

  it('answers 404 for accounts that do not exist or are deleted, and for a malformed id', () => {
    signIn().then(({token}) => {
      signIn().then(({user: gone}) => {
        update(gone.id, {isActive: 'delete'});
        [MISSING, gone.id, 'not-an-id'].forEach(id => {
          follow(id, token).its('status').should('eq', 404);
          profile(id, token).its('status').should('eq', 404);
        });
      });
    });
  });

  it('answers 403 for a suspended account and nothing is stored', () => {
    signIn().then(({token}) => {
      signIn().then(({user: blocked}) => {
        update(blocked.id, {isActive: 'suspended'});
        follow(blocked.id, token).its('status').should('eq', 403);
        profile(blocked.id, token).its('status').should('eq', 403);
        // once restored the account has no follower
        update(blocked.id, {isActive: 'active'});
        profile(blocked.id, token).its('body.user.followersCount').should('eq', 0);
      });
    });
  });

  it('always follows as the signed-in user, whatever the client sends', () => {
    signIn().then(({token: caller, user: callerUser}) => {
      signIn().then(({user: target}) => {
        signIn().then(({user: other}) => {
          post(`/user/${target.id}/follow`, caller, {followerId: other.id, userId: other.id}).its('status').should('eq', 200);
          profile(target.id, caller).its('body.user.following').should('eq', true);
          expect(callerUser.id).not.to.eq(other.id);
        });
      });
    });
  });
});

describe('Search people', () => {
  const search = (query: string, token?: string) => get(`/user/search${query}`, token);
  const unique = () => 'Zq' + Math.random().toString(36).slice(2, 8);

  it('requires sign-in', () => {
    search('?q=lan').its('status').should('eq', 401);
  });

  it('needs a keyword of at least 2 characters', () => {
    signIn().then(({token}) => {
      search('', token).its('status').should('eq', 400);
      search('?q=a', token).its('status').should('eq', 400);
      search('?q=%20%20', token).its('status').should('eq', 400);
      search('?q=' + 'x'.repeat(101), token).its('status').should('eq', 400);
    });
  });

  it('finds people by name, without accents, with their follow state, and never leaks private data', () => {
    const tag = unique();
    signIn().then(({token}) => {
      signIn({fullname: tag + ' Nguyễn Lan', experience: 50}).then(({user: lan}) => {
        signIn({fullname: tag + ' Trần Bình', experience: 10}).then(({user: binh}) => {
          follow(lan.id, token);

          search('?q=' + tag, token).then(res => {
            expect(res.status).to.eq(200);
            expect(res.body).to.include({page: 1, limit: 10, total: 2});
            // most experienced first
            expect(res.body.items.map((i: {id: string}) => i.id)).to.deep.eq([lan.id, binh.id]);
            expect(res.body.items[0]).to.deep.include({fullname: tag + ' Nguyễn Lan', followersCount: 1, following: true});
            expect(res.body.items[1]).to.include({following: false, followersCount: 0});
            for (const item of res.body.items) {
              expect(item).not.to.have.any.keys('email', 'username', 'password', 'phone', 'address');
            }
          });
          // case and accent insensitive
          search('?q=' + encodeURIComponent(tag.toLowerCase() + ' nguyen'), token).its('body.items').should('have.length', 1);
        });
      });
    });
  });

  it('leaves out the caller, admins and accounts that are not active', () => {
    const tag = unique();
    signIn({fullname: tag + ' Me'}).then(({token, user: me}) => {
      signInAdmin({fullname: tag + ' Admin'});
      makeUser({fullname: tag + ' Suspended', isActive: 'suspended'});
      makeUser({fullname: tag + ' Deleted', isActive: 'delete'});
      signIn({fullname: tag + ' Visible'}).then(({user: visible}) => {
        search('?q=' + tag, token).then(res => {
          const ids = res.body.items.map((i: {id: string}) => i.id);
          expect(ids).to.deep.eq([visible.id]);
          expect(ids).not.to.include(me.id);
        });
      });
    });
  });

  it('treats the keyword as plain text, not as a pattern', () => {
    const tag = unique();
    signIn().then(({token}) => {
      signIn({fullname: tag + ' Lan'});
      search('?q=' + encodeURIComponent('.*'), token).its('body.total').should('eq', 0);
      search('?q=' + encodeURIComponent(tag + '.*'), token).its('body.total').should('eq', 0);
    });
  });

  it('pages the result and caps the page size', () => {
    const tag = unique();
    signIn().then(({token}) => {
      for (let i = 0; i < 3; i++) {
        signIn({fullname: tag + ' Person ' + i});
      }
      search('?q=' + tag + '&limit=2&page=2', token).then(res => {
        expect(res.body).to.include({page: 2, limit: 2, total: 3});
        expect(res.body.items).to.have.length(1);
      });
      search('?q=' + tag + '&limit=500', token).its('body.limit').should('eq', 30);
    });
  });
});

describe('Followers, following and posts of an account', () => {
  const list = (id: string, kind: 'followers' | 'following', query = '', token?: string) => get(`/user/${id}/${kind}${query}`, token);

  it('require sign-in', () => {
    signIn().then(({user}) => {
      list(user.id, 'followers').its('status').should('eq', 401);
      list(user.id, 'following').its('status').should('eq', 401);
      get(`/user/${user.id}/posts`).its('status').should('eq', 401);
    });
  });

  it('lists who follows an account and whom it follows, newest first, with my own follow state', () => {
    signIn({fullname: 'Zf Target'}).then(({user: target, token: targetToken}) => {
      signIn({fullname: 'Zf First'}).then(({user: first, token: firstToken}) => {
        signIn({fullname: 'Zf Second'}).then(({user: second, token: secondToken}) => {
          signIn({fullname: 'Zf Viewer'}).then(({user: viewer, token}) => {
            follow(target.id, firstToken);
            follow(target.id, secondToken);
            follow(first.id, targetToken);
            follow(first.id, token);

            list(target.id, 'followers', '', token).then(res => {
              expect(res.status).to.eq(200);
              expect(res.body).to.include({page: 1, limit: 10, total: 2});
              // newest follower first
              expect(res.body.items.map((i: {id: string}) => i.id)).to.deep.eq([second.id, first.id]);
              expect(res.body.items[1]).to.deep.include({fullname: 'Zf First', following: true, followersCount: 2});
              expect(res.body.items[0]).to.include({following: false});
              for (const item of res.body.items) {
                expect(item).not.to.have.any.keys('email', 'username', 'password', 'phone', 'address');
              }
            });
            list(target.id, 'following', '', token).its('body.items').should('have.length', 1);
            list(target.id, 'following', '', token).its('body.items.0.id').should('eq', first.id);
            // "me" is the caller
            list('me', 'following', '', token).its('body.items.0.id').should('eq', first.id);
            expect(viewer.id).to.be.a('string');
          });
        });
      });
    });
  });

  it('pages the list and caps the page size', () => {
    signIn().then(({user: target}) => {
      for (let i = 0; i < 3; i++) {
        signIn().then(({token}) => follow(target.id, token));
      }
      signIn().then(({token}) => {
        list(target.id, 'followers', '?limit=2&page=2', token).then(res => {
          expect(res.body).to.include({page: 2, limit: 2, total: 3});
          expect(res.body.items).to.have.length(1);
        });
        list(target.id, 'followers', '?limit=500', token).its('body.limit').should('eq', 30);
      });
    });
  });

  it('leaves out followers that are not active any more', () => {
    signIn().then(({user: target}) => {
      signIn().then(({user: gone, token: goneToken}) => {
        signIn().then(({user: stays, token: staysToken}) => {
          follow(target.id, goneToken);
          follow(target.id, staysToken);
          update(gone.id, {isActive: 'delete'});

          signIn().then(({token}) => {
            list(target.id, 'followers', '', token).its('body.items').then(items => {
              expect(items.map((i: {id: string}) => i.id)).to.deep.eq([stays.id]);
            });
          });
        });
      });
    });
  });

  it('answers 404 for a missing account and 403 for a suspended one', () => {
    signIn().then(({token}) => {
      list(MISSING, 'followers', '', token).its('status').should('eq', 404);
      list('not-an-id', 'following', '', token).its('status').should('eq', 404);
      get(`/user/${MISSING}/posts`, token).its('status').should('eq', 404);
      makeUser({isActive: 'suspended'}).then(user => {
        list(user.id, 'followers', '', token).its('status').should('eq', 403);
        get(`/user/${user.id}/posts`, token).its('status').should('eq', 403);
      });
    });
  });

  it('lists only the public posts of that account, newest first', () => {
    signIn().then(({token: authorToken, user: author}) => {
      saveTrip(authorToken, 'Zp Private').then(() => undefined);
      saveTrip(authorToken, 'Zp Older').then(({tripId: older}) => {
        saveTrip(authorToken, 'Zp Newer').then(({tripId: newer}) => {
          post(`/trip-plan/${older}/post`, authorToken, {content: 'old'});
          post(`/trip-plan/${newer}/post`, authorToken, {content: 'new'});

          signIn().then(({token}) => {
            get(`/user/${author.id}/posts`, token).then(res => {
              expect(res.status).to.eq(200);
              expect(res.body.total).to.eq(2);
              expect(res.body.items.map((i: {nameTrip: string}) => i.nameTrip)).to.deep.eq(['Zp Newer', 'Zp Older']);
              // the author's own name is on every card
              expect(res.body.items[0].author).to.include({id: author.id});
            });
            // "me" is the caller: someone without posts gets an empty list
            get('/user/me/posts', token).its('body.total').should('eq', 0);
          });
        });
      });
    });
  });
});
