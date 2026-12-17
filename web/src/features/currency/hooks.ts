import {useQuery} from '@tanstack/react-query';
import {useCallback, useEffect, useState} from 'react';
import {storage} from '@/lib/storage';
import {currencyApi} from './api/currencyApi';
import {LEDGER_CURRENCY, type Currency} from './types';

// supported currencies (they hold no rate: it never goes stale)
export const useCurrencies = () =>
  useQuery({
    queryKey: ['currencies'],
    queryFn: currencyApi.list,
    staleTime: Infinity,
  });

// 1 `from` in `to`. A currency against itself is 1 and asks nothing. The backend caches the provider's table, so
// asking again is cheap; a few minutes here keep the screen from asking on every keystroke.
export const useExchangeRate = (from: string, to: string, enabled = true) =>
  useQuery({
    queryKey: ['currencyRate', from, to],
    queryFn: () => currencyApi.rate(from, to),
    enabled: enabled && !!from && !!to && from !== to,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

// the options of a currency list: the code first, so it can be typed and read ("USD · US Dollar")
export const currencyName = (code: string, language?: string): string => {
  try {
    return (
      new Intl.DisplayNames(language ? [language] : undefined, {
        type: 'currency',
      }).of(code) ?? code
    );
  } catch {
    return code;
  }
};

// the list to offer: what the backend sent, plus the codes that must be there (the current choice) when it has not loaded
export const currencyChoices = (list: Currency[] | undefined, ensure: string[] = []): Currency[] => {
  const base = list ?? [];
  const missing = [...new Set(ensure.filter(code => code && !base.some(c => c.code === code)))];
  return [
    ...missing.map(code => ({
      code,
      decimals: code === 'VND' || code === 'JPY' || code === 'KRW' ? 0 : 2,
    })),
    ...base,
  ];
};

const key = (tripId: string) => `displayCurrency:${tripId}`;
const EVENT = 'display-currency-change';

// The currency the user chose to SEE the money of one trip in (expenses, summary and AI budget share it). It is a
// display choice only: nothing recorded changes. Kept on this device; VND (the ledger currency) means "no conversion".
export const useDisplayCurrency = (tripId: string): [string, (code: string) => void] => {
  const read = useCallback(() => storage.getItem(key(tripId)) || LEDGER_CURRENCY, [tripId]);
  const [currency, setCurrency] = useState(read);
  useEffect(() => {
    setCurrency(read());
    const listener = (event: Event) => (event as CustomEvent<string>).detail === tripId && setCurrency(read());
    window.addEventListener(EVENT, listener);
    return () => window.removeEventListener(EVENT, listener);
  }, [tripId, read]);
  const change = useCallback(
    (code: string) => {
      if (code === LEDGER_CURRENCY) {
        storage.removeItem(key(tripId));
      } else {
        storage.setItem(key(tripId), code);
      }
      window.dispatchEvent(new CustomEvent(EVENT, {detail: tripId}));
    },
    [tripId],
  );
  return [currency, change];
};
