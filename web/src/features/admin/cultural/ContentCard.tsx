import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoTrashOutline} from 'react-icons/io5';
import {Items} from '@/features/cultural/components/Parts';
import AdminCard from '../components/AdminCard';
import AdminConfirmDialog from '../components/AdminConfirmDialog';
import AdminFilter from '../components/AdminFilter';
import {adminButton, adminIconButton} from '../components/styles';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useAdminToast} from '../hooks/useAdminToast';
import {deleteCulturalAnswer, deleteCulturalGuide, moderateGuide} from './api';
import {useCulturalAdminGuide, useCulturalChange, useCulturalContent} from './hooks';
import type {ContentFilter} from './types';

const FILTERS: ContentFilter[] = ['all', 'flagged', 'hidden'];

// What the AI wrote: read a guide, hide or delete it, and delete flagged answers. Never who asked.
export default function ContentCard() {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const [filter, setFilter] = useState<ContentFilter>('all');
  const [opened, setOpened] = useState<string>();
  const [removing, setRemoving] = useState<{id: string; kind: 'guide' | 'answer'; name: string}>();
  const {data} = useCulturalContent(filter);
  const guide = useCulturalAdminGuide(opened);
  const moderate = useCulturalChange(({id, status}: {id: string; status: 'visible' | 'hidden'}) => moderateGuide(id, status));
  const remove = useCulturalChange(({id, kind}: {id: string; kind: 'guide' | 'answer'}) =>
    kind === 'guide' ? deleteCulturalGuide(id) : deleteCulturalAnswer(id),
  );
  const flags = (list: string[]) => list.map(flag => t(`admin.cultural.flags.${flag}`, {defaultValue: flag})).join(', ');

  return (
    <AdminCard title={t('admin.cultural.content.title')} description={t('admin.cultural.content.hint')}>
      <div className="space-y-4 p-5">
        <AdminFilter
          label={t('admin.cultural.content.filter')}
          value={filter}
          onChange={value => setFilter(value as ContentFilter)}
          options={FILTERS.map(value => ({value, label: t(`admin.cultural.content.filters.${value}`)}))}
        />
        {data?.guides.length === 0 && <p className="text-sm text-slate-500">{t('admin.cultural.content.empty')}</p>}
        <ul className="divide-y divide-slate-100">
          {data?.guides.map(row => (
            <li key={row.id} className="space-y-2 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-800">{row.destinationName}</p>
                  <p className="text-xs text-slate-500">
                    {[row.countryCode, row.language, format.dateTime(row.generatedAt), flags(row.flags)].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {row.status === 'hidden' && <span className="text-xs font-semibold text-rose-700">{t('admin.cultural.content.hidden')}</span>}
                <button
                  type="button"
                  className={adminButton.secondary}
                  aria-expanded={opened === row.id}
                  onClick={() => setOpened(opened === row.id ? undefined : row.id)}>
                  {t(opened === row.id ? 'admin.cultural.content.close' : 'admin.cultural.content.view')}
                </button>
                <button
                  type="button"
                  className={adminButton.secondary}
                  disabled={moderate.isPending}
                  onClick={() => moderate.mutate({id: row.id, status: row.status === 'hidden' ? 'visible' : 'hidden'}, {onError: toast.failed})}>
                  {t(row.status === 'hidden' ? 'admin.cultural.content.show' : 'admin.cultural.content.hide')}
                </button>
                <button
                  type="button"
                  className={adminIconButton}
                  aria-label={t('admin.cultural.delete', {name: row.destinationName})}
                  onClick={() => setRemoving({id: row.id, kind: 'guide', name: row.destinationName})}>
                  <IoTrashOutline size={16} aria-hidden />
                </button>
              </div>
              {opened === row.id && guide.data && (
                <div className="space-y-3 rounded-lg bg-slate-50 p-3">
                  <p className="text-slate-700">{guide.data.content.overview}</p>
                  {[...guide.data.content.categories, ...guide.data.content.scenarios].map(section => (
                    <Items key={section.key} items={section.items} />
                  ))}
                  <Items items={[...guide.data.content.personal, ...guide.data.content.mistakes]} />
                </div>
              )}
            </li>
          ))}
        </ul>
        {!!data?.answers.length && (
          <section aria-label={t('admin.cultural.content.answers')} className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">{t('admin.cultural.content.answers')}</h3>
            {data.answers.map(row => (
              <div key={row.id} className="flex items-start gap-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="text-slate-700">{row.answer}</p>
                  <p className="text-xs text-slate-500">{[row.destinationName, format.dateTime(row.createdAt), flags(row.flags)].join(' · ')}</p>
                </div>
                <button
                  type="button"
                  className={adminIconButton}
                  aria-label={t('admin.cultural.content.deleteAnswer', {name: row.destinationName})}
                  onClick={() => setRemoving({id: row.id, kind: 'answer', name: row.destinationName})}>
                  <IoTrashOutline size={16} aria-hidden />
                </button>
              </div>
            ))}
          </section>
        )}
      </div>
      <AdminConfirmDialog
        open={!!removing}
        title={t('admin.cultural.content.deleteTitle')}
        description={t('admin.cultural.content.deleteText', {name: removing?.name})}
        confirmLabel={t('admin.cultural.confirmDelete')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          remove.mutate(removing!, {onError: toast.failed});
          setRemoving(undefined);
        }}
      />
    </AdminCard>
  );
}
