import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoTrashOutline} from 'react-icons/io5';
import {apiMessage} from '@/lib/apiClient';
import AdminModal from '../components/AdminModal';
import AdminSelect from '../components/AdminSelect';
import {adminButton, adminIconButton, adminInput} from '../components/styles';
import {saveFacts} from './api';
import {useAccessibilityChange, useAdminCategories, useAdminSources} from './hooks';
import type {AdminPlace, VerifiedFact} from './types';

const STATUSES: VerifiedFact['status'][] = ['yes', 'limited', 'no'];

// The verified facts of one place: each needs a source an admin recorded.
export default function FactsDialog({place, onClose}: {place: AdminPlace; onClose: () => void}) {
  const {t, i18n} = useTranslation();
  const categories = useAdminCategories();
  const sources = useAdminSources();
  const [facts, setFacts] = useState<VerifiedFact[]>(place.facts);
  const save = useAccessibilityChange((next: VerifiedFact[]) => saveFacts(place.id, next));
  const active = sources.data?.filter(source => source.status === 'active') ?? [];

  const categoryOptions = (categories.data ?? []).map(category => ({
    value: category.key,
    label: category.builtin ? t(`accessibility.categories.${category.key}`) : i18n.language.startsWith('vi') ? category.labelVi : category.labelEn,
  }));
  const change = (index: number, patch: Partial<VerifiedFact>) =>
    // an edited fact is verified again today
    setFacts(facts.map((fact, i) => (i === index ? {...fact, ...patch, verifiedAt: undefined} : fact)));
  const add = () => setFacts([...facts, {category: categoryOptions[0].value, status: 'yes', note: '', sourceId: active[0].id}]);
  const valid = facts.every(fact => active.some(source => source.id === fact.sourceId));

  return (
    <AdminModal
      size="lg"
      title={t('admin.accessibility.facts.title', {name: place.name})}
      description={t('admin.accessibility.facts.hint')}
      onClose={onClose}
      busy={save.isPending}
      footer={
        <>
          <button type="button" className={adminButton.secondary} onClick={onClose} disabled={save.isPending}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className={adminButton.primary}
            disabled={!valid || save.isPending}
            onClick={() => save.mutate(facts, {onSuccess: onClose})}>
            {t('admin.accessibility.facts.save')}
          </button>
        </>
      }>
      <div className="space-y-4">
        {sources.data && active.length === 0 && (
          <p className="text-sm text-amber-800">{t('admin.accessibility.facts.needSource')}</p>
        )}
        {facts.length === 0 && <p className="text-sm text-slate-500">{t('admin.accessibility.facts.empty')}</p>}
        {facts.map((fact, i) => (
          <fieldset key={i} className="space-y-2 rounded-lg p-3 ring-1 ring-slate-200">
            <legend className="px-1 text-xs font-semibold text-slate-500">{t('admin.accessibility.facts.number', {number: i + 1})}</legend>
            <AdminSelect
              ariaLabel={t('admin.accessibility.facts.category')}
              value={fact.category}
              options={categoryOptions}
              onChange={category => change(i, {category})}
            />
            <AdminSelect
              ariaLabel={t('admin.accessibility.facts.status')}
              value={fact.status}
              options={STATUSES.map(value => ({value, label: t(`accessibility.value.${value}`)}))}
              onChange={status => change(i, {status: status as VerifiedFact['status']})}
            />
            <AdminSelect
              ariaLabel={t('admin.accessibility.facts.source')}
              value={fact.sourceId}
              options={active.map(source => ({value: source.id, label: source.name}))}
              onChange={sourceId => change(i, {sourceId})}
              invalid={!active.some(source => source.id === fact.sourceId)}
            />
            <div className="flex gap-2">
              <input
                className={adminInput}
                maxLength={300}
                aria-label={t('admin.accessibility.facts.note')}
                placeholder={t('admin.accessibility.facts.note')}
                value={fact.note}
                onChange={e => change(i, {note: e.target.value})}
              />
              <button
                type="button"
                className={adminIconButton}
                aria-label={t('admin.accessibility.facts.remove', {number: i + 1})}
                onClick={() => setFacts(facts.filter((_, other) => other !== i))}>
                <IoTrashOutline size={16} aria-hidden />
              </button>
            </div>
          </fieldset>
        ))}
        <button type="button" className={adminButton.secondary} disabled={!active.length || !categoryOptions.length} onClick={add}>
          {t('admin.accessibility.facts.add')}
        </button>
        {save.isError && (
          <p role="alert" className="text-sm text-rose-700">
            {apiMessage(save.error) ?? t('admin.common.tryAgain')}
          </p>
        )}
      </div>
    </AdminModal>
  );
}
