import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router-dom';
import {describe, expect, it, vi} from 'vitest';
import {
  AssistantMessage,
  FailedMessage,
  TypingIndicator,
  UserMessage,
} from '@/features/travelAssistant/components/CopilotMessage';
import ReferenceChip from '@/features/travelAssistant/components/ReferenceChip';
import {formatDate} from '@/lib/date';
import {t} from '../../utils/render';
import {
  assistantMessage,
  dayReference,
  lakeReference,
  marketReference,
  userMessage,
} from '../../fixtures/travelAssistant';

const inRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('ReferenceChip', () => {
  it('opens the day of the trip', () => {
    inRouter(<ReferenceChip tripId="t1" reference={dayReference} />);

    const link = screen.getByRole('link', {name: /Trung tâm/});
    expect(link).toHaveAttribute('href', '/assistant/trips/t1?day=d1');
    expect(link).toHaveTextContent(t('copilot.reference.day', {number: 1, title: 'Trung tâm'}));
  });

  it('opens the day of a place, and its destination page when it has a location', () => {
    inRouter(<ReferenceChip tripId="t1" reference={lakeReference} />);

    expect(screen.getByRole('link', {name: /Hồ Xuân Hương/})).toHaveAttribute('href', '/assistant/trips/t1?day=d1');
    expect(screen.getByRole('link', {name: t('copilot.reference.openDestination', {name: 'Phường 1'})})).toHaveAttribute(
      'href',
      `/destination/${encodeURIComponent('Phường 1')}`,
    );
  });

  it('has no destination link for a place without a location', () => {
    inRouter(<ReferenceChip tripId="t1" reference={marketReference} />);

    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('opens the trip itself when a place does not say its day', () => {
    inRouter(<ReferenceChip tripId="t1" reference={{...marketReference, dayId: undefined}} />);

    expect(screen.getByRole('link')).toHaveAttribute('href', '/assistant/trips/t1');
  });
});

describe('UserMessage', () => {
  it('shows the question with the day and the places it was about', () => {
    inRouter(<UserMessage tripId="t1" message={userMessage()} />);

    expect(screen.getByText('Tối nay làm gì?')).toBeInTheDocument();
    expect(screen.getByText(formatDate('2026-12-20'))).toBeInTheDocument();
    expect(screen.getByRole('link', {name: /Chợ đêm Đà Lạt/})).toBeInTheDocument();
  });

  it('shows nothing around a question that was about the whole trip', () => {
    inRouter(<UserMessage tripId="t1" message={userMessage({metadata: {}})} />);

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(formatDate('2026-12-20'))).toBeNull();
  });
});

describe('AssistantMessage: verified, the AI\'s own words and assumptions are told apart', () => {
  it('shows the answer, the recommendations with their reason and alternative, and what it is based on', () => {
    inRouter(<AssistantMessage tripId="t1" message={assistantMessage()} />);

    expect(screen.getByText('Bạn nên đi dạo Hồ Xuân Hương trước khi trời tối.')).toBeInTheDocument();

    const [main, alternative] = screen.getAllByTestId('copilot-recommendation');
    expect(main).toHaveTextContent('Dạo hồ Xuân Hương');
    expect(main).toHaveTextContent('Nằm ngay trong ngày 1 của bạn');
    expect(within(main).getByRole('link', {name: /Hồ Xuân Hương/})).toHaveAttribute('href', '/assistant/trips/t1?day=d1');
    expect(main).not.toHaveTextContent(t('copilot.alternative'));
    expect(alternative).toHaveTextContent(t('copilot.alternative'));
    expect(within(alternative).queryByRole('link')).toBeNull();

    const verified = screen.getByTestId('copilot-verified');
    expect(verified).toHaveTextContent(t('copilot.verified'));
    expect(within(verified).getAllByTestId('copilot-reference')).toHaveLength(2);
    expect(verified).toHaveTextContent(t('copilot.sources.itinerary', {name: 'Đà Lạt 3 ngày'}));
    expect(verified).toHaveTextContent(t('copilot.sources.preferences'));
    expect(verified).toHaveTextContent(t('copilot.sources.weather', {provider: 'Open-Meteo'}));
    expect(screen.queryByTestId('copilot-ungrounded')).toBeNull();
  });

  it('shows what the AI only assumed apart from the verified part, with a warning', () => {
    inRouter(<AssistantMessage tripId="t1" message={assistantMessage()} />);

    const assumptions = screen.getByTestId('copilot-assumptions');
    expect(assumptions).toHaveTextContent(t('copilot.assumptions'));
    expect(assumptions).toHaveTextContent('Chợ đêm mở đến khuya');
    expect(assumptions).toHaveTextContent(t('copilot.assumptionsHint'));
    expect(screen.getByTestId('copilot-verified')).not.toContainElement(assumptions);
  });

  it('says so when the answer is not tied to the plan, and when it could not be checked at all', () => {
    const base = assistantMessage();
    const {rerender} = inRouter(
      <AssistantMessage tripId="t1" message={{...base, metadata: {structured: true, references: [], assumptions: ['Một giả định']}}} />,
    );
    expect(screen.getByTestId('copilot-ungrounded')).toHaveTextContent(t('copilot.ungrounded'));
    expect(screen.queryByTestId('copilot-verified')).toBeNull();

    rerender(
      <MemoryRouter>
        <AssistantMessage tripId="t1" message={{...base, metadata: {structured: false}}} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('copilot-ungrounded')).toHaveTextContent(t('copilot.unstructured'));
    expect(screen.queryByTestId('copilot-assumptions')).toBeNull();
    expect(screen.queryByTestId('copilot-recommendation')).toBeNull();
  });

  it('lists the references without sources when there are none, and notes a long plan that was cut', () => {
    const message = assistantMessage();
    inRouter(
      <AssistantMessage
        tripId="t1"
        message={{...message, metadata: {...message.metadata, sources: undefined, context: {truncated: true}}}}
      />,
    );

    expect(screen.getByTestId('copilot-verified')).not.toHaveTextContent(t('copilot.sources.preferences'));
    expect(screen.getByText(t('copilot.truncated'))).toBeInTheDocument();
  });
});

describe('FailedMessage and TypingIndicator', () => {
  it('shows what went wrong and lets the person ask again', async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(<FailedMessage error={{key: 'copilot.errors.timeout', retryable: true}} onRetry={onRetry} busy={false} />);

    expect(screen.getByRole('alert')).toHaveTextContent(t('copilot.errors.timeout'));
    await user.click(screen.getByRole('button', {name: t('copilot.retry')}));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('fills in the values of the text and disables the retry while a request is running', () => {
    render(
      <FailedMessage error={{key: 'copilot.errors.rateLimited', params: {minutes: 4}, retryable: true}} onRetry={vi.fn()} busy />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(t('copilot.errors.rateLimited', {minutes: 4}));
    expect(screen.getByRole('button', {name: t('copilot.retry')})).toBeDisabled();
  });

  it('offers no retry for an error that retrying cannot fix', () => {
    render(<FailedMessage error={{key: 'copilot.errors.disabled', retryable: false}} onRetry={vi.fn()} busy={false} />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows that the assistant is answering', () => {
    render(<TypingIndicator />);

    expect(screen.getByRole('status', {name: t('copilot.typing')})).toBeInTheDocument();
  });
});
