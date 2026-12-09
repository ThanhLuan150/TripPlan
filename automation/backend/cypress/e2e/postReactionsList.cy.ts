import {get, post, put, saveTrip, signIn} from '../support/api';

const MISSING = '64b0000000000000000000ff';

// a public trip is the post of the community
const publicPost = (token: string, name: string) =>
  saveTrip(token, name).then(({tripId}) =>
    put(`/trip-plan/${tripId}/visibility`, token, {visibility: 'public'}).then(res => {
      expect(res.status).to.eq(200);
      return tripId;
    }),
  );

describe('Who reacted to a post and who sees it', () => {
  it('lists the people who reacted, newest first, filtered by type and paged', () => {
    signIn().then(({token}) => {
      signIn().then(reader => {
        publicPost(token, 'Reactions list').then(id => {
          post(`/public-trip/${id}/like`, reader.token, {type: 'love'}).its('status').should('eq', 200);

          get(`/public-trip/${id}/reactions`).then(res => {
            expect(res.status).to.eq(200);
            expect(res.body).to.include({page: 1, total: 1, type: null});
            expect(res.body.items).to.have.length(1);
            expect(res.body.items[0]).to.have.property('author');
          });
          get(`/public-trip/${id}/reactions`, undefined, {type: 'love', limit: 1, page: 1}).its('body.total').should('eq', 1);
          get(`/public-trip/${id}/reactions`, undefined, {type: 'not-a-reaction'}).its('status').should('eq', 400);
          get(`/public-trip/${MISSING}/reactions`).its('status').should('eq', 404);
        });
      });
    });
  });

  it('the owner changes the audience of a post, and a trip that is not a post cannot', () => {
    signIn().then(({token}) => {
      publicPost(token, 'Audience').then(id => {
        put(`/trip-plan/${id}/post/audience`, token, {audience: 'followers'}).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.message).to.eq('Post audience updated');
        });
        put(`/trip-plan/${id}/post/audience`, token, {audience: 'everyone'}).its('status').should('eq', 400);
      });
      saveTrip(token, 'Private trip').then(({tripId}) => {
        put(`/trip-plan/${tripId}/post/audience`, token, {audience: 'only_me'}).its('status').should('eq', 400);
      });
    });
  });
});
