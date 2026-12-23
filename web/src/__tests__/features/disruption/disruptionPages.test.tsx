// AI-009: report a disruption, read the analysis, compare and preview recovery options, apply only after a
// confirmation, undo, and the recovery history.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {disruptionApi} from '@/features/disruption/api/disruptionApi';
import DisruptionPage from '@/features/disruption/pages/DisruptionPage';
import DisruptionsPage from '@/features/disruption/pages/DisruptionsPage';
import {tripsApi} from '@/features/trips/api/tripsApi';
import {uploadImage} from '@/lib/upload';
import {httpError, pending, renderWithProviders, t} from '../../utils/render';
import {analysis, day, detail, suggestion} from '../../fixtures/disruption';

vi.mock('@/features/disruption/api/disruptionApi', () => ({
  disruptionApi: {list: vi.fn(), report: vi.fn(), get: vi.fn(), analyze: vi.fn(), recoveryOptions: vi.fn(), apply: vi.fn(), undo: vi.fn()},
}));
vi.mock('@/features/trips/api/tripsApi', () => ({tripsApi: {get: vi.fn()}, challengeApi: {}}));
vi.mock('@/lib/upload', () => ({uploadImage: vi.fn(), uploadErrorKey: () => null}));

const api = vi.mocked(disruptionApi);
const trip = {
  dataTripDays: [
    {_id: 'd1', date: '2026-12-20T00:00:00.000Z', title: 'Ngày 1', challenges: [{_id: 'a1', nameLocation: 'Hồ Xuân Hương'}, {_id: 'a2', nameLocation: 'Chợ đêm'}]},
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.get).mockResolvedValue(trip as never);
  api.list.mockResolvedValue({disruptions: [], canEdit: true});
  api.report.mockResolvedValue(detail().disruption);
  api.get.mockResolvedValue(detail());
});

const listPage = () =>
  renderWithProviders(<DisruptionsPage />, {route: '/assistant/trips/t1/disruptions', path: '/assistant/trips/:idTrip/disruptions'});
const page = () =>
  renderWithProviders(<DisruptionPage />, {
    route: '/assistant/trips/t1/disruptions/x1',
    path: '/assistant/trips/:idTrip/disruptions/:disruptionId',
  });
const button = (key: string) => screen.getByRole('button', {name: t(key)});
const confirm = (user: ReturnType<typeof userEvent.setup>, key: string) =>
  user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t(key)}));

describe('DisruptionsPage: report', () => {
  it('sends the chosen category, activities, description, delay and photo, then opens the report', async () => {
    const user = userEvent.setup();
    vi.mocked(uploadImage).mockResolvedValue('http://x/files/1');
    listPage();
    await screen.findByRole('form', {name: t('disruption.reportTitle')});

    await user.click(button('disruption.category'));
    await user.click(screen.getByRole('button', {name: t('disruption.categories.other')}));
    await user.type(screen.getByLabelText(t('disruption.customCategory')), 'Đau chân');
    await user.click(button('disruption.day'));
    await user.click(screen.getAllByRole('button', {name: /20\/12\/2026/}).at(-1)!);
    await user.click(screen.getByRole('checkbox', {name: 'Chợ đêm'}));
    await user.click(screen.getByRole('checkbox', {name: 'Hồ Xuân Hương'}));
    await user.click(screen.getByRole('checkbox', {name: 'Hồ Xuân Hương'}));
    await user.type(screen.getByLabelText(t('disruption.description')), 'Đi lại khó');
    await user.type(screen.getByLabelText(t('disruption.delay')), '90');
    await user.upload(screen.getByLabelText(t('disruption.addPhoto'), {selector: 'input'}), new File(['x'], 'a.png', {type: 'image/png'}));
    expect(await screen.findByRole('img', {name: t('disruption.photo', {number: 1})})).toBeInTheDocument();
    await user.click(button('disruption.submit'));

    await waitFor(() =>
      expect(api.report).toHaveBeenCalledWith('t1', {
        category: 'other',
        customCategory: 'Đau chân',
        description: 'Đi lại khó',
        affectedActivityIds: ['a2'],
        date: '2026-12-20',
        expectedDelayMinutes: 90,
        attachments: ['http://x/files/1'],
      }),
    );
    expect(await screen.findByTestId('location')).toHaveTextContent('/assistant/trips/t1/disruptions/x1');
  });

  it('checks the description and the delay before sending, and can remove a photo', async () => {
    const user = userEvent.setup();
    vi.mocked(uploadImage).mockResolvedValueOnce('http://x/files/1').mockRejectedValueOnce(new Error('no'));
    listPage();
    await screen.findByRole('form', {name: t('disruption.reportTitle')});
    await user.type(screen.getByLabelText(t('disruption.delay')), '1.5');
    await user.click(button('disruption.submit'));
    expect(screen.getByText(t('disruption.errors.description'))).toBeInTheDocument();
    expect(screen.getByText(t('disruption.errors.delay'))).toBeInTheDocument();
    expect(api.report).not.toHaveBeenCalled();

    const input = screen.getByLabelText(t('disruption.addPhoto'), {selector: 'input'});
    await user.upload(input, new File(['x'], 'a.png', {type: 'image/png'}));
    await user.click(await screen.findByRole('button', {name: t('disruption.removePhoto', {number: 1})}));
    expect(screen.queryByRole('img', {name: t('disruption.photo', {number: 1})})).toBeNull();
    await user.upload(input, new File(['x'], 'b.png', {type: 'image/png'}));
    expect(await screen.findByText(t('disruption.errors.generic'))).toBeInTheDocument();
  });

  it('shows why the server refused the report', async () => {
    const user = userEvent.setup();
    api.report.mockRejectedValue(httpError(403, {code: 'VIEW_ONLY'}));
    listPage();
    await user.type(await screen.findByLabelText(t('disruption.description')), 'Trễ');
    await user.click(button('disruption.submit'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('disruption.errors.viewOnly'));
  });

  it('lists the history, and a view member gets no form', async () => {
    api.list.mockResolvedValue({disruptions: [detail({}, {status: 'applied'}).disruption], canEdit: false});
    listPage();
    expect(await screen.findByText(t('disruption.viewOnly'))).toBeInTheDocument();
    expect(screen.queryByRole('form')).toBeNull();
    const history = screen.getByRole('region', {name: t('disruption.history')});
    expect(within(history).getByRole('link')).toHaveAttribute('href', '/assistant/trips/t1/disruptions/x1');
    expect(history).toHaveTextContent(t('disruption.status.applied'));
  });

  it('retries after a failed load', async () => {
    const user = userEvent.setup();
    api.list.mockRejectedValueOnce(httpError(500));
    listPage();
    await user.click(await screen.findByRole('button', {name: t('copilot.retry')}));
    expect(await screen.findByText(t('disruption.empty'))).toBeInTheDocument();
  });
});

describe('DisruptionPage', () => {
  const ready = () =>
    detail(
      {
        suggestions: [
          suggestion(),
          suggestion({
            id: 's2',
            scenario: 'move',
            title: 'Dời sang ngày 2',
            timeImpactMinutes: 30,
            preview: [day([{id: 'a9', name: 'Thác', change: 'moved_in'}, {id: 'a8', name: 'Quảng trường', change: 'replaced'}])],
          }),
          suggestion({id: 's3', scenario: 'minor_adjust', title: 'Giữ nguyên', timeImpactMinutes: 0, preview: [], pros: [], cons: [], verify: []}),
          suggestion({id: 's4', scenario: 'replace', title: 'Cũ', stale: true, applicable: false, preview: null, timeImpactMinutes: null}),
        ],
      },
      {status: 'options_ready', analysis, attachments: ['http://x/files/1']},
    );

  it('analyses the impact and then asks for options', async () => {
    const user = userEvent.setup();
    api.analyze.mockResolvedValue(detail({}, {status: 'analyzed', analysis}));
    api.recoveryOptions.mockResolvedValue(ready());
    page();

    expect(await screen.findByText(t('disruption.unverified'))).toBeInTheDocument();
    await user.click(button('disruption.analysis.run'));
    const section = await screen.findByRole('region', {name: t('disruption.analysis.title')});
    for (const text of ['Chợ đêm', 'Đến muộn', 'Cà phê khuya', 'Lịch dày', 'Còn 2 ngày', 'Giờ bay', 'Hồ Xuân Hương → Chợ đêm: đi bộ']) {
      expect(section).toHaveTextContent(text);
    }
    await user.click(button('disruption.options.run'));
    expect(await screen.findByTestId('scenario-skip')).toHaveTextContent('Bỏ chợ đêm');
  });

  it('compares the scenarios and changes nothing until the preview is confirmed', async () => {
    const user = userEvent.setup();
    api.get.mockResolvedValue(ready());
    api.apply.mockResolvedValue(detail({}, {status: 'applied', analysis}));
    page();

    const skip = await screen.findByTestId('scenario-skip');
    expect(skip).toHaveTextContent(t('disruption.options.timeLess', {minutes: 60}));
    expect(skip).toHaveTextContent(t('disruption.options.costUnknown'));
    expect(screen.getByTestId('scenario-move')).toHaveTextContent(t('disruption.options.timeMore', {minutes: 30}));
    expect(screen.getByTestId('scenario-minor_adjust')).toHaveTextContent(t('disruption.options.timeSame'));
    const stale = screen.getByTestId('scenario-replace');
    expect(stale).toHaveTextContent(t('disruption.options.stale'));
    expect(stale).toHaveTextContent(t('disruption.options.timeUnknown'));
    expect(within(stale).queryByRole('button')).toBeNull();

    await user.click(within(screen.getByTestId('scenario-minor_adjust')).getByRole('button'));
    expect(screen.getByText(t('disruption.options.noChanges'))).toBeInTheDocument();
    await user.click(within(screen.getByTestId('scenario-move')).getByRole('button'));
    const preview = screen.getByRole('region', {name: t('disruption.options.preview')});
    expect(preview).toHaveTextContent(t('disruption.options.movedIn'));
    expect(preview).toHaveTextContent(t('disruption.options.replaced'));

    await user.click(button('disruption.apply.button'));
    expect(api.apply).not.toHaveBeenCalled();
    await confirm(user, 'common.cancel');
    expect(api.apply).not.toHaveBeenCalled();

    await user.click(button('disruption.apply.button'));
    await confirm(user, 'disruption.apply.confirm');
    await waitFor(() => expect(api.apply).toHaveBeenCalledWith('x1', 's2'));
    expect(await screen.findByText(t('disruption.apply.done'))).toBeInTheDocument();
  });

  it('shows the history and undoes after a confirmation', async () => {
    const user = userEvent.setup();
    const entry = {id: 'h1', appliedBy: 'An', appliedAt: '2026-12-20T09:00:00.000Z', undoneAt: null, undoneBy: null, days: [day([])]};
    api.get.mockResolvedValue(detail({history: [entry], suggestions: [suggestion({status: 'applied', applicable: false, preview: null})]}, {status: 'applied', analysis}));
    api.undo.mockResolvedValue(
      detail({history: [{...entry, undoneAt: '2026-12-20T10:00:00.000Z', undoneBy: 'Bình'}]}, {status: 'undone', analysis}),
    );
    page();

    const history = await screen.findByRole('region', {name: t('disruption.changes.title')});
    expect(history).toHaveTextContent('An');
    expect(history).toHaveTextContent(t('disruption.options.emptyDay'));
    expect(screen.queryByRole('button', {name: t('disruption.analysis.again')})).toBeNull();
    await user.click(button('disruption.undo.button'));
    expect(api.undo).not.toHaveBeenCalled();
    await confirm(user, 'disruption.undo.confirm');
    await waitFor(() => expect(api.undo).toHaveBeenCalledWith('x1'));
    expect(await screen.findByText(t('disruption.undo.done'))).toBeInTheDocument();
    expect(screen.getByRole('region', {name: t('disruption.changes.title')})).toHaveTextContent('Bình');
  });

  it('says why a step failed', async () => {
    const user = userEvent.setup();
    api.analyze.mockRejectedValue(httpError(429, {code: 'DISRUPTION_RATE_LIMITED', retryAfterSeconds: 120}));
    page();
    await user.click(await screen.findByRole('button', {name: t('disruption.analysis.run')}));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('disruption.errors.rateLimited', {minutes: 2}));
  });

  it('gives a view member nothing to change', async () => {
    api.get.mockResolvedValue({...ready(), canEdit: false});
    page();
    await screen.findByTestId('scenario-skip');
    for (const key of ['disruption.analysis.again', 'disruption.options.again']) {
      expect(screen.queryByRole('button', {name: t(key)})).toBeNull();
    }
  });

  it('shows a spinner, then says when it cannot be opened', async () => {
    api.get.mockReturnValueOnce(pending());
    const first = page();
    expect(screen.queryByText(t('disruption.unverified'))).toBeNull();
    first.unmount();
    api.get.mockRejectedValue(httpError(404));
    page();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('disruption.errors.notFound'));
  });
});

describe('edge cases', () => {
  it('offers only days that have a date and falls back to the summary of a place without a name', async () => {
    const user = userEvent.setup();
    vi.mocked(tripsApi.get).mockResolvedValue({
      dataTripDays: [{title: 'Ngày 1', date: '', challenges: [{_id: 'a1', challengeSummary: 'Đi dạo'}]}],
    } as never);
    listPage();
    expect(await screen.findByRole('checkbox', {name: 'Đi dạo'})).toBeInTheDocument();
    await user.click(button('disruption.day'));
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await user.type(screen.getByLabelText(t('disruption.description')), 'Trễ');
    await user.click(button('disruption.submit'));
    await waitFor(() =>
      expect(api.report).toHaveBeenCalledWith('t1', {
        category: 'flight',
        description: 'Trễ',
        affectedActivityIds: [],
        date: null,
        expectedDelayMinutes: null,
        attachments: [],
      }),
    );
  });

  it('shows a custom category, an empty analysis, an undone option and a day without a date', async () => {
    api.get.mockResolvedValue(
      detail(
        {suggestions: [suggestion({status: 'undone', preview: [{...day([]), date: null}]})]},
        {
          customCategory: 'Đau chân',
          expectedDelayMinutes: null,
          date: null,
          reportedBy: '',
          status: 'undone',
          analysis: {...analysis, affected: [], dependencies: [{from: 'A', to: 'B', reason: ''}], remainingTime: '', subsequent: []},
        },
      ),
    );
    const user = userEvent.setup();
    page();
    expect(await screen.findByRole('heading', {name: 'Đau chân'})).toBeInTheDocument();
    expect(screen.getByText(t('disruption.analysis.none'))).toBeInTheDocument();
    expect(screen.getByTestId('scenario-skip')).toHaveTextContent(t('disruption.options.undone'));
    await user.click(button('disruption.options.preview'));
    expect(screen.getByRole('region', {name: t('disruption.options.preview')})).toHaveTextContent(
      t('disruption.dayOption', {number: 1, date: '-'}),
    );
  });

  it('marks a completed place and says why apply or undo was refused', async () => {
    const user = userEvent.setup();
    api.get.mockResolvedValue(
      detail({suggestions: [suggestion()]}, {status: 'options_ready', analysis: {...analysis, affected: [{...analysis.affected[0], completed: true, explanation: ''}]}}),
    );
    api.apply.mockRejectedValue(httpError(409, {code: 'ITINERARY_CHANGED'}));
    const first = page();
    expect(await screen.findByText(t('disruption.analysis.completed'))).toBeInTheDocument();
    await user.click(button('disruption.options.preview'));
    await user.click(button('disruption.apply.button'));
    await confirm(user, 'disruption.apply.confirm');
    expect(await screen.findByRole('alert')).toHaveTextContent(t('disruption.errors.changed'));
    first.unmount();

    api.get.mockResolvedValue(detail({}, {status: 'applied', analysis}));
    api.undo.mockRejectedValue(httpError(409, {code: 'UNDO_CONFLICT'}));
    page();
    await user.click(await screen.findByRole('button', {name: t('disruption.undo.button')}));
    await confirm(user, 'disruption.undo.confirm');
    expect(await screen.findByText(t('disruption.errors.undoConflict'))).toBeInTheDocument();
  });
});

describe('DisruptionPage: proposed changes', () => {
  it('says each change in words on the card, before any preview', async () => {
    api.get.mockResolvedValue(
      detail(
        {
          suggestions: [
            suggestion({
              proposedChanges: [
                {type: 'move', name: 'Chợ đêm', day: 1, toDay: 2},
                {type: 'skip', name: 'Cà phê', day: 1},
                {type: 'replace', name: 'Hồ', day: 1, replacement: {name: 'Bảo tàng'}},
                {type: 'reorder', day: 2},
              ],
            }),
            suggestion({id: 's2', scenario: 'minor_adjust', proposedChanges: []}),
          ],
        },
        {status: 'options_ready', analysis},
      ),
    );
    page();

    const card = await screen.findByTestId('scenario-skip');
    expect(card).toHaveTextContent(t('disruption.options.change.move', {name: 'Chợ đêm', day: 1, toDay: 2}));
    expect(card).toHaveTextContent(t('disruption.options.change.skip', {name: 'Cà phê', day: 1}));
    expect(card).toHaveTextContent(t('disruption.options.change.replace', {name: 'Hồ', to: 'Bảo tàng', day: 1}));
    expect(card).toHaveTextContent(t('disruption.options.change.reorder', {day: 2}));
    expect(screen.getByTestId('scenario-minor_adjust')).toHaveTextContent(t('disruption.options.noChanges'));
  });
});
