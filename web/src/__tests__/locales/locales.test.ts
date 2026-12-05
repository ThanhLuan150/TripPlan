import {describe, expect, it} from 'vitest';
import vi from '@/locales/vi.json';
import en from '@/locales/en.json';
import zh from '@/locales/zh.json';
import ja from '@/locales/ja.json';
import ko from '@/locales/ko.json';
import fr from '@/locales/fr.json';

type Dict = Record<string, unknown>;

// "a.b.c" path -> string, for every string of a translation file
const flatten = (obj: Dict, prefix = ''): Record<string, string> =>
  Object.fromEntries(
    Object.entries(obj).flatMap(([k, v]) =>
      v && typeof v === 'object'
        ? Object.entries(flatten(v as Dict, `${prefix}${k}.`))
        : [[`${prefix}${k}`, v as string]],
    ),
  );

// i18next plural forms: English has "x_one" / "x_other", Vietnamese only "x".
const PLURAL = /_(zero|one|two|few|many|other)$/;
const baseKey = (key: string) => key.replace(PLURAL, '');

// {{name}} placeholders used in a string ({{count}} is optional in a singular form)
const placeholders = (text: string) =>
  [...new Set([...text.matchAll(/{{\s*(\w+)\s*}}/g)].map(m => m[1]))].filter(p => p !== 'count').sort().join();

const viStrings = flatten(vi);
const enStrings = flatten(en);
const baseKeys = (strings: Record<string, string>) => [...new Set(Object.keys(strings).map(baseKey))].sort();

describe('translations', () => {
  it('en.json and vi.json have the same keys (plural forms aside)', () => {
    const viKeys = baseKeys(viStrings);
    const enKeys = baseKeys(enStrings);

    expect(enKeys.filter(k => !viKeys.includes(k))).toEqual([]);
    expect(viKeys.filter(k => !enKeys.includes(k))).toEqual([]);
  });

  it('has no empty strings', () => {
    const empty = Object.entries({...viStrings, ...enStrings}).filter(([, v]) => typeof v !== 'string' || !v.trim());
    expect(empty).toEqual([]);
  });

  it('uses the same {{placeholders}} in both languages', () => {
    const byBase = (strings: Record<string, string>) => {
      const map: Record<string, Set<string>> = {};
      for (const [key, text] of Object.entries(strings)) {
        (map[baseKey(key)] ??= new Set()).add(placeholders(text));
      }
      return map;
    };
    const viMap = byBase(viStrings);
    const enMap = byBase(enStrings);

    const mismatches = Object.keys(viMap).filter(key => {
      const viSet = [...viMap[key]];
      const enSet = [...(enMap[key] ?? [])];
      // every form of one language must match some form of the other
      return !viSet.every(p => enSet.includes(p)) || !enSet.every(p => viSet.includes(p));
    });
    expect(mismatches).toEqual([]);
  });
});

// zh / ja / ko / fr may translate only part of en.json (the rest shows English), but never invent keys,
// leave a string empty or change its {{placeholders}}.
describe.each([
  ['zh', zh],
  ['ja', ja],
  ['ko', ko],
  ['fr', fr],
])('%s translation', (_code, file) => {
  const strings = flatten(file as Dict);

  it('only has keys that exist in en.json', () => {
    expect(Object.keys(strings).filter(k => !(k in enStrings))).toEqual([]);
  });

  it('has no empty strings and keeps the {{placeholders}}', () => {
    expect(Object.values(strings).filter(v => typeof v !== 'string' || !v.trim())).toEqual([]);
    const changed = Object.entries(strings).filter(([k, v]) => placeholders(v) !== placeholders(enStrings[k]));
    expect(changed).toEqual([]);
  });

  it('covers the core screens (nav, auth, home, assistant)', () => {
    for (const prefix of ['common.', 'nav.', 'auth.login.', 'home.', 'assistant.']) {
      expect(Object.keys(strings).some(k => k.startsWith(prefix))).toBe(true);
    }
  });
});
