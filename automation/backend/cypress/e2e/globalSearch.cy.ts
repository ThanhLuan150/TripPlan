import {del, get, makeUser, post, put, saveTrip, signIn} from '../support/api';

// UX-006 Global search: GET /search (?q&type&page&limit), /search/suggest, /search/popular.
const find = (token: string | undefined, q: unknown, type = 'all', extra: Record<string, unknown> = {}) =>
  get('/search', token, {q, type, ...extra});
const ids = (res: {body: any}, group: string) => res.body.groups[group].items.map((item: any) => item.id);

const publish = (token: string, name: string, audience?: string) =>
  saveTrip(token, name).then(({tripId}) =>
    post(`/trip-plan/${tripId}/post`, token, {content: `intro of ${name}`, ...(audience ? {audience} : {})}).then(res => {
      expect(res.status).to.eq(200);
      return tripId;
    }),
  );

describe('Global search: access and validation', () => {
  it('requires sign-in for search, suggestions and popular keywords', () => {
    for (const url of ['/search?q=hue', '/search/suggest?q=hue', '/search/popular']) {
      get(url).its('status').should('eq', 401);
      get(url, 'not-a-token').its('status').should('eq', 401);
    }
  });

  it('refuses a missing, short or too long keyword and an unknown type', () => {
    signIn().then(({token}) => {
      find(token, undefined).its('status').should('eq', 400);
      find(token, '').its('status').should('eq', 400);
      find(token, 'a').its('status').should('eq', 400);
      find(token, 'x'.repeat(101)).its('status').should('eq', 400);
      find(token, 'hue', 'admins').its('status').should('eq', 400);
      get('/search?q=hue&q=hanoi', token).its('status').should('eq', 400); // two q values are not a keyword
    });
  });

  it('never caches a search (the answer depends on who asks)', () => {
    signIn().then(({token}) => {
      find(token, 'hue').then(res => expect(res.headers['cache-control']).to.eq('no-store'));
    });
  });
});

describe('Global search: trips', () => {
  it('finds the caller\'s own trips by name and destination, accents optional', () => {
    signIn().then(({token}) => {
      const tag = `Trips${Date.now()}`;
      saveTrip(token, `${tag} holiday`).then(({tripId}) => {
        find(token, tag.toLowerCase(), 'trips').then(res => {
          expect(res.status).to.eq(200);
          expect(ids(res, 'trips')).to.deep.eq([tripId]);
          expect(res.body.groups.trips.items[0]).to.include({role: 'owner', location: 'Đà Nẵng'});
          expect(res.body.counts.trips).to.eq(1);
        });
        // the trip destination is Đà Nẵng
        find(token, 'da nang', 'trips').then(res => expect(ids(res, 'trips')).to.include(tripId));
      });
    });
  });

  it('never shows the private trip of somebody else, even by its exact name', () => {
    signIn().then(({token: owner}) => {
      signIn().then(({token: other}) => {
        const tag = `Secret${Date.now()}`;
        saveTrip(owner, `${tag} private plan`).then(({tripId}) => {
          find(owner, tag, 'trips').then(res => expect(ids(res, 'trips')).to.deep.eq([tripId]));
          find(other, tag, 'trips').then(res => {
            expect(res.status).to.eq(200);
            expect(res.body.groups.trips).to.deep.include({items: [], total: 0});
          });
          find(other, tag, 'all').then(res => {
            expect(res.body.counts.trips).to.eq(0);
            expect(JSON.stringify(res.body)).not.to.contain(tripId);
          });
        });
      });
    });
  });

  it('does not find a deleted trip', () => {
    signIn().then(({token}) => {
      const tag = `Gone${Date.now()}`;
      saveTrip(token, `${tag} trip`).then(({tripId}) => {
        del(`/trip-plan/${tripId}`, token);
        find(token, tag, 'trips').then(res => expect(res.body.groups.trips.total).to.eq(0));
      });
    });
  });

  it('pages the results', () => {
    signIn().then(({token}) => {
      const tag = `Paged${Date.now()}`;
      saveTrip(token, `${tag} one`);
      saveTrip(token, `${tag} two`);
      saveTrip(token, `${tag} three`);
      find(token, tag, 'trips', {limit: 2}).then(res => {
        expect(res.body).to.include({page: 1, limit: 2});
        expect(res.body.groups.trips.total).to.eq(3);
        expect(res.body.groups.trips.items).to.have.length(2);
      });
      find(token, tag, 'trips', {limit: 2, page: 2}).then(res => expect(res.body.groups.trips.items).to.have.length(1));
      find(token, tag, 'trips', {limit: 2, page: 9}).then(res => expect(res.body.groups.trips.items).to.have.length(0));
    });
  });
});

describe('Global search: posts', () => {
  it('finds a public post by its content, name and destination, and by the author name', () => {
    signIn({fullname: `Poster${Date.now()}`}).then(({token, user}) => {
      signIn().then(({token: reader}) => {
        const tag = `Post${Date.now()}`;
        publish(token, `${tag} beach`).then(postId => {
          find(reader, tag, 'posts').then(res => {
            expect(ids(res, 'posts')).to.deep.eq([postId]);
            expect(res.body.groups.posts.items[0]).to.include({audience: 'public'});
            expect(res.body.groups.posts.items[0].author.id).to.eq(user.id);
          });
          find(reader, `intro of ${tag}`, 'posts').then(res => expect(ids(res, 'posts')).to.deep.eq([postId]));
          find(reader, 'da nang', 'posts').then(res => expect(ids(res, 'posts')).to.include(postId));
        });
      });
    });
  });

  it('finds posts by the name of their author', () => {
    const name = `Authorname${Date.now()}`;
    signIn({fullname: name}).then(({token}) => {
      signIn().then(({token: reader}) => {
        publish(token, `Plain title ${Date.now()}`).then(postId => {
          find(reader, name, 'posts').then(res => expect(ids(res, 'posts')).to.deep.eq([postId]));
        });
      });
    });
  });

  it('respects the audience: "followers" and "only me" posts stay hidden from strangers', () => {
    signIn().then(({token: author, user}) => {
      signIn().then(({token: stranger}) => {
        signIn().then(({token: follower}) => {
          const tag = `Audience${Date.now()}`;
          post(`/user/${user.id}/follow`, follower);
          publish(author, `${tag} public`).then(publicId => {
            publish(author, `${tag} followers`, 'followers').then(followersId => {
              publish(author, `${tag} only me`, 'only_me').then(onlyMeId => {
                find(stranger, tag, 'posts').then(res => expect(ids(res, 'posts')).to.deep.eq([publicId]));
                find(follower, tag, 'posts').then(res => expect(ids(res, 'posts')).to.have.members([publicId, followersId]));
                find(author, tag, 'posts').then(res => expect(ids(res, 'posts')).to.have.members([publicId, followersId, onlyMeId]));
                // the hidden posts do not even raise the count
                find(stranger, tag, 'all').then(res => expect(res.body.counts.posts).to.eq(1));
              });
            });
          });
        });
      });
    });
  });

  it('a post that went private again is no longer found', () => {
    signIn().then(({token}) => {
      const tag = `Back${Date.now()}`;
      publish(token, `${tag} post`).then(id => {
        find(token, tag, 'posts').then(res => expect(res.body.groups.posts.total).to.eq(1));
        put(`/trip-plan/${id}/visibility`, token, {visibility: 'private'});
        find(token, tag, 'posts').then(res => expect(res.body.groups.posts.total).to.eq(0));
      });
    });
  });
});

describe('Global search: users', () => {
  it('finds accounts by display name or username with a public card only', () => {
    const name = `Findable${Date.now()}`;
    signIn({fullname: name}).then(({user}) => {
      signIn().then(({token}) => {
        find(token, name, 'users').then(res => {
          expect(ids(res, 'users')).to.deep.eq([user.id]);
          const card = res.body.groups.users.items[0];
          expect(card).to.include({fullname: name, username: user.username, following: false});
          expect(card).not.to.have.any.keys('email', 'phone', 'address', 'password', 'refreshToken');
        });
        find(token, user.username, 'users').then(res => expect(ids(res, 'users')).to.include(user.id));
      });
    });
  });

  it('never lists the caller, an admin or a suspended account', () => {
    const tag = `Hidden${Date.now()}`;
    signIn({fullname: `${tag} me`}).then(({token, user}) => {
      makeUser({fullname: `${tag} admin`, role: 'admin'});
      makeUser({fullname: `${tag} suspended`, isActive: 'suspended'});
      signIn({fullname: `${tag} visible`}).then(({user: visible}) => {
        find(token, tag, 'users').then(res => {
          expect(ids(res, 'users')).to.deep.eq([visible.id]);
          expect(ids(res, 'users')).not.to.include(user.id);
        });
      });
    });
  });
});

describe('Global search: places', () => {
  it('finds a destination of the app by city (accents optional) with its country', () => {
    signIn().then(({token}) => {
      find(token, 'da nang', 'places').then(res => expect(res.body.groups.places.items[0]).to.include({name: 'Đà Nẵng'}));
      find(token, 'đà nẵng', 'places').then(res => {
        expect(res.body.groups.places.items[0]).to.include({source: 'destination', name: 'Đà Nẵng', country: 'Việt Nam', kind: 'destination'});
      });
    });
  });

  it('finds a place planned in the caller\'s own trip, with its trip, kind and country', () => {
    signIn().then(({token}) => {
      saveTrip(token, `Places${Date.now()}`).then(({tripId}) => {
        find(token, 'cầu rồng', 'places').then(res => {
          const place = res.body.groups.places.items.find((item: any) => item.tripId === tripId);
          expect(place, 'place of the trip').to.include({source: 'trip', name: 'Cầu Rồng', country: 'Việt Nam', tripAccess: 'own'});
        });
        // accents are optional
        find(token, 'cau rong', 'places').then(res => expect(res.body.groups.places.items.some((item: any) => item.tripId === tripId)).to.eq(true));
      });
    });
  });

  it('does not reveal the places of somebody else\'s private trip', () => {
    signIn().then(({token: owner}) => {
      signIn().then(({token: other}) => {
        saveTrip(owner, `Private places ${Date.now()}`).then(({tripId}) => {
          find(owner, 'cầu rồng', 'places').then(res => expect(res.body.groups.places.items.some((item: any) => item.tripId === tripId)).to.eq(true));
          find(other, 'cầu rồng', 'places').then(res => expect(res.body.groups.places.items.some((item: any) => item.tripId === tripId)).to.eq(false));
        });
      });
    });
  });

  it('shows the place of a public post to everybody, opened as a public trip', () => {
    signIn().then(({token: owner}) => {
      signIn().then(({token: reader}) => {
        publish(owner, `Public places ${Date.now()}`).then(tripId => {
          find(reader, 'cầu rồng', 'places').then(res => {
            const place = res.body.groups.places.items.find((item: any) => item.tripId === tripId);
            expect(place, 'place of the public post').to.include({tripAccess: 'public'});
          });
        });
      });
    });
  });
});

describe('Global search: all types, empty result, suggestions and popular', () => {
  it('returns every group with its total, and an empty answer (200) when nothing matches', () => {
    signIn().then(({token}) => {
      find(token, `nothing-${Date.now()}-matches`).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.groups).to.have.all.keys('trips', 'posts', 'users', 'places');
        for (const group of ['trips', 'posts', 'users', 'places']) {
          expect(res.body.groups[group]).to.deep.eq({items: [], total: 0});
        }
        expect(res.body.counts).to.deep.eq({trips: 0, posts: 0, users: 0, places: 0});
      });
    });
  });

  it('treats special characters as plain text (no regular expression injection)', () => {
    signIn().then(({token}) => {
      for (const q of ['.*', '(', '[a-', '\\', '$^']) {
        find(token, q.length < 2 ? `${q}${q}` : q).its('status').should('eq', 200);
      }
      find(token, '.*').then(res => expect(res.body.counts).to.deep.eq({trips: 0, posts: 0, users: 0, places: 0}));
    });
  });

  it('suggests a few mixed rows (nothing under 2 characters)', () => {
    const name = `Suggest${Date.now()}`;
    signIn({fullname: name}).then(() => {
      signIn().then(({token}) => {
        get('/search/suggest', token, {q: name}).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.items.some((item: any) => item.type === 'users' && item.label === name)).to.eq(true);
          expect(res.body.items.length).to.be.at.most(8);
        });
        get('/search/suggest', token, {q: 'a'}).then(res => expect(res.body.items).to.deep.eq([]));
      });
    });
  });

  it('lists popular keywords: curated destinations, and no account information', () => {
    signIn().then(({token}) => {
      get('/search/popular', token).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.items.length).to.be.greaterThan(0).and.at.most(8);
        expect(res.body.items[0]).to.have.all.keys('keyword');
        expect(JSON.stringify(res.body)).not.to.match(/userId|users/);
      });
    });
  });

  it('keeps one account\'s history private and only shares keywords several accounts searched', () => {
    signIn().then(({token: first}) => {
      signIn().then(({token: second}) => {
        const word = `Lonely${Date.now()}`;
        post('/search-history', first, {keyword: word});
        get('/search/popular', second).then(res => expect(res.body.items.map((item: any) => item.keyword)).not.to.include(word));
        get('/search-history', second).then(res => expect(res.body.items.map((item: any) => item.keyword)).not.to.include(word));
        // a keyword searched by two accounts is popular
        const shared = `Shared${Date.now()}`;
        post('/search-history', first, {keyword: shared});
        post('/search-history', second, {keyword: shared});
        get('/search/popular', first).then(res => expect(res.body.items.map((item: any) => item.keyword)).to.include(shared));
      });
    });
  });
});

describe('Global search: trip description and destination', () => {
  it('finds a trip by the description its owner wrote, and stops finding it once removed', () => {
    signIn().then(({token}) => {
      const word = `description${Date.now()}`;
      saveTrip(token, `Plain name ${Date.now()}`).then(({tripId}) => {
        put(`/trip-plan/${tripId}/description`, token, {description: `  slow days of ${word}  `}).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.description).to.eq(`slow days of ${word}`);
        });
        find(token, word, 'trips').then(res => {
          expect(ids(res, 'trips')).to.deep.eq([tripId]);
          expect(res.body.groups.trips.items[0].description).to.contain(word);
        });
        get(`/trip-plan/get-trip/${tripId}`, token).its('body.tripDatas.description').should('contain', word);
        put(`/trip-plan/${tripId}/description`, token, {description: ''}).its('status').should('eq', 200);
        find(token, word, 'trips').then(res => expect(res.body.groups.trips.total).to.eq(0));
      });
    });
  });

  it('refuses a description that is not text or too long, and only the owner may change it', () => {
    signIn().then(({token}) => {
      signIn().then(({token: other}) => {
        saveTrip(token).then(({tripId}) => {
          put(`/trip-plan/${tripId}/description`, token, {description: 5}).its('status').should('eq', 400);
          put(`/trip-plan/${tripId}/description`, token, {description: 'x'.repeat(501)}).its('status').should('eq', 400);
          put(`/trip-plan/${tripId}/description`, other, {description: 'mine now'}).its('status').should('be.oneOf', [403, 404]);
          put(`/trip-plan/${tripId}/description`, undefined, {description: 'x'}).its('status').should('eq', 401);
        });
      });
    });
  });

  it('a description of somebody else\'s private trip is not searchable', () => {
    signIn().then(({token}) => {
      signIn().then(({token: other}) => {
        const word = `privatedesc${Date.now()}`;
        saveTrip(token).then(({tripId}) => {
          put(`/trip-plan/${tripId}/description`, token, {description: word});
          find(token, word, 'trips').then(res => expect(res.body.groups.trips.total).to.eq(1));
          find(other, word, 'trips').then(res => expect(res.body.groups.trips.total).to.eq(0));
        });
      });
    });
  });

  it('finds the places of a trip by its city / province and by the country', () => {
    signIn().then(({token}) => {
      signIn().then(({token: other}) => {
        saveTrip(token, `Destination ${Date.now()}`).then(({tripId}) => {
          // the trip is in Đà Nẵng and has one place, "Cầu Rồng"
          for (const q of ['đà nẵng', 'da nang', 'việt nam', 'viet nam']) {
            find(token, q, 'places', {limit: 30}).then(res => {
              expect(res.body.groups.places.total, q).to.be.greaterThan(0);
            });
          }
          find(token, 'da nang', 'places', {limit: 30}).then(res =>
            expect(res.body.groups.places.items.some((item: any) => item.tripId === tripId), 'own place by province').to.eq(true),
          );
          // somebody else (the trip is private) still gets the public destinations, never the trip place
          find(other, 'da nang', 'places', {limit: 30}).then(res => {
            expect(res.body.groups.places.items.some((item: any) => item.tripId === tripId)).to.eq(false);
            expect(res.body.groups.places.items.some((item: any) => item.source === 'destination')).to.eq(true);
          });
        });
      });
    });
  });
});
