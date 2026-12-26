// AI-012: the calls the app makes.
import {afterEach, describe, expect, it, vi} from 'vitest';
import * as admin from '@/features/admin/cultural/api';
import {culturalApi} from '@/features/cultural/api/culturalApi';
import {culturalError} from '@/features/cultural/errors';
import {api} from '@/lib/apiClient';
import {httpError, networkError} from '../../utils/render';

afterEach(() => vi.restoreAllMocks());

const spy = (method: 'get' | 'post' | 'put' | 'patch' | 'delete') =>
  vi.spyOn(api, method).mockResolvedValue({data: {guides: [], sources: [], guide: {}}} as never);

describe('cultural api', () => {
  it('uses the documented endpoints', async () => {
    const get = spy('get');
    const post = spy('post');
    const patch = spy('patch');
    const remove = spy('delete');
    await culturalApi.options();
    await culturalApi.tripContext('t1');
    await culturalApi.guides(true);
    await culturalApi.guide('g1');
    await culturalApi.history(2);
    await culturalApi.generate({destination: 'Hue', countryCode: 'VN', language: 'en'});
    await culturalApi.ask({destination: 'Hue', countryCode: 'VN', language: 'en', question: 'Tip?'});
    await culturalApi.save('g1', true);
    await culturalApi.removeGuide('g1');
    await culturalApi.removeQuery('q1');
    expect(get.mock.calls.map(call => call[0])).toEqual([
      '/cultural-intelligence/options',
      '/cultural-intelligence/trips/t1/context',
      '/cultural-intelligence/guides',
      '/cultural-intelligence/guides/g1',
      '/cultural-intelligence/history',
    ]);
    expect(post.mock.calls.map(call => call[0])).toEqual(['/cultural-intelligence/guides/generate', '/cultural-intelligence/questions']);
    expect(patch).toHaveBeenCalledWith('/cultural-intelligence/guides/g1', {saved: true});
    expect(remove.mock.calls.map(call => call[0])).toEqual(['/cultural-intelligence/guides/g1', '/cultural-intelligence/history/q1']);
  });

  it('uses the admin endpoints', async () => {
    const get = spy('get');
    const post = spy('post');
    const put = spy('put');
    const patch = spy('patch');
    const remove = spy('delete');
    await admin.fetchCulturalOverview(7);
    await admin.fetchCulturalSources();
    await admin.fetchCulturalContent('hidden');
    await admin.fetchCulturalGuide('g1');
    await admin.createCulturalSource({name: 'n', publisher: '', url: '', kind: 'reputable', countryCode: '', categories: [], information: 'i'});
    await admin.putCulturalSettings({enabled: false});
    await admin.updateCulturalSource('s1', {status: 'revoked'});
    await admin.moderateGuide('g1', 'hidden');
    await admin.deleteCulturalSource('s1');
    await admin.deleteCulturalGuide('g1');
    await admin.deleteCulturalAnswer('q1');
    expect(get).toHaveBeenCalledWith('/admin/cultural', {params: {days: 7}});
    expect(get).toHaveBeenCalledWith('/admin/cultural/content', {params: {filter: 'hidden'}});
    expect(post).toHaveBeenCalledWith('/admin/cultural/sources', expect.objectContaining({name: 'n'}));
    expect(put).toHaveBeenCalledWith('/admin/cultural/settings', {enabled: false});
    expect(patch).toHaveBeenCalledWith('/admin/cultural/guides/g1', {status: 'hidden'});
    expect(remove.mock.calls.map(call => call[0])).toEqual(['/admin/cultural/sources/s1', '/admin/cultural/guides/g1', '/admin/cultural/answers/q1']);
  });

  it('turns errors into messages a person can act on', () => {
    expect(culturalError(httpError(429, {code: 'CULTURAL_RATE_LIMITED', retryAfterSeconds: 90}))).toEqual({
      key: 'cultural.errors.rateLimited',
      params: {minutes: 2},
    });
    expect(culturalError(httpError(429, {code: 'CULTURAL_RATE_LIMITED'})).params).toEqual({minutes: 1});
    expect(culturalError(httpError(503, {code: 'CULTURAL_DISABLED'})).key).toBe('cultural.errors.disabled');
    expect(culturalError(httpError(503, {code: 'AI_BUSY'})).key).toBe('cultural.errors.provider');
    expect(culturalError(networkError()).key).toMatch(/^common\./);
    expect(culturalError(httpError(404)).key).toBe('cultural.errors.notFound');
    expect(culturalError(httpError(500)).key).toBe('cultural.errors.generic');
    expect(culturalError(undefined).key).toBe('cultural.errors.generic');
  });
});
