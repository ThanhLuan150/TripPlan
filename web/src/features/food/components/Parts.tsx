import {useTranslation} from 'react-i18next';
import {IoAlertCircle, IoCheckmarkCircleOutline, IoCloseCircle, IoHelpCircle, IoInformationCircleOutline} from 'react-icons/io5';
import type {CompatibilityReason, CompatibilityStatus, DishInfo, Ingredient} from '../types';

// Always on screen: a photo can never prove a dish is free of something.
export function Disclaimer() {
  const {t} = useTranslation();
  return (
    <p role="note" className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <IoInformationCircleOutline size={18} className="mt-0.5 shrink-0" aria-hidden />
      {t('food.disclaimer')}
    </p>
  );
}

const BADGES = {
  conflict: {tone: 'bg-rose-100 text-rose-800', Icon: IoCloseCircle},
  possible_conflict: {tone: 'bg-amber-100 text-amber-800', Icon: IoAlertCircle},
  unknown: {tone: 'bg-slate-100 text-slate-700', Icon: IoHelpCircle},
  no_conflict_found: {tone: 'bg-sky-100 text-sky-800', Icon: IoCheckmarkCircleOutline},
};

export function CompatibilityBadge({status}: {status: CompatibilityStatus}) {
  const {t} = useTranslation();
  if (status === 'not_checked') {
    return null;
  }
  const {tone, Icon} = BADGES[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>
      <Icon aria-hidden />
      {t(`food.compatibility.${status}`)}
    </span>
  );
}

// Why the dish may not match, saying whether the menu or the AI is the source.
export function Reasons({reasons}: {reasons: CompatibilityReason[]}) {
  const {t} = useTranslation();
  if (reasons.length === 0) {
    return null;
  }
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
      {reasons.map(reason => {
        const preference =
          reason.preference === 'excluded' ? t('food.reasons.excluded', {term: reason.term}) : t(`food.preferences.types.${reason.preference}`);
        const kind = reason.needsCertification ? 'certification' : reason.source;
        return (
          <li key={`${reason.preference}-${reason.term ?? ''}-${reason.ingredient}`}>
            {t(`food.reasons.${kind}`, {preference, ingredient: reason.ingredient})}
          </li>
        );
      })}
    </ul>
  );
}

// What the menu prints and what the AI estimates are two separate, labelled lists.
export function Ingredients({dish}: {dish: Pick<DishInfo, 'listedIngredients' | 'inferredIngredients'>}) {
  const {t} = useTranslation();
  const list = (items: Ingredient[], key: 'listed' | 'inferred') => (
    <section aria-label={t(`food.dish.${key}`)}>
      <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{t(`food.dish.${key}`)}</h4>
      {items.length === 0 ? (
        <p className="text-sm text-slate-400">{t('food.dish.none')}</p>
      ) : (
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {items.map(item => (
            <li
              key={item.name}
              className={`rounded-full px-2.5 py-1 text-xs ${
                key === 'listed' ? 'bg-emerald-50 text-emerald-900' : 'border border-dashed border-slate-300 text-slate-700'
              }`}>
              {item.name}
              {item.certainty && ` (${t(`food.dish.certainty.${item.certainty}`)})`}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  return (
    <div className="space-y-2">
      {list(dish.listedIngredients, 'listed')}
      {list(dish.inferredIngredients, 'inferred')}
    </div>
  );
}

export function Confidence({value}: {value: number}) {
  const {t} = useTranslation();
  const level = value >= 0.8 ? 'high' : value >= 0.5 ? 'medium' : 'low';
  return (
    <span className="text-xs text-slate-500">
      {t('food.dish.confidence', {level: t(`food.dish.levels.${level}`), percent: Math.round(value * 100)})}
    </span>
  );
}
