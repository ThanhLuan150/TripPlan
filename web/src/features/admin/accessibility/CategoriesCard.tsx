import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoTrashOutline} from 'react-icons/io5';
import {apiMessage} from '@/lib/apiClient';
import AdminCard from '../components/AdminCard';
import AdminConfirmDialog from '../components/AdminConfirmDialog';
import {adminButton, adminIconButton, adminInput} from '../components/styles';
import {useAdminToast} from '../hooks/useAdminToast';
import {createCategory, deleteCategory, updateCategory} from './api';
import {useAccessibilityChange, useAdminCategories} from './hooks';
import type {Category} from './types';

export default function CategoriesCard() {
  const {t, i18n} = useTranslation();
  const toast = useAdminToast();
  const {data} = useAdminCategories();
  const [labelEn, setLabelEn] = useState('');
  const [labelVi, setLabelVi] = useState('');
  const [removing, setRemoving] = useState<Category>();
  const create = useAccessibilityChange(createCategory);
  const toggle = useAccessibilityChange(({key, enabled}: {key: string; enabled: boolean}) => updateCategory(key, {enabled}));
  const remove = useAccessibilityChange(deleteCategory);

  const name = (category: Category) =>
    category.builtin ? t(`accessibility.categories.${category.key}`) : i18n.language.startsWith('vi') ? category.labelVi : category.labelEn;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(
      {labelEn: labelEn.trim(), labelVi: labelVi.trim()},
      {
        onSuccess: () => {
          setLabelEn('');
          setLabelVi('');
        },
      },
    );
  };

  return (
    <AdminCard title={t('admin.accessibility.categories.title')} description={t('admin.accessibility.categories.hint')}>
      <div className="space-y-4 p-5">
        <ul className="divide-y divide-slate-100">
          {data?.map(category => (
            <li key={category.key} className="flex items-center gap-3 py-2 text-sm">
              <label className="flex flex-1 items-center gap-3 text-slate-800">
                <input
                  type="checkbox"
                  className="size-4 accent-brand-700"
                  checked={category.enabled}
                  disabled={toggle.isPending}
                  onChange={() => toggle.mutate({key: category.key, enabled: !category.enabled}, {onError: toast.failed})}
                />
                {name(category)}
              </label>
              {!category.builtin && (
                <button
                  type="button"
                  className={adminIconButton}
                  aria-label={t('admin.accessibility.delete', {name: name(category)})}
                  onClick={() => setRemoving(category)}>
                  <IoTrashOutline size={16} aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
        <form onSubmit={submit} aria-label={t('admin.accessibility.categories.add')} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          {(
            [
              ['labelEn', labelEn, setLabelEn],
              ['labelVi', labelVi, setLabelVi],
            ] as const
          ).map(([field, value, set]) => (
            <input
              key={field}
              className={adminInput}
              maxLength={60}
              aria-label={t(`admin.accessibility.categories.${field}`)}
              placeholder={t(`admin.accessibility.categories.${field}`)}
              value={value}
              onChange={e => set(e.target.value)}
            />
          ))}
          <button type="submit" className={adminButton.primary} disabled={!labelEn.trim() || !labelVi.trim() || create.isPending}>
            {t('admin.accessibility.categories.add')}
          </button>
        </form>
        {create.isError && (
          <p role="alert" className="text-sm text-rose-700">
            {apiMessage(create.error) ?? t('admin.common.tryAgain')}
          </p>
        )}
      </div>
      <AdminConfirmDialog
        open={!!removing}
        title={t('admin.accessibility.categories.deleteTitle')}
        description={removing && t('admin.accessibility.categories.deleteText', {name: name(removing)})}
        confirmLabel={t('admin.accessibility.confirmDelete')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          remove.mutate(removing!.key, {onError: toast.failed});
          setRemoving(undefined);
        }}
      />
    </AdminCard>
  );
}
