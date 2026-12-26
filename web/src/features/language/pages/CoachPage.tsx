import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import DropdownSelect from '@/components/ui/DropdownSelect';
import {Disclaimer, Failure, Loading} from '../components/Parts';
import {useCatalogue, useStartSession} from '../hooks';
import type {Catalogue, Level} from '../types';

// AI-013: pick a situation, the languages and the difficulty. ?scenario=&target=&level= repeats an earlier one.
export default function CoachPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const catalogue = useCatalogue();

  return (
    <>
      <BackHeader title={t('languageCoach.title')} onBack={() => navigate(routes.Home)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Disclaimer />
        <Link to={routes.LanguageCoachProgress} className="btn btn-outline w-full">
          {t('languageCoach.progress.open')}
        </Link>
        {catalogue.isError ? (
          <Failure error={catalogue.error} />
        ) : !catalogue.data ? (
          <Loading />
        ) : !catalogue.data.enabled ? (
          <p className="card p-4 text-center text-sm text-slate-500">{t('languageCoach.errors.disabled')}</p>
        ) : (
          <Setup catalogue={catalogue.data} />
        )}
      </main>
    </>
  );
}

function Setup({catalogue}: {catalogue: Catalogue}) {
  const {t, i18n} = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const start = useStartSession();
  const appLanguage = i18n.language.split('-')[0];
  const [scenarioId, setScenarioId] = useState(params.get('scenario') ?? '');
  const [source, setSource] = useState(appLanguage);
  const [picked, setTarget] = useState(params.get('target') ?? '');
  const [level, setLevel] = useState<Level | ''>((params.get('level') as Level | null) ?? '');

  const scenario = catalogue.scenarios.find(item => item.id === scenarioId);
  // only languages the scenario offers, and never the learner's own
  const targets = catalogue.targetLanguages.filter(
    ({code}) => code !== source && (!scenario || scenario.supportedLanguages.includes(code)),
  );
  const target = targets.some(({code}) => code === picked) ? picked : (targets[0]?.code ?? '');
  const wanted = level || scenario?.difficulty;
  const difficulty = wanted && catalogue.levels.includes(wanted) ? wanted : catalogue.levels[0];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (scenario && target) {
      start.mutate(
        {scenarioId: scenario.id, sourceLanguage: source, targetLanguage: target, proficiencyLevel: difficulty},
        {onSuccess: session => navigate(routes.LanguageCoachSession(session.id))},
      );
    }
  };

  return (
    <form onSubmit={submit} aria-label={t('languageCoach.setup.title')} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold text-slate-900">{t('languageCoach.setup.scenario')}</legend>
        {catalogue.scenarios.length === 0 && <p className="text-sm text-slate-500">{t('languageCoach.setup.empty')}</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {catalogue.scenarios.map(item => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === scenarioId}
              onClick={() => {
                setScenarioId(item.id);
                setLevel('');
              }}
              className={`card p-3 text-left ${item.id === scenarioId ? 'ring-2 ring-brand-600' : ''}`}>
              <span className="block text-sm font-semibold text-slate-900">{item.name}</span>
              <span className="block text-xs text-slate-500">{item.description}</span>
              <span className="mt-1 block text-xs font-medium text-brand-700">{t(`languageCoach.levels.${item.difficulty}`)}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="card grid gap-2 p-4 sm:grid-cols-3">
        {(
          [
            ['source', source, setSource, catalogue.sourceLanguages.map(({code, name}) => ({value: code, label: name}))],
            ['target', target, setTarget, targets.map(({code, name}) => ({value: code, label: name}))],
            [
              'level',
              difficulty,
              (value: string) => setLevel(value as Level),
              catalogue.levels.map(value => ({value, label: t(`languageCoach.levels.${value}`)})),
            ],
          ] as const
        ).map(([key, value, onChange, options]) => (
          <div key={key}>
            <p className="mb-1 text-xs text-slate-500">{t(`languageCoach.setup.${key}`)}</p>
            <DropdownSelect label={t(`languageCoach.setup.${key}`)} value={value} onChange={onChange} options={options} />
          </div>
        ))}
      </div>

      {start.isError && <Failure error={start.error} />}
      <button type="submit" className="btn btn-primary w-full" disabled={!scenario || !target || start.isPending}>
        {t(start.isPending ? 'languageCoach.setup.starting' : 'languageCoach.setup.start')}
      </button>
    </form>
  );
}
