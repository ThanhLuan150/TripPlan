import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import vi from '@/locales/vi.json';
import en from '@/locales/en.json';
import {API_URL} from './config';
import {aiLanguages} from './worldLanguages';

// To add a language: create locales/<code>.json (any subset of en.json: a missing key shows the English text),
// add it to `languages` and to `lazyLocales`. Only vi and en are in the main bundle; the others are
// downloaded the first time they are chosen.
export const languages = [
  {code: 'vi', label: 'Tiếng Việt', short: 'VI', locale: 'vi-VN', dir: 'ltr'},
  {code: 'en', label: 'English', short: 'EN', locale: 'en-US', dir: 'ltr'},
  {code: 'zh', label: '中文', short: 'ZH', locale: 'zh-CN', dir: 'ltr'},
  {code: 'ja', label: '日本語', short: 'JA', locale: 'ja-JP', dir: 'ltr'},
  {code: 'ko', label: '한국어', short: 'KO', locale: 'ko-KR', dir: 'ltr'},
  {code: 'fr', label: 'Français', short: 'FR', locale: 'fr-FR', dir: 'ltr'},
] as const;

export type LanguageCode = (typeof languages)[number]['code'];

// Every language of the picker: the ones shipped in the app, then the ones the AI translates on demand.
export const allLanguages: ReadonlyArray<{
  code: string;
  label: string;
  short: string;
  locale: string;
  dir: string;
  country?: string;
}> = [...languages, ...aiLanguages];

const aiCodes = new Set<string>(aiLanguages.map(l => l.code));

const lazyLocales: Record<string, () => Promise<{default: object}>> = {
  zh: () => import('@/locales/zh.json'),
  ja: () => import('@/locales/ja.json'),
  ko: () => import('@/locales/ko.json'),
  fr: () => import('@/locales/fr.json'),
};

// BCP 47 tag for Intl / toLocaleString of a language code ('vi' -> 'vi-VN'; unknown -> Vietnamese).
export const intlLocale = (lng?: string) =>
  allLanguages.find(l => l.code === lng?.split('-')[0])?.locale ?? 'vi-VN';

// --- languages translated by the AI (the backend makes each one once and keeps it) ---
type AiStatus = 'pending' | 'failed';
const aiStatus = new Map<string, AiStatus>();
const listeners = new Set<() => void>();
const setAiStatus = (code: string, status?: AiStatus) => {
  if (status) {
    aiStatus.set(code, status);
  } else {
    aiStatus.delete(code);
  }
  listeners.forEach(listener => listener());
};
export const subscribeAiStatus = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
// 'pending' while the AI translates the language (English shows meanwhile), 'failed' when it could not.
export const aiLanguageStatus = (code?: string) => (code ? aiStatus.get(code) : undefined);

export const POLL_MS = 5000;
const MAX_POLLS = 120;

type AiResult = {texts?: object; pending?: boolean};
const fetchAiTexts = async (code: string): Promise<AiResult> => {
  const response = await fetch(`${API_URL}/i18n/web/${code}`);
  if (response.status === 200) {
    return {texts: (await response.json()).data};
  }
  return {pending: response.status === 202};
};

// Asks again until the AI is done, then adds the texts and redraws the app.
const pollAiTexts = (code: string, attempt = 0) => {
  setTimeout(() => {
    fetchAiTexts(code)
      .then(result => {
        if (result.texts) {
          i18n.addResourceBundle(code, 'translation', result.texts, true, true);
          setAiStatus(code);
          if (i18n.resolvedLanguage === code || i18n.language === code) {
            i18n.changeLanguage(code);
          }
        } else if (result.pending && attempt < MAX_POLLS) {
          pollAiTexts(code, attempt + 1);
        } else {
          setAiStatus(code, 'failed');
        }
      })
      .catch(() => setAiStatus(code, 'failed'));
  }, POLL_MS);
};

const loadAiLanguage = (code: string, done: (error: unknown, data?: object) => void) => {
  setAiStatus(code, 'pending');
  fetchAiTexts(code)
    .then(result => {
      if (result.texts) {
        setAiStatus(code);
        done(null, result.texts);
        return;
      }
      done(null, {});
      if (result.pending) {
        pollAiTexts(code);
      } else {
        setAiStatus(code, 'failed');
      }
    })
    .catch(() => {
      setAiStatus(code, 'failed');
      done(null, {});
    });
};

// Tries again a language the AI could not translate.
export const retryAiLanguage = (code: string) => i18n.reloadResources(code).then(() => i18n.changeLanguage(code));

// Loads a language file when i18next asks for a language that is not bundled.
const lazyBackend = {
  type: 'backend' as const,
  init() {},
  read(lng: string, _ns: string, done: (error: unknown, data?: object) => void) {
    const load = lazyLocales[lng];
    if (!load) {
      if (aiCodes.has(lng)) {
        loadAiLanguage(lng, done);
      } else {
        done(null, {});
      }
      return;
    }
    load().then(module => done(null, module.default), error => done(error));
  },
};

i18n
  .use(lazyBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      vi: {translation: vi},
      en: {translation: en},
    },
    partialBundledLanguages: true,
    // English text for a key a language has not translated yet; Vietnamese is the app's default.
    fallbackLng: {
      ...Object.fromEntries(allLanguages.filter(l => l.code !== 'vi' && l.code !== 'en').map(l => [l.code, ['en', 'vi']])),
      en: ['vi'],
      default: ['vi'],
    },
    supportedLngs: allLanguages.map(l => l.code),
    load: 'languageOnly',
    interpolation: {escapeValue: false},
    // no promotional console message from i18next (browser console, test output)
    showSupportNotice: false,
    // Vietnamese unless the user picked another language (saved in localStorage)
    detection: {
      order: ['localStorage'],
      lookupLocalStorage: 'aloca.lang',
      caches: ['localStorage'],
    },
  });

const syncHtmlLang = (lng: string) => {
  const code = lng.split('-')[0];
  document.documentElement.lang = code;
  document.documentElement.dir = allLanguages.find(l => l.code === code)?.dir ?? 'ltr';
};
syncHtmlLang(i18n.resolvedLanguage ?? 'vi');
i18n.on('languageChanged', syncHtmlLang);

export default i18n;
