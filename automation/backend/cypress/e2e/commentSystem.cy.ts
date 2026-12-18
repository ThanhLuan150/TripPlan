import {del, get, post, put, saveTrip, signIn, signInAdmin} from '../support/api';

// COMMUNITY-009: advanced comments: replies (one level), @mentions with autocomplete and notifications,
// reporting a comment, and the admin's moderation (hide / restore with a history).
const MISSING = '64b0000000000000000000ff';

const publicPost = (token: string, name: string) =>
  saveTrip(token, name).then(({tripId}) =>
    put(`/trip-plan/${tripId}/visibility`, token, {visibility: 'public'}).then(res => {
      expect(res.status).to.eq(200);
      return tripId;
    }),
  );
const comment = (postId: string, token: string, content: string, parentId?: string) =>
  post(`/public-trip/${postId}/comments`, token, {content, ...(parentId ? {parentId} : {})});
const list = (postId: string, token?: string) => get(`/public-trip/${postId}/comments`, token).its('body');
const report = (postId: string, commentId: string, token?: string, body: Record<string, unknown> = {reason: 'spam'}) =>
  post(`/public-trip/${postId}/comments/${commentId}/report`, token, body);
const inbox = (token: string) => get('/notifications', token).its('body');

describe('Replies', () => {
  it('a reply is filed under its comment, a reply to a reply goes under the same comment, and the count follows', () => {
    signIn().then(owner => {
      signIn().then(writer => {
        publicPost(owner.token, 'Replies tree').then(id => {
          comment(id, writer.token, 'Top comment').then(top => {
            const topId = top.body.item._id;
            comment(id, owner.token, 'First reply', topId).then(first => {
              expect(first.status).to.eq(201);
              expect(first.body.item.parentId).to.eq(topId);
              expect(first.body.message).to.eq('Reply added');
              // answering the reply: no deeper level
              comment(id, writer.token, 'Answer to the reply', first.body.item._id).then(deep => {
                expect(deep.body.item.parentId).to.eq(topId);
              });
            });
            list(id).then(body => {
              expect(body.items).to.have.length(1);
              expect(body.items[0].repliesCount).to.eq(2);
              expect(body.commentsCount).to.eq(3);
            });
            get(`/public-trip/${id}/comments/${topId}/replies`).its('body.items').should('have.length', 2);
          });
        });
      });
    });
  });

  it('cannot reply to a comment of another post, a missing one or a malformed id', () => {
    signIn().then(owner => {
      publicPost(owner.token, 'Replies A').then(a => {
        publicPost(owner.token, 'Replies B').then(b => {
          comment(a, owner.token, 'In A').then(inA => {
            comment(b, owner.token, 'x', inA.body.item._id).its('status').should('eq', 404);
            comment(b, owner.token, 'x', MISSING).its('status').should('eq', 404);
            comment(b, owner.token, 'x', 'not-an-id').its('status').should('eq', 404);
          });
        });
      });
    });
  });

  it('only the writer edits, and the writer, the post owner and an admin delete (a comment goes with its replies)', () => {
    signIn().then(owner => {
      signIn().then(writer => {
        signIn().then(stranger => {
          signInAdmin().then(admin => {
            publicPost(owner.token, 'Replies rights').then(id => {
              comment(id, writer.token, 'Mine').then(res => {
                const cid = res.body.item._id;
                comment(id, owner.token, 'Reply', cid);
                put(`/public-trip/${id}/comments/${cid}`, owner.token, {content: 'hijack'}).its('status').should('eq', 403);
                put(`/public-trip/${id}/comments/${cid}`, admin.token, {content: 'hijack'}).its('status').should('eq', 403);
                put(`/public-trip/${id}/comments/${cid}`, writer.token, {content: 'Edited'}).its('status').should('eq', 200);
                del(`/public-trip/${id}/comments/${cid}`, stranger.token).its('status').should('eq', 403);
                del(`/public-trip/${id}/comments/${cid}`, owner.token).then(removed => {
                  expect(removed.status).to.eq(200);
                  expect(removed.body.commentsCount).to.eq(0);
                });
              });
            });
          });
        });
      });
    });
  });
});

describe('Mentions', () => {
  it('stores only the valid accounts, and shows them with the comment', () => {
    signIn().then(owner => {
      signIn().then(friend => {
        publicPost(owner.token, 'Mention store').then(id => {
          comment(id, owner.token, `Hi @${friend.user.username} and @nobody_like_this_x`).then(res => {
            expect(res.status).to.eq(201);
            expect(res.body.item.mentions).to.deep.eq([{id: friend.user.id, username: friend.user.username}]);
          });
          list(id).its('items.0.mentions').should('have.length', 1);
        });
      });
    });
  });

  it('notifies the mentioned account once, and editing keeps the mentions up to date', () => {
    signIn().then(owner => {
      signIn().then(friend => {
        publicPost(owner.token, 'Mention notify').then(id => {
          comment(id, owner.token, `Hi @${friend.user.username}`).then(res => {
            inbox(friend.token).then(body => {
              expect((body.items as any[]).map(item => item.type)).to.deep.eq(['mention']);
            });
            put(`/public-trip/${id}/comments/${res.body.item._id}`, owner.token, {content: 'No mention now'}).then(edited => {
              expect(edited.body.item.mentions).to.deep.eq([]);
            });
          });
        });
      });
    });
  });

  it('suggests active accounts by username prefix, never the caller, and needs a sign-in', () => {
    signIn().then(owner => {
      signIn().then(me => {
        publicPost(owner.token, 'Mention suggest').then(id => {
          const prefix = owner.user.username.slice(0, 8);
          get(`/public-trip/${id}/mention-suggestions`, me.token, {q: prefix}).then(res => {
            expect(res.status).to.eq(200);
            expect((res.body.items as any[]).map(item => item.username)).to.include(owner.user.username);
            expect(res.body.items[0]).to.have.all.keys('id', 'username', 'fullname', 'image');
          });
          get(`/public-trip/${id}/mention-suggestions`, owner.token, {q: owner.user.username}).then(res => {
            expect((res.body.items as any[]).map(item => item.username)).to.not.include(owner.user.username);
          });
          // nothing typed yet: the people of the conversation (the post's owner)
          get(`/public-trip/${id}/mention-suggestions`, me.token, {q: ''}).its('body.items').should('have.length.at.least', 1);
          // not a username: no suggestion, and no regex injection
          get(`/public-trip/${id}/mention-suggestions`, me.token, {q: '.*'}).its('body.items').should('have.length', 0);
          get(`/public-trip/${id}/mention-suggestions`, undefined, {q: 'a'}).its('status').should('eq', 401);
          get(`/public-trip/${MISSING}/mention-suggestions`, me.token, {q: 'a'}).its('status').should('eq', 404);
        });
      });
    });
  });
});

describe('Report a comment', () => {
  it('needs a sign-in, a valid reason and a description for "other"', () => {
    signIn().then(owner => {
      signIn().then(reporter => {
        publicPost(owner.token, 'Comment report input').then(id => {
          comment(id, owner.token, 'Reported').then(res => {
            const cid = res.body.item._id;
            report(id, cid).its('status').should('eq', 401);
            for (const reason of ['boring', '', null, 5, undefined]) {
              report(id, cid, reporter.token, {reason}).its('status').should('eq', 400);
            }
            report(id, cid, reporter.token, {reason: 'other'}).its('status').should('eq', 400);
            report(id, cid, reporter.token, {reason: 'spam', description: 'a'.repeat(501)}).its('status').should('eq', 400);
            report(id, cid, reporter.token, {reason: 'other', description: 'Rude'}).then(ok => {
              expect(ok.status).to.eq(201);
              expect(ok.body).to.deep.eq({message: 'Report sent successfully'});
            });
          });
        });
      });
    });
  });

  it('one report per user per comment, never your own comment, 404 for another post, a missing or a malformed comment', () => {
    signIn().then(owner => {
      signIn().then(first => {
        signIn().then(second => {
          publicPost(owner.token, 'Comment report rules').then(id => {
            comment(id, owner.token, 'Reported').then(res => {
              const cid = res.body.item._id;
              report(id, cid, owner.token).its('status').should('eq', 400);
              report(id, cid, first.token).its('status').should('eq', 201);
              report(id, cid, first.token, {reason: 'copyright'}).its('status').should('eq', 409);
              report(id, cid, second.token).its('status').should('eq', 201);
              report(id, MISSING, first.token).its('status').should('eq', 404);
              report(id, 'not-an-id', first.token).its('status').should('eq', 404);
              publicPost(owner.token, 'Another post').then(other => {
                report(other, cid, first.token).its('status').should('eq', 404);
              });
            });
          });
        });
      });
    });
  });

  it('tells the viewer whether it can be reported, and the writer never sees who reported', () => {
    signIn().then(owner => {
      signIn().then(reporter => {
        publicPost(owner.token, 'Comment report flags').then(id => {
          comment(id, owner.token, 'Mine').then(res => {
            const cid = res.body.item._id;
            list(id, owner.token).its('items.0.canReport').should('eq', false);
            list(id, reporter.token).its('items.0.canReport').should('eq', true);
            list(id).its('items.0.canReport').should('eq', false);
            report(id, cid, reporter.token).its('status').should('eq', 201);
            list(id, owner.token).then(body => {
              expect(JSON.stringify(body)).to.not.contain(reporter.user.id);
              expect(JSON.stringify(body)).to.not.contain(reporter.user.username);
            });
          });
        });
      });
    });
  });
});

describe('Comment moderation by an admin', () => {
  it('lists the reported comments with reasons and counts (admins only), never who reported', () => {
    signIn().then(owner => {
      signIn().then(reporter => {
        signIn().then(user => {
          signInAdmin().then(admin => {
            publicPost(owner.token, 'Moderation list').then(id => {
              comment(id, owner.token, 'Bad words here').then(res => {
                report(id, res.body.item._id, reporter.token, {reason: 'inappropriate'}).its('status').should('eq', 201);
                get('/admin/comments/reported', admin.token).then(list => {
                  expect(list.status).to.eq(200);
                  const item = (list.body.items as any[]).find(entry => entry.id === res.body.item._id);
                  expect(item, 'reported comment').to.include({content: 'Bad words here', reportsCount: 1, pendingReports: 1, hidden: false});
                  expect(item.reasons).to.deep.eq({inappropriate: 1});
                  expect(JSON.stringify(item)).to.not.contain(reporter.user.id);
                });
                get('/admin/comments/reported', user.token).its('status').should('eq', 403);
                get('/admin/comments/reported').its('status').should('eq', 401);
                get('/admin/comments/reported', admin.token, {filter: 'bogus'}).its('status').should('eq', 400);
              });
            });
          });
        });
      });
    });
  });

  it('hides a comment (text gone for readers, replies kept, count follows), then restores it, with the history', () => {
    signIn().then(owner => {
      signIn().then(writer => {
        signIn().then(reader => {
          signInAdmin({fullname: 'Admin Mod'}).then(admin => {
            publicPost(owner.token, 'Moderation hide').then(id => {
              comment(id, writer.token, 'Offensive text').then(res => {
                const cid = res.body.item._id;
                comment(id, owner.token, 'A reply', cid);
                post(`/admin/comments/${cid}/hide`, reader.token, {}).its('status').should('eq', 403);
                post(`/admin/comments/${cid}/hide`, admin.token, {note: 'Abusive'}).then(hidden => {
                  expect(hidden.status).to.eq(200);
                  expect(hidden.body).to.include({message: 'Comment hidden', hidden: true});
                  expect(hidden.body.history[0]).to.include({action: 'hide', by: 'Admin Mod', note: 'Abusive'});
                });
                // a reader gets a placeholder (no text), an admin still reads it; the replies stay; the count drops
                list(id, reader.token).then(body => {
                  expect(body.items[0]).to.include({hidden: true, content: '', canReport: false, canEdit: false});
                  expect(body.items[0].repliesCount).to.eq(1);
                  expect(body.commentsCount).to.eq(1);
                });
                list(id, admin.token).its('items.0.content').should('eq', 'Offensive text');
                // no new reply or edit on a hidden comment
                comment(id, reader.token, 'x', cid).its('status').should('eq', 400);
                put(`/public-trip/${id}/comments/${cid}`, writer.token, {content: 'Sneaky'}).its('status').should('eq', 403);
                post(`/admin/comments/${cid}/hide`, admin.token, {}).its('status').should('eq', 409);

                post(`/admin/comments/${cid}/restore`, admin.token, {}).then(restored => {
                  expect(restored.status).to.eq(200);
                  expect(restored.body.hidden).to.eq(false);
                  expect(restored.body.history.map((entry: any) => entry.action)).to.have.members(['hide', 'restore']);
                });
                list(id, reader.token).then(body => {
                  expect(body.items[0]).to.include({hidden: false, content: 'Offensive text'});
                  expect(body.commentsCount).to.eq(2);
                });
                post(`/admin/comments/${cid}/restore`, admin.token, {}).its('status').should('eq', 409);
              });
            });
          });
        });
      });
    });
  });

  it('hiding closes the pending reports, and the moderation is in the activity log', () => {
    signIn().then(owner => {
      signIn().then(reporter => {
        signInAdmin().then(admin => {
          publicPost(owner.token, 'Moderation reports').then(id => {
            comment(id, owner.token, 'To hide').then(res => {
              const cid = res.body.item._id;
              report(id, cid, reporter.token).its('status').should('eq', 201);
              post(`/admin/comments/${cid}/hide`, admin.token, {}).its('status').should('eq', 200);
              get('/admin/comments/reported', admin.token, {filter: 'pending'}).then(pending => {
                expect((pending.body.items as any[]).map(entry => entry.id)).to.not.include(cid);
              });
              get('/admin/comments/reported', admin.token, {filter: 'hidden'}).then(hidden => {
                expect((hidden.body.items as any[]).map(entry => entry.id)).to.include(cid);
              });
              get('/admin/logs', admin.token).then(logs => {
                expect((logs.body as any[]).some(entry => entry.action === 'hideComment')).to.eq(true);
              });
            });
          });
        });
      });
    });
  });

  it('rejecting the report in the general moderation queue hides the comment too', () => {
    signIn().then(owner => {
      signIn().then(reporter => {
        signInAdmin().then(admin => {
          publicPost(owner.token, 'Moderation queue').then(id => {
            comment(id, owner.token, 'Queue me').then(res => {
              const cid = res.body.item._id;
              report(id, cid, reporter.token).its('status').should('eq', 201);
              get('/admin/moderation', admin.token).then(queue => {
                const item = (queue.body as any[]).find(entry => entry.type === 'comment' && entry.targetId === cid);
                expect(item, 'the report in the queue').to.include({status: 'pending', reason: 'spam'});
                cy.request({method: 'PATCH', url: `/admin/moderation/${item.id}`, headers: {Authorization: `Bearer ${admin.token}`}, body: {status: 'rejected'}}).then(done => {
                  expect(done.body.commentHidden).to.eq(true);
                });
              });
              list(id, owner.token).its('items.0.hidden').should('eq', true);
            });
          });
        });
      });
    });
  });

  it('404 for a missing or malformed comment, 400 for a bad note', () => {
    signInAdmin().then(admin => {
      post(`/admin/comments/${MISSING}/hide`, admin.token, {}).its('status').should('eq', 404);
      post('/admin/comments/not-an-id/restore', admin.token, {}).its('status').should('eq', 404);
      signIn().then(owner => {
        publicPost(owner.token, 'Moderation note').then(id => {
          comment(id, owner.token, 'x').then(res => {
            post(`/admin/comments/${res.body.item._id}/hide`, admin.token, {note: 'n'.repeat(301)}).its('status').should('eq', 400);
          });
        });
      });
    });
  });

  it('old comments (no mentions, never moderated) still read as before', () => {
    signIn().then(owner => {
      publicPost(owner.token, 'Compatibility').then(id => {
        comment(id, owner.token, 'Plain old comment').then(res => {
          expect(res.body.item).to.include({content: 'Plain old comment', hidden: false});
          expect(res.body.item.mentions).to.deep.eq([]);
        });
      });
    });
  });
});
