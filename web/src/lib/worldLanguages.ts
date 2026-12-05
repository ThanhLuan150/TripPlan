// Languages the AI translates the app into (backend: utils/worldLanguages.js), on top of the ones shipped
// in the app (lib/i18n.ts). [language code, country of the flag]. Names come from the browser in the
// language itself (Intl.DisplayNames), so no list of names to keep.
const AI_LANGUAGE_COUNTRIES: [string, string][] = [
  ['af', 'za'], ['am', 'et'], ['ar', 'sa'], ['az', 'az'], ['be', 'by'], ['bg', 'bg'], ['bn', 'bd'], ['bs', 'ba'],
  ['ca', 'es'], ['ceb', 'ph'], ['cs', 'cz'], ['cy', 'gb-wls'], ['da', 'dk'], ['de', 'de'], ['el', 'gr'], ['es', 'es'],
  ['et', 'ee'], ['eu', 'es-pv'], ['fa', 'ir'], ['fi', 'fi'], ['fil', 'ph'], ['ga', 'ie'], ['gl', 'es-ga'], ['gu', 'in'],
  ['ha', 'ng'], ['he', 'il'], ['hi', 'in'], ['hr', 'hr'], ['hu', 'hu'], ['hy', 'am'], ['id', 'id'], ['ig', 'ng'],
  ['is', 'is'], ['it', 'it'], ['jv', 'id'], ['ka', 'ge'], ['kk', 'kz'], ['km', 'kh'], ['kn', 'in'], ['ku', 'iq'],
  ['ky', 'kg'], ['lb', 'lu'], ['lo', 'la'], ['lt', 'lt'], ['lv', 'lv'], ['mg', 'mg'], ['mk', 'mk'], ['ml', 'in'],
  ['mn', 'mn'], ['mr', 'in'], ['ms', 'my'], ['mt', 'mt'], ['my', 'mm'], ['ne', 'np'], ['nl', 'nl'], ['no', 'no'],
  ['pa', 'in'], ['pl', 'pl'], ['ps', 'af'], ['pt', 'pt'], ['ro', 'ro'], ['ru', 'ru'], ['rw', 'rw'], ['sd', 'pk'],
  ['si', 'lk'], ['sk', 'sk'], ['sl', 'si'], ['sn', 'zw'], ['so', 'so'], ['sq', 'al'], ['sr', 'rs'], ['su', 'id'],
  ['sv', 'se'], ['sw', 'ke'], ['ta', 'in'], ['te', 'in'], ['tg', 'tj'], ['th', 'th'], ['ti', 'er'], ['tk', 'tm'],
  ['tr', 'tr'], ['ug', 'cn'], ['uk', 'ua'], ['ur', 'pk'], ['uz', 'uz'], ['xh', 'za'], ['yo', 'ng'], ['zu', 'za'],
];

const RTL = new Set(['ar', 'fa', 'he', 'ps', 'sd', 'ug', 'ur']);

const nativeName = (code: string) => {
  try {
    const name = new Intl.DisplayNames([code], {type: 'language'}).of(code);
    return name ? name.charAt(0).toLocaleUpperCase(code) + name.slice(1) : code;
  } catch {
    return code;
  }
};

export const aiLanguages = AI_LANGUAGE_COUNTRIES.map(([code, country]) => ({
  code,
  label: nativeName(code),
  short: code.toUpperCase(),
  locale: code,
  dir: RTL.has(code) ? 'rtl' : 'ltr',
  country,
  ai: true as const,
}));
