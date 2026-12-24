import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import Spinner from '@/components/ui/Spinner';
import {foodApi} from '../api/foodApi';
import DishCard from '../components/DishCard';
import {Disclaimer} from '../components/Parts';
import {foodError} from '../errors';
import {useDish, useFoodChange} from '../hooks';

const MAX_QUESTION = 300;

// AI-010: one dish, its alternatives and follow-up questions.
export default function DishPage() {
  const {t} = useTranslation();
  const {dishId} = useParams();
  const navigate = useNavigate();
  const query = useDish(dishId);
  const [question, setQuestion] = useState('');
  const ask = useFoodChange((text: string) => foodApi.ask(dishId!, text));
  const toggle = useFoodChange((savedId: string | null) => (savedId ? foodApi.unsave(savedId) : foodApi.save(dishId!)));
  const data = query.data;
  const failure = ask.error ?? toggle.error;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (question.trim()) {
      ask.mutate(question.trim(), {onSuccess: () => setQuestion('')});
    }
  };

  return (
    <>
      <BackHeader
        title={data?.dish.name ?? t('food.title')}
        onBack={() => navigate(data ? routes.FoodAnalysisScreen(data.dish.analysisId) : routes.FoodScreen)}
      />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        {query.isError ? (
          <p role="alert" className="card p-4 text-center text-sm text-slate-600">
            {t(foodError(query.error).key)}
          </p>
        ) : !data ? (
          <div className="grid place-items-center p-8">
            <Spinner />
          </div>
        ) : (
          <>
            <Disclaimer />
            {failure && (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {t(foodError(failure).key, foodError(failure).params)}
              </p>
            )}
            <DishCard
              dish={data.dish}
              actions={
                <button
                  type="button"
                  className="btn btn-outline"
                  aria-pressed={!!data.dish.savedId}
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate(data.dish.savedId)}>
                  {t(data.dish.savedId ? 'food.dish.savedMark' : 'food.dish.save')}
                </button>
              }
            />
            {data.dish.alternatives.length > 0 && (
              <section className="card space-y-2 p-4" aria-label={t('food.dish.alternatives')}>
                <h2 className="font-semibold text-slate-900">{t('food.dish.alternatives')}</h2>
                <ul className="space-y-1">
                  {data.dish.alternatives.map(other => (
                    <li key={other.id}>
                      <Link to={routes.FoodDishScreen(other.id)} className="text-sm text-brand-700 underline">
                        {other.translatedName ? `${other.name} (${other.translatedName})` : other.name}
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-slate-500">{t('food.dish.alternativesHint')}</p>
              </section>
            )}
            <section className="card space-y-3 p-4" aria-label={t('food.questions.title')}>
              <h2 className="font-semibold text-slate-900">{t('food.questions.title')}</h2>
              {data.questions.map(item => (
                <div key={`${item.createdAt}-${item.question}`} className="space-y-1">
                  <p className="text-sm font-semibold text-slate-800">{item.question}</p>
                  <p className="rounded-xl bg-slate-50 p-3 text-sm whitespace-pre-wrap text-slate-700">{item.answer}</p>
                </div>
              ))}
              <form onSubmit={submit} className="flex gap-2">
                <input
                  className="field min-w-0 flex-1"
                  aria-label={t('food.questions.label')}
                  placeholder={t('food.questions.placeholder')}
                  maxLength={MAX_QUESTION}
                  value={question}
                  onChange={e => setQuestion(e.target.value)}
                />
                <button type="submit" className="btn btn-primary" disabled={ask.isPending || !question.trim()}>
                  {t(ask.isPending ? 'food.questions.asking' : 'food.questions.send')}
                </button>
              </form>
            </section>
          </>
        )}
      </main>
    </>
  );
}
