// AI-013: the calls the app makes and how failures are worded.
import {afterEach, describe, expect, it, vi} from 'vitest';
import * as admin from '@/features/admin/language/api';
import {languageApi} from '@/features/language/api';
import {languageError} from '@/features/language/errors';
import {api} from '@/lib/apiClient';
import {httpError, networkError} from '../../utils/render';

afterEach(() => vi.restoreAllMocks());

const spy = (method: 'get' | 'post' | 'put' | 'patch' | 'delete') =>
  vi.spyOn(api, method).mockResolvedValue({data: {session: {}, sessions: [], scenarios: [], settings: {}}} as never);
const paths = (mock: {mock: {calls: unknown[][]}}) => mock.mock.calls.map(call => call[0]);

describe('language coach api', () => {
  it('uses the documented endpoints', async () => {
    const get = spy('get');
    const post = spy('post');
    const remove = spy('delete');
    await languageApi.catalogue();
    await languageApi.session('s1');
    await languageApi.sessions(2);
    await languageApi.progress();
    await languageApi.start({scenarioId: 'a', targetLanguage: 'en', sourceLanguage: 'vi', proficiencyLevel: 'beginner'});
    await languageApi.send('s1', 'hi');
    await languageApi.complete('s1');
    await languageApi.remove('s1');
    expect(paths(get)).toEqual(['/language-coach/scenarios', '/language-coach/sessions/s1', '/language-coach/sessions', '/language-coach/progress']);
    expect(paths(post)).toEqual(['/language-coach/sessions', '/language-coach/sessions/s1/messages', '/language-coach/sessions/s1/complete']);
    expect(paths(remove)).toEqual(['/language-coach/sessions/s1']);
  });

  it('uses the admin endpoints', async () => {
    const get = spy('get');
    const post = spy('post');
    const put = spy('put');
    const patch = spy('patch');
    const remove = spy('delete');
    await admin.fetchCoachOverview(7);
    await admin.fetchScenarios();
    await admin.putCoachSettings({enabled: false});
    await admin.createScenario({} as never);
    await admin.updateScenario('a', {isActive: false});
    await admin.deleteScenario('a');
    expect(paths(get)).toEqual(['/admin/language-coach', '/admin/language-coach/scenarios']);
    expect(paths(put)).toEqual(['/admin/language-coach/settings']);
    expect(paths(post)).toEqual(['/admin/language-coach/scenarios']);
    expect(paths(patch)).toEqual(['/admin/language-coach/scenarios/a']);
    expect(paths(remove)).toEqual(['/admin/language-coach/scenarios/a']);
  });

  it.each([
    [httpError(429, {code: 'LANGUAGE_RATE_LIMITED', retryAfterSeconds: 90}), 'languageCoach.errors.rateLimited'],
    [httpError(429, {code: 'LANGUAGE_RATE_LIMITED'}), 'languageCoach.errors.rateLimited'],
    [httpError(409, {code: 'SESSION_FULL'}), 'languageCoach.errors.full'],
    [httpError(503, {code: 'AI_BUSY'}), 'languageCoach.errors.provider'],
    [networkError(), 'common.networkError'],
    [httpError(404), 'languageCoach.errors.notFound'],
    [httpError(500), 'languageCoach.errors.generic'],
  ])('words failure %#', (error, key) => {
    expect(languageError(error).key).toBe(key);
  });
});
