import {FormEvent, useRef, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoPencilOutline, IoTrashOutline} from 'react-icons/io5';
import DropdownSelect from '@/components/ui/DropdownSelect';
import {useCulturalOptions} from '@/features/cultural/hooks';
import AdminCard from '../components/AdminCard';
import AdminConfirmDialog from '../components/AdminConfirmDialog';
import {adminButton, adminIconButton, adminInput} from '../components/styles';
import {useAdminToast} from '../hooks/useAdminToast';
import {createCulturalSource, deleteCulturalSource, updateCulturalSource} from './api';
import {useCulturalChange, useCulturalSources} from './hooks';
import type {ApprovedSource, SourceInput} from './types';

const EMPTY: SourceInput = {name: '', publisher: '', url: '', kind: 'reputable', countryCode: '', categories: [], information: ''};

// The approved cultural information the AI is grounded on.
export default function SourcesCard() {
  const {t} = useTranslation();
  const toast = useAdminToast();
  const {data} = useCulturalSources();
  const options = useCulturalOptions();
  const [draft, setDraft] = useState<SourceInput>(EMPTY);
  const [removing, setRemoving] = useState<ApprovedSource>();
  // the source the form is changing; none = the form adds a new one
  const [editing, setEditing] = useState<string>();
  const nameRef = useRef<HTMLInputElement>(null);
  const create = useCulturalChange(createCulturalSource);
  const change = useCulturalChange(({id, status}: {id: string; status: ApprovedSource['status']}) => updateCulturalSource(id, {status}));
  const remove = useCulturalChange(deleteCulturalSource);
  const save = useCulturalChange(({id, input}: {id: string; input: SourceInput}) => updateCulturalSource(id, input));
  const url = draft.url.trim();
  const valid =
    !!draft.name.trim() && !!draft.information.trim() && (url ? /^https?:\/\/\S+$/i.test(url) : draft.kind !== 'official');

  const reset = () => {
    setEditing(undefined);
    setDraft(EMPTY);
  };

  const edit = ({id, name, publisher, url: link, kind, countryCode, categories, information}: ApprovedSource) => {
    setEditing(id);
    setDraft({name, publisher, url: link, kind, countryCode, categories, information});
    // the form is below the list: bring it into view
    nameRef.current?.focus();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const input = {...draft, url};
    const done = {onSuccess: reset, onError: toast.failed};
    if (editing) {
      save.mutate({id: editing, input}, done);
    } else {
      create.mutate(input, done);
    }
  };

  return (
    <AdminCard title={t('admin.cultural.sources.title')} description={t('admin.cultural.sources.hint')}>
      <div className="space-y-4 p-5">
        {data?.length === 0 && <p className="text-sm text-slate-500">{t('admin.cultural.sources.empty')}</p>}
        <ul className="divide-y divide-slate-100">
          {data?.map(source => (
            <li key={source.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-800">{source.name}</p>
                <p className="truncate text-xs text-slate-500">
                  {[t(`cultural.basis.${source.kind}`), source.countryCode || t('admin.cultural.sources.anyCountry'), source.publisher, source.url]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="line-clamp-2 text-xs text-slate-600">{source.information}</p>
              </div>
              <span className={`text-xs font-semibold ${source.status === 'active' ? 'text-emerald-700' : 'text-rose-700'}`}>
                {t(`admin.cultural.sources.${source.status}`)}
              </span>
              <button
                type="button"
                className={adminButton.secondary}
                disabled={change.isPending}
                onClick={() => change.mutate({id: source.id, status: source.status === 'active' ? 'revoked' : 'active'}, {onError: toast.failed})}>
                {t(source.status === 'active' ? 'admin.cultural.sources.revoke' : 'admin.cultural.sources.restore')}
              </button>
              <button type="button" className={adminIconButton} aria-label={t('admin.cultural.sources.editNamed', {name: source.name})} onClick={() => edit(source)}>
                <IoPencilOutline size={16} aria-hidden />
              </button>
              <button
                type="button"
                className={adminIconButton}
                aria-label={t('admin.cultural.delete', {name: source.name})}
                onClick={() => setRemoving(source)}>
                <IoTrashOutline size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={submit} aria-label={t(editing ? 'admin.cultural.sources.editTitle' : 'admin.cultural.sources.add')} className="grid gap-2 sm:grid-cols-2">
          {editing && <h3 className="text-sm font-semibold text-slate-900 sm:col-span-2">{t('admin.cultural.sources.editTitle')}</h3>}
          {(['name', 'publisher', 'url'] as const).map(field => (
            <input
              key={field}
              ref={field === 'name' ? nameRef : undefined}
              className={adminInput}
              aria-label={t(`admin.cultural.sources.${field}`)}
              placeholder={t(`admin.cultural.sources.${field}`)}
              value={draft[field]}
              onChange={e => setDraft({...draft, [field]: e.target.value})}
            />
          ))}
          <DropdownSelect
            label={t('admin.cultural.sources.kind')}
            value={draft.kind}
            onChange={kind => setDraft({...draft, kind: kind as SourceInput['kind']})}
            options={(['reputable', 'official'] as const).map(kind => ({value: kind, label: t(`cultural.basis.${kind}`)}))}
          />
          <DropdownSelect
            label={t('admin.cultural.sources.country')}
            value={draft.countryCode}
            onChange={countryCode => setDraft({...draft, countryCode})}
            options={[
              {value: '', label: t('admin.cultural.sources.anyCountry')},
              ...(options.data?.countries ?? []).map(({code, name}) => ({value: code, label: name})),
            ]}
          />
          <fieldset className="flex flex-wrap gap-3 sm:col-span-2">
            <legend className="mb-1 text-xs text-slate-500">{t('admin.cultural.sources.categories')}</legend>
            {(options.data?.categories ?? []).map(key => (
              <label key={key} className="flex items-center gap-1.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="size-4 accent-brand-700"
                  checked={draft.categories.includes(key)}
                  onChange={() =>
                    setDraft({
                      ...draft,
                      categories: draft.categories.includes(key) ? draft.categories.filter(item => item !== key) : [...draft.categories, key],
                    })
                  }
                />
                {t(`cultural.categories.${key}`)}
              </label>
            ))}
          </fieldset>
          <textarea
            className={`${adminInput} h-28 py-2 sm:col-span-2`}
            maxLength={4000}
            aria-label={t('admin.cultural.sources.information')}
            placeholder={t('admin.cultural.sources.information')}
            value={draft.information}
            onChange={e => setDraft({...draft, information: e.target.value})}
          />
          <button type="submit" className={`${adminButton.primary} sm:col-span-2`} disabled={!valid || create.isPending || save.isPending}>
            {t(editing ? 'admin.cultural.sources.save' : 'admin.cultural.sources.add')}
          </button>
          {editing && (
            <button type="button" className={`${adminButton.secondary} sm:col-span-2`} onClick={reset}>
              {t('common.cancel')}
            </button>
          )}
        </form>
      </div>
      <AdminConfirmDialog
        open={!!removing}
        title={t('admin.cultural.sources.deleteTitle')}
        description={t('admin.cultural.sources.deleteText', {name: removing?.name})}
        confirmLabel={t('admin.cultural.confirmDelete')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          remove.mutate(removing!.id, {onError: toast.failed});
          if (removing!.id === editing) {
            reset();
          }
          setRemoving(undefined);
        }}
      />
    </AdminCard>
  );
}
