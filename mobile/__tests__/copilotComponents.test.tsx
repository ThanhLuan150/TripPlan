import {Text, TextInput, TouchableOpacity} from 'react-native';
import CopilotComposer from '../src/components/CopilotComposer';
import CopilotContextBanner from '../src/components/CopilotContextBanner';
import {AssistantMessage, FailedMessage, UserMessage} from '../src/components/CopilotMessage';
import CopilotReference from '../src/components/CopilotReference';
import DayCard from '../src/components/DayCard';
import i18n from '../src/i18n';
import {formatDate} from '../src/lib/date';
import {nav, resetNav} from './helpers/nav';
import {
  assistantMessage,
  dayReference,
  lakeReference,
  marketReference,
  tripContext,
  userMessage,
} from './helpers/copilot';
import {act, allText, press, pressText, render, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
const date = (iso: string) => formatDate(iso, i18n.language);
type Tree = ReturnType<typeof renderApp>;

const byLabel = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.type === TouchableOpacity && n.props.accessibilityLabel === label);
const byId = (tree: Tree, testID: string) => tree.root.findAll(n => n.props.testID === testID && typeof n.type === 'string');

beforeEach(() => resetNav());

describe('CopilotReference: a day or a place the answer relies on', () => {
  it('a day opens the trip on that day', () => {
    const tree = renderApp(<CopilotReference tripId="t1" reference={dayReference} />);

    expect(allText(tree)).toContain(t('copilot.reference.day', {number: 1, title: 'Trung tâm'}));
    press(byLabel(tree, t('copilot.reference.openDay', {name: 'Trung tâm', day: 1}))[0]);

    expect(nav.navigate).toHaveBeenCalledWith('TripDetail', {id: 't1', dayId: 'd1'});
  });

  it('a place opens the trip on its day, and has a button to the page of its destination', () => {
    const tree = renderApp(<CopilotReference tripId="t1" reference={lakeReference} />);

    expect(allText(tree)).toContain('Hồ Xuân Hương');
    expect(allText(tree)).toContain(t('copilot.reference.dayShort', {number: 1}));
    press(byLabel(tree, t('copilot.reference.openActivity', {name: 'Hồ Xuân Hương', day: 1}))[0]);
    expect(nav.navigate).toHaveBeenLastCalledWith('TripDetail', {id: 't1', dayId: 'd1'});

    press(byLabel(tree, t('copilot.reference.openDestination', {name: 'Phường 1'}))[0]);
    expect(nav.navigate).toHaveBeenLastCalledWith('DestinationReviews', {destination: 'Phường 1'});
  });

  it('a place without a destination has no such button, and one without a day opens the trip', () => {
    const tree = renderApp(
      <CopilotReference tripId="t1" reference={{...marketReference, dayId: undefined}} />,
    );

    expect(byLabel(tree, t('copilot.reference.openDestination', {name: 'x'}))).toHaveLength(0);
    expect(tree.root.findAll(n => n.type === TouchableOpacity)).toHaveLength(1);
    press(byLabel(tree, t('copilot.reference.openActivity', {name: 'Chợ đêm Đà Lạt', day: 1}))[0]);
    expect(nav.navigate).toHaveBeenCalledWith('TripDetail', {id: 't1'});
  });
});

describe('UserMessage', () => {
  it('shows what was asked, the day it was about and the places it pointed at', () => {
    const tree = renderApp(<UserMessage tripId="t1" message={userMessage()} />);

    const text = allText(tree);
    expect(text).toContain('Tối nay làm gì?');
    expect(text).toContain(date('2026-12-20'));
    expect(text).toContain('Chợ đêm Đà Lạt');
  });

  it('shows only the text when it was about the whole trip', () => {
    const tree = renderApp(<UserMessage tripId="t1" message={userMessage({metadata: {}})} />);

    expect(allText(tree)).toBe('Tối nay làm gì?');
  });
});

describe('AssistantMessage: verified facts, the AI\'s words and its assumptions are told apart', () => {
  it('shows the answer, its recommendations (an alternative marked), what it relies on and the assumptions', () => {
    const tree = renderApp(<AssistantMessage tripId="t1" message={assistantMessage()} />);

    const text = allText(tree);
    expect(text).toContain('Bạn nên đi dạo Hồ Xuân Hương trước khi trời tối.');
    expect(byId(tree, 'copilot-recommendation')).toHaveLength(2);
    expect(text).toContain('Dạo hồ Xuân Hương');
    expect(text).toContain('Nằm ngay trong ngày 1 của bạn');
    expect(text.match(new RegExp(t('copilot.alternative'), 'g'))).toHaveLength(1);
    // verified: the references and what the AI was given
    expect(byId(tree, 'copilot-verified')).toHaveLength(1);
    expect(text).toContain(t('copilot.verified'));
    expect(text).toContain(
      [
        t('copilot.sources.itinerary', {name: 'Đà Lạt 3 ngày'}),
        t('copilot.sources.preferences'),
        t('copilot.sources.weather', {provider: 'Open-Meteo'}),
      ].join(' · '),
    );
    // assumptions: never shown as facts
    expect(byId(tree, 'copilot-assumptions')).toHaveLength(1);
    expect(text).toContain(t('copilot.assumptions'));
    expect(text).toContain('• Chợ đêm mở đến khuya');
    expect(text).toContain(t('copilot.assumptionsHint'));
    expect(byId(tree, 'copilot-ungrounded')).toHaveLength(0);
    expect(text).not.toContain(t('copilot.truncated'));
  });

  it('says so when the answer is not tied to the plan, or is plain text the server could not structure', () => {
    const plain = renderApp(
      <AssistantMessage tripId="t1" message={assistantMessage({metadata: {structured: true}})} />,
    );
    expect(allText(plain)).toContain(t('copilot.ungrounded'));
    expect(byId(plain, 'copilot-verified')).toHaveLength(0);
    expect(byId(plain, 'copilot-assumptions')).toHaveLength(0);
    expect(byId(plain, 'copilot-recommendation')).toHaveLength(0);

    const unstructured = renderApp(
      <AssistantMessage tripId="t1" message={assistantMessage({metadata: {structured: false}})} />,
    );
    expect(allText(unstructured)).toContain(t('copilot.unstructured'));
  });

  it('shows verified references without sources, and says when a long plan was only partly read', () => {
    const tree = renderApp(
      <AssistantMessage
        tripId="t1"
        message={assistantMessage({metadata: {references: [dayReference], context: {truncated: true}}})}
      />,
    );

    expect(byId(tree, 'copilot-verified')).toHaveLength(1);
    expect(allText(tree)).toContain(t('copilot.truncated'));
    expect(allText(tree)).not.toContain(t('copilot.sources.preferences'));
  });

  it('the references of the answer open the trip', () => {
    const tree = renderApp(<AssistantMessage tripId="t1" message={assistantMessage()} />);

    press(byLabel(tree, t('copilot.reference.openDay', {name: 'Trung tâm', day: 1}))[0]);

    expect(nav.navigate).toHaveBeenCalledWith('TripDetail', {id: 't1', dayId: 'd1'});
  });
});

describe('FailedMessage', () => {
  it('says what went wrong and asks again on retry', () => {
    const retry = jest.fn();
    const tree = renderApp(
      <FailedMessage error={{key: 'copilot.errors.rateLimited', params: {minutes: 10}, retryable: true}} busy={false} onRetry={retry} />,
    );

    expect(allText(tree)).toContain(t('copilot.errors.rateLimited', {minutes: 10}));
    pressText(tree, t('copilot.retry'));

    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('offers no retry for what retrying cannot fix, and none while busy', () => {
    const final = renderApp(
      <FailedMessage error={{key: 'copilot.errors.disabled', retryable: false}} busy={false} onRetry={jest.fn()} />,
    );
    expect(allText(final)).toContain(t('copilot.errors.disabled'));
    expect(allText(final)).not.toContain(t('copilot.retry'));

    const busy = renderApp(
      <FailedMessage error={{key: 'copilot.errors.timeout', retryable: true}} busy onRetry={jest.fn()} />,
    );
    expect(byLabel(busy, t('copilot.retry'))[0].props.disabled).toBe(true);
  });
});

describe('CopilotContextBanner', () => {
  it('shows the trip, its dates, what is known, the focus and that there is no live data', () => {
    const tree = renderApp(<CopilotContextBanner context={tripContext} date={null} />);

    const text = allText(tree);
    expect(text).toContain('Đà Lạt 3 ngày');
    expect(text).toContain('Lâm Đồng');
    expect(text).toContain(`${date('2026-12-20')} - ${date('2026-12-22')} · ${t('copilot.context.counts', {days: 2, activities: 3})}`);
    expect(text).toContain(t('copilot.wholeTrip'));
    expect(text).toContain(t('copilot.context.noLiveData'));
    expect(text).not.toContain(t('copilot.context.omitted', {count: 1}));
  });

  it('names the day in focus, and the days that were left out of a very long plan', () => {
    const tree = renderApp(
      <CopilotContextBanner
        context={{...tripContext, itinerary: {...tripContext.itinerary, omittedDays: 4}}}
        date="2026-12-21"
      />,
    );

    expect(allText(tree)).toContain(t('copilot.context.day', {number: 2, date: date('2026-12-21')}));
    expect(allText(tree)).toContain(t('copilot.context.omitted', {count: 4}));
  });

  it('a trip without dates or a place shows neither, and a day that is not in the trip is the whole trip', () => {
    const tree = renderApp(
      <CopilotContextBanner
        context={{...tripContext, trip: {...tripContext.trip, location: '', startDate: null, endDate: null}}}
        date="2030-01-01"
      />,
    );

    expect(allText(tree)).toContain(t('copilot.context.counts', {days: 2, activities: 3}));
    expect(allText(tree)).not.toContain(' - ');
    expect(allText(tree)).toContain(t('copilot.wholeTrip'));
    expect(byLabel(tree, t('copilot.reference.openDestination', {name: 'x'}))).toHaveLength(0);
  });

  it('opens the trip and the page of its destination', () => {
    const tree = renderApp(<CopilotContextBanner context={tripContext} date={null} />);

    pressText(tree, 'Đà Lạt 3 ngày');
    expect(nav.navigate).toHaveBeenLastCalledWith('TripDetail', {id: 't1'});
    press(byLabel(tree, t('copilot.reference.openDestination', {name: 'Lâm Đồng'}))[0]);
    expect(nav.navigate).toHaveBeenLastCalledWith('DestinationReviews', {destination: 'Lâm Đồng'});
  });
});

describe('CopilotComposer', () => {
  const props = () => ({
    value: '',
    onChange: jest.fn(),
    onSend: jest.fn(),
    disabled: false,
    days: tripContext.itinerary.days,
    date: null as string | null,
    onDateChange: jest.fn(),
    references: [] as {type: 'day' | 'activity'; id: string; label: string}[],
    onReferencesChange: jest.fn(),
  });
  const mount = (over = {}) => {
    const p = {...props(), ...over};
    return {p, tree: renderApp(<CopilotComposer {...p} />)};
  };
  const openOptions = (tree: Tree) => press(byLabel(tree, t('copilot.options'))[0]);
  const input = (tree: Tree) => tree.root.findAllByType(TextInput).find(n => n.props.accessibilityLabel === t('copilot.message'))!;
  const send = (tree: Tree) => byLabel(tree, t('copilot.send'))[0];
  const dropdown = (tree: Tree, placeholder: string) =>
    tree.root.findAllByType(TextInput).find(n => n.props.placeholder === placeholder)!;
  const toggle = (tree: Tree, placeholder: string) => {
    const box = dropdown(tree, placeholder).parent!.parent!;
    const caret = box.findAll(n => n.props.accessibilityRole === 'button' && n.props.onPress)[0];
    press(caret);
  };

  it('writes the question, and sends it only when there is some text', () => {
    const empty = mount();
    expect(send(empty.tree).props.disabled).toBe(true);
    act(() => input(empty.tree).props.onChangeText('Tối nay làm gì?'));
    expect(empty.p.onChange).toHaveBeenCalledWith('Tối nay làm gì?');

    const filled = mount({value: '  Tối nay làm gì?  '});
    expect(send(filled.tree).props.disabled).toBe(false);
    press(send(filled.tree));
    expect(filled.p.onSend).toHaveBeenCalledTimes(1);
    expect(byLabel(filled.tree, t('copilot.removePlace', {name: 'x'}))).toHaveLength(0);
  });

  it('cannot send blank text, text that is too long, or while an answer is coming', () => {
    expect(send(mount({value: '   '}).tree).props.disabled).toBe(true);
    expect(send(mount({value: 'x'.repeat(1001)}).tree).props.disabled).toBe(true);
    expect(send(mount({value: 'hi', disabled: true}).tree).props.disabled).toBe(true);
  });

  it('shows the counter from 80% of the limit, in red when it is over', () => {
    expect(allText(mount({value: 'x'.repeat(799)}).tree)).not.toContain('/1000');
    expect(allText(mount({value: 'x'.repeat(800)}).tree)).toContain(t('copilot.counter', {count: 800, max: 1000}));
    const over = mount({value: 'x'.repeat(1001)}).tree;
    expect(allText(over)).toContain(t('copilot.counter', {count: 1001, max: 1000}));
  });

  it('keeps the pickers closed until the options button is pressed', () => {
    const {tree} = mount();
    expect(allText(tree)).not.toContain(t('copilot.dayLabel'));

    openOptions(tree);
    expect(allText(tree)).toContain(t('copilot.dayLabel'));
    expect(allText(tree)).toContain(t('copilot.placeLabel'));

    openOptions(tree);
    expect(allText(tree)).not.toContain(t('copilot.dayLabel'));
  });

  it('chooses the day the question is about, or the whole trip', () => {
    const {p, tree} = mount({date: '2026-12-21'});
    openOptions(tree);
    expect(dropdown(tree, t('copilot.wholeTrip')).props.value).toBe(t('copilot.dayOption', {number: 2, date: date('2026-12-21')}));

    toggle(tree, t('copilot.wholeTrip'));
    pressText(tree, t('copilot.dayOption', {number: 1, date: date('2026-12-20')}));
    expect(p.onDateChange).toHaveBeenLastCalledWith('2026-12-20');

    toggle(tree, t('copilot.wholeTrip'));
    pressText(tree, t('copilot.wholeTrip'), 'last');
    expect(p.onDateChange).toHaveBeenLastCalledWith(null);
  });

  it('only days that have a date can be chosen', () => {
    const days = [{...tripContext.itinerary.days[0], date: null}, tripContext.itinerary.days[1]];
    const {tree} = mount({days});
    openOptions(tree);
    toggle(tree, t('copilot.wholeTrip'));

    expect(allText(tree)).toContain(t('copilot.dayOption', {number: 2, date: date('2026-12-21')}));
    expect(allText(tree)).not.toContain(t('copilot.dayOption', {number: 1, date: date('2026-12-20')}));
  });

  it('adds a place of the plan to the question (not one that is already in it)', () => {
    const {p, tree} = mount({references: [{type: 'activity', id: 'a1', label: 'Hồ Xuân Hương'}]});
    openOptions(tree);
    toggle(tree, t('copilot.pickPlace'));

    expect(allText(tree)).not.toContain(t('copilot.placeOption', {number: 1, name: 'Hồ Xuân Hương'}));
    pressText(tree, t('copilot.placeOption', {number: 2, name: 'Thác Datanla'}));

    expect(p.onReferencesChange).toHaveBeenCalledWith([
      {type: 'activity', id: 'a1', label: 'Hồ Xuân Hương'},
      {type: 'activity', id: 'a3', label: 'Thác Datanla'},
    ]);
  });

  it('two places with the same name can both be chosen', () => {
    const days = [
      {...tripContext.itinerary.days[0], activities: [{id: 'x1', name: 'Quán cà phê', location: null}, {id: 'x2', name: 'Quán cà phê', location: null}]},
    ];
    const {p, tree} = mount({days});
    openOptions(tree);
    toggle(tree, t('copilot.pickPlace'));

    pressText(tree, `${t('copilot.placeOption', {number: 1, name: 'Quán cà phê'})} (2)`);

    expect(p.onReferencesChange).toHaveBeenCalledWith([{type: 'activity', id: 'x2', label: 'Quán cà phê'}]);
  });

  it('offers no more places at the limit, or when the plan has none left', () => {
    const five = Array.from({length: 5}, (_, i) => ({type: 'activity' as const, id: `p${i}`, label: `Place ${i}`}));
    const full = mount({references: five});
    openOptions(full.tree);
    expect(allText(full.tree)).not.toContain(t('copilot.placeLabel'));

    const none = mount({days: [{...tripContext.itinerary.days[0], activities: []}]});
    openOptions(none.tree);
    expect(allText(none.tree)).not.toContain(t('copilot.placeLabel'));
  });

  it('shows the places the question points at, and removes one', () => {
    const references = [
      {type: 'activity' as const, id: 'a1', label: 'Hồ Xuân Hương'},
      {type: 'activity' as const, id: 'a2', label: 'Chợ đêm'},
    ];
    const {p, tree} = mount({references});

    expect(allText(tree)).toContain('Hồ Xuân Hương');
    press(byLabel(tree, t('copilot.removePlace', {name: 'Hồ Xuân Hương'}))[0]);

    expect(p.onReferencesChange).toHaveBeenCalledWith([references[1]]);
  });

  it('has a place for another way to ask (voice)', () => {
    const tree = render(<CopilotComposer {...props()} extra={<Text>voice</Text>} />);

    expect(allText(tree)).toContain('voice');
  });
});

describe('DayCard: ask the Copilot about a day', () => {
  const day = {_id: 'd1', title: 'Ngày 1', date: '2026-12-20', challenges: []};

  it('offers the question only on an open day, and only when it can be asked', () => {
    const onAsk = jest.fn();
    const open = renderApp(<DayCard day={day} open onToggle={jest.fn()} onAsk={onAsk}>{null}</DayCard>);
    pressText(open, t('copilot.askAboutDay'));
    expect(onAsk).toHaveBeenCalledTimes(1);

    const closed = renderApp(<DayCard day={day} open={false} onToggle={jest.fn()} onAsk={onAsk}>{null}</DayCard>);
    expect(allText(closed)).not.toContain(t('copilot.askAboutDay'));
    const plain = renderApp(<DayCard day={day} open onToggle={jest.fn()}>{null}</DayCard>);
    expect(allText(plain)).not.toContain(t('copilot.askAboutDay'));
  });
});
