import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoTrashOutline} from 'react-icons/io5';
import AdminCard from '../components/AdminCard';
import AdminConfirmDialog from '../components/AdminConfirmDialog';
import {adminButton, adminIconButton, adminInput} from '../components/styles';
import {useAdminToast} from '../hooks/useAdminToast';
import {createPlace, deletePlace} from './api';
import FactsDialog from './FactsDialog';
import {useAccessibilityChange, useAdminPlaces} from './hooks';
import type {AdminPlace} from './types';

export default function PlacesCard() {
  const {t} = useTranslation();
  const toast = useAdminToast();
  const [q, setQ] = useState('');
  const {data} = useAdminPlaces(q.trim());
  const [name, setName] = useState('');
  const [province, setProvince] = useState('');
  const [editing, setEditing] = useState<AdminPlace>();
  const [removing, setRemoving] = useState<AdminPlace>();
  const create = useAccessibilityChange(createPlace);
  const remove = useAccessibilityChange(deletePlace);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(
      {name: name.trim(), province: province.trim()},
      {
        onSuccess: () => {
          setName('');
          setProvince('');
        },
        onError: toast.failed,
      },
    );
  };

  return (
    <AdminCard title={t('admin.accessibility.places.title')} description={t('admin.accessibility.places.hint')}>
      <div className="space-y-4 p-5">
        <input
          type="search"
          className={adminInput}
          aria-label={t('admin.accessibility.places.search')}
          placeholder={t('admin.accessibility.places.search')}
          value={q}
          onChange={e => setQ(e.target.value)}
        />
        {data?.length === 0 && <p className="text-sm text-slate-500">{t('admin.accessibility.places.empty')}</p>}
        <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
          {data?.map(place => (
            <li key={place.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-800">{place.name}</p>
                <p className="text-xs text-slate-500">
                  {[place.province, t('admin.accessibility.places.facts', {count: place.facts.length})].filter(Boolean).join(' · ')}
                </p>
              </div>
              <button type="button" className={adminButton.secondary} onClick={() => setEditing(place)}>
                {t('admin.accessibility.places.edit')}
              </button>
              <button
                type="button"
                className={adminIconButton}
                aria-label={t('admin.accessibility.delete', {name: place.name})}
                onClick={() => setRemoving(place)}>
                <IoTrashOutline size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={submit} aria-label={t('admin.accessibility.places.add')} className="grid gap-2 sm:grid-cols-[2fr_1fr_auto]">
          <input
            className={adminInput}
            maxLength={200}
            aria-label={t('admin.accessibility.places.name')}
            placeholder={t('admin.accessibility.places.name')}
            value={name}
            onChange={e => setName(e.target.value)}
          />
          <input
            className={adminInput}
            maxLength={100}
            aria-label={t('admin.accessibility.places.province')}
            placeholder={t('admin.accessibility.places.province')}
            value={province}
            onChange={e => setProvince(e.target.value)}
          />
          <button type="submit" className={adminButton.primary} disabled={!name.trim() || create.isPending}>
            {t('admin.accessibility.places.add')}
          </button>
        </form>
      </div>
      {editing && <FactsDialog place={editing} onClose={() => setEditing(undefined)} />}
      <AdminConfirmDialog
        open={!!removing}
        title={t('admin.accessibility.places.deleteTitle')}
        description={t('admin.accessibility.places.deleteText', {name: removing?.name})}
        confirmLabel={t('admin.accessibility.confirmDelete')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          remove.mutate(removing!.id, {onError: toast.failed});
          setRemoving(undefined);
        }}
      />
    </AdminCard>
  );
}
