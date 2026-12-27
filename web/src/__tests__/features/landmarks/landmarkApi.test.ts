// AI-014: the calls the app and the admin panel make.
import {afterEach, expect, it, vi} from 'vitest';
import * as admin from '@/features/admin/landmarks/api';
import {landmarkApi} from '@/features/landmarks/api/landmarkApi';
import {api} from '@/lib/apiClient';

afterEach(() => vi.restoreAllMocks());

const spy = (method: 'get' | 'post' | 'put' | 'patch' | 'delete') =>
  vi.spyOn(api, method).mockResolvedValue({data: {landmarks: [], sources: [], saved: {}, turn: {}}} as never);

it('uses the documented endpoints', async () => {
  const get = spy('get');
  const post = spy('post');
  const put = spy('put');
  const patch = spy('patch');
  const remove = spy('delete');
  const progress = vi.fn();

  await landmarkApi.analyze(new File(['x'], 'a.png', {type: 'image/png'}), 't1', progress);
  await landmarkApi.history();
  await landmarkApi.get('r1');
  await landmarkApi.image('r1');
  await landmarkApi.saved();
  await landmarkApi.savedOne('v1');
  await landmarkApi.ask('r1', 'c1', 'Why?');
  await landmarkApi.save('r1', 'c1');
  await landmarkApi.remove('r1');
  await landmarkApi.unsave('v1');
  await admin.fetchLandmarkOverview(7);
  await admin.fetchLandmarkSources();
  await admin.putLandmarkSettings({enabled: false});
  await admin.createLandmarkSource({name: 'n', publisher: '', url: '', landmarks: ['x'], information: 'i'});
  await admin.updateLandmarkSource('s1', {status: 'revoked'});
  await admin.deleteLandmarkSource('s1');

  expect(get.mock.calls.map(call => call[0])).toEqual([
    '/landmark-recognition/history',
    '/landmark-recognition/r1',
    '/landmark-recognition/r1/image',
    '/landmark-recognition/saved',
    '/landmark-recognition/saved/v1',
    '/admin/landmarks',
    '/admin/landmarks/sources',
  ]);
  expect(post.mock.calls.map(call => call[0])).toEqual([
    '/landmark-recognition/analyze',
    '/landmark-recognition/r1/questions',
    '/landmark-recognition/r1/save',
    '/admin/landmarks/sources',
  ]);
  const [, form, config] = post.mock.calls[0] as [string, FormData, {onUploadProgress: (e: {loaded: number; total?: number}) => void}];
  expect(form.get('tripPlanId')).toBe('t1');
  config.onUploadProgress({loaded: 1, total: 4});
  config.onUploadProgress({loaded: 1});
  expect(progress.mock.calls).toEqual([[25]]);
  expect(put).toHaveBeenCalledWith('/admin/landmarks/settings', {enabled: false});
  expect(patch).toHaveBeenCalledWith('/admin/landmarks/sources/s1', {status: 'revoked'});
  expect(remove.mock.calls.map(call => call[0])).toEqual(['/landmark-recognition/r1', '/landmark-recognition/saved/v1', '/admin/landmarks/sources/s1']);
});
