// Small country flags as inline SVG (emoji flags do not render on Windows). One entry per language;
// to add a flag put its drawing (30x20 viewBox) in `flags`. Unknown codes show a globe-like grey box.
const star = 'M15 4l1.8 5.5h5.8l-4.7 3.4 1.8 5.5-4.7-3.4-4.7 3.4 1.8-5.5-4.7-3.4h5.8z';

const flags: Record<string, JSX.Element> = {
  vi: (
    <>
      <rect width="30" height="20" fill="#da251d" />
      <path d={star} fill="#ff0" transform="translate(0 -1) scale(1)" />
    </>
  ),
  en: (
    <>
      <rect width="30" height="20" fill="#012169" />
      <path d="M0 0l30 20M30 0L0 20" stroke="#fff" strokeWidth="4" />
      <path d="M0 0l30 20M30 0L0 20" stroke="#c8102e" strokeWidth="1.6" />
      <path d="M15 0v20M0 10h30" stroke="#fff" strokeWidth="6" />
      <path d="M15 0v20M0 10h30" stroke="#c8102e" strokeWidth="3.4" />
    </>
  ),
  zh: (
    <>
      <rect width="30" height="20" fill="#de2910" />
      <path d="M5 2l1.2 3.7h3.9l-3.1 2.3 1.2 3.7L5 9.4 1.9 11.7l1.2-3.7L0 5.7h3.9z" fill="#ffde00" transform="translate(2 -1) scale(.9)" />
    </>
  ),
  ja: (
    <>
      <rect width="30" height="20" fill="#fff" />
      <circle cx="15" cy="10" r="6" fill="#bc002d" />
    </>
  ),
  ko: (
    <>
      <rect width="30" height="20" fill="#fff" />
      <circle cx="15" cy="10" r="5" fill="#cd2e3a" />
      <path d="M10 10a5 5 0 0 0 10 0a2.5 2.5 0 0 0-5 0a2.5 2.5 0 0 1-5 0z" fill="#0047a0" />
      <path d="M3 3l3 2M4 2l3 2M24 16l3 2M23 17l3 2M24 3l3-2M23 4l3-2M3 17l3 2M4 16l3 2" stroke="#000" strokeWidth=".9" />
    </>
  ),
  fr: (
    <>
      <rect width="10" height="20" fill="#0055a4" />
      <rect x="10" width="10" height="20" fill="#fff" />
      <rect x="20" width="10" height="20" fill="#ef4135" />
    </>
  ),
};

export default function Flag({code, country, className = 'h-4 w-6'}: {code: string; country?: string; className?: string}) {
  // languages without a drawing here: the picture of the country (hidden when it cannot be loaded)
  if (!flags[code] && country) {
    return (
      <img
        src={`https://flagcdn.com/w40/${country}.png`}
        alt=""
        loading="lazy"
        data-flag={code}
        onError={e => (e.currentTarget.style.visibility = 'hidden')}
        className={`shrink-0 rounded-[3px] object-cover ring-1 ring-slate-200 ${className}`}
      />
    );
  }
  return (
    <svg viewBox="0 0 30 20" aria-hidden className={`shrink-0 rounded-[3px] ring-1 ring-slate-200 ${className}`} data-flag={code}>
      {flags[code] ?? <rect width="30" height="20" fill="#cbd5e1" />}
    </svg>
  );
}
