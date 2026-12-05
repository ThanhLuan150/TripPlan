import {
  CHAT_ERROR,
  CHAT_SUCCESS,
  authApi,
  challengeApi,
  chatApi,
  communityApi,
  contentApi,
  profileApi,
  rankingApi,
  tripsApi,
} from '../src/api';
import {api} from '../src/lib/apiClient';

const get = jest.spyOn(api, 'get');
const post = jest.spyOn(api, 'post');
const del = jest.spyOn(api, 'delete');
const reply = (data: unknown) => ({data} as any);

afterEach(() => {
  get.mockReset();
  post.mockReset();
  del.mockReset();
});

describe('authApi', () => {
  it('calls the auth endpoints', async () => {
    post.mockResolvedValue(reply({ok: 1}));
    await authApi.login({username: 'a', password: 'b'});
    await authApi.register({
      email: 'e',
      username: 'u',
      password: 'p',
      confirmPassword: 'p',
    });
    await authApi.forgotPassword('e');
    expect(post.mock.calls).toEqual([
      ['/auth/login', {username: 'a', password: 'b'}],
      [
        '/auth/register',
        {email: 'e', username: 'u', password: 'p', confirmPassword: 'p'},
      ],
      ['/auth/forgot-password', {email: 'e'}],
    ]);
  });

  it('login returns the response body', async () => {
    post.mockResolvedValue(reply({accessToken: 't', data: {}}));
    await expect(
      authApi.login({username: 'a', password: 'b'}),
    ).resolves.toEqual({accessToken: 't', data: {}});
  });
});

describe('tripsApi', () => {
  const params = {
    location: 'Đà Nẵng',
    quantity: 2,
    budget: '1000000',
    budgetTier: 'mid' as const,
    areaTypes: ['Lịch sử'],
    days: 3,
    startDate: '2026-01-01',
    endDate: '2026-01-03',
    note: 'n',
  };

  it('generate maps the form to the backend body', async () => {
    post.mockResolvedValue(reply({data: {a: {}}}));
    await expect(tripsApi.generate(params)).resolves.toEqual({a: {}});
    expect(post).toHaveBeenCalledWith('/trip-plan/', {
      location: 'Đà Nẵng',
      numberOfPeople: 2,
      budget: '1000000',
      interest: ['Lịch sử'],
      userLocation: null,
      numberOfDay: 3,
      startDate: '2026-01-01',
      endDate: '2026-01-03',
      note: 'n',
    });
  });

  it('generate returns null when there is no plan', async () => {
    post.mockResolvedValue(reply({}));
    await expect(tripsApi.generate(params)).resolves.toBeNull();
  });

  it('save posts the chosen days', async () => {
    post.mockResolvedValue(reply({tripId: 't1'}));
    await expect(tripsApi.save(params, 'My trip', [])).resolves.toEqual({
      tripId: 't1',
    });
    expect(post).toHaveBeenCalledWith('/trip-plan/save-trip', {
      jsonTrip: [],
      location: 'Đà Nẵng',
      startDate: '2026-01-01',
      endDate: '2026-01-03',
      nameTrip: 'My trip',
    });
  });

  it('list / get / remove', async () => {
    get.mockResolvedValueOnce(reply({dataTrip: [{_id: '1'}]}));
    await expect(tripsApi.list()).resolves.toEqual([{_id: '1'}]);
    get.mockResolvedValueOnce(reply({}));
    await expect(tripsApi.list()).resolves.toEqual([]);
    get.mockResolvedValueOnce(reply({tripDatas: {location: 'x'}}));
    await expect(tripsApi.get('7')).resolves.toEqual({location: 'x'});
    expect(get).toHaveBeenLastCalledWith('/trip-plan/get-trip/7');
    del.mockResolvedValue(reply({message: 'deleted'}));
    await expect(tripsApi.remove('7')).resolves.toEqual({message: 'deleted'});
    expect(del).toHaveBeenCalledWith('/trip-plan/7');
  });

  it('favorites: list, add and remove use the favorite routes', async () => {
    get.mockResolvedValue(reply({dataTrip: [{_id: '7'}]}));
    post.mockResolvedValue(reply({isFavorite: true}));
    del.mockResolvedValue(reply({isFavorite: false}));
    await expect(tripsApi.favorites()).resolves.toEqual([{_id: '7'}]);
    await expect(tripsApi.addFavorite('7')).resolves.toEqual({isFavorite: true});
    await expect(tripsApi.removeFavorite('7')).resolves.toEqual({isFavorite: false});
    expect(get).toHaveBeenCalledWith('/trip-plan/favorites');
    expect(post).toHaveBeenCalledWith('/trip-plan/7/favorite');
    expect(del).toHaveBeenCalledWith('/trip-plan/7/favorite');
  });

  it('public posts: detail carries the like state, like / unlike use the like route', async () => {
    get.mockResolvedValue(reply({tripDatas: {location: 'x'}, likesCount: 3, liked: true}));
    post.mockResolvedValue(reply({liked: true, likesCount: 4}));
    del.mockResolvedValue(reply({liked: false, likesCount: 3}));
    await expect(tripsApi.getPublic('7')).resolves.toEqual({location: 'x', likesCount: 3, liked: true});
    await expect(tripsApi.likePublic('7')).resolves.toEqual({liked: true, likesCount: 4});
    await expect(tripsApi.unlikePublic('7')).resolves.toEqual({liked: false, likesCount: 3});
    expect(get).toHaveBeenCalledWith('/public-trip/7');
    expect(post).toHaveBeenCalledWith('/public-trip/7/like');
    expect(del).toHaveBeenCalledWith('/public-trip/7/like');
  });

  it('public posts: detail carries the saved state, save / unsave / list use the save routes', async () => {
    get.mockResolvedValueOnce(reply({tripDatas: {location: 'x'}, likesCount: 3, liked: true, saved: true}));
    post.mockResolvedValue(reply({saved: true}));
    del.mockResolvedValue(reply({saved: false}));
    await expect(tripsApi.getPublic('7')).resolves.toEqual({location: 'x', likesCount: 3, liked: true, saved: true});
    await expect(tripsApi.savePost('7')).resolves.toEqual({saved: true});
    await expect(tripsApi.unsavePost('7')).resolves.toEqual({saved: false});
    expect(post).toHaveBeenCalledWith('/public-trip/7/save');
    expect(del).toHaveBeenCalledWith('/public-trip/7/save');

    get.mockResolvedValueOnce(reply({page: 2, limit: 12, total: 13, items: [{_id: '7'}]}));
    await expect(tripsApi.savedPosts(2)).resolves.toEqual({page: 2, limit: 12, total: 13, items: [{_id: '7'}]});
    expect(get).toHaveBeenLastCalledWith('/user/saved-posts', {params: {page: 2}});
  });

  it('share: status, enable and disable use the share route', async () => {
    const on = {isShared: true, permission: 'view', shareToken: 'tok', shareUrl: null, sharedAt: null};
    get.mockResolvedValue(reply(on));
    post.mockResolvedValue(reply(on));
    del.mockResolvedValue(reply({...on, isShared: false}));
    await expect(tripsApi.shareStatus('7')).resolves.toEqual(on);
    await expect(tripsApi.enableShare('7')).resolves.toEqual(on);
    await expect(tripsApi.disableShare('7')).resolves.toMatchObject({isShared: false});
    expect(get).toHaveBeenCalledWith('/trip-plan/7/share');
    expect(post).toHaveBeenCalledWith('/trip-plan/7/share');
    expect(del).toHaveBeenCalledWith('/trip-plan/7/share');
  });

  it('duplicate posts to the trip duplicate route', async () => {
    post.mockResolvedValue(reply({tripId: '8', nameTrip: 'x (bản sao)'}));
    await expect(tripsApi.duplicate('7')).resolves.toEqual({tripId: '8', nameTrip: 'x (bản sao)'});
    expect(post).toHaveBeenCalledWith('/trip-plan/7/duplicate');
  });
});

describe('rankingApi', () => {
  it('uses the right path per period', async () => {
    get.mockResolvedValue(reply({dataRanks: [{experience: 1}]}));
    await rankingApi.get('weekly');
    await rankingApi.get('monthly');
    await rankingApi.get('highest');
    expect(get.mock.calls.map(c => c[0])).toEqual([
      '/rankings/weekly',
      '/rankings/monthly',
      '/rankings/rankingUserHighest',
    ]);
  });

  it('returns [] without ranks', async () => {
    get.mockResolvedValue(reply({}));
    await expect(rankingApi.get('weekly')).resolves.toEqual([]);
  });
});

describe('communityApi', () => {
  it('reads the followers / following of an account and its public posts', async () => {
    const result = {items: [], page: 3, limit: 10, total: 25};
    get.mockResolvedValue(reply(result));
    await expect(communityApi.follows('u2', 'followers', 3)).resolves.toEqual(result);
    expect(get).toHaveBeenLastCalledWith('/user/u2/followers', {params: {page: 3, limit: 10}});
    await communityApi.follows('me', 'following');
    expect(get).toHaveBeenLastCalledWith('/user/me/following', {params: {page: 1, limit: 10}});
    await tripsApi.listUserPosts('u2', 2);
    expect(get).toHaveBeenLastCalledWith('/user/u2/posts', {params: {page: 2}});
  });

  it('searches people by name, page by page', async () => {
    const result = {items: [], page: 2, limit: 10, total: 12};
    get.mockResolvedValue(reply(result));
    await expect(communityApi.searchPeople('lan', 2)).resolves.toEqual(result);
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

describe('profileApi preferences', () => {
  it('reads, saves and deletes the travel preferences', async () => {
    const none = {categories: [], travelStyles: [], cuisines: [], activities: [], destinationTypes: []};
    const preferences = {...none, categories: ['food'], notes: 'x', updatedAt: null};
    const put = jest.spyOn(api, 'put').mockResolvedValue(reply({message: 'ok', preferences}));
    get.mockResolvedValue(reply({preferences}));
    del.mockResolvedValue(reply({message: 'ok', preferences}));
    await expect(profileApi.preferences()).resolves.toEqual(preferences);
    expect(get).toHaveBeenCalledWith('/user/preferences');
    await profileApi.savePreferences({...none, categories: ['food'], cuisines: ['cafe'], notes: 'x'});
    expect(put).toHaveBeenCalledWith('/user/preferences', {...none, categories: ['food'], cuisines: ['cafe'], notes: 'x'});
    await profileApi.deletePreferences();
    expect(del).toHaveBeenCalledWith('/user/preferences');
    const post = jest.spyOn(api, 'post').mockResolvedValue(reply({message: 'ok', preferences: {...none, notes: '', updatedAt: null, skipped: true}}));
    await profileApi.skipPreferences();
    expect(post).toHaveBeenCalledWith('/user/preferences/skip');
    put.mockRestore();
  });
});

describe('contentApi / profileApi', () => {
  it('reads home and videos', async () => {
    get.mockResolvedValue(reply({banners: []}));
    await expect(contentApi.home()).resolves.toEqual({banners: []});
    await contentApi.videos();
    expect(get.mock.calls.map(c => c[0])).toEqual(['/home', '/videos']);
  });

  it('updates the profile and lists notifications', async () => {
    post.mockResolvedValue(reply({ok: true}));
    await profileApi.update({
      fullname: 'a',
      phone: '1',
      address: 'x',
      image: 'i',
    });
    expect(post.mock.calls[0][0]).toBe('/user/profile');
    get.mockResolvedValueOnce(reply([{id: '1'}]));
    await expect(profileApi.notifications()).resolves.toEqual([{id: '1'}]);
    get.mockResolvedValueOnce(reply(undefined));
    await expect(profileApi.notifications()).resolves.toEqual([]);
  });
});

describe('notification preferences api', () => {
  it('reads and saves the notification preferences', async () => {
    const state = {preferences: {updates: true, tips: false, promotions: true}, mandatory: ['system']};
    get.mockResolvedValueOnce(reply(state));
    await expect(profileApi.notificationPreferences()).resolves.toEqual(state);
    expect(get).toHaveBeenLastCalledWith('/user/notification-preferences');
    const put = jest.spyOn(api, 'put').mockResolvedValue(reply({message: 'ok', ...state}));
    await profileApi.saveNotificationPreferences({tips: false});
    expect(put).toHaveBeenCalledWith('/user/notification-preferences', {tips: false});
    put.mockRestore();
  });
});

describe('challengeApi', () => {
  it('checks and completes a challenge', async () => {
    post.mockResolvedValue(reply({distance: 5}));
    await expect(challengeApi.checkProgress('c', 1, 2)).resolves.toEqual({
      distance: 5,
    });
    await challengeApi.complete('c', 'url');
    expect(post.mock.calls).toEqual([
      ['/challenge/checkProgress', {chaId: 'c', lat: 1, lng: 2}],
      ['/challenge/updateProgress', {chaId: 'c', imageUrl: 'url'}],
    ]);
  });
});

describe('chatApi', () => {
  it('exports the backend status texts', () => {
    expect(CHAT_SUCCESS).toBe('Send message successfully');
    expect(CHAT_ERROR).toBeTruthy();
  });

  it('send / list / remove', async () => {
    post.mockResolvedValue(reply({message: CHAT_SUCCESS}));
    await chatApi.send('hi', null);
    expect(post).toHaveBeenCalledWith('/chat', {message: 'hi', idChat: null});
    get.mockResolvedValueOnce(reply({data: [{_id: '1'}]}));
    await expect(chatApi.list()).resolves.toEqual([{_id: '1'}]);
    get.mockResolvedValueOnce(reply({}));
    await expect(chatApi.list()).resolves.toEqual([]);
    del.mockResolvedValue(reply({}));
    await chatApi.remove('9');
    expect(del).toHaveBeenCalledWith('/chat/9');
  });

  it('messages returns the ready-made list when the backend sends one', async () => {
    const messages = [{role: 'user', text: 'a', createdAt: '2026-01-01'}];
    get.mockResolvedValue(reply({messages}));
    await expect(chatApi.messages('1')).resolves.toBe(messages);
  });

  it('messages merges questions and responses by time', async () => {
    get.mockResolvedValue(
      reply({
        questions: [
          {content: 'q1', createdAt: '2026-01-01T10:00:00Z'},
          {content: 'q2', createdAt: '2026-01-01T10:02:00Z'},
        ],
        responses: [{content: 'r1', createdAt: '2026-01-01T10:01:00Z'}],
      }),
    );
    const out = await chatApi.messages('1');
    expect(out.map(m => [m.role, m.text])).toEqual([
      ['user', 'q1'],
      ['model', 'r1'],
      ['user', 'q2'],
    ]);
  });

  it('messages is empty when the conversation has nothing', async () => {
    get.mockResolvedValue(reply({}));
    await expect(chatApi.messages('1')).resolves.toEqual([]);
  });
});
