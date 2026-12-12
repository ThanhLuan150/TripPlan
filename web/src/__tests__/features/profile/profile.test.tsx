import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import BenefitPage from '@/features/about/pages/BenefitPage';
import WhatAlocaPage from '@/features/about/pages/WhatAlocaPage';
import {chatCache, initialMessages} from '@/features/assistant/store/chatCache';
import {getSession, getUser, saveSession} from '@/features/auth/store/session';
import {communityApi} from '@/features/community/api/communityApi';
import {profileApi} from '@/features/profile/api/profileApi';
import EditProfilePage from '@/features/profile/pages/EditProfilePage';
import NotificationsPage from '@/features/profile/pages/NotificationsPage';
import ProfilePage from '@/features/profile/pages/ProfilePage';
import VideosPage from '@/features/videos/pages/VideosPage';
import {videosApi, type VideoItem} from '@/features/videos/api';
import {uploadImage} from '@/lib/upload';
import {currentPath, httpError, networkError, pending, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/profile/api/profileApi');
vi.mock('@/features/community/api/communityApi');
vi.mock('@/features/videos/api');
vi.mock('@/lib/upload', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/upload')>()),
  uploadImage: vi.fn(),
}));

const user = {
  username: 'lan',
  fullname: 'Lan Nguyễn',
  email: 'lan@x.vn',
  phone: 901234567,
  address: 'Hà Nội',
  image: 'http://img/lan.jpg',
  experience: 40,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(communityApi.profile).mockResolvedValue({
    id: 'me',
    fullname: 'Lan Nguyễn',
    experience: 40,
    isSelf: true,
    following: false,
    followersCount: 7,
    followingCount: 3,
  });
});

describe('ProfilePage', () => {
  it('shows how many people follow the user and how many they follow', async () => {
    saveSession({accessToken: 't', data: user});
    renderWithProviders(<ProfilePage />, {route: '/profile'});

    expect(await screen.findByTestId('followers-count')).toHaveTextContent('7');
    expect(screen.getByTestId('following-count')).toHaveTextContent('3');
    expect(communityApi.profile).toHaveBeenCalledWith('me');
  });

  it('hides the counts when they cannot be loaded', async () => {
    saveSession({accessToken: 't', data: user});
    vi.mocked(communityApi.profile).mockRejectedValue(networkError());
    renderWithProviders(<ProfilePage />, {route: '/profile'});

    expect(await screen.findByRole('heading', {name: 'Lan Nguyễn'})).toBeInTheDocument();
    expect(screen.queryByTestId('followers-count')).not.toBeInTheDocument();
  });

  it("shows the user's name, email, photo and points", async () => {
    saveSession({accessToken: 't', data: user});
    const {container} = renderWithProviders(<ProfilePage />, {route: '/profile'});

    expect(await screen.findByRole('heading', {name: 'Lan Nguyễn'})).toBeInTheDocument();
    expect(screen.getByText('lan@x.vn')).toBeInTheDocument();
    expect(screen.getByText(t('profile.points', {count: 40}))).toBeInTheDocument();
    expect(container.querySelector('img[src="http://img/lan.jpg"]')).not.toBeNull();
  });

  it('shows the initial without photo, and links to the other screens', async () => {
    saveSession({accessToken: 't', data: {username: 'minh'}});
    renderWithProviders(<ProfilePage />, {route: '/profile'});

    expect(await screen.findByText('M')).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('profile.edit')})).toHaveAttribute('href', '/profile/edit');
    expect(screen.getByRole('link', {name: t('profile.notifications')})).toHaveAttribute('href', '/notification');
    expect(screen.getByRole('link', {name: t('profile.plans')})).toHaveAttribute('href', '/assistant/trips');
    expect(screen.getByRole('link', {name: t('profile.savedPosts')})).toHaveAttribute('href', '/saved');
    expect(screen.getByRole('link', {name: t('profile.recentDestinations')})).toHaveAttribute('href', '/recent-destinations');
    expect(screen.getByRole('link', {name: t('profile.whatIs')})).toHaveAttribute('href', '/what-aloca');
    expect(screen.getByText(t('profile.genzTitle')).closest('a')).toHaveAttribute('href', '/benefit');
    expect(screen.getByRole('link', {name: t('profile.hotline')})).toHaveAttribute('href', 'tel:19001009');
  });

  it('links admins (only) to the admin panel', async () => {
    saveSession({accessToken: 't', data: user});
    const {unmount} = renderWithProviders(<ProfilePage />, {route: '/profile'});
    await screen.findByText(user.fullname ?? user.username!);
    expect(screen.queryByRole('link', {name: t('profile.adminPanel')})).toBeNull();
    unmount();

    saveSession({accessToken: 't', data: {...user, role: 'admin'}});
    renderWithProviders(<ProfilePage />, {route: '/profile'});
    expect(await screen.findByRole('link', {name: t('profile.adminPanel')})).toHaveAttribute('href', '/admin/dashboard');
  });

  it("falls back to 'A' when signed out", () => {
    renderWithProviders(<ProfilePage />, {route: '/profile'});
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('logs out to the landing page: clears the session and the open chat', async () => {
    saveSession({accessToken: 't', data: user});
    chatCache.idChat = 'c1';
    const u = userEvent.setup();
    renderWithProviders(<ProfilePage />, {route: '/profile'});

    await u.click(screen.getByRole('button', {name: t('profile.logout')}));

    expect(await currentPath()).toBe('/');
    expect(getSession()).toBeNull();
    expect(chatCache.idChat).toBeNull();
    expect(chatCache.messages).toBe(initialMessages);
  });
});

describe('EditProfilePage', () => {
  beforeEach(() => {
    saveSession({accessToken: 't', data: user});
  });

  afterEach(() => {
    Reflect.deleteProperty(URL, 'createObjectURL');
    Reflect.deleteProperty(URL, 'revokeObjectURL');
    vi.unstubAllGlobals();
  });

  const save = () => fireEvent.click(screen.getByRole('button', {name: t('profile.save')}));

  it('is filled with the current profile', () => {
    renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});

    expect(screen.getByLabelText(t('profile.fullname'))).toHaveValue('Lan Nguyễn');
    expect(screen.getByLabelText(t('profile.email'))).toHaveValue('lan@x.vn');
    expect(screen.getByLabelText(t('profile.email'))).toHaveAttribute('readonly');
    expect(screen.getByLabelText(t('profile.phone'))).toHaveValue('901234567');
    expect(screen.getByLabelText(t('profile.address'))).toHaveValue('Hà Nội');
  });

  it('starts empty for a profile without details', () => {
    saveSession({accessToken: 't', data: {username: 'lan'}});
    renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});

    expect(screen.getByLabelText(t('profile.fullname'))).toHaveValue('');
    expect(screen.getByLabelText(t('profile.phone'))).toHaveValue('');
  });

  it('requires every field, each with its own message', async () => {
    const u = userEvent.setup();
    renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});

    await u.clear(screen.getByLabelText(t('profile.fullname')));
    await u.clear(screen.getByLabelText(t('profile.phone')));
    await u.clear(screen.getByLabelText(t('profile.address')));
    save();

    expect(await screen.findByText(t('profile.errors.fullname'))).toBeInTheDocument();
    expect(screen.getByText(t('profile.errors.phone'))).toBeInTheDocument();
    expect(screen.getByText(t('profile.errors.address'))).toBeInTheDocument();
    expect(profileApi.update).not.toHaveBeenCalled();
  });

  it('requires a photo', async () => {
    saveSession({accessToken: 't', data: {username: 'lan', fullname: 'Lan', email: 'lan@x.vn', phone: '0901234567', address: 'Hà Nội'}});
    renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});

    save();

    expect(await screen.findByText(t('profile.errors.image'))).toBeInTheDocument();
    expect(profileApi.update).not.toHaveBeenCalled();
  });

  it('shows the error of a field when it is left, before saving', async () => {
    const u = userEvent.setup();
    renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});

    await u.clear(screen.getByLabelText(t('profile.fullname')));
    await u.tab();

    expect(await screen.findByText(t('profile.errors.fullname'))).toBeInTheDocument();
    expect(screen.queryByText(t('profile.errors.address'))).toBeNull();
  });

  it('limits the length of the name and of the address', async () => {
    renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});

    fireEvent.change(screen.getByLabelText(t('profile.fullname')), {target: {value: 'x'.repeat(101)}});
    fireEvent.change(screen.getByLabelText(t('profile.address')), {target: {value: 'y'.repeat(201)}});
    save();

    expect(await screen.findByText(t('profile.errors.fullnameLong'))).toBeInTheDocument();
    expect(screen.getByText(t('profile.errors.addressLong'))).toBeInTheDocument();
  });

  it('requires a 10-digit phone number (digits only)', async () => {
    const u = userEvent.setup();
    renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});
    const phone = screen.getByLabelText(t('profile.phone'));

    await u.clear(phone);
    await u.type(phone, '09a01-23');
    expect(phone).toHaveValue('090123');
    save();

    expect(await screen.findByText(t('profile.invalidPhone'))).toBeInTheDocument();
    expect(profileApi.update).not.toHaveBeenCalled();
  });

  it('saves the profile and updates the stored user', async () => {
    vi.mocked(profileApi.update).mockResolvedValue({message: 'ok'});
    const u = userEvent.setup();
    renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});

    await u.clear(screen.getByLabelText(t('profile.phone')));
    await u.type(screen.getByLabelText(t('profile.phone')), '0901234567');
    await u.clear(screen.getByLabelText(t('profile.fullname')));
    await u.type(screen.getByLabelText(t('profile.fullname')), 'Lan N.');
    save();

    expect(await currentPath()).toBe('/profile');
    const data = {fullname: 'Lan N.', email: 'lan@x.vn', phone: '0901234567', address: 'Hà Nội', image: 'http://img/lan.jpg'};
    expect(vi.mocked(profileApi.update).mock.calls[0][0]).toEqual(data);
    expect(uploadImage).not.toHaveBeenCalled();
    expect(getUser()).toMatchObject(data);
  });

  it('uploads a newly chosen photo first', async () => {
    // only the two blob functions are added to the real URL: the router builds URLs with it (new URL(...))
    Object.assign(URL, {createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn()});
    vi.mocked(uploadImage).mockResolvedValue('http://api/files/new');
    vi.mocked(profileApi.update).mockResolvedValue({message: 'ok'});
    const {container} = renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});
    const photo = new File(['x'], 'me.png', {type: 'image/png'});
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const click = vi.spyOn(input, 'click');

    fireEvent.click(screen.getByRole('button', {name: t('profile.choosePhoto')}));
    expect(click).toHaveBeenCalled();
    fireEvent.change(input, {target: {files: [photo]}});
    expect(container.querySelector('img[src="blob:preview"]')).not.toBeNull();

    fireEvent.change(screen.getByLabelText(t('profile.phone')), {target: {value: '0901234567'}});
    save();

    expect(await currentPath()).toBe('/profile');
    expect(uploadImage).toHaveBeenCalledWith(photo);
    expect(vi.mocked(profileApi.update).mock.calls[0][0]).toMatchObject({image: 'http://api/files/new'});
    // the preview URL is freed
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('ignores an empty file selection', () => {
    const {container} = renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});

    fireEvent.change(container.querySelector('input[type="file"]')!, {target: {files: []}});

    expect(container.querySelector('img[src="http://img/lan.jpg"]')).not.toBeNull();
  });

  it.each([
    ['a photo too large', httpError(413, {code: 'IMAGE_TOO_LARGE'}), 'common.imageTooLarge'],
    ['a network error', networkError(), 'common.networkError'],
    ['any other error', httpError(500), 'profile.saveFailed'],
  ])('explains %s', async (_label, error, key) => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.mocked(profileApi.update).mockRejectedValue(error);
    renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});

    fireEvent.change(screen.getByLabelText(t('profile.phone')), {target: {value: '0901234567'}});
    save();

    expect(await screen.findByText(t(key))).toBeInTheDocument();
    expect(screen.getByRole('button', {name: t('profile.save')})).toBeEnabled();
  });

  it('shows "saving" while saving', async () => {
    vi.mocked(profileApi.update).mockReturnValue(pending());
    renderWithProviders(<EditProfilePage />, {route: '/profile/edit'});

    fireEvent.change(screen.getByLabelText(t('profile.phone')), {target: {value: '0901234567'}});
    save();

    expect(await screen.findByRole('button', {name: t('profile.saving')})).toBeDisabled();
  });
});

describe('NotificationsPage', () => {
  beforeEach(() => {
    // schedule reminders have their own tests (reminders.test.tsx): none here
    vi.mocked(profileApi.reminders).mockResolvedValue({items: [], page: 1, limit: 20, total: 0, unreadCount: 0});
    vi.mocked(profileApi.reminderUnread).mockResolvedValue(0);
  });

  it('shows placeholders, then the notifications', async () => {
    vi.mocked(profileApi.notifications).mockResolvedValue([
      {id: 1, name: 'Chuyến đi sắp tới', description: 'Đà Lạt bắt đầu sau 2 ngày'},
      {id: 'x', name: 'Thử thách mới', description: 'Check-in Hồ Gươm'},
    ]);
    const {container} = renderWithProviders(<NotificationsPage />, {route: '/notification'});

    // 3 for the announcements + 1 while the reminders load
    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(4);
    expect(await screen.findByText('Chuyến đi sắp tới')).toBeInTheDocument();
    expect(screen.getByText('Check-in Hồ Gươm')).toBeInTheDocument();
  });

  it('marks the notifications as read when the screen opens, and shows when they were published', async () => {
    vi.mocked(profileApi.notifications).mockResolvedValue([
      {id: 'a1', name: 'Bảo trì', description: 'Tối nay', publishAt: '2026-03-05T10:30:00.000Z'},
    ]);
    renderWithProviders(<NotificationsPage />, {route: '/notification'});

    expect(await screen.findByText('Bảo trì')).toBeInTheDocument();
    expect(screen.getByText(/2026/)).toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem('seenNotifications') ?? '[]')).toEqual(['a1']));
  });

  it('says when they cannot be loaded', async () => {
    vi.mocked(profileApi.notifications).mockRejectedValue(httpError(500));
    renderWithProviders(<NotificationsPage />, {route: '/notification'});

    expect(await screen.findByText(t('profile.notificationsFailed'))).toBeInTheDocument();
  });

  it('says when there is none', async () => {
    vi.mocked(profileApi.notifications).mockResolvedValue([]);
    renderWithProviders(<NotificationsPage />, {route: '/notification'});

    expect(await screen.findByText(t('profile.noNotifications'))).toBeInTheDocument();
  });
});

describe('static pages', () => {
  it('VideosPage lists every published video', async () => {
    const allVideos: VideoItem[] = [
      {id: 'v1', title: 'A', location: '', youtubeLink: 'https://youtu.be/aaaaaaaaaaa', src: '', thumbnail: 'https://img/a.jpg'},
      {id: 'v2', title: 'B', location: '', youtubeLink: 'https://youtu.be/bbbbbbbbbbb', src: 'https://cdn/b.mp4', thumbnail: ''},
    ];
    vi.mocked(videosApi.list).mockResolvedValue(allVideos);
    renderWithProviders(<VideosPage />, {route: '/videos'});

    expect(screen.getByRole('heading', {name: t('videos.title')})).toBeInTheDocument();
    const tiles = await screen.findAllByRole('button', {name: /^(Xem video|Play video)/});
    expect(tiles).toHaveLength(allVideos.length);
  });

  it('VideosPage plays a video in a dialog: YouTube player, video file, or a notice', async () => {
    vi.mocked(videosApi.list).mockResolvedValue([
      {id: 'v1', title: 'Hạ Long', location: '', youtubeLink: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', src: '', thumbnail: ''},
      {id: 'v2', title: 'Clip', location: '', youtubeLink: '', src: 'https://cdn/clip.mp4', thumbnail: ''},
      {id: 'v3', title: 'Trống', location: '', youtubeLink: '', src: '', thumbnail: ''},
      {id: 'v4', title: 'Short', location: '', youtubeLink: 'https://youtube.com/shorts/ccccccccccc', src: '', thumbnail: ''},
    ]);
    const user = userEvent.setup();
    renderWithProviders(<VideosPage />, {route: '/videos'});

    await user.click(await screen.findByRole('button', {name: t('videos.play', {title: 'Hạ Long'})}));
    let dialog = screen.getByRole('dialog', {name: 'Hạ Long'});
    expect(within(dialog).getByTitle('Hạ Long')).toHaveAttribute('src', expect.stringContaining('/embed/aaaaaaaaaaa'));
    // YouTube stays one click away
    expect(within(dialog).getByRole('link', {name: t('common.watchOnYoutube')})).toHaveAttribute('href', 'https://www.youtube.com/watch?v=aaaaaaaaaaa');
    await user.click(within(dialog).getByRole('button', {name: t('common.close')}));
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', {name: t('videos.play', {title: 'Clip'})}));
    dialog = screen.getByRole('dialog', {name: 'Clip'});
    expect(dialog.querySelector('video')).toHaveAttribute('src', 'https://cdn/clip.mp4');
    expect(within(dialog).queryByRole('link')).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', {name: t('videos.play', {title: 'Trống'})}));
    expect(within(screen.getByRole('dialog')).getByText(t('videos.unavailable'))).toBeInTheDocument();
    // the backdrop closes it too
    await user.click(screen.getByRole('dialog').previousElementSibling!);
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', {name: t('videos.play', {title: 'Short'})}));
    expect(screen.getByRole('dialog').className).toContain('max-w-sm');
  });

  it('VideosPage says when there is no video', async () => {
    vi.mocked(videosApi.list).mockResolvedValue([]);
    renderWithProviders(<VideosPage />, {route: '/videos'});

    expect(await screen.findByText(t('videos.empty'))).toBeInTheDocument();
  });

  it('WhatAlocaPage', () => {
    renderWithProviders(<WhatAlocaPage />, {route: '/what-aloca'});

    expect(screen.getByRole('heading', {name: t('about.whatHeading')})).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('BenefitPage, with a back button', async () => {
    const u = userEvent.setup();
    renderWithProviders(<BenefitPage />, {route: '/benefit', history: ['/profile']});

    expect(screen.getByRole('heading', {name: t('about.benefitHeading')})).toBeInTheDocument();
    expect(screen.getByRole('heading', {name: t('about.benefit2Title')})).toBeInTheDocument();
    await u.click(screen.getByRole('button', {name: t('common.back')}));

    expect(await currentPath()).toBe('/profile');
  });
});
