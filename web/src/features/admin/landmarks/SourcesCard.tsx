import {FormEvent, useRef, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoPencilOutline, IoTrashOutline} from 'react-icons/io5';
import AdminCard from '../components/AdminCard';
import AdminConfirmDialog from '../components/AdminConfirmDialog';
import {adminButton, adminIconButton, adminInput} from '../components/styles';
import {useAdminToast} from '../hooks/useAdminToast';
import {createLandmarkSource, deleteLandmarkSource, updateLandmarkSource} from './api';
import {useLandmarkAdminChange, useLandmarkSources} from './hooks';
import type {TrustedSource} from './types';

// landmarks are typed one per line
const EMPTY = {name: '', publisher: '', url: '', landmarks: '', information: ''};

// The information the admin approved: the AI may state what it says about the landmarks it names.
export default function SourcesCard() {
  const {t} = useTranslation();
  const toast = useAdminToast();
  const {data} = useLandmarkSources();
  const [draft, setDraft] = useState(EMPTY);
  const [editing, setEditing] = useState<string>();
  const [removing, setRemoving] = useState<TrustedSource>();
  const nameRef = useRef<HTMLInputElement>(null);
  const create = useLandmarkAdminChange(createLandmarkSource);
  const change = useLandmarkAdminChange(({id, status}: {id: string; status: TrustedSource['status']}) => updateLandmarkSource(id, {status}));
  const save = useLandmarkAdminChange(({id, input}: {id: string; input: Parameters<typeof createLandmarkSource>[0]}) => updateLandmarkSource(id, input));
  const remove = useLandmarkAdminChange(deleteLandmarkSource);
  const url = draft.url.trim();
  const landmarks = draft.landmarks.split('\n').map(line => line.trim()).filter(Boolean);
  const valid = !!draft.name.trim() && !!draft.information.trim() && landmarks.length > 0 && (!url || /^https?:\/\/\S+$/i.test(url));

  const reset = () => {
    setEditing(undefined);
    setDraft(EMPTY);
  };
  const edit = (source: TrustedSource) => {
    setEditing(source.id);
    setDraft({
      name: source.name,
      publisher: source.publisher,
      url: source.url,
      landmarks: source.landmarks.join('\n'),
      information: source.information,
    });
    nameRef.current?.focus();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const input = {...draft, url, landmarks};
    const done = {onSuccess: reset, onError: toast.failed};
    if (editing) {
      save.mutate({id: editing, input}, done);
    } else {
      create.mutate(input, done);
    }
  };

  return (
    <AdminCard title={t('admin.landmarks.sources.title')} description={t('admin.landmarks.sources.hint')}>
      <div className="space-y-4 p-5">
        {data?.length === 0 && <p className="text-sm text-slate-500">{t('admin.landmarks.sources.empty')}</p>}
        <ul className="divide-y divide-slate-100">
          {data?.map(source => (
            <li key={source.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-800">{source.name}</p>
                <p className="truncate text-xs text-slate-500">{[source.landmarks.join(', '), source.publisher, source.url].filter(Boolean).join(' · ')}</p>
                <p className="line-clamp-2 text-xs text-slate-600">{source.information}</p>
              </div>
              <span className={`text-xs font-semibold ${source.status === 'active' ? 'text-emerald-700' : 'text-rose-700'}`}>
                {t(`admin.landmarks.sources.${source.status}`)}
              </span>
              <button
                type="button"
                className={adminButton.secondary}
                disabled={change.isPending}
                onClick={() => change.mutate({id: source.id, status: source.status === 'active' ? 'revoked' : 'active'}, {onError: toast.failed})}>
                {t(source.status === 'active' ? 'admin.landmarks.sources.revoke' : 'admin.landmarks.sources.restore')}
              </button>
              <button type="button" className={adminIconButton} aria-label={t('admin.landmarks.sources.editNamed', {name: source.name})} onClick={() => edit(source)}>
                <IoPencilOutline size={16} aria-hidden />
              </button>
              <button type="button" className={adminIconButton} aria-label={t('admin.landmarks.sources.deleteNamed', {name: source.name})} onClick={() => setRemoving(source)}>
                <IoTrashOutline size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={submit} aria-label={t(editing ? 'admin.landmarks.sources.editTitle' : 'admin.landmarks.sources.add')} className="grid gap-2 sm:grid-cols-3">
          {editing && <h3 className="text-sm font-semibold text-slate-900 sm:col-span-3">{t('admin.landmarks.sources.editTitle')}</h3>}
          {(['name', 'publisher', 'url'] as const).map(field => (
            <input
              key={field}
              ref={field === 'name' ? nameRef : undefined}
              className={adminInput}
              aria-label={t(`admin.landmarks.sources.${field}`)}
              placeholder={t(`admin.landmarks.sources.${field}`)}
              value={draft[field]}
              onChange={e => setDraft({...draft, [field]: e.target.value})}
            />
          ))}
          {(['landmarks', 'information'] as const).map(field => (
            <textarea
              key={field}
              className={`${adminInput} h-24 py-2 sm:col-span-3`}
              maxLength={field === 'information' ? 4000 : undefined}
              aria-label={t(`admin.landmarks.sources.${field}`)}
              placeholder={t(`admin.landmarks.sources.${field}`)}
              value={draft[field]}
              onChange={e => setDraft({...draft, [field]: e.target.value})}
            />
          ))}
          <button type="submit" className={`${adminButton.primary} sm:col-span-3`} disabled={!valid || create.isPending || save.isPending}>
            {t(editing ? 'admin.landmarks.sources.save' : 'admin.landmarks.sources.add')}
          </button>
          {editing && (
            <button type="button" className={`${adminButton.secondary} sm:col-span-3`} onClick={reset}>
              {t('common.cancel')}
            </button>
          )}
        </form>
      </div>
      <AdminConfirmDialog
        open={!!removing}
        title={t('admin.landmarks.sources.deleteTitle')}
        description={t('admin.landmarks.sources.deleteText', {name: removing?.name})}
        confirmLabel={t('admin.landmarks.sources.confirmDelete')}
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
