import {useCallback, useSyncExternalStore} from 'react';
import {LEDGER_CURRENCY} from './currency';

// The currency the user chose to SEE the money of one trip in (expenses, summary and AI budget share it). A display
// choice only: nothing recorded changes. VND (the ledger currency) means "no conversion". Kept while the app runs.
const chosen = new Map<string, string>();
const listeners = new Set<() => void>();

export const getDisplayCurrency = (tripId: string): string => chosen.get(tripId) ?? LEDGER_CURRENCY;

export const setDisplayCurrency = (tripId: string, code: string) => {
  if (code === LEDGER_CURRENCY) {chosen.delete(tripId);} else {chosen.set(tripId, code);}
  listeners.forEach(l => l());
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const useDisplayCurrency = (tripId: string): [string, (code: string) => void] => {
  const currency = useSyncExternalStore(subscribe, () => getDisplayCurrency(tripId));
  const change = useCallback((code: string) => setDisplayCurrency(tripId, code), [tripId]);
  return [currency, change];
};
