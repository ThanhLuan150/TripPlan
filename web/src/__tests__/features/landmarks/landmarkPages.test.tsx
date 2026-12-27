// AI-014: uploading, candidates, the detail page, follow-up questions, history and the saved collection.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {landmarkApi} from '@/features/landmarks/api/landmarkApi';
import {landmarkError} from '@/features/landmarks/errors';
import LandmarkDetailPage from '@/features/landmarks/pages/LandmarkDetailPage';
import LandmarksPage from '@/features/landmarks/pages/LandmarksPage';
import RecognitionPage from '@/features/landmarks/pages/RecognitionPage';
import SavedLandmarkPage from '@/features/landmarks/pages/SavedLandmarkPage';
import SavedLandmarksPage from '@/features/landmarks/pages/SavedLandmarksPage';
import {currentPath, httpError, networkError, pending, renderWithProviders, t} from '../../utils/render';
import {candidate, detail, history, saved, turn} from '../../fixtures/landmarks';

vi.mock('@/features/landmarks/api/landmarkApi', () => ({
  landmarkApi: {
    analyze: vi.fn(), history: vi.fn(), get: vi.fn(), remove: vi.fn(), image: vi.fn(), ask: vi.fn(), save: vi.fn(),
    saved: vi.fn(), savedOne: vi.fn(), unsave: vi.fn(),
  },
}));

const api = vi.mocked(landmarkApi);

beforeEach(() => {
  vi.resetAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn();
  api.history.mockResolvedValue(history);
  api.get.mockResolvedValue(detail);
  api.analyze.mockResolvedValue(detail);
  api.image.mockResolvedValue(new Blob());
  api.ask.mockResolvedValue(turn);
  api.remove.mockResolvedValue();
  api.save.mockResolvedValue();
  api.unsave.mockResolvedValue();
  api.saved.mockResolvedValue([saved]);
  api.savedOne.mockResolvedValue(saved);
});

const home = (search?: string) => renderWithProviders(<LandmarksPage />, {route: '/landmarks', search});
const result = () => renderWithProviders(<RecognitionPage />, {route: '/landmarks/r1', path: '/landmarks/:recognitionId'});
const details = (id = 'c1') =>
  renderWithProviders(<LandmarkDetailPage />, {route: `/landmarks/r1/${id}`, path: '/landmarks/:recognitionId/:candidateId'});
const button = (key: string, params?: Record<string, unknown>) => screen.getByRole('button', {name: t(key, params)});
const photo = new File(['x'], 'temple.jpg', {type: 'image/jpeg'});

describe('LandmarksPage', () => {
  it('previews a chosen photo, sends it with the trip and opens the result', async () => {
    const user = userEvent.setup();
    const native = vi.spyOn(window, 'confirm');
    const {container} = home('?trip=t1');
    await screen.findByText(t('landmarks.upload.rules', {max: 5, days: 30}));
    expect(screen.getByLabelText(t('landmarks.upload.camera'))).toHaveAttribute('capture', 'environment');
    await user.upload(screen.getByLabelText(t('landmarks.upload.choose')), photo);
    expect(screen.getByRole('img', {name: t('landmarks.upload.preview')})).toHaveAttribute('src', 'blob:photo');
    await user.click(button('landmarks.upload.analyze'));
    await waitFor(() => expect(api.analyze).toHaveBeenCalledWith(photo, 't1', expect.any(Function)));
    expect(await currentPath()).toBe('/landmarks/r1');
    expect(container.querySelector('select')).toBeNull();
    expect(native).not.toHaveBeenCalled();
  });

  it('escapes the address of the preview before it reaches the page', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:photo"><b>');
    const user = userEvent.setup();
    home();
    await user.upload(screen.getByLabelText(t('landmarks.upload.choose')), photo);
    expect(screen.getByRole('img', {name: t('landmarks.upload.preview')})).toHaveAttribute('src', 'blob:photo%22%3E%3Cb%3E');
  });

  it('shows the progress of the recognition', async () => {
    const user = userEvent.setup();
    api.analyze.mockImplementation((_file, _trip, onProgress) => {
      onProgress!(100);
      return pending();
    });
    home();
    await user.upload(screen.getByLabelText(t('landmarks.upload.camera')), photo);
    await user.click(button('landmarks.upload.analyze'));
    expect(screen.getByRole('status')).toHaveTextContent(t('landmarks.upload.recognising'));
    expect(button('landmarks.upload.analyzing')).toBeDisabled();
  });

  it('says why a photo could not be recognised', async () => {
    const user = userEvent.setup();
    api.analyze.mockRejectedValue(httpError(429, {code: 'LANDMARK_RATE_LIMITED', retryAfterSeconds: 120}));
    home();
    await user.upload(screen.getByLabelText(t('landmarks.upload.choose')), photo);
    await user.click(button('landmarks.upload.analyze'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('landmarks.errors.rateLimited', {minutes: 2}));
  });

  it('lists the history, never stating a doubtful match, and deletes one after confirming', async () => {
    const user = userEvent.setup();
    home();
    await screen.findByRole('link', {name: /^Temple of Literature/});
    expect(screen.getByRole('link', {name: new RegExp(t('landmarks.history.possibly', {name: 'Some Tower'}))})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: new RegExp(t('landmarks.history.unknown'))})).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', {name: t('landmarks.history.delete', {date: '20/12/2026'})})[0]);
    await user.click(button('landmarks.history.deleteConfirm'));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('r1'));
    await user.click(button('landmarks.history.older'));
    await waitFor(() => expect(api.history).toHaveBeenCalledWith(2));
  });

  it('handles an empty history, a switched off feature and a failed load', async () => {
    api.history.mockResolvedValueOnce({...history, recognitions: [], pages: 1, limits: {...history.limits, enabled: false}});
    const first = home();
    expect(await screen.findByText(t('landmarks.history.empty'))).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(t('landmarks.errors.disabled'));
    first.unmount();

    const user = userEvent.setup();
    api.history.mockRejectedValueOnce(httpError(500));
    home();
    await user.click(await screen.findByRole('button', {name: t('landmarks.retry')}));
    expect(await screen.findByRole('link', {name: /^Temple of Literature/})).toBeInTheDocument();
  });
});

describe('RecognitionPage', () => {
  it('shows the photo and every candidate with its confidence', async () => {
    result();
    expect(await screen.findByRole('img', {name: t('landmarks.result.photo')})).toBeInTheDocument();
    expect(screen.getByRole('heading', {name: t('landmarks.result.certain')})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: /One Pillar Pagoda/})).toHaveAttribute('href', '/landmarks/r1/c2');
    expect(screen.getByText(t('landmarks.confidence', {level: t('landmarks.levels.low'), percent: 40}))).toBeInTheDocument();
  });

  it.each([
    ['landmarks.result.several', [candidate, {...candidate, id: 'c9'}]],
    ['landmarks.result.unsure', [candidate]],
  ])('does not claim certainty: %s', async (key, candidates) => {
    api.get.mockResolvedValue({...detail, certain: false, candidates});
    result();
    expect(await screen.findByRole('heading', {name: t(key)})).toBeInTheDocument();
    expect(screen.queryByText(t('landmarks.result.certain'))).toBeNull();
  });

  it.each(['unknown', 'failed'] as const)('says when the landmark is %s', async status => {
    api.get.mockResolvedValue({...detail, recognition: {...detail.recognition, status, hasImage: false}, candidates: []});
    result();
    expect(await screen.findByText(t(`landmarks.result.${status}`))).toBeInTheDocument();
  });
});

describe('LandmarkDetailPage', () => {
  it('shows sourced details, nearby places and the conversation', async () => {
    details();
    expect(await screen.findByText('Built in 1070.', {exact: false})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Temple article'})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Fine Arts Museum'})).toBeInTheDocument();
    expect(screen.getByText('In 1070.')).toBeInTheDocument();
    expect(screen.getByText(t('landmarks.chat.notFound'))).toBeInTheDocument();
    expect(screen.queryByText(t('landmarks.result.possible'))).toBeNull();
  });

  it('asks a suggested and a typed question', async () => {
    const user = userEvent.setup();
    details();
    await user.click(await screen.findByRole('button', {name: t('landmarks.chat.suggestions.famous')}));
    await waitFor(() => expect(api.ask).toHaveBeenCalledWith('r1', 'c1', t('landmarks.chat.suggestions.famous')));
    const box = screen.getByRole('textbox', {name: t('landmarks.chat.label')});
    await user.type(box, '  Opening hours?  {Enter}');
    await waitFor(() => expect(api.ask).toHaveBeenLastCalledWith('r1', 'c1', 'Opening hours?'));
    await waitFor(() => expect(box).toHaveValue(''));
  });

  it('reports a question that could not be answered', async () => {
    const user = userEvent.setup();
    api.ask.mockRejectedValue(httpError(503, {code: 'AI_TIMEOUT'}));
    details();
    await user.click(await screen.findByRole('button', {name: t('landmarks.chat.suggestions.built')}));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('landmarks.errors.timeout'));
  });

  it('saves and removes from the collection', async () => {
    const user = userEvent.setup();
    const first = details();
    await user.click(await screen.findByRole('button', {name: t('landmarks.saved.add')}));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith('r1', 'c1'));
    first.unmount();

    api.get.mockResolvedValue({...detail, candidates: [{...candidate, savedId: 'v1'}]});
    api.unsave.mockRejectedValue(networkError());
    details();
    await user.click(await screen.findByRole('button', {name: t('landmarks.saved.remove')}));
    await waitFor(() => expect(api.unsave).toHaveBeenCalledWith('v1'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('marks a doubtful candidate and says when nothing trusted was found', async () => {
    details('c2');
    expect(await screen.findByText(t('landmarks.result.possible'))).toBeInTheDocument();
    expect(screen.getByText(t('landmarks.noDetails'))).toBeInTheDocument();
  });

  it('says when the candidate is gone', async () => {
    details('zz');
    expect(await screen.findByRole('alert')).toHaveTextContent(t('landmarks.errors.notFound'));
  });
});

describe('saved landmarks', () => {
  it('lists, opens and removes after confirming', async () => {
    const user = userEvent.setup();
    api.unsave.mockRejectedValue(httpError(404));
    renderWithProviders(<SavedLandmarksPage />, {route: '/landmarks/saved'});
    expect(await screen.findByRole('link', {name: /Temple of Literature/})).toHaveAttribute('href', '/landmarks/saved/v1');
    await user.click(button('landmarks.saved.removeNamed', {name: 'Temple of Literature'}));
    await user.click(button('landmarks.saved.removeConfirm'));
    await waitFor(() => expect(api.unsave).toHaveBeenCalledWith('v1'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('landmarks.errors.notFound'));
  });

  it('says when nothing is saved', async () => {
    api.saved.mockResolvedValue([]);
    renderWithProviders(<SavedLandmarksPage />, {route: '/landmarks/saved'});
    expect(await screen.findByText(t('landmarks.saved.empty'))).toBeInTheDocument();
  });

  it('shows one saved landmark', async () => {
    renderWithProviders(<SavedLandmarkPage />, {route: '/landmarks/saved/v1', path: '/landmarks/saved/:savedId'});
    const section = await screen.findByRole('region', {name: t('landmarks.sections.visitorInfo')});
    expect(within(section).getByText('Dress modestly.', {exact: false})).toBeInTheDocument();
  });
});

it('words every error', () => {
  expect(landmarkError(httpError(413, {code: 'IMAGE_TOO_LARGE'}))).toEqual({key: 'landmarks.errors.imageTooLarge', params: {max: 5}});
  expect(landmarkError(httpError(429, {code: 'LANDMARK_RATE_LIMITED'})).params).toEqual({minutes: 1});
  expect(landmarkError(httpError(503, {code: 'LANDMARK_DISABLED'})).key).toBe('landmarks.errors.disabled');
  expect(landmarkError(httpError(503, {code: 'AI_BUSY'})).key).toBe('landmarks.errors.provider');
  expect(landmarkError(httpError(418)).key).toBe('landmarks.errors.generic');
});
