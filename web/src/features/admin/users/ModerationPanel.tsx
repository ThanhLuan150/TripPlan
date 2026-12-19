import {useTranslation} from 'react-i18next';
import AdminEmptyState from '../components/AdminEmptyState';
import AdminStatusBadge from '../components/AdminStatusBadge';
import {useAdminFormat} from '../hooks/useAdminFormat';
import type {AdminSuspension, AdminTone, SuspensionKind} from '../types';
import {IoShieldCheckmarkOutline} from 'react-icons/io5';

const tone: Record<SuspensionKind, AdminTone> = {suspend: 'danger', restore: 'success', expire: 'info'};

// Moderation history of an account: every suspension, restoration and automatic end, newest first.
// Rows are only read here: the history is never edited or removed.
export default function ModerationPanel({history}: {history: AdminSuspension[]}) {
  const {t} = useTranslation();
  const format = useAdminFormat();

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="text-sm font-semibold text-slate-900">{t('admin.users.moderation.title')}</h2>
      {history.length === 0 ? (
        <AdminEmptyState icon={IoShieldCheckmarkOutline} title={t('admin.users.moderation.empty')} />
      ) : (
        <ol className="mt-4 space-y-4" aria-label={t('admin.users.moderation.title')}>
          {history.map(row => (
            <li key={row.id} className="rounded-lg border border-slate-100 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <AdminStatusBadge tone={tone[row.kind]}>{t(`admin.users.moderation.${row.kind}`)}</AdminStatusBadge>
                {row.kind === 'suspend' && (
                  <span className="text-xs text-slate-600">
                    {row.until ? t('admin.users.moderation.until', {date: format.dateTime(row.until)}) : t('admin.users.moderation.indefinite')}
                    {row.days ? ` · ${t('admin.users.moderation.days', {count: row.days})}` : ''}
                  </span>
                )}
                <span className="ml-auto text-xs text-slate-500" title={format.dateTime(row.at)}>
                  {format.dateTime(row.at)}
                </span>
              </div>
              {row.reason && (
                <p className="mt-2 text-sm text-slate-800">
                  <span className="text-slate-500">{t(row.kind === 'restore' ? 'admin.users.moderation.note' : 'admin.users.moderation.reason')}: </span>
                  {row.reason}
                </p>
              )}
              <p className="mt-1 text-xs text-slate-500">
                {t('admin.users.moderation.by', {name: row.actor === 'system' || !row.actor ? t('admin.users.moderation.system') : row.actor})}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
