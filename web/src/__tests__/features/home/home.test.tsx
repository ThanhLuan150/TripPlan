import {act, fireEvent, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import HeroSlider from '@/features/home/components/HeroSlider';
import HomePage from '@/features/home/pages/HomePage';
import {saveSession} from '@/features/auth/store/session';
import {homeApi, type HomeContent} from '@/features/home/api';
import {profileApi} from '@/features/profile/api/profileApi';
import {tripsApi} from '@/features/trips/api/tripsApi';
import {rankingApi} from '@/features/ranking/api/rankingApi';
import {videosApi, type VideoItem} from '@/features/videos/api';
import {currentPath, currentSearch, currentState, pending, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/ranking/api/rankingApi');
vi.mock('@/features/videos/api');
vi.mock('@/features/home/api');
vi.mock('@/features/profile/api/profileApi');
vi.mock('@/features/trips/api/tripsApi');

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(rankingApi.get).mockResolvedValue([]);
  vi.mocked(videosApi.list).mockResolvedValue([]);
  vi.mocked(homeApi.get).mockResolvedValue({banners: [], suggestions: []});
  vi.mocked(profileApi.notifications).mockResolvedValue([]);
  vi.mocked(profileApi.reminderUnread).mockResolvedValue(0);
  vi.mocked(profileApi.preferences).mockResolvedValue({categories: [], travelStyles: [], cuisines: [], activities: [], destinationTypes: [], notes: '', updatedAt: 'x', skipped: true} as never);
  vi.mocked(tripsApi.list).mockResolvedValue([]);
  vi.mocked(tripsApi.listPublic).mockResolvedValue({page: 1, limit: 10, total: 0, items: []});
});

const banners = [1, 2, 3, 4].map(n => ({id: `b${n}`, title: `Banner ${n}`, imageUrl: `https://cdn/b${n}.jpg`}));

describe('HeroSlider', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const track = (container: HTMLElement) => container.querySelector<HTMLElement>('.transition-transform')!;

  it('moves to the next photo every 3.5 s and loops', () => {
    vi.useFakeTimers();
    const {container} = renderWithProviders(<HeroSlider banners={banners} />);

    expect(track(container).style.transform).toBe('translateX(-0%)');
    act(() => vi.advanceTimersByTime(3500));
    expect(track(container).style.transform).toBe('translateX(-100%)');
    act(() => vi.advanceTimersByTime(3500 * 3));
    expect(track(container).style.transform).toBe('translateX(-0%)');
  });

  it('pauses while hovered', () => {
    vi.useFakeTimers();
    const {container} = renderWithProviders(<HeroSlider banners={banners} />);
    const slider = container.firstElementChild!;

    fireEvent.mouseEnter(slider);
    act(() => vi.advanceTimersByTime(10000));
    expect(track(container).style.transform).toBe('translateX(-0%)');

    fireEvent.mouseLeave(slider);
    act(() => vi.advanceTimersByTime(3500));
    expect(track(container).style.transform).toBe('translateX(-100%)');
  });

  it('shows the banners of the admin, and no dots for a single one', () => {
    renderWithProviders(<HeroSlider banners={banners.slice(0, 1)} />);

    expect(screen.getByRole('img', {name: 'Banner 1'})).toHaveAttribute('src', 'https://cdn/b1.jpg');
    expect(screen.queryByRole('button', {name: t('home.slide', {n: 1})})).toBeNull();
  });

  it('says so when there is no banner, and keeps the call to action', () => {
    renderWithProviders(<HeroSlider banners={[]} />);

    expect(screen.getByText(t('home.bannersEmpty'))).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('home.heroCta')})).toBeInTheDocument();
  });

  it('shows a placeholder, not the empty message, while loading', () => {
    const {container} = renderWithProviders(<HeroSlider banners={[]} loading />);

    expect(screen.queryByText(t('home.bannersEmpty'))).toBeNull();
    expect(container.querySelector('.animate-pulse')).not.toBeNull();
  });

  it('jumps to a photo from its dot and links to a new plan', () => {
    const {container} = renderWithProviders(<HeroSlider banners={banners} />);

    fireEvent.click(screen.getByRole('button', {name: t('home.slide', {n: 3})}));

    expect(track(container).style.transform).toBe('translateX(-200%)');
    expect(screen.getByRole('link', {name: t('home.heroCta')})).toHaveAttribute('href', '/assistant/trips/new');
  });
});

describe('HomePage', () => {
  it('greets the user by name', async () => {
    saveSession({accessToken: 't', data: {username: 'lan', fullname: 'Lan Nguyễn', image: 'http://img/lan.jpg'}});
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(await screen.findByRole('heading', {name: /Lan Nguyễn/})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('nav.account')})).toHaveAttribute('href', '/profile');
  });

  it('says "you" without a profile', () => {
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(screen.getByRole('heading', {level: 1})).toHaveTextContent(t('home.you'));
    expect(screen.queryByRole('link', {name: t('nav.account')})).toBeNull();
  });

  const announcements = (count: number) =>
    Array.from({length: count}, (_, i) => ({id: `a${i}`, name: `Tin ${i}`, description: 'x'}));

  it('badges the notifications the user has not opened, from the API', async () => {
    vi.mocked(profileApi.notifications).mockResolvedValue(announcements(3));
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(await screen.findByLabelText(t('home.unread', {count: 3}))).toHaveTextContent('3');
  });

  it('caps the badge at 9+', async () => {
    vi.mocked(profileApi.notifications).mockResolvedValue(announcements(12));
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(await screen.findByLabelText(t('home.unread', {count: 12}))).toHaveTextContent('9+');
  });

  it('hides the badge for notifications already opened', async () => {
    window.localStorage.setItem('seenNotifications', JSON.stringify(['a0', 'a1']));
    vi.mocked(profileApi.notifications).mockResolvedValue(announcements(3));
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(await screen.findByLabelText(t('home.unread', {count: 1}))).toHaveTextContent('1');
  });

  it('adds the unread schedule reminders (kept on the server) to the badge', async () => {
    vi.mocked(profileApi.notifications).mockResolvedValue(announcements(2));
    vi.mocked(profileApi.reminderUnread).mockResolvedValue(4);
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(await screen.findByLabelText(t('home.unread', {count: 6}))).toHaveTextContent('6');
  });

  it('badges unread reminders alone', async () => {
    vi.mocked(profileApi.reminderUnread).mockResolvedValue(1);
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(await screen.findByLabelText(t('home.unread', {count: 1}))).toHaveTextContent('1');
  });

  it('has no badge without notifications', async () => {
    renderWithProviders(<HomePage />, {route: '/home'});
    await screen.findByText(t('home.videosEmpty'));

    expect(screen.queryByLabelText(/chưa đọc|unread/)).toBeNull();
  });

  it('tells when there are no featured videos', async () => {
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(await screen.findByText(t('home.videosEmpty'))).toBeInTheDocument();
  });

  it('the search box starts a plan for that destination', async () => {
    const user = userEvent.setup();
    renderWithProviders(<HomePage />, {route: '/home'});

    await user.type(screen.getByRole('combobox', {name: t('home.search')}), '  Đà Lạt {Enter}');

    expect(await currentPath()).toBe('/assistant/trips/new');
    expect(await currentState()).toEqual({location: 'Đà Lạt'});
  });

  it('has quick actions and the featured videos the admin chose', async () => {
    const homeVideos: VideoItem[] = [
      {id: 'v1', title: 'Fansipan', location: 'Lào Cai', youtubeLink: 'https://youtu.be/aaaaaaaaaaa', src: '', thumbnail: 'https://img.youtube.com/vi/aaaaaaaaaaa/hqdefault.jpg'},
      {id: 'v2', title: 'Hội An', location: 'Quảng Nam', youtubeLink: 'https://youtu.be/bbbbbbbbbbb', src: 'https://cdn/x.mp4', thumbnail: ''},
    ];
    vi.mocked(videosApi.list).mockResolvedValue(homeVideos);
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(screen.getByRole('link', {name: t('home.quickChat')})).toHaveAttribute('href', '/assistant/chat');
    expect(screen.getByRole('link', {name: t('home.quickPlan')})).toHaveAttribute('href', '/assistant/trips/new');
    expect(screen.getByRole('link', {name: t('home.quickRanking')})).toHaveAttribute('href', '/ranking');
    expect(screen.getByRole('link', {name: t('home.quickExplore')})).toHaveAttribute('href', '/explore');
    expect(screen.getByRole('link', {name: t('home.quickRecommend')})).toHaveAttribute('href', '/assistant/recommend');
    expect(screen.getByRole('link', {name: t('home.quickSaved')})).toHaveAttribute('href', '/saved');
    const videos = await screen.findAllByRole('button', {name: /^(Xem video|Play video)/});
    expect(videos).toHaveLength(homeVideos.length);
    expect(videosApi.list).toHaveBeenCalledWith(true);
  });

  const content = (extra: Partial<HomeContent> = {}): HomeContent => ({
    banners: [],
    suggestions: [
      {id: 's1', title: 'Đà Lạt', location: 'Lâm Đồng', imageUrl: 'https://cdn/dalat.jpg'},
      {id: 's2', title: 'Biển xanh', location: '', imageUrl: 'https://cdn/bien.jpg'},
    ],
    ...extra,
  });

  it('shows the banners and the suggestions from the API', async () => {
    vi.mocked(homeApi.get).mockResolvedValue(content({banners}));
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(await screen.findByRole('img', {name: 'Banner 1'})).toBeInTheDocument();
    expect(await screen.findByRole('button', {name: t('home.planFor', {place: 'Đà Lạt'})})).toBeInTheDocument();
    expect(screen.queryByText(t('home.suggestionsEmpty'))).toBeNull();
    expect(screen.queryByText(t('home.bannersEmpty'))).toBeNull();
  });

  it('a suggestion with a province starts a plan for it; one without is not clickable', async () => {
    vi.mocked(homeApi.get).mockResolvedValue(content());
    const user = userEvent.setup();
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(await screen.findByRole('button', {name: 'Biển xanh'})).toBeDisabled();
    await user.click(await screen.findByRole('button', {name: t('home.planFor', {place: 'Đà Lạt'})}));

    expect(await currentPath()).toBe('/assistant/trips/new');
    expect(await currentState()).toEqual({location: 'Lâm Đồng'});
  });

  it('tells when there are no banners and no suggestions', async () => {
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(await screen.findByText(t('home.suggestionsEmpty'))).toBeInTheDocument();
    expect(screen.getByText(t('home.bannersEmpty'))).toBeInTheDocument();
    expect(screen.getByText(t('home.videosEmpty'))).toBeInTheDocument();
  });

  it('shows placeholders for the suggestions while they load', () => {
    vi.mocked(homeApi.get).mockReturnValue(pending());
    const {container} = renderWithProviders(<HomePage />, {route: '/home'});

    expect(screen.queryByText(t('home.suggestionsEmpty'))).toBeNull();
    expect(container.querySelectorAll('.aspect-\\[4\\/3\\].animate-pulse')).toHaveLength(3);
  });

  it('plays a featured video in the app instead of leaving for YouTube', async () => {
    vi.mocked(videosApi.list).mockResolvedValue([
      {id: 'v1', title: 'Fansipan', location: '', youtubeLink: 'https://youtu.be/aaaaaaaaaaa', src: '', thumbnail: ''},
    ]);
    const user = userEvent.setup();
    renderWithProviders(<HomePage />, {route: '/home'});

    await user.click(await screen.findByRole('button', {name: t('videos.play', {title: 'Fansipan'})}));

    const dialog = screen.getByRole('dialog', {name: 'Fansipan'});
    expect(within(dialog).getByTitle('Fansipan')).toHaveAttribute('src', expect.stringContaining('youtube-nocookie.com/embed/aaaaaaaaaaa'));
    // still on the home page: nothing navigated away
    expect(screen.getByRole('heading', {level: 1})).toBeInTheDocument();
  });

  it('shows the top players', async () => {
    vi.mocked(rankingApi.get).mockResolvedValue([
      {_id: 'u1', fullname: 'Bảo', experience: 900, image: 'http://img/1'},
      {_id: 'u2', fullname: 'Cúc', experience: 500, image: 'http://img/2'},
      {fullname: 'Duy', experience: 300},
      {fullname: 'Yến', experience: 100},
    ]);
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(await screen.findByText('Bảo')).toBeInTheDocument();
    expect(screen.getByText('Cúc')).toBeInTheDocument();
    expect(screen.getByText('Yến')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument(); // rank badge
    expect(rankingApi.get).toHaveBeenCalledWith('highest');
  });

  it('opens the profile from the avatar or the name of a top player (not for one without an id)', async () => {
    vi.mocked(rankingApi.get).mockResolvedValue([
      {_id: 'u1', fullname: 'Bảo', experience: 900, image: 'http://img/1'},
      {fullname: 'Duy', experience: 300},
    ]);
    renderWithProviders(<HomePage />, {route: '/home'});

    const name = await screen.findByText('Bảo');
    expect(name.closest('a')).toHaveAttribute('href', '/user/u1');
    expect(screen.getByText('Duy').closest('a')).toBeNull();
  });

  it('shows placeholders while loading, then the empty message', async () => {
    let resolve: (v: never[]) => void = () => undefined;
    vi.mocked(rankingApi.get).mockReturnValue(new Promise(r => (resolve = r)));
    const {container} = renderWithProviders(<HomePage />, {route: '/home'});

    // 5 ranking placeholders, 4 for the videos, 3 for the suggestions, the slider's, 3 for the trips and 3 for the community
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThanOrEqual(13);
    await act(async () => resolve([]));

    expect(await screen.findByText(t('home.rankingEmpty'))).toBeInTheDocument();
  });

  it('keeps loading placeholders while the ranking is pending', () => {
    vi.mocked(rankingApi.get).mockReturnValue(pending());
    renderWithProviders(<HomePage />, {route: '/home'});

    expect(screen.queryByText(t('home.rankingEmpty'))).toBeNull();
  });

  describe('search', () => {
    const box = () => screen.getByRole('combobox', {name: t('home.search')});

    it('lists the matching provinces (without accents too) and opens the destination', async () => {
      const user = userEvent.setup();
      renderWithProviders(<HomePage />, {route: '/home'});

      await user.type(box(), 'thua thien hue');
      await user.click(await screen.findByRole('option', {name: /Thừa Thiên Huế/}));

      expect(await currentPath()).toMatch(/^\/destination\//);
    });

    it('offers to plan a trip or read posts about what was typed', async () => {
      const user = userEvent.setup();
      renderWithProviders(<HomePage />, {route: '/home'});

      await user.type(box(), 'Phú Quốc');
      await user.click(screen.getByRole('option', {name: new RegExp(t('home.searchPosts', {place: 'Phú Quốc'}))}));

      expect(await currentPath()).toBe('/explore');
    });

    it('offers to search the whole app (trips, posts, people, places) for what was typed', async () => {
      const user = userEvent.setup();
      renderWithProviders(<HomePage />, {route: '/home'});

      await user.type(box(), 'Phú Quốc');
      await user.click(screen.getByRole('option', {name: new RegExp(t('home.searchGlobal', {place: 'Phú Quốc'}))}));

      expect(await currentPath()).toBe('/search');
      expect(await currentSearch()).toBe(`?q=${encodeURIComponent('Phú Quốc')}`);
    });

    it('plans a trip from the offered row, and the arrows + Enter pick a row', async () => {
      const user = userEvent.setup();
      renderWithProviders(<HomePage />, {route: '/home'});

      await user.type(box(), 'zzz');
      expect(screen.getAllByRole('option')).toHaveLength(3);
      await user.keyboard('{ArrowDown}{Enter}');

      expect(await currentPath()).toBe('/assistant/trips/new');
      expect(await currentState()).toEqual({location: 'zzz'});
    });

    it('shows nothing for an empty box and clears with the button', async () => {
      const user = userEvent.setup();
      renderWithProviders(<HomePage />, {route: '/home'});

      await user.click(box());
      expect(screen.queryByRole('listbox')).toBeNull();
      await user.type(box(), 'abc');
      await user.click(screen.getByRole('button', {name: t('home.searchClear')}));
      expect(box()).toHaveValue('');
      expect(screen.queryByRole('listbox')).toBeNull();
    });
  });

  describe('layout order', () => {
    it('puts the "about" block first for a user without plans, last for one with plans', async () => {
      const position = (container: HTMLElement) => {
        const nodes = [...container.querySelectorAll('section')];
        return nodes.findIndex(n => n.getAttribute('aria-label') === t('home.about.title'));
      };
      const first = renderWithProviders(<HomePage />, {route: '/home'});
      await screen.findByText(t('home.myTripsEmptyTitle'));
      await screen.findByRole('region', {name: t('home.about.title')});
      expect(position(first.container)).toBe(0);
      first.unmount();

      vi.mocked(tripsApi.list).mockResolvedValue([{_id: 't', nameTrip: 'Chuyến thử', location: 'Y', startDate: '2999-01-01', endDate: '2999-01-02', status: 'new'}]);
      const second = renderWithProviders(<HomePage />, {route: '/home'});
      await screen.findByRole('link', {name: /Chuyến thử/});
      const sections = [...second.container.querySelectorAll('section')];
      expect(sections[sections.length - 1].getAttribute('aria-label')).toBe(t('home.about.title'));
    });
  });

  describe('sections that show the site', () => {
    const trip = (id: string, name: string, start: string, end: string) => ({_id: id, nameTrip: name, location: 'Đà Lạt', startDate: start, endDate: end, status: 'new'});

    it('shows the trips to continue first (not ended, soonest first) and links to them', async () => {
      vi.mocked(tripsApi.list).mockResolvedValue([
        trip('old', 'Chuyến cũ', '2020-01-01', '2020-01-03'),
        trip('late', 'Chuyến sau', '2999-06-01', '2999-06-03'),
        trip('soon', 'Chuyến sớm', '2999-01-01', '2999-01-03'),
      ]);
      renderWithProviders(<HomePage />, {route: '/home'});

      const links = await screen.findAllByRole('link', {name: /Chuyến (cũ|sau|sớm)/});
      expect(links.map(link => link.getAttribute('href'))).toEqual(['/assistant/trips/soon', '/assistant/trips/late', '/assistant/trips/old']);
    });

    it('invites a new user to create the first plan', async () => {
      renderWithProviders(<HomePage />, {route: '/home'});

      expect((await screen.findByText(t('home.myTripsEmptyTitle'))).closest('a')).toHaveAttribute('href', '/assistant/trips/new');
    });

    it('hides the trips when they cannot be loaded', async () => {
      vi.mocked(tripsApi.list).mockRejectedValue(new Error('x'));
      renderWithProviders(<HomePage />, {route: '/home'});
      await screen.findByText(t('home.videosEmpty'));

      await vi.waitFor(() => expect(screen.queryByRole('region', {name: t('home.myTrips')})).toBeNull());
    });

    it('shows the newest community posts and links to them', async () => {
      vi.mocked(tripsApi.listPublic).mockResolvedValue({
        page: 1, limit: 10, total: 1,
        items: [{_id: 'p1', nameTrip: 'Săn mây', location: 'Hà Giang', startDate: '', endDate: '', postContent: 'Đẹp lắm', postImages: ['https://cdn/p1.jpg'], likesCount: 4, commentsCount: 2, author: {id: 'u1', fullname: 'Lan', image: ''}}],
      } as never);
      renderWithProviders(<HomePage />, {route: '/home'});

      const card = (await screen.findByText('Săn mây')).closest('a')!;
      expect(card).toHaveAttribute('href', '/trip/p1');
      expect(card).toHaveTextContent('Lan');
      expect(card).toHaveTextContent('4');
    });

    it('shows a community post without image, text, author or counts, and hides the section on an error', async () => {
      vi.mocked(tripsApi.listPublic).mockResolvedValue({
        page: 1, limit: 10, total: 1,
        items: [{_id: 'p2', nameTrip: '', location: 'Huế', startDate: '', endDate: '', postContent: '', postImages: []}],
      } as never);
      const {unmount} = renderWithProviders(<HomePage />, {route: '/home'});

      const card = (await screen.findByText('Huế', {selector: 'span.truncate.font-semibold'})).closest('a')!;
      expect(card).toHaveAttribute('href', '/trip/p2');
      expect(card.querySelector('img')).toBeNull();
      unmount();

      vi.mocked(tripsApi.listPublic).mockRejectedValue(new Error('boom'));
      renderWithProviders(<HomePage />, {route: '/home'});
      await vi.waitFor(() => expect(screen.queryByRole('region', {name: t('home.community')})).toBeNull());
    });

    it('the search list opens with the arrow keys, wraps around and closes with Escape', async () => {
      const user = userEvent.setup();
      renderWithProviders(<HomePage />, {route: '/home'});
      const box = screen.getByRole('combobox', {name: t('home.search')});

      await user.type(box, 'Hà');
      await user.keyboard('{ArrowUp}');
      expect(screen.getAllByRole('option').at(-1)).toHaveAttribute('aria-selected', 'true');
      await user.keyboard('{ArrowDown}');
      expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');
      await user.keyboard('{ArrowUp}{ArrowUp}');
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('listbox')).toBeNull();

      await user.clear(box);
      await user.keyboard('{ArrowDown}{ArrowUp}');
      expect(screen.queryByRole('listbox')).toBeNull();
    });

    it('Enter runs the highlighted row of the search list', async () => {
      const user = userEvent.setup();
      renderWithProviders(<HomePage />, {route: '/home'});

      await user.type(screen.getByRole('combobox', {name: t('home.search')}), 'Đà Lạt');
      await user.keyboard('{ArrowUp}{Enter}');

      expect(await currentPath()).toBe('/explore');
    });

    it('tells when there are no community posts', async () => {
      renderWithProviders(<HomePage />, {route: '/home'});

      expect(await screen.findByText(t('home.communityEmpty'))).toBeInTheDocument();
    });

    it('invites a user without preferences to set them up', async () => {
      renderWithProviders(<HomePage />, {route: '/home'});

      expect(await screen.findByRole('link', {name: t('home.forYouSetup')})).toHaveAttribute('href', '/profile/preferences');
    });

    it('shows the preferences and leads to the AI recommendations', async () => {
      vi.mocked(profileApi.preferences).mockResolvedValue({categories: ['food'], travelStyles: [], cuisines: [], activities: [], destinationTypes: ['beach'], notes: '', updatedAt: 'x'} as never);
      renderWithProviders(<HomePage />, {route: '/home'});

      expect(await screen.findByRole('link', {name: t('home.forYouCta')})).toHaveAttribute('href', '/assistant/recommend');
      expect(screen.getByText(t('profile.preferences.category.food'))).toBeInTheDocument();
      expect(screen.getByText(t('profile.preferences.destinationType.beach'))).toBeInTheDocument();
    });

    it('explains what Aloca does, with links to each feature', async () => {
      renderWithProviders(<HomePage />, {route: '/home'});

      expect(await screen.findByText(t('home.about.title'))).toBeInTheDocument();
      expect(screen.getByText(t('home.about.chat.title')).closest('a')).toHaveAttribute('href', '/assistant/chat');
      expect(screen.getByText(t('home.about.community.title')).closest('a')).toHaveAttribute('href', '/explore');
      expect(screen.getByRole('link', {name: t('home.about.more')})).toHaveAttribute('href', '/what-aloca');
    });
  });

});
