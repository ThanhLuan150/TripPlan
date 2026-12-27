import {FormEvent, useRef, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoPencilOutline, IoTrashOutline} from 'react-icons/io5';
import DropdownSelect from '@/components/ui/DropdownSelect';
import type {Level} from '@/features/language/types';
import AdminCard from '../components/AdminCard';
import AdminConfirmDialog from '../components/AdminConfirmDialog';
import {adminButton, adminIconButton, adminInput} from '../components/styles';
import {useAdminToast} from '../hooks/useAdminToast';
import {createScenario, deleteScenario, updateScenario} from './api';
import {useAdminScenarios, useCoachChange} from './hooks';
import LanguageChecks from './LanguageChecks';
import type {AdminScenario, CoachOverview, ScenarioInput} from './types';

const EMPTY: ScenarioInput = {
  name: '', nameVi: '', description: '', descriptionVi: '', category: 'social', difficulty: 'beginner',
  supportedLanguages: [], promptTemplate: '',
};
const LEVELS: Level[] = ['beginner', 'intermediate', 'advanced'];
const TEXTS = ['name', 'nameVi', 'description', 'descriptionVi'] as const;

// The roleplay scenarios and their prompt templates.
export default function ScenariosCard({data}: {data: CoachOverview}) {
  const {t} = useTranslation();
  const toast = useAdminToast();
  const scenarios = useAdminScenarios();
  const [draft, setDraft] = useState<ScenarioInput>(EMPTY);
  // the scenario the form is changing; none = the form adds a new one
  const [editing, setEditing] = useState<string>();
  const [removing, setRemoving] = useState<AdminScenario>();
  const nameRef = useRef<HTMLInputElement>(null);
  const create = useCoachChange(createScenario);
  const save = useCoachChange(({id, input}: {id: string; input: ScenarioInput}) => updateScenario(id, input));
  const toggle = useCoachChange(({id, isActive}: {id: string; isActive: boolean}) => updateScenario(id, {isActive}));
  const remove = useCoachChange(deleteScenario);
  const valid = !!draft.name.trim() && draft.promptTemplate.trim().length >= 20;

  const reset = () => {
    setEditing(undefined);
    setDraft(EMPTY);
  };

  const edit = (row: AdminScenario) => {
    setEditing(row.id);
    const {name, nameVi, description, descriptionVi, category, difficulty, supportedLanguages, promptTemplate} = row;
    setDraft({name, nameVi, description, descriptionVi, category, difficulty, supportedLanguages, promptTemplate});
    // the form is below the list: bring it into view
    nameRef.current?.focus();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const done = {onSuccess: reset, onError: toast.failed};
    if (editing) {
      save.mutate({id: editing, input: draft}, done);
    } else {
      create.mutate(draft, done);
    }
  };

  return (
    <AdminCard title={t('admin.languageCoach.scenarios.title')} description={t('admin.languageCoach.scenarios.hint')}>
      <div className="space-y-4 p-5">
        <ul className="divide-y divide-slate-100">
          {scenarios.data?.map(row => (
            <li key={row.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-800">{row.name}</p>
                <p className="text-xs text-slate-500">
                  {[
                    t(`admin.languageCoach.categories.${row.category}`),
                    t(`languageCoach.levels.${row.difficulty}`),
                    row.supportedLanguages.join(', ') || t('admin.languageCoach.scenarios.allLanguages'),
                    t('admin.languageCoach.scenarios.usage', {sessions: row.sessions, completed: row.completed}),
                  ].join(' · ')}
                </p>
                <p className="line-clamp-2 text-xs text-slate-600">{row.promptTemplate}</p>
              </div>
              <span className={`text-xs font-semibold ${row.isActive ? 'text-emerald-700' : 'text-rose-700'}`}>
                {t(`admin.languageCoach.scenarios.${row.isActive ? 'active' : 'off'}`)}
              </span>
              <button
                type="button"
                className={adminButton.secondary}
                disabled={toggle.isPending}
                onClick={() => toggle.mutate({id: row.id, isActive: !row.isActive}, {onError: toast.failed})}>
                {t(row.isActive ? 'admin.languageCoach.scenarios.switchOff' : 'admin.languageCoach.scenarios.switchOn')}
              </button>
              <button
                type="button"
                className={adminIconButton}
                aria-label={t('admin.languageCoach.scenarios.edit', {name: row.name})}
                onClick={() => edit(row)}>
                <IoPencilOutline size={16} aria-hidden />
              </button>
              {!row.builtIn && (
                <button
                  type="button"
                  className={adminIconButton}
                  aria-label={t('admin.languageCoach.scenarios.delete', {name: row.name})}
                  onClick={() => setRemoving(row)}>
                  <IoTrashOutline size={16} aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>

        <form onSubmit={submit} aria-label={t('admin.languageCoach.scenarios.form')} className="space-y-3 border-t border-slate-100 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">
            {t(editing ? 'admin.languageCoach.scenarios.editTitle' : 'admin.languageCoach.scenarios.addTitle')}
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {TEXTS.map(field => (
              <input
                key={field}
                ref={field === 'name' ? nameRef : undefined}
                className={adminInput}
                maxLength={field.startsWith('name') ? 80 : 300}
                aria-label={t(`admin.languageCoach.scenarios.${field}`)}
                placeholder={t(`admin.languageCoach.scenarios.${field}`)}
                value={draft[field]}
                onChange={e => setDraft({...draft, [field]: e.target.value})}
              />
            ))}
            <DropdownSelect
              label={t('admin.languageCoach.scenarios.category')}
              value={draft.category}
              onChange={category => setDraft({...draft, category})}
              options={data.categories.map(value => ({value, label: t(`admin.languageCoach.categories.${value}`)}))}
            />
            <DropdownSelect
              label={t('admin.languageCoach.scenarios.difficulty')}
              value={draft.difficulty}
              onChange={difficulty => setDraft({...draft, difficulty: difficulty as Level})}
              options={LEVELS.map(value => ({value, label: t(`languageCoach.levels.${value}`)}))}
            />
          </div>
          <LanguageChecks
            label={t('admin.languageCoach.scenarios.languages')}
            languages={data.languages.filter(({code}) => data.settings.targetLanguages.includes(code))}
            value={draft.supportedLanguages}
            onChange={supportedLanguages => setDraft({...draft, supportedLanguages})}
          />
          <textarea
            rows={4}
            maxLength={2000}
            className={`${adminInput} h-auto py-2`}
            aria-label={t('admin.languageCoach.scenarios.promptTemplate')}
            placeholder={t('admin.languageCoach.scenarios.promptTemplate')}
            value={draft.promptTemplate}
            onChange={e => setDraft({...draft, promptTemplate: e.target.value})}
          />
          <p className="text-xs text-slate-500">{t('admin.languageCoach.scenarios.promptHint')}</p>
          <div className="flex justify-end gap-2">
            {editing && (
              <button type="button" className={adminButton.secondary} onClick={reset}>
                {t('common.cancel')}
              </button>
            )}
            <button type="submit" className={adminButton.primary} disabled={!valid || create.isPending || save.isPending}>
              {t(editing ? 'admin.settings.save' : 'admin.languageCoach.scenarios.add')}
            </button>
          </div>
        </form>
      </div>
      <AdminConfirmDialog
        open={!!removing}
        title={t('admin.languageCoach.scenarios.deleteTitle')}
        description={t('admin.languageCoach.scenarios.deleteText', {name: removing?.name})}
        confirmLabel={t('admin.languageCoach.confirmDelete')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          remove.mutate(removing!.id, {onError: toast.failed});
          if (editing === removing!.id) {
            reset();
          }
          setRemoving(undefined);
        }}
      />
    </AdminCard>
  );
}
