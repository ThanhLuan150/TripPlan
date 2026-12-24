// AI-010: the calls of the API client, and the cropping of the photo.
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {foodApi} from '@/features/food/api/foodApi';
import {cropBetween, cropImage, NO_CROP, setSide} from '@/features/food/crop';
import {api} from '@/lib/apiClient';

vi.mock('@/lib/apiClient', () => ({api: {get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn()}}));

const http = vi.mocked(api);
const file = new File(['x'], 'menu.png', {type: 'image/png'});

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe('foodApi', () => {
  it('uploads the photo with the trip and reports the progress', async () => {
    http.post.mockResolvedValue({data: 'ok'});
    const progress = vi.fn();
    expect(await foodApi.analyze(file, 't1', progress)).toBe('ok');
    const [url, form, options] = http.post.mock.calls[0];
    expect(url).toBe('/food-intelligence/analyze');
    expect((form as FormData).get('tripPlanId')).toBe('t1');
    options!.onUploadProgress!({loaded: 1, total: 4} as never);
    options!.onUploadProgress!({loaded: 1} as never);
    expect(progress.mock.calls).toEqual([[25]]);
    await foodApi.analyze(file);
    expect((http.post.mock.calls[1][1] as FormData).has('tripPlanId')).toBe(false);
  });

  it('reads and changes the data of the person', async () => {
    http.get.mockResolvedValue({data: {dishes: ['d']}});
    http.post.mockResolvedValue({data: {questions: ['q']}});
    http.put.mockResolvedValue({data: 'p'});
    http.delete.mockResolvedValue({data: {}});
    await foodApi.list(2);
    expect(http.get).toHaveBeenLastCalledWith('/food-intelligence/analyses', {params: {page: 2}});
    await foodApi.list();
    await foodApi.get('a');
    await foodApi.image('a');
    expect(http.get).toHaveBeenLastCalledWith('/food-intelligence/analyses/a/image', {responseType: 'blob'});
    await foodApi.dish('d');
    await foodApi.preferences();
    expect(await foodApi.saved()).toEqual(['d']);
    expect(await foodApi.ask('d', 'q?')).toEqual(['q']);
    await foodApi.save('d');
    expect(http.post).toHaveBeenLastCalledWith('/food-intelligence/dishes/d/save');
    await foodApi.savePreferences({preferenceType: [], excludedIngredients: []});
    await foodApi.remove('a');
    expect(http.delete).toHaveBeenLastCalledWith('/food-intelligence/analyses/a');
    await foodApi.unsave('s');
    expect(http.delete).toHaveBeenLastCalledWith('/food-intelligence/saved-dishes/s');
  });
});

describe('cropping', () => {
  it('never lets two sides cross', () => {
    expect(setSide({...NO_CROP, right: 50}, 'left', 80).left).toBe(40);
    expect(setSide(NO_CROP, 'top', -5).top).toBe(0);
    expect(cropBetween({x: 90, y: 90}, {x: 10, y: -20})).toEqual({left: 10, right: 10, top: 0, bottom: 10});
    expect(cropBetween({x: 10, y: 10}, {x: 12, y: 90})).toBeNull();
  });

  const canvas = (context: unknown, blob: Blob | null) => {
    const element = {width: 0, height: 0, getContext: () => context, toBlob: (done: (b: Blob | null) => void) => done(blob)};
    vi.spyOn(document, 'createElement').mockReturnValue(element as never);
    return element;
  };

  it('cuts out the chosen part, scaled down', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({width: 8000, height: 4000, close: vi.fn()})));
    const drawImage = vi.fn();
    const out = new Blob(['y']);
    const element = canvas({fillRect: vi.fn(), drawImage}, out);
    expect(await cropImage(file, {left: 25, right: 25, top: 0, bottom: 50})).toBe(out);
    expect([element.width, element.height]).toEqual([2200, 1100]);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 2000, 0, 4000, 2000, 0, 0, 2200, 1100);
    vi.restoreAllMocks();
  });

  it('sends the photo as it is when the browser cannot cut it', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    expect(await cropImage(file, NO_CROP)).toBe(file);
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({width: 10, height: 10, close: vi.fn()})));
    canvas(null, null);
    expect(await cropImage(file, NO_CROP)).toBe(file);
    canvas({fillRect: vi.fn(), drawImage: vi.fn()}, null);
    expect(await cropImage(file, NO_CROP)).toBe(file);
    vi.stubGlobal('createImageBitmap', vi.fn(async () => Promise.reject(new Error('bad'))));
    expect(await cropImage(file, NO_CROP)).toBe(file);
    vi.restoreAllMocks();
  });
});
