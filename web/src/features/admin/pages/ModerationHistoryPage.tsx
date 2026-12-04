import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {routes} from '@/app/routes';
import {IoEyeOutline, IoOpenOutline} from 'react-icons/io5';
import AdminAvatar from '../components/AdminAvatar';
import AdminCard from '../components/AdminCard';
import AdminDataTable, {type AdminColumn} from '../components/AdminDataTable';
import AdminFilter from '../components/AdminFilter';
import AdminModal from '../components/AdminModal';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminPagination from '../components/AdminPagination';
import AdminRowAction from '../components/AdminRowAction';
import AdminSearch from '../components/AdminSearch';
import AdminStatusBadge from '../components/AdminStatusBadge';
import NoResults from '../components/NoResults';
import {adminButton, adminInput, adminToolbar} from '../components/styles';
import {useAdminModerationHistory, useAdminModerationHistoryItem} from '../hooks/useAdminData';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useTableState} from '../hooks/useTableState';
import {logActionLabel, moderationReasonLabel, moderationStatusBadge, moderationTypeLabel} from '../status';
import type {AdminModerationHistoryItem, ModerationHistoryFilters} from '../types';

const NO_FILTERS: ModerationHistoryFilters = {status: '', from: '', to: ''};

// Reports an admin already decided: what was reported, why, the decision, who made it and when.
export default function ModerationHistoryPage() {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const [filters, setFilters] = useState<ModerationHistoryFilters>(NO_FILTERS);
  const [openId, setOpenId] = useState<string | null>(null);
  const {data, isLoading} = useAdminModerationHistory(filters);
  const table = useTableState(data, {
    searchText: item => `${item.content} ${item.author} ${item.decidedBy?.name ?? ''}`,
    pageSize: 8,
  });
  const change = (patch: Partial<ModerationHistoryFilters>) => {
    setFilters(current => ({...current, ...patch}));
    table.setPage(1);
  };

  const columns: AdminColumn<AdminModerationHistoryItem>[] = [
    {
      key: 'content',
      header: t('admin.moderationHistory.columns.content'),
      cell: item => (
        <div className="max-w-72 min-w-0">
          <p className="truncate font-medium text-slate-900">{item.content}</p>
          <p className="text-xs text-slate-500">
            {t(moderationTypeLabel[item.type])} · {item.author}
          </p>
        </div>
      ),
    },
    {
      key: 'reason',
      header: t('admin.moderationHistory.columns.reason'),
      hideBelow: 'md',
      cell: item => <AdminStatusBadge tone="warning">{t(moderationReasonLabel[item.reason])}</AdminStatusBadge>,
    },
    {
      key: 'status',
      header: t('admin.moderationHistory.columns.status'),
      cell: item => (
        <AdminStatusBadge tone={moderationStatusBadge[item.status].tone}>{t(moderationStatusBadge[item.status].labelKey)}</AdminStatusBadge>
      ),
    },
    {
      key: 'admin',
      header: t('admin.moderationHistory.columns.admin'),
      hideBelow: 'lg',
      cell: item =>
        item.decidedBy ? (
          <div className="flex items-center gap-2.5">
            <AdminAvatar name={item.decidedBy.name} size="sm" />
            <span className="truncate">{item.decidedBy.name}</span>
          </div>
        ) : (
          <span className="text-slate-400">{t('admin.moderationHistory.unknownAdmin')}</span>
        ),
    },
    {
      key: 'decidedAt',
      header: t('admin.moderationHistory.columns.decidedAt'),
      cell: item =>
        item.decidedAt ? (
          <span className="whitespace-nowrap tabular-nums">{format.dateTime(item.decidedAt)}</span>
        ) : (
          <span className="text-slate-400">{t('admin.moderationHistory.unknownTime')}</span>
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('admin.common.actions')}</span>,
      align: 'right',
      pinned: true,
      cell: item => (
        <AdminRowAction
          label={t('admin.moderationHistory.open', {name: item.content})}
          icon={IoEyeOutline}
          onClick={() => setOpenId(item.id)}
        />
      ),
    },
  ];

  return (
    <>
      <AdminPageHeader title={t('admin.moderationHistory.title')} description={t('admin.moderationHistory.description')} />

      <AdminCard>
        <div className={adminToolbar}>
          <AdminSearch value={table.query} onChange={table.setQuery} placeholder={t('admin.moderationHistory.search')} />
          <AdminFilter
            label={t('admin.common.status')}
            value={filters.status || 'all'}
            onChange={value => change({status: value === 'approved' || value === 'rejected' ? value : ''})}
            options={[
              {value: 'all', label: t('admin.moderationHistory.allStatuses')},
              {value: 'approved', label: t(moderationStatusBadge.approved.labelKey)},
              {value: 'rejected', label: t(moderationStatusBadge.rejected.labelKey)},
            ]}
          />
          <label className="flex items-center gap-2 text-sm text-slate-500">
            <span className="whitespace-nowrap">{t('admin.moderationHistory.from')}</span>
            <input
              type="date"
              className={`${adminInput} sm:w-40`}
              value={filters.from}
              max={filters.to || undefined}
              onChange={e => change({from: e.target.value})}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-500">
            <span className="whitespace-nowrap">{t('admin.moderationHistory.to')}</span>
            <input
              type="date"
              className={`${adminInput} sm:w-40`}
              value={filters.to}
              min={filters.from || undefined}
              onChange={e => change({to: e.target.value})}
            />
          </label>
        </div>
        <AdminDataTable
          caption={t('admin.moderationHistory.title')}
          columns={columns}
          rows={table.rows}
          rowKey={item => item.id}
          loading={isLoading}
          empty={
            <NoResults
              onReset={() => {
                table.reset();
                setFilters(NO_FILTERS);
              }}
            />
          }
        />
        <AdminPagination {...table} onPageChange={table.setPage} />
      </AdminCard>

      {openId && <HistoryDetail id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}

const Field = ({label, children}: {label: string; children: React.ReactNode}) => (
  <div>
    <dt className="text-xs font-medium text-slate-500">{label}</dt>
    <dd className="mt-0.5 text-sm break-words whitespace-pre-line text-slate-900">{children}</dd>
  </div>
);

// One decided report, with what its decision wrote to the activity log.
function HistoryDetail({id, onClose}: {id: string; onClose: () => void}) {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const {data: item, isError} = useAdminModerationHistoryItem(id);

  return (
    <AdminModal
      size="lg"
      title={t('admin.moderationHistory.detailTitle')}
      onClose={onClose}
      footer={
        <button type="button" className={adminButton.secondary} onClick={onClose}>
          {t('common.close')}
        </button>
      }>
      {isError ? (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {t('admin.moderationHistory.loadFailed')}
        </p>
      ) : !item ? (
        <p className="text-sm text-slate-500">…</p>
      ) : (
        <div className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label={t('admin.moderationHistory.columns.content')}>{item.content}</Field>
            </div>
            <Field label={t('admin.moderationHistory.type')}>{t(moderationTypeLabel[item.type])}</Field>
            <Field label={t('admin.moderationHistory.columns.reason')}>{t(moderationReasonLabel[item.reason])}</Field>
            <Field label={t('admin.moderationHistory.author')}>{item.author || '—'}</Field>
            <Field label={t('admin.moderationHistory.reportedAt')}>{format.dateTime(item.reportedAt)}</Field>
            <Field label={t('admin.moderationHistory.columns.status')}>
              <AdminStatusBadge tone={moderationStatusBadge[item.status].tone}>{t(moderationStatusBadge[item.status].labelKey)}</AdminStatusBadge>
            </Field>
            <Field label={t('admin.moderationHistory.columns.admin')}>
              {item.decidedBy?.name ?? t('admin.moderationHistory.unknownAdmin')}
            </Field>
            <Field label={t('admin.moderationHistory.columns.decidedAt')}>
              {item.decidedAt ? format.dateTime(item.decidedAt) : t('admin.moderationHistory.unknownTime')}
            </Field>
            {!!item.details && (
              <div className="sm:col-span-2">
                <Field label={t('admin.moderationHistory.reporterNote')}>{item.details}</Field>
              </div>
            )}
          </dl>
          {item.type === 'post' && !!item.targetId && (
            <a
              href={routes.PublicTrip(item.targetId)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
              <IoOpenOutline size={14} aria-hidden />
              {t('admin.moderationHistory.openPost')}
            </a>
          )}
          <section aria-label={t('admin.moderationHistory.activity')}>
            <h3 className="text-xs font-medium text-slate-500">{t('admin.moderationHistory.activity')}</h3>
            {item.activity.length ? (
              <ul className="mt-1 divide-y divide-slate-100 rounded-lg border border-slate-100 text-sm">
                {item.activity.map(log => (
                  <li key={`${log.at}-${log.action}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                    <span className="font-medium text-slate-900">
                      {t(logActionLabel[log.action] ?? `admin.activityLogs.actions.${log.action}`, {defaultValue: log.action})}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-slate-600">{log.target}</span>
                    <span className="text-xs whitespace-nowrap text-slate-500 tabular-nums">{format.dateTime(log.at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-slate-500">{t('admin.moderationHistory.noActivity')}</p>
            )}
          </section>
        </div>
      )}
    </AdminModal>
  );
}
