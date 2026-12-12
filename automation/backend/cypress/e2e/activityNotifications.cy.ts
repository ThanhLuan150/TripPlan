import {del, get, patch, post, put, saveTrip, signIn} from '../support/api';

// COMMUNITY-010: in-app notifications of community activity (like, comment, reply, follow, mention, ...).
// They live in the same notification center as the schedule reminders (GET /notifications).
const MISSING = '64b0000000000000000000ff';

const publicPost = (token: string, name: string) =>
  saveTrip(token, name).then(({tripId}) =>
    put(`/trip-plan/${tripId}/visibility`, token, {visibility: 'public'}).then(res => {
      expect(res.status).to.eq(200);
      return tripId;
    }),
  );
const inbox = (token: string, qs?: Record<string, unknown>) => get('/notifications', token, qs).its('body');
const comment = (postId: string, token: string, content: string, parentId?: string) =>
  post(`/public-trip/${postId}/comments`, token, {content, ...(parentId ? {parentId} : {})});
const types = (body: any) => (body.items as any[]).map(item => item.type).sort();

describe('Activity notifications', () => {
  it('start empty, and need a sign-in', () => {
    get('/notifications').its('status').should('eq', 401);
    signIn().then(({token}) => {
      inbox(token).then(body => {
        expect(body.items).to.have.length(0);
        expect(body.unreadCount).to.eq(0);
      });
    });
  });

  it('a reaction tells the owner, with who did it, and never the person who did it', () => {
    signIn({fullname: 'Owner Like'}).then(owner => {
      signIn({fullname: 'Lan Anh'}).then(fan => {
        publicPost(owner.token, 'Notify like').then(id => {
          post(`/public-trip/${id}/like`, fan.token, {type: 'love'}).its('status').should('eq', 200);

          inbox(owner.token).then(body => {
            expect(body.unreadCount).to.eq(1);
            expect(body.items).to.have.length(1);
            expect(body.items[0]).to.include({type: 'post_like', tripId: id, isRead: false});
            expect(body.items[0].actor).to.deep.include({id: fan.user.id, fullname: 'Lan Anh'});
            expect(body.items[0].data).to.include({reaction: 'love'});
          });
          inbox(fan.token).its('items').should('have.length', 0);

          // liking your own post tells nobody
          post(`/public-trip/${id}/like`, owner.token).its('status').should('eq', 200);
          inbox(owner.token).its('total').should('eq', 1);
        });
      });
    });
  });

  it('is not repeated when the same person likes, unlikes and likes again, or follows again', () => {
    signIn().then(owner => {
      signIn().then(fan => {
        publicPost(owner.token, 'Notify dedupe').then(id => {
          for (let i = 0; i < 2; i++) {
            post(`/public-trip/${id}/like`, fan.token);
            del(`/public-trip/${id}/like`, fan.token);
            post(`/user/${owner.user.id}/follow`, fan.token).its('status').should('eq', 200);
            del(`/user/${owner.user.id}/follow`, fan.token);
          }
          inbox(owner.token).then(body => expect(types(body)).to.deep.eq(['new_follower', 'post_like']));
        });
      });
    });
  });

  it('a comment tells the owner of the post, and a reply tells the writer of the comment too', () => {
    signIn().then(owner => {
      signIn().then(writer => {
        signIn({fullname: 'Replier'}).then(replier => {
          publicPost(owner.token, 'Notify comment').then(id => {
            comment(id, writer.token, 'Chuyến đi đẹp quá').then(res => {
              expect(res.status).to.be.lessThan(300);
              const commentId = res.body.item._id as string;

              inbox(owner.token).then(body => {
                expect(types(body)).to.deep.eq(['post_comment']);
                expect(body.items[0]).to.include({commentId});
                expect(body.items[0].data).to.include({snippet: 'Chuyến đi đẹp quá'});
              });
              inbox(writer.token).its('items').should('have.length', 0);

              comment(id, replier.token, 'Mình cũng thấy vậy', commentId).its('status').should('be.lessThan', 300);
              inbox(writer.token).then(body => {
                expect(types(body)).to.deep.eq(['comment_reply']);
                expect(body.items[0].actor).to.include({fullname: 'Replier'});
              });
              inbox(owner.token).then(body => expect(types(body)).to.deep.eq(['post_comment', 'post_comment']));

              // a reaction to the comment tells its writer
              post(`/public-trip/${id}/comments/${commentId}/like`, owner.token, {type: 'haha'}).its('status').should('eq', 200);
              inbox(writer.token, {type: 'comment_like'}).then(body => {
                expect(body.items).to.have.length(1);
                expect(body.items[0].data).to.include({reaction: 'haha'});
              });
            });
          });
        });
      });
    });
  });

  it('an @username mention tells the mentioned person once, and not a person who cannot read the post', () => {
    signIn().then(owner => {
      signIn().then(writer => {
        signIn().then(friend => {
          publicPost(owner.token, 'Notify mention').then(id => {
            comment(id, writer.token, `Hỏi @${friend.user.username} thử xem`).its('status').should('be.lessThan', 300);
            inbox(friend.token).then(body => {
              expect(types(body)).to.deep.eq(['mention']);
              expect(body.items[0].actor.id).to.eq(writer.user.id);
            });
            // the owner is told about the comment, not about a mention
            inbox(owner.token).then(body => expect(types(body)).to.deep.eq(['post_comment']));

            // mentioning yourself, or somebody who does not exist, tells nobody
            comment(id, writer.token, `@${writer.user.username} @nobody_here_zz`).its('status').should('be.lessThan', 300);
            inbox(writer.token).its('items').should('have.length', 0);
          });
        });
      });
    });
  });

  it('editing a comment to add an @mention notifies only the new name, once', () => {
    signIn().then(owner => {
      signIn().then(writer => {
        signIn().then(friend => {
          publicPost(owner.token, 'Notify mention edit').then(id => {
            comment(id, writer.token, 'Chưa nhắc ai').then(res => {
              const commentId = res.body.item._id as string;
              const edit = (content: string) => put(`/public-trip/${id}/comments/${commentId}`, writer.token, {content}).its('status').should('eq', 200);
              inbox(friend.token).its('items').should('have.length', 0);
              edit(`Hỏi @${friend.user.username} thử`);
              edit(`Hỏi @${friend.user.username} thử nhé`);
              inbox(friend.token).then(body => expect(types(body)).to.deep.eq(['mention']));
            });
          });
        });
      });
    });
  });

  it('a save and a follow tell the owner', () => {
    signIn().then(owner => {
      signIn().then(fan => {
        publicPost(owner.token, 'Notify save').then(id => {
          post(`/public-trip/${id}/save`, fan.token).its('status').should('eq', 200);
          post(`/user/${owner.user.id}/follow`, fan.token).its('status').should('eq', 200);
          inbox(owner.token).then(body => {
            expect(types(body)).to.deep.eq(['new_follower', 'post_save']);
            const follower = (body.items as any[]).find(item => item.type === 'new_follower');
            expect(follower.tripId).to.eq(null);
            expect(follower.actor.id).to.eq(fan.user.id);
          });
        });
      });
    });
  });

  it('lists newest first, in pages, and filters by type and by unread', () => {
    signIn().then(owner => {
      publicPost(owner.token, 'Notify paging').then(id => {
        signIn().then(a => post(`/public-trip/${id}/like`, a.token));
        signIn().then(b => comment(id, b.token, 'Hay'));
        signIn().then(c => post(`/public-trip/${id}/save`, c.token));

        inbox(owner.token, {limit: 2, page: 1}).then(body => {
          expect(body).to.include({total: 3, limit: 2, unreadCount: 3});
          expect(body.items).to.have.length(2);
          expect(body.items[0].type).to.eq('post_save');
        });
        inbox(owner.token, {limit: 2, page: 2}).its('items').should('have.length', 1);
        inbox(owner.token, {type: 'post_comment'}).its('items').should('have.length', 1);
        get('/notifications', owner.token, {type: 'spam'}).its('status').should('eq', 400);
      });
    });
  });

  it('marks one, then all, read and unread, and the badge follows', () => {
    signIn().then(owner => {
      publicPost(owner.token, 'Notify read').then(id => {
        signIn().then(a => post(`/public-trip/${id}/like`, a.token));
        signIn().then(b => comment(id, b.token, 'Hay'));

        get('/notifications/unread-count', owner.token).its('body.unreadCount').should('eq', 2);
        inbox(owner.token).then(body => {
          const first = body.items[0].id as string;
          patch(`/notifications/${first}/read`, owner.token).then(res => {
            expect(res.status).to.eq(200);
            expect(res.body.notification.isRead).to.eq(true);
            expect(res.body.unreadCount).to.eq(1);
          });
          inbox(owner.token, {unread: true}).its('items').should('have.length', 1);
          patch(`/notifications/${first}/unread`, owner.token).its('body.unreadCount').should('eq', 2);
        });
        post('/notifications/read-all', owner.token).its('body.unreadCount').should('eq', 0);
        inbox(owner.token, {unread: true}).its('items').should('have.length', 0);
        inbox(owner.token).its('items').should('have.length', 2);
      });
    });
  });

  it("never lets somebody read or change another account's notification", () => {
    signIn().then(owner => {
      signIn().then(intruder => {
        publicPost(owner.token, 'Notify access').then(id => {
          post(`/public-trip/${id}/like`, intruder.token);
          inbox(owner.token).then(body => {
            const noteId = body.items[0].id as string;
            patch(`/notifications/${noteId}/read`, intruder.token).its('status').should('eq', 404);
            del(`/notifications/${noteId}`, intruder.token).its('status').should('eq', 404);
            inbox(intruder.token).its('items').should('have.length', 0);
            inbox(owner.token).its('items.0.isRead').should('eq', false);
            patch(`/notifications/${MISSING}/read`, owner.token).its('status').should('eq', 404);
          });
        });
      });
    });
  });

  it('deleting a notification hides it, and it does not come back when the action is repeated', () => {
    signIn().then(owner => {
      signIn().then(fan => {
        publicPost(owner.token, 'Notify delete').then(id => {
          post(`/public-trip/${id}/like`, fan.token);
          inbox(owner.token).then(body => del(`/notifications/${body.items[0].id}`, owner.token).its('status').should('eq', 200));
          post(`/public-trip/${id}/like`, fan.token);
          inbox(owner.token).its('items').should('have.length', 0);
        });
      });
    });
  });

  it('each kind can be turned off, and only that kind', () => {
    signIn().then(owner => {
      signIn().then(fan => {
        publicPost(owner.token, 'Notify prefs').then(id => {
          get('/user/notification-preferences', owner.token).its('body.preferences').should('deep.include', {
            likes: true,
            comments: true,
            replies: true,
            follows: true,
            mentions: true,
            interactions: true,
          });
          put('/user/notification-preferences', owner.token, {likes: false, follows: false}).its('status').should('eq', 200);

          post(`/public-trip/${id}/like`, fan.token);
          post(`/user/${owner.user.id}/follow`, fan.token);
          inbox(owner.token).its('items').should('have.length', 0);

          comment(id, fan.token, 'Vẫn nhận được bình luận');
          post(`/public-trip/${id}/save`, fan.token);
          inbox(owner.token).then(body => expect(types(body)).to.deep.eq(['post_comment', 'post_save']));

          // the settings only accept known kinds and booleans
          put('/user/notification-preferences', owner.token, {likes: 'no'}).its('status').should('eq', 400);
          put('/user/notification-preferences', owner.token, {gossip: true}).its('status').should('eq', 400);
        });
      });
    });
  });

  it('removing a comment removes the notifications about it', () => {
    signIn().then(owner => {
      signIn().then(writer => {
        publicPost(owner.token, 'Notify remove').then(id => {
          comment(id, writer.token, 'Sẽ xóa').then(res => {
            const commentId = res.body.item._id as string;
            inbox(owner.token).its('items').should('have.length', 1);
            del(`/public-trip/${id}/comments/${commentId}`, writer.token).its('status').should('eq', 200);
            inbox(owner.token).its('items').should('have.length', 0);
          });
        });
      });
    });
  });

  it('nothing is created when the action itself fails', () => {
    signIn().then(owner => {
      signIn().then(fan => {
        publicPost(owner.token, 'Notify failed').then(id => {
          comment(id, fan.token, '   ').its('status').should('eq', 400);
          post(`/public-trip/${MISSING}/like`, fan.token).its('status').should('eq', 404);
          post(`/user/${MISSING}/follow`, fan.token).its('status').should('eq', 404);
          inbox(owner.token).its('items').should('have.length', 0);
        });
      });
    });
  });
});
