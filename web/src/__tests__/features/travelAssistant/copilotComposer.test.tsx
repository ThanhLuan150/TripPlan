import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import {describe, expect, it, vi} from 'vitest';
import CopilotComposer, {type PickedReference} from '@/features/travelAssistant/components/CopilotComposer';
import {COPILOT_MAX_MESSAGE, COPILOT_MAX_REFERENCES} from '@/features/travelAssistant/types';
import {formatDate} from '@/lib/date';
import {t} from '../../utils/render';
import {tripContext} from '../../fixtures/travelAssistant';

const days = tripContext.itinerary.days;

// a small host that keeps the state the page keeps
function Host({
  onSend = vi.fn(),
  disabled = false,
  initialText = '',
  initialReferences = [],
  initialDate = null,
  onDate = vi.fn(),
  extra,
}: {
  onSend?: () => void;
  disabled?: boolean;
  initialText?: string;
  initialReferences?: PickedReference[];
  initialDate?: string | null;
  onDate?: (date: string | null) => void;
  extra?: React.ReactNode;
}) {
  const [value, setValue] = useState(initialText);
  const [date, setDate] = useState<string | null>(initialDate);
  const [references, setReferences] = useState<PickedReference[]>(initialReferences);
  return (
    <CopilotComposer
      value={value}
      onChange={setValue}
      onSend={onSend}
      disabled={disabled}
      days={days}
      date={date}
      onDateChange={next => {
        onDate(next);
        setDate(next);
      }}
      references={references}
      onReferencesChange={setReferences}
      extra={extra}
    />
  );
}

const box = () => screen.getByRole('textbox', {name: t('copilot.message')});
// the option of an open dropdown (its button is what is clicked)
const choose = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(within(screen.getByRole('option', {name})).getByRole('button'));
const sendButton = () => screen.getByRole('button', {name: t('copilot.send')});

describe('CopilotComposer: writing a question', () => {
  it('sends with the button or with Enter, but not with Shift+Enter, and not while empty', async () => {
    const onSend = vi.fn();
    const user = userEvent.setup();
    render(<Host onSend={onSend} />);

    expect(sendButton()).toBeDisabled();
    await user.type(box(), '   ');
    await user.keyboard('{Enter}');
    expect(onSend).not.toHaveBeenCalled();

    await user.type(box(), 'Tối nay làm gì?');
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(onSend).not.toHaveBeenCalled();

    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledTimes(1);
    await user.click(sendButton());
    expect(onSend).toHaveBeenCalledTimes(2);
  });

  it('cannot send while a request is running', async () => {
    const onSend = vi.fn();
    const user = userEvent.setup();
    render(<Host onSend={onSend} disabled initialText="Xin chào" />);

    expect(sendButton()).toBeDisabled();
    await user.type(box(), '{Enter}');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('counts the characters near the limit and refuses a message that is too long', () => {
    const {rerender} = render(<Host initialText={'a'.repeat(COPILOT_MAX_MESSAGE * 0.8 - 1)} />);
    expect(screen.queryByText(/\/1000/)).toBeNull();

    rerender(<Host key="near" initialText={'a'.repeat(COPILOT_MAX_MESSAGE * 0.8)} />);
    expect(screen.getByText(`${COPILOT_MAX_MESSAGE * 0.8}/${COPILOT_MAX_MESSAGE}`)).toBeInTheDocument();
    expect(sendButton()).toBeEnabled();

    rerender(<Host key="long" initialText={'a'.repeat(COPILOT_MAX_MESSAGE + 1)} />);
    expect(screen.getByRole('alert')).toHaveTextContent(t('copilot.errors.tooLong', {max: COPILOT_MAX_MESSAGE}));
    expect(sendButton()).toBeDisabled();
    expect(box()).toHaveAttribute('aria-invalid', 'true');
  });

  it('has a place for another way to ask (voice) next to the send button', () => {
    render(<Host extra={<button type="button">mic</button>} />);

    expect(screen.getByRole('button', {name: 'mic'})).toBeInTheDocument();
  });
});

describe('CopilotComposer: the day and the places the question is about', () => {
  it('offers the whole trip and each dated day, and reports the choice (the whole trip is null)', async () => {
    const onDate = vi.fn();
    const user = userEvent.setup();
    render(<Host onDate={onDate} />);

    const trigger = screen.getByRole('button', {name: t('copilot.dayLabel')});
    expect(trigger).toHaveTextContent(t('copilot.wholeTrip'));
    await user.click(trigger);
    const list = screen.getByRole('listbox', {name: t('copilot.dayLabel')});
    expect(within(list).getAllByRole('option')).toHaveLength(3);

    await user.click(within(list).getByText(t('copilot.dayOption', {number: 2, date: formatDate('2026-12-21')})));
    expect(onDate).toHaveBeenLastCalledWith('2026-12-21');
    expect(screen.getByRole('button', {name: t('copilot.dayLabel')})).toHaveTextContent(`2`);

    await user.click(screen.getByRole('button', {name: t('copilot.dayLabel')}));
    await choose(user, t('copilot.wholeTrip'));
    expect(onDate).toHaveBeenLastCalledWith(null);
  });

  it('leaves out a day that has no date', async () => {
    const user = userEvent.setup();
    render(
      <CopilotComposer
        value=""
        onChange={vi.fn()}
        onSend={vi.fn()}
        disabled={false}
        days={[{...days[0], date: null}, days[1]]}
        date={null}
        onDateChange={vi.fn()}
        references={[]}
        onReferencesChange={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', {name: t('copilot.dayLabel')}));
    expect(screen.getAllByRole('option')).toHaveLength(2);
  });

  it('adds a place as a chip, takes it out of the list, and removes it again', async () => {
    const user = userEvent.setup();
    render(<Host />);

    await user.click(screen.getByRole('button', {name: t('copilot.placeLabel')}));
    expect(screen.getAllByRole('option')).toHaveLength(4); // the prompt + 3 places
    await choose(user, t('copilot.placeOption', {number: 1, name: 'Hồ Xuân Hương'}));

    const chips = screen.getByRole('list', {name: t('copilot.pointingAt')});
    expect(within(chips).getByText('Hồ Xuân Hương')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: t('copilot.placeLabel')}));
    expect(screen.queryByRole('option', {name: t('copilot.placeOption', {number: 1, name: 'Hồ Xuân Hương'})})).toBeNull();
    await choose(user, t('copilot.pickPlace'));
    expect(within(chips).getAllByRole('listitem')).toHaveLength(1);

    await user.click(screen.getByRole('button', {name: t('copilot.removePlace', {name: 'Hồ Xuân Hương'})}));
    expect(screen.queryByRole('list', {name: t('copilot.pointingAt')})).toBeNull();
  });

  it(`keeps at most ${COPILOT_MAX_REFERENCES} places in one question`, async () => {
    const full: PickedReference[] = Array.from({length: COPILOT_MAX_REFERENCES}, (_, i) => ({
      type: 'activity',
      id: `x${i}`,
      label: `Place ${i}`,
    }));
    const user = userEvent.setup();
    render(<Host initialReferences={full} />);

    await user.click(screen.getByRole('button', {name: t('copilot.placeLabel')}));
    await choose(user, t('copilot.placeOption', {number: 1, name: 'Hồ Xuân Hương'}));

    expect(within(screen.getByRole('list', {name: t('copilot.pointingAt')})).getAllByRole('listitem')).toHaveLength(
      COPILOT_MAX_REFERENCES,
    );
  });
});
