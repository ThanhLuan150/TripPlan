import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  IoCashOutline,
  IoCloudOutline,
  IoKeyOutline,
  IoLocationOutline,
  IoPartlySunnyOutline,
  IoTimerOutline,
  IoBagCheckOutline,
  IoCalculatorOutline,
  IoChatbubblesOutline,
  IoCompassOutline,
  IoListOutline,
  IoOptionsOutline,
  IoSparklesOutline,
  IoPeopleOutline,
  IoReceiptOutline,
  IoRocketOutline,
} from 'react-icons/io5';
import AdminBarChart from '../components/AdminBarChart';
import AdminCard from '../components/AdminCard';
import AdminConfirmDialog from '../components/AdminConfirmDialog';
import AdminDataTable, {type AdminColumn} from '../components/AdminDataTable';
import AdminLoadingState from '../components/AdminLoadingState';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminPagination from '../components/AdminPagination';
import AdminSearch from '../components/AdminSearch';
import AdminStatCard from '../components/AdminStatCard';
import NoResults from '../components/NoResults';
import {adminButton, adminToolbar} from '../components/styles';
import {useAdminAi, useClearCurrencyCache, useClearWeatherCache} from '../hooks/useAdminData';
import {useAdminToast} from '../hooks/useAdminToast';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useTableState} from '../hooks/useTableState';
import type {AdminAiChat} from '../types';

// Usage of the AI assistant (Gemini, through the backend chat API).
export default function AiPage() {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const {data, isLoading} = useAdminAi();
  const clearWeather = useClearWeatherCache();
  const toast = useAdminToast();
  const [confirmClear, setConfirmClear] = useState(false);
  const clearCurrency = useClearCurrencyCache();
  const [confirmClearCurrency, setConfirmClearCurrency] = useState(false);
  const table = useTableState(data?.chats, {
    searchText: chat => `${chat.title} ${chat.user}`,
  });

  const columns: AdminColumn<AdminAiChat>[] = [
    {
      key: 'title',
      header: t('admin.ai.columns.title'),
      cell: chat => (
        <div className="max-w-44 min-w-0 sm:max-w-72">
          <p className="truncate font-medium text-slate-900">{chat.title}</p>
          <p className="truncate text-xs text-slate-500 md:hidden">{chat.user}</p>
        </div>
      ),
    },
    {
      key: 'user',
      header: t('admin.ai.columns.user'),
      hideBelow: 'md',
      cell: chat => chat.user,
    },
    {
      key: 'messages',
      header: t('admin.ai.columns.messages'),
      align: 'right',
      cell: chat => <span className="tabular-nums">{chat.messages}</span>,
    },
    {
      key: 'updated',
      header: t('admin.ai.columns.updated'),
      hideBelow: 'lg',
      cell: chat => <span className="whitespace-nowrap">{format.relative(chat.updatedAt)}</span>,
    },
  ];

  return (
    <>
      <AdminPageHeader title={t('admin.ai.title')} description={t('admin.ai.description')} />

      {!data ? (
        <AdminLoadingState variant="cards" />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <AdminStatCard
              label={t('admin.ai.stats.conversations')}
              value={format.number(data.stats.conversations.value)}
              delta={data.stats.conversations.delta}
              deltaLabel={t('admin.common.vsLastMonth')}
              icon={IoChatbubblesOutline}
            />
            <AdminStatCard
              label={t('admin.ai.stats.messages')}
              value={format.compact(data.stats.messages.value)}
              delta={data.stats.messages.delta}
              deltaLabel={t('admin.common.vsLastMonth')}
              icon={IoSparklesOutline}
            />
            <AdminStatCard
              label={t('admin.ai.stats.activeUsers')}
              value={format.number(data.stats.activeUsers.value)}
              icon={IoPeopleOutline}
            />
            <AdminStatCard
              label={t('admin.ai.stats.avgMessages')}
              value={format.number(data.stats.avgMessages.value)}
              icon={IoChatbubblesOutline}
            />
          </div>
          <section aria-label={t('admin.ai.tools')} className="mb-6">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">{t('admin.ai.tools')}</h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
              <AdminStatCard label={t('admin.ai.features.destinationSearches')} value={format.number(data.features?.destinationSearches ?? 0)} icon={IoCompassOutline} />
              <AdminStatCard label={t('admin.ai.features.plansFromSuggestions')} value={format.number(data.features?.plansFromSuggestions ?? 0)} icon={IoRocketOutline} />
              <AdminStatCard label={t('admin.ai.features.budgetEstimates')} value={format.number(data.features?.budgetEstimates ?? 0)} icon={IoCalculatorOutline} />
              <AdminStatCard label={t('admin.ai.features.expensesTracked')} value={format.number(data.features?.expensesTracked ?? 0)} icon={IoReceiptOutline} />
              <AdminStatCard label={t('admin.ai.features.expenseTrackers')} value={format.number(data.features?.expenseTrackers ?? 0)} icon={IoPeopleOutline} />
              <AdminStatCard label={t('admin.ai.features.packingLists')} value={format.number(data.features?.packingLists ?? 0)} icon={IoBagCheckOutline} />
              <AdminStatCard label={t('admin.ai.features.packingAiLists')} value={format.number(data.features?.packingAiLists ?? 0)} icon={IoSparklesOutline} />
              <AdminStatCard label={t('admin.ai.features.packingItems')} value={format.number(data.features?.packingItems ?? 0)} icon={IoListOutline} />
              <AdminStatCard label={t('admin.ai.features.usersWithPreferences')} value={format.number(data.features?.usersWithPreferences ?? 0)} icon={IoOptionsOutline} />
            </div>
          </section>
          {data.features?.weather && (
            <AdminCard
              className="mb-6"
              title={t('admin.ai.weather.title')}
              description={t('admin.ai.weather.hint', {
                provider: data.features.weather.provider.name,
              })}
              actions={
                <button type="button" className={adminButton.secondary} disabled={clearWeather.isPending} onClick={() => setConfirmClear(true)}>
                  {t('admin.ai.weather.clear')}
                </button>
              }>
              <div className="grid grid-cols-2 gap-3 p-5 sm:gap-4 xl:grid-cols-3">
                <AdminStatCard
                  label={t('admin.ai.weather.provider')}
                  value={data.features.weather.provider.name}
                  icon={IoPartlySunnyOutline}
                />
                <AdminStatCard
                  label={t('admin.ai.weather.apiKey')}
                  value={t(data.features.weather.keyConfigured ? 'admin.ai.weather.keySet' : 'admin.ai.weather.keyFree')}
                  icon={IoKeyOutline}
                />
                <AdminStatCard
                  label={t('admin.ai.weather.status')}
                  value={
                    data.features.weather.blockedUntil
                      ? t('admin.ai.weather.waiting', {
                          time: format.relative(data.features.weather.blockedUntil),
                        })
                      : t('admin.ai.weather.ready')
                  }
                  icon={IoTimerOutline}
                />
                <AdminStatCard
                  label={t('admin.ai.weather.forecasts')}
                  value={format.number(data.features.weather.cached.forecasts)}
                  icon={IoCloudOutline}
                />
                <AdminStatCard
                  label={t('admin.ai.weather.locations')}
                  value={format.number(data.features.weather.cached.locations)}
                  icon={IoLocationOutline}
                />
                <AdminStatCard
                  label={t('admin.ai.weather.cacheTime')}
                  value={t('admin.ai.weather.minutes', {
                    count: data.features.weather.cacheMinutes,
                  })}
                  icon={IoTimerOutline}
                />
              </div>
            </AdminCard>
          )}
          {data.features?.currency && (
            <AdminCard
              className="mb-6"
              title={t('admin.ai.currency.title')}
              description={t('admin.ai.currency.hint', {
                provider: data.features.currency.provider.name,
              })}
              actions={
                <button
                  type="button"
                  className={adminButton.secondary}
                  disabled={clearCurrency.isPending}
                  onClick={() => setConfirmClearCurrency(true)}>
                  {t('admin.ai.currency.clear')}
                </button>
              }>
              <div className="grid grid-cols-2 gap-3 p-5 sm:gap-4 xl:grid-cols-3">
                <AdminStatCard
                  label={t('admin.ai.currency.provider')}
                  value={data.features.currency.provider.name}
                  icon={IoCashOutline}
                />
                <AdminStatCard
                  label={t('admin.ai.currency.apiKey')}
                  value={t(data.features.currency.keyConfigured ? 'admin.ai.currency.keySet' : 'admin.ai.currency.keyFree')}
                  icon={IoKeyOutline}
                />
                <AdminStatCard
                  label={t('admin.ai.currency.status')}
                  value={
                    data.features.currency.blockedUntil
                      ? t('admin.ai.currency.waiting', {
                          time: format.relative(data.features.currency.blockedUntil),
                        })
                      : t('admin.ai.currency.ready')
                  }
                  icon={IoTimerOutline}
                />
                <AdminStatCard
                  label={t('admin.ai.currency.tables')}
                  value={format.number(data.features.currency.cached)}
                  icon={IoCloudOutline}
                />
                <AdminStatCard
                  label={t('admin.ai.currency.currencies')}
                  value={format.number(data.features.currency.currencies)}
                  icon={IoCashOutline}
                />
                <AdminStatCard
                  label={t('admin.ai.currency.cacheTime')}
                  value={t('admin.ai.currency.minutes', {
                    count: data.features.currency.cacheMinutes,
                  })}
                  icon={IoTimerOutline}
                />
              </div>
            </AdminCard>
          )}
          <AdminCard className="mb-6" title={t('admin.ai.dailyMessages')} description={t('admin.ai.dailyMessagesHint')}>
            <div className="p-5">
              <AdminBarChart
                title={t('admin.ai.dailyMessages')}
                data={data.dailyMessages.map(point => ({
                  label: format.day(point.date),
                  value: point.value,
                }))}
                format={format.number}
              />
            </div>
          </AdminCard>
        </>
      )}

      <AdminCard title={t('admin.ai.conversations')}>
        <div className={adminToolbar}>
          <AdminSearch value={table.query} onChange={table.setQuery} placeholder={t('admin.ai.search')} />
        </div>
        <AdminDataTable
          caption={t('admin.ai.conversations')}
          columns={columns}
          rows={table.rows}
          rowKey={chat => chat.id}
          loading={isLoading}
          empty={<NoResults onReset={table.reset} />}
        />
        <AdminPagination {...table} onPageChange={table.setPage} />
      </AdminCard>

      <AdminConfirmDialog
        open={confirmClearCurrency}
        title={t('admin.ai.currency.clearTitle')}
        description={t('admin.ai.currency.clearText')}
        confirmLabel={t('admin.ai.currency.clear')}
        tone="primary"
        onCancel={() => setConfirmClearCurrency(false)}
        onConfirm={() => {
          setConfirmClearCurrency(false);
          clearCurrency.mutate(undefined, {
            onSuccess: result => toast.done(t('admin.ai.currency.cleared', {count: result.removed})),
            onError: toast.failed,
          });
        }}
      />

      <AdminConfirmDialog
        open={confirmClear}
        title={t('admin.ai.weather.clearTitle')}
        description={t('admin.ai.weather.clearText')}
        confirmLabel={t('admin.ai.weather.clear')}
        tone="primary"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false);
          clearWeather.mutate(undefined, {
            onSuccess: result => toast.done(t('admin.ai.weather.cleared', {count: result.removed})),
            onError: toast.failed,
          });
        }}
      />
    </>
  );
}
