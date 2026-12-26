// AI-013: choosing a scenario, the conversation with its feedback, and the progress page.
import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {languageApi} from '@/features/language/api';
import CoachPage from '@/features/language/pages/CoachPage';
import ProgressPage from '@/features/language/pages/ProgressPage';
import SessionPage from '@/features/language/pages/SessionPage';
import {currentPath, httpError, renderWithProviders, t} from '../../utils/render';
import {catalogue, head, progress, session} from '../../fixtures/language';

vi.mock('@/features/language/api', () => ({
  languageApi: {
    catalogue: vi.fn(), start: vi.fn(), session: vi.fn(), sessions: vi.fn(), send: vi.fn(), complete: vi.fn(), remove: vi.fn(), progress: vi.fn(),
  },
}));

const api = vi.mocked(languageApi);

beforeEach(() => {
  vi.resetAllMocks();
  api.catalogue.mockResolvedValue(catalogue);
  api.start.mockResolvedValue({...session, id: 's9'});
  api.session.mockResolvedValue(session);
  api.sessions.mockResolvedValue({sessions: [head, {...head, id: 's2', status: 'completed'}], page: 1, total: 21, hasMore: true});
  api.send.mockResolvedValue({
    session: {...session, turnCount: 2},
    messages: [{id: 'm4', role: 'user', content: 'Two nights.', translation: '', hint: '', feedback: null, createdAt: ''}],
  });
  api.complete.mockResolvedValue({...session, status: 'completed'});
  api.remove.mockResolvedValue();
  api.progress.mockResolvedValue(progress);
});

const coach = (search?: string) => renderWithProviders(<CoachPage />, {route: '/language-coach', search});
const talk = () =>
  renderWithProviders(<SessionPage />, {route: '/language-coach/sessions/s1', path: '/language-coach/sessions/:sessionId'});
const button = (key: string, params?: Record<string, unknown>) => screen.getByRole('button', {name: t(key, params)});

describe('CoachPage', () => {
  it('starts a practice with the app dropdowns, never a native select or window.confirm', async () => {
    const user = userEvent.setup();
    const native = vi.spyOn(window, 'confirm');
    const {container} = coach();
    await user.click(await screen.findByRole('button', {name: /Hotel check-in/}));
    await user.click(button('languageCoach.setup.target'));
    await user.click(within(screen.getByRole('listbox')).getByRole('button', {name: '日本語'}));
    await user.click(button('languageCoach.setup.level'));
    await user.click(screen.getByRole('button', {name: t('languageCoach.levels.advanced')}));
    await user.click(button('languageCoach.setup.source'));
    await user.click(within(screen.getByRole('listbox')).getByRole('button', {name: 'Tiếng Việt'}));
    await user.click(button('languageCoach.setup.start'));
    await waitFor(() =>
      expect(api.start).toHaveBeenCalledWith({scenarioId: 'sc1', sourceLanguage: 'vi', targetLanguage: 'ja', proficiencyLevel: 'advanced'}),
    );
    expect(await currentPath()).toBe('/language-coach/sessions/s9');
    expect(container.querySelector('select')).toBeNull();
    expect(native).not.toHaveBeenCalled();
  });

  it('repeats an earlier choice from the address and shows why it failed', async () => {
    const user = userEvent.setup();
    api.start.mockRejectedValue(httpError(503, {code: 'AI_BUSY'}));
    coach('?scenario=sc2&target=ja&level=beginner');
    await screen.findByRole('button', {name: /Emergency/, pressed: true});
    await user.click(button('languageCoach.setup.start'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('languageCoach.errors.provider'));
    expect(api.start).toHaveBeenCalledWith(expect.objectContaining({scenarioId: 'sc2', targetLanguage: 'ja', proficiencyLevel: 'beginner'}));
  });

  it('says when the coach is off, empty or unreachable', async () => {
    api.catalogue.mockResolvedValue({...catalogue, enabled: false});
    const off = coach();
    expect(await screen.findByText(t('languageCoach.errors.disabled'))).toBeInTheDocument();
    off.unmount();
    api.catalogue.mockResolvedValue({...catalogue, scenarios: []});
    const empty = coach();
    expect(await screen.findByText(t('languageCoach.setup.empty'))).toBeInTheDocument();
    empty.unmount();
    api.catalogue.mockRejectedValue(httpError(500));
    coach();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('languageCoach.errors.generic'));
  });

  it('does not start without a scenario or a language to practise, and shows that it is starting', async () => {
    const user = userEvent.setup();
    api.start.mockReturnValue(new Promise(() => {}));
    const idle = coach();
    fireEvent.submit(await screen.findByRole('form', {name: t('languageCoach.setup.title')}));
    expect(api.start).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', {name: /Hotel check-in/}));
    await user.click(button('languageCoach.setup.start'));
    expect(await screen.findByRole('button', {name: t('languageCoach.setup.starting')})).toBeDisabled();
    idle.unmount();
    api.catalogue.mockResolvedValue({...catalogue, targetLanguages: []});
    coach('?scenario=sc1');
    expect(await screen.findByRole('button', {name: t('languageCoach.setup.start')})).toBeDisabled();
  });
});

describe('SessionPage', () => {
  it('shows the conversation, the feedback, translations, hints and words', async () => {
    const user = userEvent.setup();
    talk();
    expect(await screen.findByText('How many nights?')).toBeInTheDocument();
    for (const text of ['Good try.', 'I have', 'Use have with I.', 'I have a reservation.', 'There is a booking for An.', 'reservation: re-zer-VAY-shun']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    await user.click(button('languageCoach.session.showTranslation'));
    expect(screen.getByText('Chào mừng!')).toBeInTheDocument();
    await user.click(button('languageCoach.session.hideTranslation'));
    await user.click(button('languageCoach.session.hint'));
    expect(screen.getByText('Two nights.')).toBeInTheDocument();
    expect(screen.getByText('booking')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(t('languageCoach.disclaimer'));
  });

  it('sends an answer and ends the session', async () => {
    const user = userEvent.setup();
    talk();
    const box = await screen.findByRole('textbox', {name: t('languageCoach.session.answer')});
    await user.type(box, '  Two nights.  ');
    await user.click(button('languageCoach.session.send'));
    await waitFor(() => expect(api.send).toHaveBeenCalledWith('s1', 'Two nights.'));
    await waitFor(() => expect(box).toHaveValue(''));
    await user.click(button('languageCoach.session.finish'));
    await waitFor(() => expect(api.complete).toHaveBeenCalledWith('s1'));
    expect(await screen.findByText(t('languageCoach.session.completed'))).toBeInTheDocument();
  });

  it('keeps the text when the AI fails', async () => {
    const user = userEvent.setup();
    api.send.mockRejectedValue(httpError(502, {code: 'AI_INVALID_RESPONSE'}));
    talk();
    const box = await screen.findByRole('textbox', {name: t('languageCoach.session.answer')});
    await user.type(box, 'Hello');
    await user.click(button('languageCoach.session.send'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('languageCoach.errors.provider'));
    expect(box).toHaveValue('Hello');
  });

  it('restarts only after confirming in the app, then drops the unfinished one', async () => {
    const user = userEvent.setup();
    talk();
    await user.click(await screen.findByRole('button', {name: t('languageCoach.session.restart')}));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', {name: t('common.cancel')}));
    expect(api.start).not.toHaveBeenCalled();
    await user.click(button('languageCoach.session.restart'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('languageCoach.session.restart')}));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('s1'));
  });

  it('ignores an empty answer, shows that it is checking, and feedback without mistakes', async () => {
    const user = userEvent.setup();
    const feedback = {comment: '', grammar: [], natural: [], alternatives: [], vocabulary: [], pronunciation: []};
    api.session.mockResolvedValue({...session, messages: [session.messages[0], {...session.messages[1], feedback}]});
    api.send.mockReturnValue(new Promise(() => {}));
    talk();
    const form = await screen.findByRole('form', {name: t('languageCoach.session.reply')});
    expect(screen.getByText(t('languageCoach.feedback.noMistakes'))).toBeInTheDocument();
    expect(screen.queryByText(t('languageCoach.feedback.natural'))).toBeNull();
    fireEvent.submit(form);
    expect(api.send).not.toHaveBeenCalled();
    await user.type(within(form).getByRole('textbox'), 'Hello');
    await user.click(button('languageCoach.session.send'));
    expect(await screen.findByRole('button', {name: t('languageCoach.session.checking')})).toBeDisabled();
  });

  it('keeps a finished session when it is practised again', async () => {
    const user = userEvent.setup();
    api.session.mockResolvedValue({...session, status: 'completed'});
    talk();
    await user.click(await screen.findByRole('button', {name: t('languageCoach.session.restart')}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('languageCoach.session.restart')}));
    await waitFor(() => expect(api.session).toHaveBeenCalledWith('s9'));
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('says why finishing or restarting failed', async () => {
    const user = userEvent.setup();
    api.complete.mockRejectedValue(httpError(500));
    api.start.mockRejectedValue(httpError(500));
    talk();
    await user.click(await screen.findByRole('button', {name: t('languageCoach.session.finish')}));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('languageCoach.errors.generic'));
    await user.click(button('languageCoach.session.restart'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('languageCoach.session.restart')}));
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
  });

  it('stops at the last turn and reports a missing session', async () => {
    api.session.mockResolvedValue({...session, turnCount: 20, category: 'emergency'});
    const full = talk();
    expect(await screen.findByText(t('languageCoach.errors.full'))).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(t('languageCoach.emergencyNote'));
    full.unmount();
    api.session.mockRejectedValue(httpError(404));
    talk();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('languageCoach.errors.notFound'));
  });
});

describe('ProgressPage', () => {
  it('shows totals, scenarios, words and history, and deletes after confirming', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProgressPage />, {route: '/language-coach/progress'});
    expect(await screen.findByText('đặt phòng', {exact: false})).toBeInTheDocument();
    expect(screen.getByLabelText(t('languageCoach.progress.day', {date: '2026-12-20', count: 3}))).toBeInTheDocument();
    await screen.findByRole('link', {name: t('languageCoach.history.review')});
    await user.click(screen.getAllByRole('button', {name: t('languageCoach.history.delete', {name: 'Hotel check-in'})})[0]);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('languageCoach.history.confirmDelete')}));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('s1'));
    await user.click(button('languageCoach.history.older'));
    await waitFor(() => expect(api.sessions).toHaveBeenLastCalledWith(2));
    await user.click(button('languageCoach.history.newer'));
  });

  it('says when a session could not be deleted', async () => {
    const user = userEvent.setup();
    api.remove.mockRejectedValue(httpError(500));
    renderWithProviders(<ProgressPage />, {route: '/language-coach/progress'});
    await user.click((await screen.findAllByRole('button', {name: t('languageCoach.history.delete', {name: 'Hotel check-in'})}))[0]);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('languageCoach.history.confirmDelete')}));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('languageCoach.errors.generic'));
  });

  it('shows empty states and failures', async () => {
    api.progress.mockResolvedValue({...progress, scenarios: [], vocabulary: []});
    api.sessions.mockResolvedValue({sessions: [], page: 1, total: 0, hasMore: false});
    const empty = renderWithProviders(<ProgressPage />, {route: '/language-coach/progress'});
    expect(await screen.findByText(t('languageCoach.progress.noScenarios'))).toBeInTheDocument();
    expect(screen.getByText(t('languageCoach.progress.noVocabulary'))).toBeInTheDocument();
    expect(await screen.findByText(t('languageCoach.history.empty'))).toBeInTheDocument();
    empty.unmount();
    api.progress.mockRejectedValue(httpError(500));
    api.sessions.mockRejectedValue(httpError(500));
    renderWithProviders(<ProgressPage />, {route: '/language-coach/progress'});
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
  });
});
