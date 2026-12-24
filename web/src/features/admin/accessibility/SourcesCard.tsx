import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoTrashOutline} from 'react-icons/io5';
import AdminCard from '../components/AdminCard';
import AdminConfirmDialog from '../components/AdminConfirmDialog';
import {adminButton, adminIconButton, adminInput} from '../components/styles';
import {useAdminToast} from '../hooks/useAdminToast';
import {wholeNumber} from '../travelAssistant/settings';
import {createSource, deleteSource, updateSource} from './api';
import {useAccessibilityChange, useAdminSources} from './hooks';
import type {VerifiedSource} from './types';

const EMPTY = {name: '', publisher: '', url: '', validForDays: '180'};

export default function SourcesCard() {
  const {t} = useTranslation();
  const toast = useAdminToast();
  const {data} = useAdminSources();
  const [draft, setDraft] = useState(EMPTY);
  const [removing, setRemoving] = useState<VerifiedSource>();
  const create = useAccessibilityChange(createSource);
  const change = useAccessibilityChange(({id, status}: {id: string; status: VerifiedSource['status']}) => updateSource(id, {status}));
  const remove = useAccessibilityChange(deleteSource);
  const days = wholeNumber(draft.validForDays);
  const valid = !!draft.name.trim() && days >= 1 && days <= 1095 && (!draft.url.trim() || /^https?:\/\/\S+$/i.test(draft.url.trim()));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(
      {name: draft.name.trim(), publisher: draft.publisher.trim(), url: draft.url.trim(), validForDays: days},
      {onSuccess: () => setDraft(EMPTY), onError: toast.failed},
    );
  };

  return (
    <AdminCard title={t('admin.accessibility.sources.title')} description={t('admin.accessibility.sources.hint')}>
      <div className="space-y-4 p-5">
        {data?.length === 0 && <p className="text-sm text-slate-500">{t('admin.accessibility.sources.empty')}</p>}
        <ul className="divide-y divide-slate-100">
          {data?.map(source => (
            <li key={source.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-800">{source.name}</p>
                <p className="truncate text-xs text-slate-500">
                  {[source.publisher, source.url, t('admin.accessibility.sources.validity', {count: source.validForDays})]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <span className={`text-xs font-semibold ${source.status === 'active' ? 'text-emerald-700' : 'text-rose-700'}`}>
                {t(`admin.accessibility.sources.${source.status}`)}
              </span>
              <button
                type="button"
                className={adminButton.secondary}
                disabled={change.isPending}
                onClick={() => change.mutate({id: source.id, status: source.status === 'active' ? 'revoked' : 'active'}, {onError: toast.failed})}>
                {t(source.status === 'active' ? 'admin.accessibility.sources.revoke' : 'admin.accessibility.sources.restore')}
              </button>
              <button
                type="button"
                className={adminIconButton}
                aria-label={t('admin.accessibility.delete', {name: source.name})}
                onClick={() => setRemoving(source)}>
                <IoTrashOutline size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={submit} aria-label={t('admin.accessibility.sources.add')} className="grid gap-2 sm:grid-cols-2">
          {(['name', 'publisher', 'url', 'validForDays'] as const).map(field => (
            <input
              key={field}
              className={adminInput}
              type={field === 'validForDays' ? 'number' : 'text'}
              aria-label={t(`admin.accessibility.sources.${field}`)}
              placeholder={t(`admin.accessibility.sources.${field}`)}
              value={draft[field]}
              onChange={e => setDraft({...draft, [field]: e.target.value})}
            />
          ))}
          <button type="submit" className={`${adminButton.primary} sm:col-span-2`} disabled={!valid || create.isPending}>
            {t('admin.accessibility.sources.add')}
          </button>
        </form>
      </div>
      <AdminConfirmDialog
        open={!!removing}
        title={t('admin.accessibility.sources.deleteTitle')}
        description={t('admin.accessibility.sources.deleteText', {name: removing?.name})}
        confirmLabel={t('admin.accessibility.confirmDelete')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          // a source still quoted by a place is refused by the server, which says to revoke it
          remove.mutate(removing!.id, {onError: toast.failed});
          setRemoving(undefined);
        }}
      />
    </AdminCard>
  );
}
