import {screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {currencyApi} from '@/features/currency/api/currencyApi';
import CurrencySelect from '@/features/currency/components/CurrencySelect';
import DisplayCurrencyPicker from '@/features/currency/components/DisplayCurrencyPicker';
import RateNote from '@/features/currency/components/RateNote';
import {useDisplayCurrency} from '@/features/currency/hooks';
import {currencyChoices, currencyName} from '@/features/currency/hooks';
import {storage} from '@/lib/storage';
import {act, renderHook} from '@testing-library/react';
import {pending, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/currency/api/currencyApi');

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
  vi.mocked(currencyApi.list).mockResolvedValue([
    {code: 'VND', decimals: 0},
    {code: 'USD', decimals: 2},
    {code: 'JPY', decimals: 0},
  ]);
});

describe('CurrencySelect', () => {
  it('is the app dropdown: a button with the code, a list of "CODE · name", never a browser select', async () => {
    const onChange = vi.fn();
    const {container} = renderWithProviders(<CurrencySelect label="Pay in" value="USD" onChange={onChange} />);

    const button = screen.getByRole('button', {name: 'Pay in'});
    expect(button).toHaveTextContent('USD');
    await userEvent.click(button);
    const list = await screen.findByRole('listbox', {name: 'Pay in'});
    expect(await within(list).findByRole('button', {name: /^JPY ·/})).toBeInTheDocument();
    expect(container.querySelector('select')).toBeNull();

    await userEvent.click(within(list).getByRole('button', {name: /^JPY ·/}));
    expect(onChange).toHaveBeenCalledWith('JPY');
  });

  it('keeps the chosen currency in the list even before the list arrives (or when it fails)', async () => {
    vi.mocked(currencyApi.list).mockReturnValue(pending());
    renderWithProviders(<CurrencySelect label="Pay in" value="EUR" onChange={vi.fn()} />);

    expect(screen.getByRole('button', {name: 'Pay in'})).toHaveTextContent('EUR');
  });
});

describe('currency helpers', () => {
  it('names a currency in the language, and the choices never lose the ones asked to keep', () => {
    expect(currencyName('USD', 'en')).toMatch(/dollar/i);
    expect(currencyName('ZZZ', 'en')).toBe('ZZZ');
    expect(currencyChoices(undefined, ['VND', 'JPY']).map(c => c.code)).toEqual(['VND', 'JPY']);
    expect(currencyChoices([{code: 'USD', decimals: 2}], ['USD', 'KRW']).map(c => c.code)).toEqual(['KRW', 'USD']);
  });
});

describe('the currency a trip is shown in', () => {
  it('is VND (no conversion) until chosen, kept per trip on this device, and shared by every screen of the trip', () => {
    const first = renderHook(() => useDisplayCurrency('t1'));
    const second = renderHook(() => useDisplayCurrency('t1'));
    const other = renderHook(() => useDisplayCurrency('t2'));
    expect(first.result.current[0]).toBe('VND');

    act(() => first.result.current[1]('USD'));

    expect(first.result.current[0]).toBe('USD');
    expect(second.result.current[0]).toBe('USD'); // the expense list and the AI budget move together
    expect(other.result.current[0]).toBe('VND');
    expect(storage.getItem('displayCurrency:t1')).toBe('USD');

    act(() => first.result.current[1]('VND'));
    expect(second.result.current[0]).toBe('VND');
    expect(storage.getItem('displayCurrency:t1')).toBeNull();
  });

  it('the picker offers the app dropdown with a label', async () => {
    const onChange = vi.fn();
    renderWithProviders(<DisplayCurrencyPicker value="VND" onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', {name: t('currency.display.label')}));
    await userEvent.click(within(await screen.findByRole('listbox')).getByRole('button', {name: /^USD ·/}));

    expect(onChange).toHaveBeenCalledWith('USD');
  });
});

describe('RateNote', () => {
  const base = {
    from: 'USD',
    to: 'VND',
    rate: 26000,
    inverseRate: 0,
    updatedAt: '2026-12-17T00:00:01.000Z',
    fetchedAt: null,
    stale: false,
    provider: {name: 'ExchangeRate-API', url: ''},
  };

  it('shows the rate, when the provider computed it and who gave it; a stale rate says so', () => {
    const {rerender} = renderWithProviders(<RateNote rate={base} />);
    expect(screen.getByTestId('rate-line')).toHaveTextContent('1 USD = 26.000 VND');
    expect(screen.getByTestId('rate-note')).toHaveTextContent('ExchangeRate-API');
    expect(screen.queryByTestId('rate-stale')).toBeNull();

    rerender(<RateNote rate={{...base, stale: true, updatedAt: null, provider: null}} />);
    expect(screen.getByTestId('rate-stale')).toBeInTheDocument();
    expect(screen.queryByTestId('rate-updated')).toBeNull();
  });
});
