import {intlLocale} from '../i18n';

export const formatDate = (d: string, lng: string) =>
  new Date(d).toLocaleDateString(intlLocale(lng));

// "5 minutes ago" / "3 days ago" in the given language; a date older than a month is written out.
export const timeAgo = (
  value: string | undefined,
  lng: string,
  now: number = Date.now(),
) => {
  const date = value ? new Date(value) : null;
  if (!date || isNaN(date.getTime())) {
    return '';
  }
  const seconds = Math.round((date.getTime() - now) / 1000);
  if (-seconds > 30 * 86400) {
    return formatDate(value as string, lng);
  }
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  const format = new Intl.RelativeTimeFormat(intlLocale(lng), {numeric: 'auto'});
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) {
      return format.format(Math.trunc(seconds / size), unit);
    }
  }
  return format.format(0, 'second');
};
