import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {api} from '@/lib/apiClient';
import {tripsApi} from '@/features/trips/api/tripsApi';

const reply = (data: unknown) => ({data}) as never;
let get: MockInstance<typeof api.get>;
let post: MockInstance<typeof api.post>;
let put: MockInstance<typeof api.put>;
let del: MockInstance<typeof api.delete>;

beforeEach(() => {
  get = vi.spyOn(api, 'get');
  post = vi.spyOn(api, 'post');
  put = vi.spyOn(api, 'put');
  del = vi.spyOn(api, 'delete');
});

afterEach(() => vi.restoreAllMocks());

describe('tripsApi: post audience and comments', () => {
  it('shares a post with its audience, and changes only the audience', async () => {
    post.mockResolvedValue(reply({isPosted: true}));
    put.mockResolvedValue(reply({audience: 'followers'}));

    await tripsApi.sharePost('t1', 'hi', ['u'], 'only_me');
    await tripsApi.setPostAudience('t1', 'followers');

    expect(post).toHaveBeenCalledWith('/trip-plan/t1/post', {content: 'hi', images: ['u'], audience: 'only_me'});
    expect(put).toHaveBeenCalledWith('/trip-plan/t1/post/audience', {audience: 'followers'});
  });

  it('lists comments in an order and the replies of one', async () => {
    get.mockResolvedValue(reply({items: []}));

    await tripsApi.listComments('p 1', 2, 'newest');
    await tripsApi.listComments('p1');
    await tripsApi.listReplies('p1', 'c/1', 3);
    await tripsApi.listReplies('p1', 'c1');

    expect(get).toHaveBeenNthCalledWith(1, '/public-trip/p%201/comments', {params: {page: 2, sort: 'newest'}});
    expect(get).toHaveBeenNthCalledWith(2, '/public-trip/p1/comments', {params: {page: 1, sort: 'oldest'}});
    expect(get).toHaveBeenNthCalledWith(3, '/public-trip/p1/comments/c%2F1/replies', {params: {page: 3}});
    expect(get).toHaveBeenNthCalledWith(4, '/public-trip/p1/comments/c1/replies', {params: {page: 1}});
  });

  it('writes, replies, edits, likes, unlikes and deletes a comment', async () => {
    post.mockResolvedValue(reply({}));
    put.mockResolvedValue(reply({}));
    del.mockResolvedValue(reply({}));

    await tripsApi.addComment('p1', 'hi');
    await tripsApi.addComment('p1', 'yes', 'c1');
    await tripsApi.editComment('p1', 'c1', 'new');
    await tripsApi.likeComment('p1', 'c1');
    await tripsApi.likeComment('p1', 'c1', 'love');
    await tripsApi.unlikeComment('p1', 'c1');
    await tripsApi.deleteComment('p1', 'c1');

    expect(post).toHaveBeenNthCalledWith(1, '/public-trip/p1/comments', {content: 'hi', parentId: undefined});
    expect(post).toHaveBeenNthCalledWith(2, '/public-trip/p1/comments', {content: 'yes', parentId: 'c1'});
    expect(put).toHaveBeenCalledWith('/public-trip/p1/comments/c1', {content: 'new'});
    expect(post).toHaveBeenNthCalledWith(3, '/public-trip/p1/comments/c1/like', undefined);
    expect(post).toHaveBeenNthCalledWith(4, '/public-trip/p1/comments/c1/like', {type: 'love'});
    expect(del).toHaveBeenNthCalledWith(1, '/public-trip/p1/comments/c1/like');
    expect(del).toHaveBeenNthCalledWith(2, '/public-trip/p1/comments/c1');
  });
});
