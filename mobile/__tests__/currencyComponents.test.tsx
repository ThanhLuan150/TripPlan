import {TextInput, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {currencyApi} from '../src/api';
import CurrencyConverter from '../src/components/Currency/CurrencyConverter';
import {currencyChoices} from '../src/components/Currency/CurrencySelect';
import DisplayCurrencyPicker from '../src/components/Currency/DisplayCurrencyPicker';
import RateNote from '../src/components/Currency/RateNote';
import DropdownInput from '../src/components/DropdownInput';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  currencyApi: {list: jest.fn(), rate: jest.fn()},
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const rate = (over = {}) => ({
  from: 'USD',
  to: 'VND',
  rate: 26000,
  inverseRate: 0.0000385,
  updatedAt: '2026-12-17T00:00:01.000Z',
  fetchedAt: '2026-12-17T01:00:00.000Z',
  stale: false,
  provider: {name: 'ExchangeRate-API', url: ''},
  ...over,
});
const dropdowns = (tree: Tree) => tree.root.findAllByType(DropdownInput);
const pick = (tree: Tree, i: number, code: string) =>
  act(() => dropdowns(tree)[i].props.onPick(dropdowns(tree)[i].props.options.find((o: string) => o.startsWith(`${code} ·`))));
const amount = (tree: Tree) => tree.root.findAllByType(TextInput)[0];
const result = (tree: Tree) => tree.root.findByProps({testID: 'convert-result'}).props.children;

beforeEach(() => {
  jest.clearAllMocks();
  (currencyApi.list as jest.Mock).mockResolvedValue([
    {code: 'VND', decimals: 0},
    {code: 'USD', decimals: 2},
    {code: 'JPY', decimals: 0},
  ]);
  (currencyApi.rate as jest.Mock).mockImplementation(async (from: string, to: string) =>
    from === 'USD' && to === 'VND' ? rate() : from === 'VND' && to === 'USD' ? rate({from: 'VND', to: 'USD', rate: 0.0000385}) : rate({from, to, rate: 173.3333}),
  );
});

describe('RateNote', () => {
  it('shows the rate, when the provider computed it and who it is', () => {
    const tree = renderApp(<RateNote rate={rate() as any} />);
    const text = allText(tree);

    expect(text).toContain('1 USD = 26.000 VND');
    expect(text).toContain(t('currency.source', {provider: 'ExchangeRate-API'}));
    expect(text).toContain(t('currency.updated', {time: ''}).split('{{')[0].replace(/\s+$/, ''));
    expect(tree.root.findAllByProps({testID: 'rate-stale'})).toHaveLength(0);
  });

  it('says so when the provider did not answer and old rates are shown', () => {
    const tree = renderApp(<RateNote rate={rate({stale: true, provider: null, updatedAt: null}) as any} />);

    expect(allText(tree)).toContain(t('currency.stale'));
    expect(tree.root.findAllByProps({testID: 'rate-updated'})).toHaveLength(0);
  });
});

describe('currency choices', () => {
  it('offers what the backend sent, plus the current choice when the list has not loaded', () => {
    expect(currencyChoices(undefined, ['USD'])).toEqual(['USD']);
    expect(currencyChoices([{code: 'VND', decimals: 0}], ['USD', 'VND', ''])).toEqual(['USD', 'VND']);
  });
});

describe('DisplayCurrencyPicker', () => {
  it('is a dropdown of the app (never a native picker) and reports the choice', async () => {
    const onChange = jest.fn();
    const tree = renderApp(<DisplayCurrencyPicker value="VND" onChange={onChange} />);
    await flush();

    expect(allText(tree)).toContain(t('currency.display.label'));
    expect(dropdowns(tree)).toHaveLength(1);
    act(() => dropdowns(tree)[0].props.onToggle());
    expect(dropdowns(tree)[0].props.open).toBe(true);
    pick(tree, 0, 'USD');

    expect(onChange).toHaveBeenCalledWith('USD');
    expect(dropdowns(tree)[0].props.open).toBe(false);
  });
});

describe('CurrencyConverter', () => {
  const mount = async () => {
    const tree = renderApp(<CurrencyConverter />);
    await flush();
    return tree;
  };

  it('converts with the rate of the provider and shows the rate with its time', async () => {
    const tree = await mount();

    expect(result(tree)).toBe('26.000 VND');
    expect(allText(tree)).toContain('1 USD = 26.000 VND');
    act(() => amount(tree).props.onChangeText('2,5'));
    expect(result(tree)).toBe('65.000 VND');
    expect(currencyApi.rate).toHaveBeenCalledWith('USD', 'VND');
  });

  it('rounds to the smallest unit of the target currency', async () => {
    const tree = await mount();
    pick(tree, 0, 'JPY');
    pick(tree, 1, 'USD');
    await flush();
    act(() => amount(tree).props.onChangeText('100'));

    expect(currencyApi.rate).toHaveBeenCalledWith('JPY', 'USD');
    expect(result(tree)).toBe('17.333,33 USD');
  });

  it('swaps the two currencies', async () => {
    const tree = await mount();
    press(tree.root.findAll(n => n.props.accessibilityLabel === t('currency.converter.swap') && n.type === TouchableOpacity)[0]);
    await flush();

    expect(dropdowns(tree)[0].props.value).toContain('VND');
    expect(dropdowns(tree)[1].props.value).toContain('USD');
    expect(result(tree)).toBe('0,00 USD');
  });

  it('the same currency twice is exactly 1 and asks nothing', async () => {
    const tree = await mount();
    (currencyApi.rate as jest.Mock).mockClear();
    pick(tree, 1, 'USD');
    await flush();

    expect(result(tree)).toBe('1,00 USD');
    expect(allText(tree)).toContain(t('currency.converter.sameCurrency'));
    expect(currencyApi.rate).not.toHaveBeenCalled();
  });

  it('refuses an amount that is not a number', async () => {
    const tree = await mount();
    act(() => amount(tree).props.onChangeText('abc'));

    expect(allText(tree)).toContain(t('currency.converter.invalidAmount'));
    expect(result(tree)).toBe('—');
  });

  it('says why there is no rate and tries again on request', async () => {
    (currencyApi.rate as jest.Mock).mockRejectedValueOnce({response: {status: 503, data: {code: 'CURRENCY_RATE_LIMITED'}}});
    const tree = await mount();

    expect(allText(tree)).toContain(t('currency.errors.busy'));
    press(tree.root.findAll(n => n.props.accessibilityLabel === t('currency.retry') && n.type === TouchableOpacity)[0]);
    await flush();

    expect(result(tree)).toBe('26.000 VND');
    expect(allText(tree)).not.toContain(t('currency.errors.busy'));
  });
});
