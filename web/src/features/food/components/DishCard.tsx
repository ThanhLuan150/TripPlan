import {ReactNode} from 'react';
import {useTranslation} from 'react-i18next';
import type {DishInfo} from '../types';
import {CompatibilityBadge, Confidence, Ingredients, Reasons} from './Parts';

// Everything shown of one dish. `title` is the name (a link in lists), `actions` sits below.
export default function DishCard({dish, title, actions}: {dish: DishInfo; title?: ReactNode; actions?: ReactNode}) {
  const {t} = useTranslation();
  return (
    <article aria-label={dish.name} className="card space-y-3 p-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-slate-900">{title ?? dish.name}</h3>
          {dish.translatedName && <p className="text-sm text-slate-500">{dish.translatedName}</p>}
          {dish.category && (
            <p className="text-xs text-slate-500">
              {t('food.dish.category')} {dish.category}
            </p>
          )}
          <Confidence value={dish.confidence} />
        </div>
        <span className="shrink-0 text-sm font-semibold text-brand-800">{dish.price?.text ?? t('food.dish.noPrice')}</span>
      </header>
      <CompatibilityBadge status={dish.compatibility.status} />
      <Reasons reasons={dish.compatibility.reasons} />
      {dish.description && (
        <p className="text-sm text-slate-700">
          <span className="font-medium">{t('food.dish.menuSays')}</span> {dish.description}
        </p>
      )}
      {dish.cookingMethod && (
        <p className="text-sm text-slate-700">
          <span className="font-medium">{t('food.dish.cooking')}</span> {dish.cookingMethod}
        </p>
      )}
      <Ingredients dish={dish} />
      {dish.uncertainties.length > 0 && (
        <div className="rounded-xl bg-slate-50 p-3">
          <h4 className="text-xs font-semibold text-slate-600">{t('food.dish.ask')}</h4>
          <ul className="list-disc pl-5 text-sm text-slate-700">
            {dish.uncertainties.map(item => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {actions}
    </article>
  );
}
