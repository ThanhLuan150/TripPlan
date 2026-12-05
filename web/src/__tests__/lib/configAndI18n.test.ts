import {act} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import i18n, {POLL_MS, aiLanguageStatus, allLanguages, intlLocale, languages} from '@/lib/i18n';

describe('config (backend URL)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  // a fresh copy of the module (the setup file already loaded one through the API client)
  const load = async () => {
    vi.resetModules();
    return (await import('@/lib/config')).API_URL;
  };

  it('uses VITE_API_URL without trailing slashes', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.aloca.vn///');
    expect(await load()).toBe('https://api.aloca.vn');
  });

  it("falls back to the mobile app's server", async () => {
    vi.stubEnv('VITE_API_URL', '');
    const {ipAddress} = await import('@/lib/config');
    expect(await load()).toBe(`http://${ipAddress}:8080`);
  });
});

describe('i18n', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('vi'));
  });

  it('offers Vietnamese, English and the lazy languages, Vietnamese by default', () => {
    expect(languages.map(l => l.code)).toEqual(['vi', 'en', 'zh', 'ja', 'ko', 'fr']);
    expect(intlLocale('ja-JP')).toBe('ja-JP');
    expect(intlLocale('xx')).toBe('vi-VN');
    expect(i18n.resolvedLanguage).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');
  });

  it('switching language updates <html lang> and is remembered', async () => {
    await act(() => i18n.changeLanguage('en'));

    expect(i18n.t('common.cancel')).toBe('Cancel');
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem('aloca.lang')).toBe('en');
  });

  it('uses the language part of a regional code and falls back to Vietnamese', async () => {
    await act(() => i18n.changeLanguage('en-US'));
    expect(i18n.resolvedLanguage).toBe('en');
    expect(document.documentElement.lang).toBe('en');

    await act(() => i18n.changeLanguage('xx'));
    expect(i18n.resolvedLanguage).toBe('vi');
  });

  it('does not escape values (React does)', () => {
    expect(i18n.t('trips.list.deleteConfirm', {name: '<b>Đà Lạt</b>'})).toContain('<b>Đà Lạt</b>');
  });
});

describe('languages translated by the AI', () => {
  afterEach(async () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    await act(() => i18n.changeLanguage('vi'));
  });

  it('lists many languages, each with a country flag, right-to-left ones included', () => {
    expect(allLanguages.length).toBeGreaterThan(80);
    expect(allLanguages.find(l => l.code === 'th')).toMatchObject({label: 'ไทย', country: 'th', dir: 'ltr'});
    expect(allLanguages.find(l => l.code === 'ar')?.dir).toBe('rtl');
    expect(new Set(allLanguages.map(l => l.code)).size).toBe(allLanguages.length);
    expect(allLanguages.filter(l => !languages.some(b => b.code === l.code)).every(l => l.country)).toBe(true);
    expect(intlLocale('th')).toBe('th');
  });

  it('downloads the texts the AI made and uses them', async () => {
    const fetchMock = vi.fn().mockResolvedValue({status: 200, json: async () => ({status: 'ready', data: {common: {cancel: 'ยกเลิก'}}})});
    vi.stubGlobal('fetch', fetchMock);

    await act(() => i18n.changeLanguage('th'));

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/i18n\/web\/th$/);
    expect(i18n.t('common.cancel')).toBe('ยกเลิก');
    // a key the AI texts do not have shows English
    expect(i18n.t('common.language')).toBe('Language');
    expect(aiLanguageStatus('th')).toBeUndefined();
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('shows English while the AI translates, then switches when the texts are ready', async () => {
    vi.useFakeTimers({shouldAdvanceTime: true});
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({status: 202, json: async () => ({status: 'pending'})})
      .mockResolvedValueOnce({status: 200, json: async () => ({data: {common: {cancel: 'Batal'}}})});
    vi.stubGlobal('fetch', fetchMock);

    await act(() => i18n.changeLanguage('ms'));
    expect(aiLanguageStatus('ms')).toBe('pending');
    expect(i18n.t('common.cancel')).toBe('Cancel');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_MS + 10);
    });

    expect(i18n.t('common.cancel')).toBe('Batal');
    expect(aiLanguageStatus('ms')).toBeUndefined();
  });

  it('marks the language as failed when the backend or the AI cannot translate it', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({status: 503, json: async () => ({status: 'failed'})}));

    await act(() => i18n.changeLanguage('sw'));
    expect(aiLanguageStatus('sw')).toBe('failed');
    expect(i18n.t('common.cancel')).toBe('Cancel');

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await act(() => i18n.changeLanguage('so'));
    expect(aiLanguageStatus('so')).toBe('failed');
  });

  it('right-to-left languages turn the page around', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({status: 200, json: async () => ({data: {}})}));
    await act(() => i18n.changeLanguage('ar'));
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
  });
});
