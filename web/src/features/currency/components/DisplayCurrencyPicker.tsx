import {useTranslation} from 'react-i18next';
import CurrencySelect from './CurrencySelect';

// "Show amounts in: [USD]": the currency a trip's money is SHOWN in (a display choice, nothing recorded changes).
export default function DisplayCurrencyPicker({value, onChange}: {value: string; onChange: (code: string) => void}) {
  const {t} = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600" data-testid="display-currency">
      <span>{t('currency.display.label')}</span>
      <CurrencySelect label={t('currency.display.label')} value={value} onChange={onChange} className="w-28" />
    </div>
  );
}
