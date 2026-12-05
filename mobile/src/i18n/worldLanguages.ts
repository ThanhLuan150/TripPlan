// Languages the AI translates the app into (backend: utils/worldLanguages.js), on top of the ones shipped
// in the app (i18n/index.ts). [code, country of the flag, name in the language itself].
// The names are written here because React Native's JS engine has no Intl.DisplayNames.
const LIST: [string, string, string][] = [
  ['af', 'ZA', 'Afrikaans'], ['am', 'ET', 'አማርኛ'], ['ar', 'SA', 'العربية'], ['az', 'AZ', 'Azərbaycanca'],
  ['be', 'BY', 'Беларуская'], ['bg', 'BG', 'Български'], ['bn', 'BD', 'বাংলা'], ['bs', 'BA', 'Bosanski'],
  ['ca', 'ES', 'Català'], ['ceb', 'PH', 'Cebuano'], ['cs', 'CZ', 'Čeština'], ['cy', 'GB', 'Cymraeg'],
  ['da', 'DK', 'Dansk'], ['de', 'DE', 'Deutsch'], ['el', 'GR', 'Ελληνικά'], ['es', 'ES', 'Español'],
  ['et', 'EE', 'Eesti'], ['eu', 'ES', 'Euskara'], ['fa', 'IR', 'فارسی'], ['fi', 'FI', 'Suomi'],
  ['fil', 'PH', 'Filipino'], ['ga', 'IE', 'Gaeilge'], ['gl', 'ES', 'Galego'], ['gu', 'IN', 'ગુજરાતી'],
  ['ha', 'NG', 'Hausa'], ['he', 'IL', 'עברית'], ['hi', 'IN', 'हिन्दी'], ['hr', 'HR', 'Hrvatski'],
  ['hu', 'HU', 'Magyar'], ['hy', 'AM', 'Հայերեն'], ['id', 'ID', 'Bahasa Indonesia'], ['ig', 'NG', 'Igbo'],
  ['is', 'IS', 'Íslenska'], ['it', 'IT', 'Italiano'], ['jv', 'ID', 'Basa Jawa'], ['ka', 'GE', 'ქართული'],
  ['kk', 'KZ', 'Қазақша'], ['km', 'KH', 'ខ្មែរ'], ['kn', 'IN', 'ಕನ್ನಡ'], ['ku', 'IQ', 'Kurdî'],
  ['ky', 'KG', 'Кыргызча'], ['lb', 'LU', 'Lëtzebuergesch'], ['lo', 'LA', 'ລາວ'], ['lt', 'LT', 'Lietuvių'],
  ['lv', 'LV', 'Latviešu'], ['mg', 'MG', 'Malagasy'], ['mk', 'MK', 'Македонски'], ['ml', 'IN', 'മലയാളം'],
  ['mn', 'MN', 'Монгол'], ['mr', 'IN', 'मराठी'], ['ms', 'MY', 'Bahasa Melayu'], ['mt', 'MT', 'Malti'],
  ['my', 'MM', 'မြန်မာ'], ['ne', 'NP', 'नेपाली'], ['nl', 'NL', 'Nederlands'], ['no', 'NO', 'Norsk'],
  ['pa', 'IN', 'ਪੰਜਾਬੀ'], ['pl', 'PL', 'Polski'], ['ps', 'AF', 'پښتو'], ['pt', 'PT', 'Português'],
  ['ro', 'RO', 'Română'], ['ru', 'RU', 'Русский'], ['rw', 'RW', 'Kinyarwanda'], ['sd', 'PK', 'سنڌي'],
  ['si', 'LK', 'සිංහල'], ['sk', 'SK', 'Slovenčina'], ['sl', 'SI', 'Slovenščina'], ['sn', 'ZW', 'ChiShona'],
  ['so', 'SO', 'Soomaali'], ['sq', 'AL', 'Shqip'], ['sr', 'RS', 'Српски'], ['su', 'ID', 'Basa Sunda'],
  ['sv', 'SE', 'Svenska'], ['sw', 'KE', 'Kiswahili'], ['ta', 'IN', 'தமிழ்'], ['te', 'IN', 'తెలుగు'],
  ['tg', 'TJ', 'Тоҷикӣ'], ['th', 'TH', 'ไทย'], ['ti', 'ER', 'ትግርኛ'], ['tk', 'TM', 'Türkmençe'],
  ['tr', 'TR', 'Türkçe'], ['ug', 'CN', 'ئۇيغۇرچە'], ['uk', 'UA', 'Українська'], ['ur', 'PK', 'اردو'],
  ['uz', 'UZ', 'Oʻzbekcha'], ['xh', 'ZA', 'isiXhosa'], ['yo', 'NG', 'Yorùbá'], ['zu', 'ZA', 'isiZulu'],
];

// Regional-indicator letters of the country code make its flag emoji.
export const flagEmoji = (country: string) =>
  String.fromCodePoint(
    ...[...country.slice(0, 2).toUpperCase()].map(c => 0x1f1a5 + c.charCodeAt(0)),
  );

export const AI_LANGUAGES = LIST.map(([code, country, label]) => ({
  code,
  label,
  flag: flagEmoji(country),
  locale: code,
}));
