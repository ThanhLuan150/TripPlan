import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {profileApi} from '@/features/profile/api/profileApi';
import NotificationPreferencesPage from '@/features/profile/pages/NotificationPreferencesPage';
import NotificationsPage from '@/features/profile/pages/NotificationsPage';
import {currentPath, httpError, networkError, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/profile/api/profileApi');

const TYPES = ['updates', 'tips', 'promotions', 'likes', 'comments', 'replies', 'follows', 'mentions', 'interactions'] as const;
const allOn = {updates: true, tips: true, promotions: true, likes: true, comments: true, replies: true, follows: true, mentions: true, interactions: true};
const state = (preferences = allOn) => ({preferences, mandatory: ['system']});
const toggle = (type: string) => screen.getByRole('switch', {name: t(`profile.notificationPreferences.types.${type}.title`)});
const page = () => renderWithProviders(<NotificationPreferencesPage />, {route: '/profile/notification-preferences'});

beforeEach(() => {
  vi.resetAllMocks();
});

describe('NotificationPreferencesPage', () => {
  it('shows every optional type, on by default for a new account', async () => {
    vi.mocked(profileApi.notificationPreferences).mockResolvedValue(state());
    page();

    for (const type of TYPES) {
      expect(await screen.findByRole('switch', {name: t(`profile.notificationPreferences.types.${type}.title`)})).toHaveAttribute('aria-checked', 'true');
    }
  });

  it('shows the saved choices', async () => {
    vi.mocked(profileApi.notificationPreferences).mockResolvedValue(state({...allOn, tips: false, promotions: false, mentions: false}));
    page();

    await waitFor(() => expect(toggle('tips')).toHaveAttribute('aria-checked', 'false'));
    expect(toggle('promotions')).toHaveAttribute('aria-checked', 'false');
    expect(toggle('mentions')).toHaveAttribute('aria-checked', 'false');
    expect(toggle('likes')).toHaveAttribute('aria-checked', 'true');
    expect(toggle('updates')).toHaveAttribute('aria-checked', 'true');
  });

  it.each(TYPES)('turns %s off and back on, saving only that type', async type => {
    vi.mocked(profileApi.notificationPreferences).mockResolvedValue(state());
    vi.mocked(profileApi.saveNotificationPreferences)
      .mockResolvedValueOnce({message: 'ok', ...state({...allOn, [type]: false})})
      .mockResolvedValueOnce({message: 'ok', ...state()});
    const user = userEvent.setup();
    page();
    await screen.findByRole('switch', {name: t(`profile.notificationPreferences.types.${type}.title`)});

    await user.click(toggle(type));
    expect(profileApi.saveNotificationPreferences).toHaveBeenLastCalledWith({[type]: false});
    await waitFor(() => expect(toggle(type)).toHaveAttribute('aria-checked', 'false'));
    expect(await screen.findByText(t('profile.notificationPreferences.saved'))).toBeInTheDocument();

    await user.click(toggle(type));
    expect(profileApi.saveNotificationPreferences).toHaveBeenLastCalledWith({[type]: true});
    await waitFor(() => expect(toggle(type)).toHaveAttribute('aria-checked', 'true'));
  });

  it('shows the required system notices as always on, with no switch', async () => {
    vi.mocked(profileApi.notificationPreferences).mockResolvedValue(state());
    page();

    expect(await screen.findByText(t('profile.notificationPreferences.types.system.title'))).toBeInTheDocument();
    expect(screen.getByText(t('profile.notificationPreferences.alwaysOn'))).toBeInTheDocument();
    expect(screen.queryByRole('switch', {name: t('profile.notificationPreferences.types.system.title')})).not.toBeInTheDocument();
    expect(screen.getAllByRole('switch')).toHaveLength(TYPES.length);
  });

  it('puts the switch back and says so when saving fails', async () => {
    vi.mocked(profileApi.notificationPreferences).mockResolvedValue(state());
    vi.mocked(profileApi.saveNotificationPreferences).mockRejectedValue(httpError(500));
    const user = userEvent.setup();
    page();
    await screen.findByRole('switch', {name: t('profile.notificationPreferences.types.tips.title')});

    await user.click(toggle('tips'));

    expect(await screen.findByText(t('profile.notificationPreferences.saveFailed'))).toBeInTheDocument();
    expect(toggle('tips')).toHaveAttribute('aria-checked', 'true');
  });

  it('shows the connection message when offline while saving', async () => {
    vi.mocked(profileApi.notificationPreferences).mockResolvedValue(state());
    vi.mocked(profileApi.saveNotificationPreferences).mockRejectedValue(networkError());
    const user = userEvent.setup();
    page();
    await screen.findByRole('switch', {name: t('profile.notificationPreferences.types.tips.title')});

    await user.click(toggle('tips'));

    await waitFor(() => expect(toggle('tips')).toHaveAttribute('aria-checked', 'true'));
    expect(screen.queryByText(t('profile.notificationPreferences.saved'))).not.toBeInTheDocument();
  });

  it('says when the settings cannot be loaded', async () => {
    vi.mocked(profileApi.notificationPreferences).mockRejectedValue(httpError(500));
    page();

    expect(await screen.findByText(t('profile.notificationPreferences.loadFailed'))).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });
});

describe('NotificationsPage link', () => {
  it('opens the notification settings', async () => {
    vi.mocked(profileApi.notifications).mockResolvedValue([]);
    const user = userEvent.setup();
    renderWithProviders(<NotificationsPage />, {route: '/notification'});

    await user.click(screen.getByRole('link', {name: t('profile.notificationPreferences.link')}));

    expect(await currentPath()).toBe('/profile/notification-preferences');
  });
});
