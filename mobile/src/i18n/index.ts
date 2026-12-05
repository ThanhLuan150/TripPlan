import {NativeModules, Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import vi from './vi.json';
import en from './en.json';
import zh from './zh.json';
import ja from './ja.json';
import ko from './ko.json';
import fr from './fr.json';
import {API_URL} from '../lib/config';
import {AI_LANGUAGES} from './worldLanguages';

// To add a language: create i18n/<code>.json (any subset of en.json: a missing key shows the English text),
// import it below and add it to LANGUAGES and `resources`.
export const LANGUAGES = [
  {code: 'vi', label: 'Tiếng Việt', flag: '🇻🇳', locale: 'vi-VN'},
  {code: 'en', label: 'English', flag: '🇬🇧', locale: 'en-GB'},
  {code: 'zh', label: '中文', flag: '🇨🇳', locale: 'zh-CN'},
  {code: 'ja', label: '日本語', flag: '🇯🇵', locale: 'ja-JP'},
  {code: 'ko', label: '한국어', flag: '🇰🇷', locale: 'ko-KR'},
  {code: 'fr', label: 'Français', flag: '🇫🇷', locale: 'fr-FR'},
] as const;
export type Language = string;
const KEY = 'language';

// Every language of the picker: the ones shipped in the app, then the ones the AI translates on demand.
export const ALL_LANGUAGES: ReadonlyArray<{
  code: string;
  label: string;
  flag: string;
  locale: string;
}> = [...LANGUAGES, ...AI_LANGUAGES];
const BUNDLED = new Set<string>(LANGUAGES.map(l => l.code));

export const isLanguage = (value: unknown): value is Language =>
  ALL_LANGUAGES.some(l => l.code === value);

// BCP 47 tag for Intl / toLocaleString of a language code (unknown -> Vietnamese).
export const intlLocale = (lng?: string) =>
  ALL_LANGUAGES.find(l => l.code === lng?.split('-')[0])?.locale ?? 'vi-VN';

// 'zh-Hans-CN' / 'ja_JP' -> 'zh' / 'ja'; a language the app does not have -> Vietnamese.
export const matchLanguage = (locale: string): Language => {
  const code = locale.toLowerCase().split(/[-_]/)[0];
  return isLanguage(code) ? code : 'vi';
};

const deviceLanguage = (): Language => {
  const locale: string =
    (Platform.OS === 'ios'
      ? NativeModules.SettingsManager?.settings?.AppleLocale ||
        NativeModules.SettingsManager?.settings?.AppleLanguages?.[0]
      : NativeModules.I18nManager?.localeIdentifier) || 'vi';
  return matchLanguage(locale);
};

i18n.use(initReactI18next).init({
  resources: {
    vi: {translation: vi},
    en: {translation: en},
    zh: {translation: zh},
    ja: {translation: ja},
    ko: {translation: ko},
    fr: {translation: fr},
  },
  // a language the app does not ship is loaded (and translated by the AI) by loadLanguage()
  lng: BUNDLED.has(deviceLanguage()) ? deviceLanguage() : 'vi',
  // a key a language has not translated yet shows the English text
  fallbackLng: {
    vi: ['vi'],
    en: ['en', 'vi'],
    default: ['en', 'vi'],
  },
  interpolation: {escapeValue: false},
  compatibilityJSON: 'v4',
});

// --- languages translated by the AI (the backend makes each one once and keeps it) ---
export const POLL_MS = 5000;
const MAX_POLLS = 120;
const CACHE = 'translation:';
type AiStatus = 'pending' | 'failed';
let aiState: {code: string; status: AiStatus} | null = null;
const listeners = new Set<() => void>();
const setAiState = (next: typeof aiState) => {
  aiState = next;
  listeners.forEach(listener => listener());
};
export const subscribeAiStatus = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
// 'pending' while the AI translates the current language (English shows meanwhile), 'failed' when it could not.
export const aiLanguageStatus = (code?: string): AiStatus | undefined =>
  aiState && aiState.code === code ? aiState.status : undefined;

const fetchAiTexts = async (
  code: string,
): Promise<{texts?: object; pending?: boolean}> => {
  const response = await fetch(`${API_URL}/i18n/mobile/${code}`);
  if (response.status === 200) {
    return {texts: (await response.json()).data};
  }
  return {pending: response.status === 202};
};

const applyTexts = async (code: string, texts: object) => {
  i18n.addResourceBundle(code, 'translation', texts, true, true);
  try {
    await AsyncStorage.setItem(CACHE + code, JSON.stringify(texts));
  } catch {}
  if (i18n.language === code) {
    await i18n.changeLanguage(code);
  }
};

const pollAiTexts = (code: string, attempt = 0) => {
  setTimeout(() => {
    fetchAiTexts(code)
      .then(async result => {
        if (result.texts) {
          await applyTexts(code, result.texts);
          if (aiState?.code === code) {
            setAiState(null);
          }
        } else if (result.pending && attempt < MAX_POLLS) {
          pollAiTexts(code, attempt + 1);
        } else if (aiState?.code === code) {
          setAiState({code, status: 'failed'});
        }
      })
      .catch(() => aiState?.code === code && setAiState({code, status: 'failed'}));
  }, POLL_MS);
};

// Texts of an AI language: the copy saved on the phone first (works offline), then the backend.
const loadAiLanguage = async (code: string) => {
  if (i18n.hasResourceBundle(code, 'translation')) {
    return;
  }
  try {
    const saved = await AsyncStorage.getItem(CACHE + code);
    if (saved) {
      i18n.addResourceBundle(code, 'translation', JSON.parse(saved), true, true);
      return;
    }
  } catch {}
  setAiState({code, status: 'pending'});
  try {
    const result = await fetchAiTexts(code);
    if (result.texts) {
      await applyTexts(code, result.texts);
      setAiState(null);
    } else if (result.pending) {
      pollAiTexts(code);
    } else {
      setAiState({code, status: 'failed'});
    }
  } catch {
    setAiState({code, status: 'failed'});
  }
};

// Tries again a language the AI could not translate.
export const retryAiLanguage = (code: string) => loadAiLanguage(code);

// Changes the language; one the app does not ship is translated by the AI first time (English shows meanwhile).
const applyLanguage = async (lng: Language) => {
  if (!BUNDLED.has(lng)) {
    await loadAiLanguage(lng);
  }
  await i18n.changeLanguage(lng);
};

// Saved choice wins over the device language.
export const loadLanguage = async () => {
  try {
    const saved = await AsyncStorage.getItem(KEY);
    // the saved choice, else the phone's language (any language the app or the AI has)
    const target = isLanguage(saved) ? saved : deviceLanguage();
    if (target !== i18n.language) {
      await applyLanguage(target);
    }
  } catch {}
};

export const setLanguage = async (lng: Language) => {
  await applyLanguage(lng);
  try {
    await AsyncStorage.setItem(KEY, lng);
  } catch {}
};

export default i18n;
