import {useTranslation} from 'react-i18next';
import DropdownSelect from '@/components/ui/DropdownSelect';
import {currencyChoices, currencyName, useCurrencies} from '../hooks';

// A currency picker in the app's own dropdown (never the browser's <select>): "USD · US Dollar".
export default function CurrencySelect({
  value,
  onChange,
  label,
  className = '',
}: {
  value: string;
  onChange: (code: string) => void;
  // accessible name of the button
  label: string;
  className?: string;
}) {
  const {i18n} = useTranslation();
  const {data} = useCurrencies();
  const options = currencyChoices(data, [value]).map(({code}) => ({
    value: code,
    label: `${code} · ${currencyName(code, i18n.resolvedLanguage)}`,
    short: code,
  }));
  return (
    <DropdownSelect
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      className={className}
      menuClassName="min-w-64 left-0"
    />
  );
}
