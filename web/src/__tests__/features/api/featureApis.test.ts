// Each feature API calls the right backend endpoint with the right body and
// unwraps the response.
import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {api} from '@/lib/apiClient';
import {authApi} from '@/features/auth/api/authApi';
import {CHAT_ERROR, CHAT_SUCCESS, chatApi} from '@/features/assistant/api/chatApi';
import {profileApi} from '@/features/profile/api/profileApi';
import {homeApi} from '@/features/home/api';
import {videosApi} from '@/features/videos/api';
import {communityApi} from '@/features/community/api/communityApi';
import {rankingApi} from '@/features/ranking/api/rankingApi';
import {challengeApi, tripsApi} from '@/features/trips/api/tripsApi';
import type {GenerateTripParams} from '@/features/trips/types';

const reply = (data: unknown) => ({data}) as never;
let get: MockInstance<typeof api.get>;
let post: MockInstance<typeof api.post>;
let del: MockInstance<typeof api.delete>;

beforeEach(() => {
  get = vi.spyOn(api, 'get');
  post = vi.spyOn(api, 'post');
  del = vi.spyOn(api, 'delete');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('authApi', () => {
  it('login', async () => {
    post.mockResolvedValue(reply({accessToken: 't', data: {}}));

    await expect(authApi.login({username: 'lan', password: 'x'})).resolves.toEqual({accessToken: 't', data: {}});
    expect(post).toHaveBeenCalledWith('/auth/login', {username: 'lan', password: 'x'});
  });

  it('register / forgot / reset', async () => {
    post.mockResolvedValue(reply({message: 'ok'}));
    const register = {email: 'a@b.vn', username: 'lan', password: 'x', confirmPassword: 'x'};

    await authApi.register(register);
    await authApi.forgotPassword('a@b.vn');
    await expect(authApi.resetPassword('tok123', {password: 'n', confirmPassword: 'n'})).resolves.toEqual({message: 'ok'});

    expect(post.mock.calls).toEqual([
      ['/auth/register', register],
      ['/auth/forgot-password', {email: 'a@b.vn'}],
      ['/auth/reset-password', {password: 'n', confirmPassword: 'n', token: 'tok123'}],
    ]);
  });
});

describe('chatApi', () => {
  it('exposes the backend messages it compares with', () => {
    expect(CHAT_SUCCESS).toBe('Send message successfully');
    expect(CHAT_ERROR).toContain('Đã xảy ra lỗi');
  });

  it('send', async () => {
    post.mockResolvedValue(reply({message: CHAT_SUCCESS}));

    await expect(chatApi.send('hi', 'c1')).resolves.toEqual({message: CHAT_SUCCESS});
    expect(post).toHaveBeenCalledWith('/chat', {message: 'hi', idChat: 'c1'});
  });

  it('list (empty when the backend sends nothing)', async () => {
    get.mockResolvedValueOnce(reply({data: [{_id: 'c1'}]})).mockResolvedValueOnce(reply({}));

    await expect(chatApi.list()).resolves.toEqual([{_id: 'c1'}]);
    await expect(chatApi.list()).resolves.toEqual([]);
    expect(get).toHaveBeenCalledWith('/chat');
  });

  it('messages: the ordered timeline of the current backend', async () => {
    const messages = [{role: 'user', text: 'Q', createdAt: '2026-01-01T10:00:00Z'}];
    get.mockResolvedValue(reply({messages}));

    await expect(chatApi.messages('c1')).resolves.toBe(messages);
    expect(get).toHaveBeenCalledWith('/chat/c1');
  });

  it('messages: merges questions / responses of an older backend by time', async () => {
    get.mockResolvedValue(
      reply({
        questions: [
          {content: 'Q1', createdAt: '2026-01-01T10:00:00Z'},
          {content: 'Q2', createdAt: '2026-01-01T10:02:00Z'},
        ],
        responses: [{content: 'A1', createdAt: '2026-01-01T10:01:00Z'}],
      }),
    );

    const result = await chatApi.messages('c1');

    expect(result.map(m => `${m.role}:${m.text}`)).toEqual(['user:Q1', 'model:A1', 'user:Q2']);
  });

  it('messages: nothing at all', async () => {
    get.mockResolvedValue(reply({}));
    await expect(chatApi.messages('c1')).resolves.toEqual([]);
  });

  it('remove', async () => {
    del.mockResolvedValue(reply({message: 'deleted'}));

    await expect(chatApi.remove('c1')).resolves.toEqual({message: 'deleted'});
    expect(del).toHaveBeenCalledWith('/chat/c1');
  });
});

describe('communityApi', () => {
  it('reads the followers and the following of an account, page by page', async () => {
    const page = {items: [], page: 1, limit: 10, total: 0};
    get.mockResolvedValue(reply(page));

    await expect(communityApi.follows('u2', 'followers', 3)).resolves.toEqual(page);
    expect(get).toHaveBeenCalledWith('/user/u2/followers', {params: {page: 3, limit: 10}});
    await communityApi.follows('me', 'following');
    expect(get).toHaveBeenLastCalledWith('/user/me/following', {params: {page: 1, limit: 10}});
  });

  it('searches people by name, page by page', async () => {
    const page = {items: [], page: 2, limit: 10, total: 12};
    get.mockResolvedValue(reply(page));

    await expect(communityApi.searchPeople('lan', 2)).resolves.toEqual(page);
    expect(get).toHaveBeenCalledWith('/user/search', {params: {q: 'lan', page: 2, limit: 10}});
    await communityApi.searchPeople('an');
    expect(get).toHaveBeenLastCalledWith('/user/search', {params: {q: 'an', page: 1, limit: 10}});
  });

  it('reads a public profile, follows and unfollows', async () => {
    const user = {id: 'u2', following: false, followersCount: 1};
    const state = {message: 'ok', following: true, followersCount: 2, followingCount: 0};
    get.mockResolvedValue(reply({user}));
    post.mockResolvedValue(reply(state));
    del.mockResolvedValue(reply({...state, following: false}));

    await expect(communityApi.profile('u2')).resolves.toEqual(user);
    expect(get).toHaveBeenCalledWith('/user/u2/profile');
    await expect(communityApi.follow('u2')).resolves.toEqual(state);
    expect(post).toHaveBeenCalledWith('/user/u2/follow');
    await expect(communityApi.unfollow('u2')).resolves.toMatchObject({following: false});
    expect(del).toHaveBeenCalledWith('/user/u2/follow');
  });
});

describe('profileApi', () => {
  it('update', async () => {
    post.mockResolvedValue(reply({message: 'ok'}));
    const data = {fullname: 'Lan', phone: '0901234567', address: 'HN', image: 'http://img'};

    await profileApi.update(data);
    expect(post).toHaveBeenCalledWith('/user/profile', data);
  });

  it('reads, saves and deletes the travel preferences', async () => {
    const none = {categories: [], travelStyles: [], cuisines: [], activities: [], destinationTypes: []};
    const preferences = {...none, categories: ['food'], notes: 'x', updatedAt: null};
    const put = vi.spyOn(api, 'put').mockResolvedValue(reply({message: 'ok', preferences}));
    get.mockResolvedValue(reply({preferences}));
    del.mockResolvedValue(reply({message: 'ok', preferences: {...none, notes: '', updatedAt: null}}));

    await expect(profileApi.preferences()).resolves.toEqual(preferences);
    expect(get).toHaveBeenCalledWith('/user/preferences');
    await profileApi.savePreferences({...none, categories: ['food'], cuisines: ['cafe'], notes: 'x'});
    expect(put).toHaveBeenCalledWith('/user/preferences', {...none, categories: ['food'], cuisines: ['cafe'], notes: 'x'});
    await profileApi.deletePreferences();
    expect(del).toHaveBeenCalledWith('/user/preferences');
    const post = vi.spyOn(api, 'post').mockResolvedValue(reply({message: 'ok', preferences: {...none, notes: '', updatedAt: null, skipped: true}}));
    await profileApi.skipPreferences();
    expect(post).toHaveBeenCalledWith('/user/preferences/skip');
  });

  it('reads and saves the notification preferences', async () => {
    const state = {preferences: {updates: true, tips: false, promotions: true}, mandatory: ['system']};
    get.mockResolvedValue(reply(state));
    const put = vi.spyOn(api, 'put').mockResolvedValue(reply({message: 'ok', ...state}));

    await expect(profileApi.notificationPreferences()).resolves.toEqual(state);
    expect(get).toHaveBeenCalledWith('/user/notification-preferences');
    await profileApi.saveNotificationPreferences({tips: false});
    expect(put).toHaveBeenCalledWith('/user/notification-preferences', {tips: false});
  });

  it('notifications are the announcements the admin published', async () => {
    get.mockResolvedValue(reply([{id: 'a1', title: 'Bảo trì', message: 'Tối nay 22h', publishAt: '2026-01-01'}]));

    await expect(profileApi.notifications()).resolves.toEqual([{id: 'a1', name: 'Bảo trì', description: 'Tối nay 22h', publishAt: '2026-01-01'}]);
    expect(get).toHaveBeenCalledWith('/announcements');
  });
});

describe('homeApi', () => {
  it('reads the slider and the suggestions of the home page', async () => {
    get.mockResolvedValue(reply({banners: [], suggestions: []}));

    await expect(homeApi.get()).resolves.toEqual({banners: [], suggestions: []});
    expect(get).toHaveBeenCalledWith('/home');
  });
});

describe('videosApi', () => {
  it('lists every published video, or only those of the home page', async () => {
    get.mockResolvedValue(reply([{id: 'v1'}]));

    await expect(videosApi.list()).resolves.toEqual([{id: 'v1'}]);
    expect(get).toHaveBeenLastCalledWith('/videos', {params: undefined});
    await videosApi.list(true);
    expect(get).toHaveBeenLastCalledWith('/videos', {params: {home: 1}});
  });
});

describe('rankingApi', () => {
  it.each([
    ['weekly', '/rankings/weekly'],
    ['monthly', '/rankings/monthly'],
    ['highest', '/rankings/rankingUserHighest'],
  ] as const)('%s -> %s', async (period, path) => {
    get.mockResolvedValue(reply({dataRanks: [{experience: 1}]}));

    await expect(rankingApi.get(period)).resolves.toEqual([{experience: 1}]);
    expect(get).toHaveBeenCalledWith(path);
  });

  it('returns an empty list without data', async () => {
    get.mockResolvedValue(reply({}));
    await expect(rankingApi.get('weekly')).resolves.toEqual([]);
  });
});

describe('tripsApi / challengeApi', () => {
  const params: GenerateTripParams = {
    location: 'Lâm Đồng',
    quantity: 2,
    budget: 'Dưới 2.000.000 VND',
    budgetTier: 'low',
    areaTypes: ['Lịch sử'],
    userLocation: 'Quận 1',
    days: 3,
    startDate: '2026-03-02T00:00:00.000Z',
    endDate: '2026-03-04T00:00:00.000Z',
    note: 'Hồ Xuân Hương',
  };

  it('search of public posts: the keyword is sent only when there is one', async () => {
    get.mockResolvedValue(reply({q: 'lat', page: 2, limit: 12, total: 13, items: [{_id: 't1'}]}));

    await expect(tripsApi.listPublic(2, 'lat')).resolves.toMatchObject({total: 13});
    expect(get).toHaveBeenLastCalledWith('/public-trip', {params: {page: 2, q: 'lat'}});
    await tripsApi.listPublic(1);
    expect(get).toHaveBeenLastCalledWith('/public-trip', {params: {page: 1}});
    await tripsApi.listPublic(1, '');
    expect(get).toHaveBeenLastCalledWith('/public-trip', {params: {page: 1}});
  });

  it('reads the public posts of one account, page by page', async () => {
    get.mockResolvedValue(reply({page: 2, limit: 12, total: 13, items: []}));

    await expect(tripsApi.listUserPosts('u2', 2)).resolves.toMatchObject({total: 13});
    expect(get).toHaveBeenLastCalledWith('/user/u2/posts', {params: {page: 2}});
  });

  it('share as a post: status, share with the introduction, remove', async () => {
    const status = {isPosted: true, visibility: 'public', content: 'Hi', postedAt: '2026-01-01'};
    get.mockResolvedValue(reply(status));
    post.mockResolvedValue(reply(status));
    del.mockResolvedValue(reply({...status, isPosted: false}));

    await expect(tripsApi.postStatus('t1')).resolves.toEqual(status);
    await expect(tripsApi.sharePost('t1', 'Hi')).resolves.toEqual(status);
    await expect(tripsApi.removePost('t1')).resolves.toMatchObject({isPosted: false});
    expect(get).toHaveBeenCalledWith('/trip-plan/t1/post');
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/post', {content: 'Hi'});
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/post');
  });

  it('report a post: the reason, and the description only when there is one', async () => {
    post.mockResolvedValue(reply({message: 'Report sent successfully'}));

    await expect(tripsApi.reportPost('t 1', 'spam')).resolves.toEqual({message: 'Report sent successfully'});
    expect(post).toHaveBeenLastCalledWith('/public-trip/t%201/report', {reason: 'spam'});
    await tripsApi.reportPost('t1', 'other', 'Rude');
    expect(post).toHaveBeenLastCalledWith('/public-trip/t1/report', {reason: 'other', description: 'Rude'});
  });

  it('comment mentions and reports (COMMUNITY-009)', async () => {
    get.mockResolvedValue(reply({items: [{id: 'u1', username: 'minh_tran'}]}));
    post.mockResolvedValue(reply({message: 'Report sent successfully'}));

    await expect(tripsApi.mentionSuggestions('t 1', 'min')).resolves.toEqual([{id: 'u1', username: 'minh_tran'}]);
    expect(get).toHaveBeenLastCalledWith('/public-trip/t%201/mention-suggestions', {params: {q: 'min'}});
    await tripsApi.reportComment('t1', 'c 1', 'spam');
    expect(post).toHaveBeenLastCalledWith('/public-trip/t1/comments/c%201/report', {reason: 'spam'});
    await tripsApi.reportComment('t1', 'c1', 'other', 'Rude');
    expect(post).toHaveBeenLastCalledWith('/public-trip/t1/comments/c1/report', {reason: 'other', description: 'Rude'});
  });

  it('list / get / remove', async () => {
    get.mockResolvedValueOnce(reply({dataTrip: [{_id: 't1'}]})).mockResolvedValueOnce(reply({tripDatas: {location: 'x'}}));
    del.mockResolvedValue(reply({message: 'deleted'}));

    await expect(tripsApi.list()).resolves.toEqual([{_id: 't1'}]);
    await expect(tripsApi.get('t1')).resolves.toEqual({location: 'x'});
    await tripsApi.remove('t1');

    expect(get.mock.calls).toEqual([['/trip-plan/get-trip'], ['/trip-plan/get-trip/t1']]);
    expect(del).toHaveBeenCalledWith('/trip-plan/t1');
  });

  it('favorites: list, add and remove use the favorite routes', async () => {
    get.mockResolvedValue(reply({dataTrip: [{_id: 't1'}]}));
    post.mockResolvedValue(reply({isFavorite: true}));
    del.mockResolvedValue(reply({isFavorite: false}));

    await expect(tripsApi.favorites()).resolves.toEqual([{_id: 't1'}]);
    await expect(tripsApi.addFavorite('t1')).resolves.toEqual({isFavorite: true});
    await expect(tripsApi.removeFavorite('t1')).resolves.toEqual({isFavorite: false});

    expect(get).toHaveBeenCalledWith('/trip-plan/favorites');
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/favorite');
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/favorite');
  });

  it('public posts: detail carries the like state, like / unlike use the like route', async () => {
    get.mockResolvedValue(reply({tripDatas: {location: 'x'}, likesCount: 3, liked: true}));
    post.mockResolvedValue(reply({liked: true, likesCount: 4}));
    del.mockResolvedValue(reply({liked: false, likesCount: 3}));

    await expect(tripsApi.getPublic('t1')).resolves.toEqual({location: 'x', likesCount: 3, liked: true});
    await expect(tripsApi.likePublic('t1')).resolves.toEqual({liked: true, likesCount: 4});
    await expect(tripsApi.unlikePublic('t1')).resolves.toEqual({liked: false, likesCount: 3});

    expect(get).toHaveBeenCalledWith('/public-trip/t1');
    expect(post).toHaveBeenCalledWith('/public-trip/t1/like');
    expect(del).toHaveBeenCalledWith('/public-trip/t1/like');
  });

  it('public posts: detail carries the saved state, save / unsave / list use the save routes', async () => {
    get.mockResolvedValueOnce(reply({tripDatas: {location: 'x'}, likesCount: 3, liked: true, saved: true}));
    post.mockResolvedValue(reply({saved: true}));
    del.mockResolvedValue(reply({saved: false}));

    await expect(tripsApi.getPublic('t1')).resolves.toEqual({location: 'x', likesCount: 3, liked: true, saved: true});
    await expect(tripsApi.savePost('t1')).resolves.toEqual({saved: true});
    await expect(tripsApi.unsavePost('t1')).resolves.toEqual({saved: false});
    expect(post).toHaveBeenCalledWith('/public-trip/t1/save');
    expect(del).toHaveBeenCalledWith('/public-trip/t1/save');

    get.mockResolvedValueOnce(reply({page: 2, limit: 12, total: 13, items: [{_id: 't1'}]}));
    await expect(tripsApi.savedPosts(2)).resolves.toEqual({page: 2, limit: 12, total: 13, items: [{_id: 't1'}]});
    expect(get).toHaveBeenLastCalledWith('/user/saved-posts', {params: {page: 2}});
  });

  it('duplicate posts to the duplicate route', async () => {
    post.mockResolvedValue(reply({tripId: 't2', nameTrip: 'x (bản sao)'}));

    await expect(tripsApi.duplicate('t1')).resolves.toEqual({tripId: 't2', nameTrip: 'x (bản sao)'});
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/duplicate');
  });

  it('exportPdf asks for the PDF as a blob in the chosen language', async () => {
    const blob = new Blob(['%PDF']);
    get.mockResolvedValue(reply(blob));

    await expect(tripsApi.exportPdf('t1', 'en')).resolves.toBe(blob);
    expect(get).toHaveBeenCalledWith('/trip-plan/t1/export-pdf', {params: {lang: 'en'}, responseType: 'blob'});
  });

  it('share status / enable / disable call the owner endpoints', async () => {
    const status = {isShared: true, permission: 'view', shareToken: 'tok', sharedAt: null};
    get.mockResolvedValue(reply(status));
    post.mockResolvedValue(reply(status));
    del.mockResolvedValue(reply({...status, isShared: false}));

    await expect(tripsApi.shareStatus('t1')).resolves.toEqual(status);
    await expect(tripsApi.enableShare('t1')).resolves.toEqual(status);
    await expect(tripsApi.disableShare('t1')).resolves.toMatchObject({isShared: false});
    expect(get).toHaveBeenCalledWith('/trip-plan/t1/share');
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/share');
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/share');
  });

  it('notes: list / add / update / remove call the owner endpoints and unwrap the note', async () => {
    const put = vi.spyOn(api, 'put');
    get.mockResolvedValue(reply({notes: [{_id: 'n1'}]}));
    post.mockResolvedValue(reply({note: {_id: 'n2'}}));
    put.mockResolvedValue(reply({note: {_id: 'n1', content: 'new'}}));
    del.mockResolvedValue(reply({message: 'ok'}));

    await expect(tripsApi.notes('t1')).resolves.toEqual([{_id: 'n1'}]);
    await expect(tripsApi.addNote('t1', 'hi')).resolves.toEqual({_id: 'n2'});
    await expect(tripsApi.updateNote('t1', 'n1', 'new')).resolves.toMatchObject({content: 'new'});
    await expect(tripsApi.removeNote('t1', 'n1')).resolves.toEqual({message: 'ok'});
    expect(get).toHaveBeenCalledWith('/trip-plan/t1/notes');
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/notes', {content: 'hi'});
    expect(put).toHaveBeenCalledWith('/trip-plan/t1/notes/n1', {content: 'new'});
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/notes/n1');
  });

  it('AI edit: propose unwraps the proposal, apply sends only its id, reject deletes it', async () => {
    const proposal = {id: 'p1', days: [{title: 'x'}]};
    post.mockResolvedValueOnce(reply({proposal})).mockResolvedValueOnce(reply({message: 'ok'}));
    del.mockResolvedValue(reply({message: 'gone'}));

    await expect(tripsApi.proposeAiEdit('t1', 'more food')).resolves.toEqual(proposal);
    await expect(tripsApi.applyAiEdit('t1', 'p1')).resolves.toEqual({message: 'ok'});
    await expect(tripsApi.rejectAiEdit('t1', 'p1')).resolves.toEqual({message: 'gone'});
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/ai-edit', {instruction: 'more food'});
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/ai-edit/apply', {proposalId: 'p1'});
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/ai-edit/p1');
  });

  it('day regeneration: propose posts the day (and the request when given), apply sends only the proposal id, reject deletes it', async () => {
    const result = {proposal: {id: 'p1', dayId: 'd1'}};
    post.mockResolvedValueOnce(reply(result)).mockResolvedValueOnce(reply(result)).mockResolvedValueOnce(reply({message: 'ok'}));
    del.mockResolvedValue(reply({message: 'gone'}));

    await expect(tripsApi.proposeDayRegeneration('t1', 'd1')).resolves.toEqual(result);
    await expect(tripsApi.proposeDayRegeneration('t1', 'd1', 'more food')).resolves.toEqual(result);
    await expect(tripsApi.applyDayRegeneration('t1', 'p1')).resolves.toEqual({message: 'ok'});
    await expect(tripsApi.rejectDayRegeneration('t1', 'p1')).resolves.toEqual({message: 'gone'});
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/day-regeneration', {dayId: 'd1'});
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/day-regeneration', {dayId: 'd1', instruction: 'more food'});
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/day-regeneration/apply', {proposalId: 'p1'});
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/day-regeneration/p1');
  });

  it('route optimization: propose posts the day, apply sends only the proposal id, reject deletes it', async () => {
    const result = {proposalId: 'p1', improved: true};
    post.mockResolvedValueOnce(reply(result)).mockResolvedValueOnce(reply({message: 'ok'}));
    del.mockResolvedValue(reply({message: 'gone'}));

    await expect(tripsApi.proposeRoute('t1', 'd1')).resolves.toEqual(result);
    await expect(tripsApi.applyRoute('t1', 'p1')).resolves.toEqual({message: 'ok'});
    await expect(tripsApi.rejectRoute('t1', 'p1')).resolves.toEqual({message: 'gone'});
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/route-optimization', {dayId: 'd1'});
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/route-optimization/apply', {proposalId: 'p1'});
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/route-optimization/p1');
  });

  it('budget estimate: get/estimate/update unwrap the estimate and hit the budget-estimate endpoint', async () => {
    const put = vi.spyOn(api, 'put');
    const estimate = {id: 'e1', isEstimate: true, total: 10};
    get.mockResolvedValueOnce(reply({estimate})).mockResolvedValueOnce(reply({estimate: null}));
    post.mockResolvedValue(reply({estimate}));
    put.mockResolvedValue(reply({estimate: {...estimate, total: 20}}));

    await expect(tripsApi.budgetEstimate('t1')).resolves.toEqual(estimate);
    await expect(tripsApi.budgetEstimate('t1')).resolves.toBeNull();
    await expect(tripsApi.estimateBudget('t1', {travelers: 2, spendingLevel: 'budget'})).resolves.toEqual(estimate);
    await expect(tripsApi.updateBudgetEstimate('t1', [{key: 'food', amount: 5}])).resolves.toMatchObject({total: 20});
    expect(get).toHaveBeenCalledWith('/trip-plan/t1/budget-estimate');
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/budget-estimate', {travelers: 2, spendingLevel: 'budget'});
    expect(put).toHaveBeenCalledWith('/trip-plan/t1/budget-estimate', {categories: [{key: 'food', amount: 5}]});
  });

  it('getShared reads the public endpoint and unwraps the trip', async () => {
    get.mockResolvedValue(reply({tripDatas: {location: 'Đà Lạt'}}));

    await expect(tripsApi.getShared('a_b-c')).resolves.toEqual({location: 'Đà Lạt'});
    expect(get).toHaveBeenCalledWith('/shared/a_b-c');
  });

  it('generate maps the form to the backend fields', async () => {
    post.mockResolvedValue(reply({data: {plan1: {}}}));

    await expect(tripsApi.generate(params)).resolves.toEqual({plan1: {}});
    expect(post).toHaveBeenCalledWith('/trip-plan/', {
      location: 'Lâm Đồng',
      numberOfPeople: 2,
      budget: 'Dưới 2.000.000 VND',
      interest: ['Lịch sử'],
      userLocation: 'Quận 1',
      numberOfDay: 3,
      startDate: params.startDate,
      endDate: params.endDate,
      note: 'Hồ Xuân Hương',
    });
  });

  it('generate returns null without plans', async () => {
    post.mockResolvedValue(reply({message: 'An error occurred'}));
    await expect(tripsApi.generate(params)).resolves.toBeNull();
  });

  it('save sends the chosen days', async () => {
    post.mockResolvedValue(reply({tripId: 't9'}));
    const days = [{title: 'Ngày 1'}];

    await expect(tripsApi.save(params, 'Đà Lạt', days)).resolves.toEqual({tripId: 't9'});
    expect(post).toHaveBeenCalledWith('/trip-plan/save-trip', {
      jsonTrip: days,
      location: 'Lâm Đồng',
      startDate: params.startDate,
      endDate: params.endDate,
      nameTrip: 'Đà Lạt',
    });
  });

  it('checkProgress / complete', async () => {
    post.mockResolvedValueOnce(reply({distance: 40, message: 'ok'})).mockResolvedValueOnce(reply({message: 'done'}));

    await expect(challengeApi.checkProgress('c1', 11.9, 108.4)).resolves.toEqual({distance: 40, message: 'ok'});
    await challengeApi.complete('c1', 'http://img');

    expect(post.mock.calls).toEqual([
      ['/challenge/checkProgress', {chaId: 'c1', lat: 11.9, lng: 108.4}],
      ['/challenge/updateProgress', {chaId: 'c1', imageUrl: 'http://img'}],
    ]);
  });
});
