import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {IoBookmark, IoBookmarkOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import Spinner from '@/components/ui/Spinner';
import {formatDate} from '@/lib/date';
import {foodApi} from '../api/foodApi';
import DishCard from '../components/DishCard';
import {Disclaimer} from '../components/Parts';
import {foodError} from '../errors';
import {groupByCategory} from '../group';
import {useAnalysis, useFoodChange, useMenuImage} from '../hooks';
import type {Dish} from '../types';

// AI-010: the results of one menu photo.
export default function AnalysisPage() {
  const {t} = useTranslation();
  const {analysisId} = useParams();
  const navigate = useNavigate();
  const query = useAnalysis(analysisId);
  const image = useMenuImage(analysisId, !!query.data?.analysis.hasImage);
  const toggle = useFoodChange((dish: Dish) => (dish.savedId ? foodApi.unsave(dish.savedId) : foodApi.save(dish.id)));
  const data = query.data;

  return (
    <>
      <BackHeader title={t('food.results.title')} onBack={() => navigate(routes.FoodScreen)} />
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
            {image && <img src={image} alt={t('food.results.photo')} className="mx-auto max-h-72 rounded-xl" />}
            <p className="text-xs text-slate-500">
              {data.analysis.imageExpiresAt
                ? t('food.results.photoUntil', {date: formatDate(data.analysis.imageExpiresAt)})
                : t('food.results.photoDeleted')}
            </p>
            {data.analysis.status !== 'completed' && (
              <p role="alert" className="card p-4 text-sm text-slate-600">
                {t(`food.history.${data.analysis.status}`)}
              </p>
            )}
            {data.preferences.preferenceType.length + data.preferences.excludedIngredients.length === 0 && (
              <p className="text-sm text-slate-600">
                <Link to={routes.FoodPreferences} className="font-semibold text-brand-700 underline">
                  {t('food.results.setPreferences')}
                </Link>
              </p>
            )}
            {toggle.isError && (
              <p role="alert" className="text-sm text-rose-700">
                {t(foodError(toggle.error).key)}
              </p>
            )}
            {groupByCategory(data.dishes, t('food.results.otherCategory')).map(([category, dishes]) => (
              <section key={category} aria-label={category} className="space-y-3">
                <h2 className="text-lg font-semibold text-slate-900">{category}</h2>
                {dishes.map(dish => (
                  <DishCard
                    key={dish.id}
                    dish={dish}
                    title={
                      <Link to={routes.FoodDishScreen(dish.id)} className="hover:underline">
                        {dish.name}
                      </Link>
                    }
                    actions={
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="btn btn-outline"
                          aria-pressed={!!dish.savedId}
                          disabled={toggle.isPending}
                          onClick={() => toggle.mutate(dish)}>
                          {dish.savedId ? <IoBookmark aria-hidden /> : <IoBookmarkOutline aria-hidden />}
                          {t(dish.savedId ? 'food.dish.savedMark' : 'food.dish.save')}
                        </button>
                        <Link to={routes.FoodDishScreen(dish.id)} className="btn btn-outline">
                          {t('food.dish.details')}
                        </Link>
                      </div>
                    }
                  />
                ))}
              </section>
            ))}
            {data.extractedText && (
              <details className="card p-4">
                <summary className="cursor-pointer text-sm font-semibold text-slate-700">{t('food.results.text')}</summary>
                <pre className="mt-2 text-sm whitespace-pre-wrap text-slate-600">{data.extractedText}</pre>
              </details>
            )}
          </>
        )}
      </main>
    </>
  );
}
