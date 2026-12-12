import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {api} from '@/lib/apiClient';
import {tripsApi} from '@/features/trips/api/tripsApi';

const reply = (data: unknown) => ({data}) as never;
let get: MockInstance<typeof api.get>;
let post: MockInstance<typeof api.post>;
let patch: MockInstance<typeof api.patch>;
let del: MockInstance<typeof api.delete>;

beforeEach(() => {
  get = vi.spyOn(api, 'get');
  post = vi.spyOn(api, 'post');
  patch = vi.spyOn(api, 'patch');
  del = vi.spyOn(api, 'delete');
});
afterEach(() => vi.restoreAllMocks());

describe('tripsApi: members and history (TRIP-001)', () => {
  it('reads the members, the shared trips and the history', async () => {
    get.mockResolvedValue(reply({items: [{id: 's1'}]}));

    await tripsApi.members('t1');
    expect(await tripsApi.sharedWithMe()).toEqual([{id: 's1'}]);
    await tripsApi.history('t1', 3);

    expect(get).toHaveBeenNthCalledWith(1, '/trip-plan/t1/members');
    expect(get).toHaveBeenNthCalledWith(2, '/trip-plan/shared-with-me');
    expect(get).toHaveBeenNthCalledWith(3, '/trip-plan/t1/history', {params: {page: 3, limit: 20}});
  });

  it('invites, changes a role and removes a member', async () => {
    post.mockResolvedValue(reply({}));
    patch.mockResolvedValue(reply({}));
    del.mockResolvedValue(reply({}));

    await tripsApi.inviteMember('t1', 'lan', 'edit');
    await tripsApi.changeMemberRole('t1', 'u1', 'view');
    await tripsApi.removeMember('t1', 'u1');

    expect(post).toHaveBeenCalledWith('/trip-plan/t1/invitations', {identifier: 'lan', role: 'edit'});
    expect(patch).toHaveBeenCalledWith('/trip-plan/t1/members/u1', {role: 'view'});
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/members/u1');
  });

  it('adds the caller role to the trip detail (none: unchanged)', async () => {
    get.mockResolvedValueOnce(reply({tripDatas: {location: 'A'}, role: 'view'}));
    get.mockResolvedValueOnce(reply({tripDatas: {location: 'A'}}));

    expect(await tripsApi.get('t1')).toEqual({location: 'A', role: 'view'});
    expect(await tripsApi.get('t1')).toEqual({location: 'A'});
  });
});

describe('tripsApi: invitations (TRIP-002)', () => {
  it('lists and revokes the invitations of a trip', async () => {
    get.mockResolvedValue(reply({items: [{id: 'i1'}]}));
    del.mockResolvedValue(reply({}));

    expect(await tripsApi.invitations('t1')).toEqual([{id: 'i1'}]);
    await tripsApi.revokeInvitation('t1', 'i1');

    expect(get).toHaveBeenCalledWith('/trip-plan/t1/invitations');
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/invitations/i1');
  });

  it('reads my invitations and their count, and answers one', async () => {
    get.mockResolvedValueOnce(reply({items: [{id: 'i1'}]})).mockResolvedValueOnce(reply({count: 3}));
    post.mockResolvedValue(reply({tripId: 't1'}));

    expect(await tripsApi.myInvitations()).toEqual([{id: 'i1'}]);
    expect(await tripsApi.myInvitationCount()).toBe(3);
    expect(await tripsApi.acceptInvitation('i1')).toEqual({tripId: 't1'});
    await tripsApi.declineInvitation('i1');

    expect(get).toHaveBeenNthCalledWith(1, '/trip-plan/invitations');
    expect(get).toHaveBeenNthCalledWith(2, '/trip-plan/invitations/count');
    expect(post).toHaveBeenNthCalledWith(1, '/trip-plan/invitations/i1/accept');
    expect(post).toHaveBeenNthCalledWith(2, '/trip-plan/invitations/i1/decline');
  });
});
