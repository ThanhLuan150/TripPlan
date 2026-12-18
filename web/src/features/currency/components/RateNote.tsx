import {useTranslation} from 'react-i18next';
import {IoTimeOutline, IoWarningOutline} from 'react-icons/io5';
import {formatRateTime, rateLine} from '../format';
import type {ExchangeRate} from '../types';

// "1 USD = 26.000 VND · updated 17/12/2026 07:02 · ExchangeRate-API": the rate used, when the PROVIDER computed it and
// who gave it. A stale rate (the provider did not answer, the last stored table is shown) says so.
export default function RateNote({rate, className = ''}: {rate: ExchangeRate; className?: string}) {
  const {t, i18n} = useTranslation();
  const time = formatRateTime(rate.updatedAt, i18n.resolvedLanguage);
  return (
    <div className={`space-y-1 text-xs text-slate-500 ${className}`} data-testid="rate-note">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="font-semibold text-slate-700" data-testid="rate-line">
          {rateLine(rate.from, rate.to, rate.rate)}
        </span>
        {time && (
          <span className="flex items-center gap-1" data-testid="rate-updated">
            <IoTimeOutline size={13} aria-hidden />
            {t('currency.updated', {time})}
          </span>
        )}
        {rate.provider && <span>{t('currency.source', {provider: rate.provider.name})}</span>}
      </p>
      {rate.stale && (
        <p role="status" className="flex items-start gap-1 text-amber-700" data-testid="rate-stale">
          <IoWarningOutline size={14} className="mt-px shrink-0" aria-hidden />
          {t('currency.stale')}
        </p>
      )}
    </div>
  );
}
