import {useTranslation} from 'react-i18next';
import type {SuspensionNotice} from '../suspension';

// What a suspended user is told on the login page: why, until when (or no end date), and that nothing was deleted.
export default function SuspendedNotice({notice}: {notice: SuspensionNotice}) {
  const {t, i18n} = useTranslation();
  const until = notice.until ? new Intl.DateTimeFormat(i18n.language, {dateStyle: 'medium', timeStyle: 'short'}).format(new Date(notice.until)) : null;

  return (
    <div role="alert" className="mb-4 space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-semibold">{t('auth.suspended.title')}</p>
      <p>{notice.reason ? t('auth.suspended.reason', {reason: notice.reason}) : t('auth.suspended.noReason')}</p>
      <p>{until ? t('auth.suspended.until', {date: until}) : t('auth.suspended.indefinite')}</p>
      <p className="text-amber-800">{t('auth.suspended.kept')}</p>
    </div>
  );
}
