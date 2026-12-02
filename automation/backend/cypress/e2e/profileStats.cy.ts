import {del, get, post, put, saveTrip, signIn} from '../support/api';

const profile = (id: string, token?: string) => get(`/user/${id}/profile`, token);
const favorite = (tripId: string, token: string) => post(`/trip-plan/${tripId}/favorite`, token);

describe('Profile statistics', () => {
  it('requires sign-in', () => {
    signIn().then(({user}) => {
      profile(user.id).its('status').should('eq', 401);
    });
  });

  it('a new account has zeros and does not fail', () => {
    signIn().then(({token}) => {
      profile('me', token).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.user.stats).to.deep.equal({trips: 0, posts: 0, favorites: 0, followers: 0, following: 0});
      });
    });
  });

  it('counts the real data and follows every change', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        saveTrip(token);
        profile('me', token).its('body.user.stats').should('include', {trips: 2, posts: 0});

        put(`/trip-plan/${tripId}/visibility`, token, {visibility: 'public'}).its('status').should('eq', 200);
        profile('me', token).its('body.user.stats').should('include', {trips: 2, posts: 1});

        favorite(tripId, token);
        profile('me', token).its('body.user.stats').should('include', {favorites: 1});

        del(`/trip-plan/${tripId}`, token).its('status').should('eq', 200);
        profile('me', token).its('body.user.stats').should('include', {trips: 1, posts: 0, favorites: 0});
      });
    });
  });

  it("shows another account only its public posts and followers, never private trips or favorites", () => {
    signIn().then(({token: viewer}) => {
      signIn().then(({user: owner, token: ownerToken}) => {
        saveTrip(ownerToken).then(({tripId}) => {
          saveTrip(ownerToken);
          put(`/trip-plan/${tripId}/visibility`, ownerToken, {visibility: 'public'});
          favorite(tripId, ownerToken);
          post(`/user/${owner.id}/follow`, viewer);

          profile(owner.id, viewer).then(res => {
            expect(res.body.user.stats).to.deep.equal({posts: 1, followers: 1, following: 0});
            expect(res.body.user).not.to.have.property('email');
          });
        });
      });
    });
  });
});
