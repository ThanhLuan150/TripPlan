import type {AxiosRequestConfig, AxiosResponse} from 'axios';
import {
  api,
  apiMessage,
  errorText,
  clearPendingNotice,
  isPermissionDenied,
  setOnUnauthorized,
  suspensionNotice,
  takePendingNotice,
} from '../src/lib/apiClient';
import {clearSession, getAccessToken, saveSession} from '../src/store/session';

type Reply = Partial<AxiosResponse> & {status: number};

// Replaces the network: the adapter answers with `reply` (2xx resolves, others reject like axios).
const respondWith = (reply: Reply) => {
  const seen: AxiosRequestConfig[] = [];
  api.defaults.adapter = async config => {
    seen.push(config);
    const res = {data: {}, headers: {}, statusText: '', config, ...reply};
    if (reply.status >= 200 && reply.status < 300) {
      return res as AxiosResponse;
    }
    const err: any = new Error(`status ${reply.status}`);
    err.config = config;
    err.response = res;
    throw err;
  };
  return seen;
};

beforeEach(async () => {
  await clearSession();
  setOnUnauthorized(() => {});
});

describe('request interceptor', () => {
  it('sends no Authorization without a session', async () => {
    const seen = respondWith({status: 200});
    await api.get('/home');
    expect(seen[0].headers?.Authorization).toBeUndefined();
  });

  it('sends the saved token as Bearer', async () => {
    await saveSession({accessToken: 'abc', data: {}});
    const seen = respondWith({status: 200});
    await api.get('/home');
    expect(seen[0].headers?.Authorization).toBe('Bearer abc');
  });

  it('keeps an Authorization the caller set', async () => {
    await saveSession({accessToken: 'abc', data: {}});
    const seen = respondWith({status: 200});
    await api.get('/home', {headers: {Authorization: 'Bearer other'}});
    expect(seen[0].headers?.Authorization).toBe('Bearer other');
  });
});

describe('response interceptor', () => {
  it('stores a refreshed access token', async () => {
    await saveSession({accessToken: 'old', data: {}});
    respondWith({status: 200, headers: {authorization: 'Bearer fresh'}});
    await api.get('/home');
    expect(getAccessToken()).toBe('fresh');
  });

  it('ignores an Authorization header that is not a Bearer token', async () => {
    await saveSession({accessToken: 'old', data: {}});
    respondWith({status: 200, headers: {authorization: 'Basic x'}});
    await api.get('/home');
    expect(getAccessToken()).toBe('old');
  });

  it('on 401 of a signed-in request clears the session and signs out', async () => {
    const out = jest.fn();
    setOnUnauthorized(out);
    await saveSession({accessToken: 'abc', data: {}});
    respondWith({status: 401});
    await expect(api.get('/trip-plan/get-trip')).rejects.toBeTruthy();
    expect(getAccessToken()).toBeNull();
    expect(out).toHaveBeenCalledTimes(1);
  });

  it('on 401 of an /auth/ call (wrong password) keeps the session', async () => {
    const out = jest.fn();
    setOnUnauthorized(out);
    await saveSession({accessToken: 'abc', data: {}});
    respondWith({status: 401});
    await expect(api.post('/auth/login', {})).rejects.toBeTruthy();
    expect(getAccessToken()).toBe('abc');
    expect(out).not.toHaveBeenCalled();
  });

  it('on 401 without a token does not sign out', async () => {
    const out = jest.fn();
    setOnUnauthorized(out);
    respondWith({status: 401});
    await expect(api.get('/home')).rejects.toBeTruthy();
    expect(out).not.toHaveBeenCalled();
  });

  it('passes other errors through', async () => {
    respondWith({status: 500});
    await expect(api.get('/home')).rejects.toMatchObject({
      response: {status: 500},
    });
  });
});

describe('suspended account (ADMIN-006)', () => {
  const body = {message: 'The account has been suspended', code: 'ACCOUNT_SUSPENDED', reason: 'Spam', until: '2099-01-01T10:00:00.000Z'};

  afterEach(() => clearPendingNotice());

  it('reads the notice of a suspension answer, and nothing else', () => {
    expect(suspensionNotice({response: {status: 403, data: body}})).toEqual({reason: 'Spam', until: body.until});
    expect(suspensionNotice({response: {status: 403, data: {code: 'ACCOUNT_SUSPENDED'}}})).toEqual({reason: '', until: null});
    expect(suspensionNotice({response: {status: 403, data: {message: 'Permission denied'}}})).toBeNull();
    expect(suspensionNotice({response: {status: 401, data: body}})).toBeNull();
    expect(suspensionNotice(new Error('x'))).toBeNull();
  });

  it('errorText explains why and until when, or that there is no end date', () => {
    const text = errorText({response: {status: 403, data: body}});
    expect(text).toContain('Spam');
    expect(text.split('\n')).toHaveLength(4);
    const indefinite = errorText({response: {status: 403, data: {...body, until: null, reason: ''}}});
    expect(indefinite).not.toContain('Spam');
    expect(indefinite).not.toBe(text);
  });

  it('signs out a session that a suspension ended and keeps the notice for the sign-in screen', async () => {
    await saveSession({accessToken: 'tok', data: {username: 'luan'}} as any);
    const out = jest.fn();
    setOnUnauthorized(out);
    respondWith({status: 403, data: body});

    await expect(api.get('/trip-plan/get-trip')).rejects.toBeTruthy();

    expect(getAccessToken()).toBeNull();
    expect(out).toHaveBeenCalled();
    expect(takePendingNotice()).toEqual({reason: 'Spam', until: body.until});
    expect(takePendingNotice()).toBeNull();
  });

  it('a suspended sign-in (auth route) is not a sign-out', async () => {
    const out = jest.fn();
    setOnUnauthorized(out);
    respondWith({status: 403, data: body});

    await expect(api.post('/auth/login', {})).rejects.toBeTruthy();

    expect(out).not.toHaveBeenCalled();
    expect(takePendingNotice()).toBeNull();
  });
});

describe('error helpers', () => {
  it('apiMessage reads the backend message', () => {
    expect(apiMessage({response: {data: {message: 'Nope'}}})).toBe('Nope');
    expect(apiMessage({response: {data: {}}})).toBeUndefined();
    expect(apiMessage(undefined)).toBeUndefined();
  });

  it('errorText prefers the backend message', () => {
    expect(errorText({response: {data: {message: 'Nope'}}})).toBe('Nope');
  });

  it('a 403 is a revoked permission: translated text instead of the English one of the backend', () => {
    const denied = {response: {status: 403, data: {message: 'Permission denied'}}};
    expect(isPermissionDenied(denied)).toBe(true);
    expect(isPermissionDenied({response: {status: 401}})).toBe(false);
    expect(isPermissionDenied(new Error('Network Error'))).toBe(false);
    // another 403 keeps its own message
    const suspended = {response: {status: 403, data: {message: 'This account is suspended'}}};
    expect(isPermissionDenied(suspended)).toBe(false);
    expect(errorText(suspended)).toBe('This account is suspended');
    expect(errorText(denied)).not.toBe('Permission denied');
    expect(errorText(denied)).toBeTruthy();
  });

  it('errorText falls back to a generic or a network message', () => {
    const generic = errorText({response: {data: {}}});
    const network = errorText(new Error('Network Error'));
    expect(generic).toBeTruthy();
    expect(network).toBeTruthy();
    expect(generic).not.toBe(network);
  });
});
