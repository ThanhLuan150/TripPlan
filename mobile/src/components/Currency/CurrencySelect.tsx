import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {useCurrencies} from '../../hooks/queries';
import {Currency} from '../../lib/currency';
import DropdownInput from '../DropdownInput';

// the options to offer: what the backend sent, plus the codes that must be there (the current choice) when it has not loaded
export const currencyChoices = (list: Currency[] | undefined, ensure: string[] = []): string[] => {
  const base = (list ?? []).map(c => c.code);
  return [...new Set([...ensure.filter(code => code && !base.includes(code)), ...base])];
};

const nameOf = (code: string, language?: string): string => {
  try {
    return new Intl.DisplayNames(language ? [language] : undefined, {type: 'currency'}).of(code) ?? code;
  } catch {
    return code;
  }
};

// "USD · US Dollar" in the app's own dropdown (never a native picker); `label` is the placeholder / accessible name
export default function CurrencySelect({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (code: string) => void;
  label: string;
}) {
  const {i18n} = useTranslation();
  const {data} = useCurrencies();
  const [open, setOpen] = useState(false);
  const text = (code: string) => `${code} · ${nameOf(code, i18n.language)}`;
  const codes = currencyChoices(data, [value]);
  return (
    <DropdownInput
      icon="cash-outline"
      value={text(value)}
      placeholder={label}
      editable={false}
      open={open}
      options={codes.map(text)}
      onToggle={() => setOpen(o => !o)}
      onPick={option => {
        onChange(codes.find(code => text(code) === option) ?? value);
        setOpen(false);
      }}
    />
  );
}
