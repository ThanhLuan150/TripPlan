import {useTranslation} from 'react-i18next';
import {useNavigate} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import Spinner from '@/components/ui/Spinner';
import {foodApi} from '../api/foodApi';
import DishCard from '../components/DishCard';
import {Disclaimer} from '../components/Parts';
import {foodError} from '../errors';
import {useFoodChange, useSavedDishes} from '../hooks';

// AI-010: the personal food collection.
export default function SavedDishesPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const query = useSavedDishes();
  const remove = useFoodChange((id: string) => foodApi.unsave(id));
  const failure = query.error ?? remove.error;

  return (
    <>
      <BackHeader title={t('food.saved.title')} onBack={() => navigate(routes.FoodScreen)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Disclaimer />
        {failure && (
          <p role="alert" className="card p-4 text-center text-sm text-slate-600">
            {t(foodError(failure).key)}
          </p>
        )}
        {!query.data && !query.isError && (
          <div className="grid place-items-center p-8">
            <Spinner />
          </div>
        )}
        {query.data?.length === 0 && <p className="text-sm text-slate-500">{t('food.saved.empty')}</p>}
        {query.data?.map(dish => (
          <DishCard
            key={dish.id}
            dish={dish}
            actions={
              <button type="button" className="btn btn-outline" disabled={remove.isPending} onClick={() => remove.mutate(dish.id)}>
                {t('food.saved.remove')}
              </button>
            }
          />
        ))}
      </main>
    </>
  );
}
