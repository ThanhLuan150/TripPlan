import {fireEvent, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {challengeApi, tripsApi} from '@/features/trips/api/tripsApi';
import TripDetailPage from '@/features/trips/pages/TripDetailPage';
import type {Challenge} from '@/features/trips/types';
import {uploadImage} from '@/lib/upload';
import {currentPath, currentSearch, httpError, pending, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');
vi.mock('@/lib/upload', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/upload')>()),
  uploadImage: vi.fn(),
}));
// The real dialog (location check) has its own tests: here it hands a photo
// back and closes, like the real one does.
vi.mock('@/features/trips/components/ChallengeLocationDialog', () => ({
  default: ({challenge, onClose, onPhoto}: {challenge: Challenge; onClose: () => void; onPhoto: (f: File) => void}) => (
    <div role="dialog" aria-label="location check">
      <p>{challenge.challengeSummary}</p>
      <button
        type="button"
        onClick={() => {
          onPhoto(new File(['x'], 'photo.jpg', {type: 'image/jpeg'}));
          onClose();
        }}>
        send photo
      </button>
      <button type="button" onClick={onClose}>
        close dialog
      </button>
    </div>
  ),
}));

const trip = {
  location: 'Lâm Đồng',
  startDate: '2026-03-02T09:00:00',
  endDate: '2026-03-03T09:00:00',
  dataTripDays: [
    {
      title: 'Trung tâm Đà Lạt',
      date: '2026-03-02T09:00:00',
      transportCost: 100000,
      foodCost: 200000,
      otherCost: 0,
      challenges: [
        {_id: 'c1', challengeSummary: 'Chụp ảnh Hồ Xuân Hương', location: 'Hồ Xuân Hương, Đà Lạt', points: 20, completed: true, imageUrl: 'http://img/c1.jpg'},
        {_id: 'c2', challengeSummary: 'Ăn bánh tráng nướng', points: 10},
      ],
    },
    {
      title: 'Langbiang',
      date: '2026-03-03T09:00:00',
      transportCost: 50000,
      foodCost: 150000,
      otherCost: 300000,
      challenges: [{_id: 'c3', challengeSummary: 'Leo núi Langbiang', points: 80}],
    },
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.get).mockResolvedValue(trip as never);
  vi.mocked(tripsApi.favorites).mockResolvedValue([]);
  vi.mocked(tripsApi.visibility).mockResolvedValue({visibility: 'private'});
  // the notes block under the days loads its own list
  vi.mocked(tripsApi.notes).mockResolvedValue([]);
  vi.mocked(tripsApi.budgetEstimate).mockResolvedValue(null);
  // the packing list under the group expenses: no list yet
  vi.mocked(tripsApi.packing).mockResolvedValue(null);
  vi.mocked(tripsApi.addFavorite).mockResolvedValue({});
  vi.mocked(tripsApi.removeFavorite).mockResolvedValue({});
});

const render = () =>
  renderWithProviders(<TripDetailPage />, {route: '/assistant/trips/t1', path: '/assistant/trips/:idTrip'});

// value of a stat card ("challenges", "points earned", "days")
const stat = (labelKey: string) => screen.getByText(t(labelKey)).previousElementSibling?.textContent;

describe('TripDetailPage', () => {
  it('shows placeholders while loading', () => {
    vi.mocked(tripsApi.get).mockReturnValue(pending());
    const {container} = render();

    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
    expect(tripsApi.get).toHaveBeenCalledWith('t1');
  });

  it('offers to go back to the list when the trip cannot be loaded', async () => {
    vi.mocked(tripsApi.get).mockRejectedValue(httpError(404));
    const user = userEvent.setup();
    render();

    expect(await screen.findByText(t('trips.detail.loadFailed'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: t('trips.detail.backToList')}));

    expect(await currentPath()).toBe('/assistant/trips');
  });

  it('shows the trip, its progress and the first day', async () => {
    render();

    expect(await screen.findByRole('heading', {name: 'Lâm Đồng'})).toBeInTheDocument();
    expect(screen.getByText('2/3/2026 - 3/3/2026')).toBeInTheDocument();
    expect(stat('trips.detail.challenges')).toBe('1/3');
    expect(stat('trips.detail.pointsEarned')).toBe('20/110');
    expect(stat('trips.detail.days')).toBe('2');

    // day 1 open: its challenges and costs (no "other" cost when 0)
    expect(screen.getByText('Chụp ảnh Hồ Xuân Hương')).toBeInTheDocument();
    expect(screen.getByTitle('Hồ Xuân Hương, Đà Lạt')).toBeInTheDocument();
    expect(screen.getByText('200.000 VND')).toBeInTheDocument();
    expect(screen.queryByText(t('trips.detail.other'))).toBeNull();
    // day 2 closed
    expect(screen.queryByText('Leo núi Langbiang')).toBeNull();
  });

  it('shows the notes of the trip below the days', async () => {
    vi.mocked(tripsApi.notes).mockResolvedValue([
      {_id: 'n1', tripId: 't1', content: 'Pack a coat', createdAt: '2026-03-02T09:00:00.000Z', updatedAt: '2026-03-02T09:00:00.000Z'},
    ]);
    render();

    expect(await screen.findByText('Pack a coat')).toBeInTheDocument();
    expect(tripsApi.notes).toHaveBeenCalledWith('t1');
    expect(screen.getByRole('heading', {name: t('trips.notes.title')})).toBeInTheDocument();
  });

  it('shows the personal packing list of the trip', async () => {
    render();

    expect(await screen.findByRole('heading', {name: t('trips.packing.title')})).toBeInTheDocument();
    expect(await screen.findByTestId('packing-empty')).toBeInTheDocument();
    expect(tripsApi.packing).toHaveBeenCalledWith('t1');
  });

  it('shows a weather indicator on each day that has a forecast, and the weather block (TRIP-005)', async () => {
    const withIds = {...trip, dataTripDays: trip.dataTripDays.map((d, i) => ({...d, _id: `d${i + 1}`}))};
    vi.mocked(tripsApi.get).mockResolvedValue(withIds as never);
    const forecast = {date: '2026-03-02', condition: 'rain' as const, weatherCode: 63, tempMin: 17, tempMax: 24, precipProbability: 80, precipSum: 9, windMax: 10};
    vi.mocked(tripsApi.weather).mockResolvedValue({
      available: true, reason: null, provider: {name: 'Open-Meteo', url: 'https://open-meteo.com/'}, maxDays: 16, today: '2026-03-01',
      location: {name: 'Lâm Đồng', latitude: 11.9, longitude: 108.4, timezone: 'Asia/Ho_Chi_Minh'}, range: {from: '2026-03-01', to: '2026-03-16'},
      fetchedAt: null, expiresAt: null, warningDays: 1,
      days: [
        {dayId: 'd1', day: 1, title: 'a', date: '2026-03-02', status: 'forecast', forecast, warning: {level: 'caution', reasons: ['rain']}, availableFrom: null},
        {dayId: 'd2', day: 2, title: 'b', date: '2026-03-03', status: 'beyond_range', forecast: null, warning: null, availableFrom: '2026-03-04'},
      ],
    });
    render();

    const badge = await screen.findByTestId('weather-badge-d1');
    expect(badge).toHaveTextContent('24°');
    expect(screen.queryByTestId('weather-badge-d2')).toBeNull();
    expect(await screen.findByRole('heading', {name: t('trips.weather.title')})).toBeInTheDocument();
    // one request feeds the indicators and the block
    expect(tripsApi.weather).toHaveBeenCalledTimes(1);
    expect(tripsApi.weather).toHaveBeenCalledWith('t1');
  });

  it('still shows the itinerary when the weather cannot be loaded', async () => {
    vi.mocked(tripsApi.weather).mockRejectedValue(httpError(503, {code: 'WEATHER_UNAVAILABLE'}));
    render();

    expect(await screen.findByText('Chụp ảnh Hồ Xuân Hương')).toBeInTheDocument();
    expect(await screen.findByText(t('trips.weather.errors.unavailable'))).toBeInTheDocument();
    expect(screen.queryByTestId(/weather-badge/)).toBeNull();
  });

  it('opens and closes the days', async () => {
    const user = userEvent.setup();
    render();
    const day2 = await screen.findByRole('button', {name: /Langbiang/});

    expect(day2).toHaveAttribute('aria-expanded', 'false');
    await user.click(day2);
    expect(day2).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Leo núi Langbiang')).toBeInTheDocument();
    expect(screen.getByText(t('trips.detail.other'))).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: /Trung tâm Đà Lạt/}));
    expect(screen.queryByText('Chụp ảnh Hồ Xuân Hương')).toBeNull();
  });

  it('a completed challenge shows its photo and cannot be retaken', async () => {
    render();

    const photo = await screen.findByRole('img', {name: 'Chụp ảnh Hồ Xuân Hương'});
    expect(photo).toHaveAttribute('src', 'http://img/c1.jpg');
    expect(photo.closest('button')).toBeDisabled();
  });

  it('completes a challenge with a photo and awards its points', async () => {
    vi.mocked(uploadImage).mockResolvedValue('http://api/files/p2');
    vi.mocked(challengeApi.complete).mockResolvedValue({});
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.detail.addPhoto')}));
    const dialog = screen.getByRole('dialog', {name: 'location check'});
    expect(dialog).toHaveTextContent('Ăn bánh tráng nướng');
    await user.click(within(dialog).getByRole('button', {name: 'send photo'}));

    expect(await screen.findByText(t('trips.detail.earned', {points: 10}))).toBeInTheDocument();
    expect(uploadImage).toHaveBeenCalledWith(expect.objectContaining({name: 'photo.jpg'}));
    expect(challengeApi.complete).toHaveBeenCalledWith('c2', 'http://api/files/p2');
    expect(screen.getByRole('img', {name: 'Ăn bánh tráng nướng'})).toHaveAttribute('src', 'http://api/files/p2');
    expect(stat('trips.detail.challenges')).toBe('2/3');
    expect(stat('trips.detail.pointsEarned')).toBe('30/110');
    // the trip is reloaded from the backend
    await vi.waitFor(() => expect(tripsApi.get).toHaveBeenCalledTimes(2));
  });

  it('a new photo can be retaken after a confirmation', async () => {
    vi.mocked(uploadImage).mockResolvedValue('http://api/files/p2');
    vi.mocked(challengeApi.complete).mockResolvedValue({});
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole('button', {name: t('trips.detail.addPhoto')}));
    await user.click(screen.getByRole('button', {name: 'send photo'}));
    const photo = await screen.findByRole('img', {name: 'Ăn bánh tráng nướng'});

    await user.click(photo.closest('button')!);
    expect(screen.getByRole('dialog')).toHaveTextContent(t('trips.detail.retakeTitle'));
    await user.click(screen.getByRole('button', {name: t('common.confirm')}));

    expect(screen.getByRole('dialog', {name: 'location check'})).toHaveTextContent('Ăn bánh tráng nướng');
  });

  it('retake can be cancelled; the location dialog can be closed', async () => {
    vi.mocked(uploadImage).mockResolvedValue('http://api/files/p2');
    vi.mocked(challengeApi.complete).mockResolvedValue({});
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole('button', {name: t('trips.detail.addPhoto')}));
    await user.click(screen.getByRole('button', {name: 'close dialog'}));
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', {name: t('trips.detail.addPhoto')}));
    await user.click(screen.getByRole('button', {name: 'send photo'}));
    const photo = await screen.findByRole('img', {name: 'Ăn bánh tráng nướng'});
    await user.click(photo.closest('button')!);
    await user.click(screen.getByRole('button', {name: t('common.cancel')}));

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    [httpError(413, {code: 'IMAGE_TOO_LARGE'}), 'common.imageTooLarge'],
    [httpError(500), 'trips.detail.updateFailed'],
  ])('explains a failed upload', async (error, key) => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.mocked(uploadImage).mockRejectedValue(error);
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.detail.addPhoto')}));
    await user.click(screen.getByRole('button', {name: 'send photo'}));

    expect(await screen.findByText(t(key))).toBeInTheDocument();
    expect(screen.getByRole('button', {name: t('trips.detail.addPhoto')})).toBeInTheDocument();
  });

  it('shows a spinner during the upload', async () => {
    vi.mocked(uploadImage).mockReturnValue(pending());
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.detail.addPhoto')}));
    await user.click(screen.getByRole('button', {name: 'send photo'}));

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('links to the map and back to the list', async () => {
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.detail.viewMap')}));
    expect(await currentPath()).toBe('/assistant/trips/t1/map');
  });

  it('opens the Travel Copilot of the trip (AI-008), for every role', async () => {
    vi.mocked(tripsApi.get).mockResolvedValue({...trip, role: 'view'} as never);
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('copilot.open')}));
    expect(await currentPath()).toBe('/assistant/trips/t1/copilot');
  });

  it('opens the accessibility assistant for the destination (AI-011)', async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole('button', {name: t('accessibility.openFromTrip')}));
    expect(await currentPath()).toBe('/accessibility');
  });

  it('opens landmark recognition for the trip (AI-014)', async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole('button', {name: t('landmarks.openFromTrip')}));
    expect(await currentPath()).toBe('/landmarks');
  });

  it('opens the culture guide for the trip (AI-012)', async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole('button', {name: t('cultural.openFromTrip')}));
    expect(await currentPath()).toBe('/culture');
  });

  it('opens menu intelligence for the trip (AI-010)', async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole('button', {name: t('food.openFromTrip')}));
    expect(await currentPath()).toBe('/food');
  });

  it('opens the disruption recovery of the trip (AI-009)', async () => {
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('disruption.open')}));
    expect(await currentPath()).toBe('/assistant/trips/t1/disruptions');
  });

  it('asks the Copilot about one day of the trip (only a day that is saved can be pointed at)', async () => {
    vi.mocked(tripsApi.get).mockResolvedValue({
      ...trip,
      dataTripDays: [{...trip.dataTripDays[0], _id: 'd1'}, trip.dataTripDays[1]],
    } as never);
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('copilot.askAboutDay')}));
    expect(await currentPath()).toBe('/assistant/trips/t1/copilot');
    expect(await currentSearch()).toBe('?day=d1');
  });

  it('offers no question about a day that has no id', async () => {
    render();

    await screen.findByRole('heading', {name: 'Lâm Đồng'});
    expect(screen.queryByRole('button', {name: t('copilot.askAboutDay')})).toBeNull();
  });

  it('the back arrow returns to the list', async () => {
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.detail.backToList')}));
    expect(await currentPath()).toBe('/assistant/trips');
  });

  it('hides the cover photo when it fails to load', async () => {
    const {container} = render();
    await screen.findByRole('heading', {name: 'Lâm Đồng'});
    const cover = container.querySelector('img[alt=""]')!;

    fireEvent.error(cover);

    expect(container.querySelector(`img[src="${cover.getAttribute('src')}"]`)).toBeNull();
  });

  it('counts a challenge without points as 0', async () => {
    const day = {...trip.dataTripDays[0], challenges: [{_id: 'c9', challengeSummary: 'Tự do'}]};
    vi.mocked(tripsApi.get).mockResolvedValue({...trip, dataTripDays: [day]} as never);
    render();

    await screen.findByText('Tự do');
    expect(stat('trips.detail.pointsEarned')).toBe('0/0');
  });

  it('handles a trip without challenges', async () => {
    vi.mocked(tripsApi.get).mockResolvedValue({...trip, location: 'Nowhere', dataTripDays: []} as never);
    render();

    await screen.findByRole('heading', {name: 'Nowhere'});
    expect(stat('trips.detail.challenges')).toBe('0/0');
    expect(stat('trips.detail.days')).toBe('0');
  });

describe('opening a day from a reminder (?day=)', () => {
  const withIds = {...trip, dataTripDays: trip.dataTripDays.map((d, i) => ({...d, _id: `d${i + 1}`}))};
  const open = (search: string) => {
    vi.mocked(tripsApi.get).mockResolvedValue(withIds as never);
    renderWithProviders(<TripDetailPage />, {route: '/assistant/trips/t1', search, path: '/assistant/trips/:idTrip'});
  };

  it('opens the day and scrolls to it', async () => {
    const scroll = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scroll;
    open('?day=d2');

    const day = await screen.findByRole('button', {name: /Langbiang/});
    await vi.waitFor(() => expect(day).toHaveAttribute('aria-expanded', 'true'));
    await vi.waitFor(() => expect(scroll).toHaveBeenCalled());
  });

  it('leaves the days as they are for an unknown day', async () => {
    open('?day=nope');
    const day = await screen.findByRole('button', {name: /Langbiang/});
    expect(day).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('favorite button', () => {
  it('adds the trip to the favorites', async () => {
    const user = userEvent.setup();
    render();

    const heart = await screen.findByRole('button', {name: t('trips.list.favorite')});
    vi.mocked(tripsApi.favorites).mockResolvedValue([{_id: 't1'} as never]);
    await user.click(heart);

    expect(vi.mocked(tripsApi.addFavorite).mock.calls[0][0]).toBe('t1');
    expect(await screen.findByRole('button', {name: t('trips.list.unfavorite')})).toHaveAttribute('aria-pressed', 'true');
  });

  it('removes the trip from the favorites when it already is one', async () => {
    vi.mocked(tripsApi.favorites).mockResolvedValue([{_id: 't1'} as never]);
    const user = userEvent.setup();
    render();

    vi.mocked(tripsApi.favorites).mockResolvedValue([]);
    await user.click(await screen.findByRole('button', {name: t('trips.list.unfavorite')}));

    expect(vi.mocked(tripsApi.removeFavorite).mock.calls[0][0]).toBe('t1');
    expect(await screen.findByRole('button', {name: t('trips.list.favorite')})).toBeInTheDocument();
  });

  it('tells the user when it fails', async () => {
    vi.mocked(tripsApi.addFavorite).mockRejectedValue(new Error('500'));
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.list.favorite')}));

    expect(await screen.findByText(t('trips.list.favoriteFailed'))).toBeInTheDocument();
  });
});
});

describe('export PDF button', () => {

  it('downloads the PDF named after the trip', async () => {
    const blob = new Blob(['%PDF'], {type: 'application/pdf'});
    vi.mocked(tripsApi.exportPdf).mockResolvedValue(blob);
    const createUrl = vi.fn(() => 'blob:pdf');
    const revokeUrl = vi.fn();
    Object.assign(URL, {createObjectURL: createUrl, revokeObjectURL: revokeUrl});
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.mocked(tripsApi.get).mockResolvedValue({...trip, nameTrip: 'Đà Lạt: 3/2?'} as never);
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.detail.exportPdf')}));

    await vi.waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(tripsApi.exportPdf).toHaveBeenCalledWith('t1', expect.stringMatching(/^(vi|en)$/));
    expect(createUrl).toHaveBeenCalledWith(blob);
    expect(click.mock.instances[0]).toHaveProperty('download', 'Đà Lạt 3 2.pdf');
    expect(revokeUrl).toHaveBeenCalledWith('blob:pdf');
    click.mockRestore();
  });

  it('tells the user when the PDF cannot be created', async () => {
    vi.mocked(tripsApi.exportPdf).mockRejectedValue(httpError(500));
    // the page logs the error it reports: expected here, keep the test output clean
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.detail.exportPdf')}));

    expect(await screen.findByText(t('trips.detail.exportPdfFailed'))).toBeInTheDocument();
    expect(screen.getByRole('button', {name: t('trips.detail.exportPdf')})).toBeEnabled();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('is disabled while the PDF is being created', async () => {
    vi.mocked(tripsApi.exportPdf).mockReturnValue(pending());
    const user = userEvent.setup();
    render();

    const button = await screen.findByRole('button', {name: t('trips.detail.exportPdf')});
    await user.click(button);

    expect(button).toBeDisabled();
    await user.click(button);
    expect(tripsApi.exportPdf).toHaveBeenCalledTimes(1);
  });

  it('opens the "share as a post" dialog for the owner, with the current status of the post', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue({isPosted: false, visibility: 'private', content: '', postedAt: null});
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.post.openLabel')}));

    expect(await screen.findByRole('dialog', {name: t('trips.post.title')})).toBeInTheDocument();
    expect(tripsApi.postStatus).toHaveBeenCalledWith('t1');
    expect(await screen.findByText(t('trips.post.notPosted'))).toBeInTheDocument();
  });
});
