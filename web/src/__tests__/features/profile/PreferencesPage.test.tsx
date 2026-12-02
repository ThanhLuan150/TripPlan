import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {saveSession} from '@/features/auth/store/session';
import {profileApi} from '@/features/profile/api/profileApi';
import PreferencesPage from '@/features/profile/pages/PreferencesPage';
import ProfilePage from '@/features/profile/pages/ProfilePage';
import {needsPreferencesSetup, preferencesErrorKey} from '@/features/profile/preferences';
import {currentPath, networkError, pending, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/profile/api/profileApi');

const none = {categories: [], travelStyles: [], cuisines: [], activities: [], destinationTypes: []};
const empty = {...none, notes: '', updatedAt: null};
const stored = {...none, categories: ['nature', 'food'], notes: 'ít người', updatedAt: '2026-03-01T00:00:00.000Z'};
const chip = (key: string) => screen.getByRole('button', {name: t(`profile.preferences.category.${key}`)});
const option = (group: string, key: string) => screen.getByRole('button', {name: t(`profile.preferences.${group}.${key}`)});

beforeEach(() => {
  vi.resetAllMocks();
});

describe('preferencesErrorKey', () => {
  it('needs an option or a note, and a short note', () => {
    expect(preferencesErrorKey(none, '  ')).toBe('profile.preferences.errors.empty');
    expect(preferencesErrorKey({...none, categories: ['food']}, '')).toBeNull();
    expect(preferencesErrorKey({...none, cuisines: ['cafe']}, '')).toBeNull();
    expect(preferencesErrorKey(none, 'x')).toBeNull();
    expect(preferencesErrorKey({...none, categories: ['food']}, 'x'.repeat(301))).toBe('profile.preferences.errors.notesLong');
    expect(preferencesErrorKey(none, 'x'.repeat(300))).toBeNull();
  });
});

describe('needsPreferencesSetup', () => {
  it('is true only for an account with nothing saved that has not skipped', () => {
    expect(needsPreferencesSetup({...none, notes: '', skipped: false})).toBe(true);
    expect(needsPreferencesSetup({...none, notes: '', skipped: true})).toBe(false);
    expect(needsPreferencesSetup({...none, cuisines: ['cafe'], notes: ''})).toBe(false);
    expect(needsPreferencesSetup({...none, notes: 'quiet'})).toBe(false);
    expect(needsPreferencesSetup(undefined)).toBe(false);
  });
});

describe('PreferencesPage', () => {
  it('shows the five groups, none chosen, when nothing is saved (preferences are optional)', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(empty);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    for (const key of ['nature', 'food', 'culture', 'shopping', 'discovery']) {
      expect(await screen.findByRole('button', {name: t(`profile.preferences.category.${key}`)})).toHaveAttribute('aria-pressed', 'false');
    }
    // nothing to delete yet
    expect(screen.queryByRole('button', {name: t('profile.preferences.delete')})).not.toBeInTheDocument();
  });

  it('starts from the saved preferences', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(stored as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await waitFor(() => expect(chip('nature')).toHaveAttribute('aria-pressed', 'true'));
    expect(chip('food')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('culture')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByLabelText(t('profile.preferences.notes'))).toHaveValue('ít người');
  });

  it('saves the chosen groups and the note', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(empty);
    vi.mocked(profileApi.savePreferences).mockResolvedValue({message: 'ok', preferences: {...none, categories: ['culture'], notes: 'di tích', updatedAt: 'x'}} as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await userEvent.click(await screen.findByRole('button', {name: t('profile.preferences.category.culture')}));
    await userEvent.type(screen.getByLabelText(t('profile.preferences.notes')), '  di tích ');
    await userEvent.click(screen.getByRole('button', {name: t('profile.save')}));

    await waitFor(() => expect(profileApi.savePreferences).toHaveBeenCalledWith({...none, categories: ['culture'], notes: 'di tích'}));
    expect(await screen.findByText(t('profile.preferences.saved'))).toBeInTheDocument();
    // once saved, the preferences can be deleted
    expect(await screen.findByRole('button', {name: t('profile.preferences.delete')})).toBeInTheDocument();
  });

  it('does not save an empty form', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(empty);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await userEvent.click(await screen.findByRole('button', {name: t('profile.save')}));

    expect(await screen.findByText(t('profile.preferences.errors.empty'))).toBeInTheDocument();
    expect(profileApi.savePreferences).not.toHaveBeenCalled();
  });

  it('lets the user unselect a group', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(stored as never);
    vi.mocked(profileApi.savePreferences).mockResolvedValue({message: 'ok', preferences: stored} as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await waitFor(() => expect(chip('food')).toHaveAttribute('aria-pressed', 'true'));
    await userEvent.click(chip('food'));
    expect(chip('food')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(screen.getByRole('button', {name: t('profile.save')}));

    await waitFor(() => expect(profileApi.savePreferences).toHaveBeenCalledWith({...none, categories: ['nature'], notes: 'ít người'}));
  });

  it('shows every group with its options', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(empty);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await screen.findByRole('button', {name: t('profile.preferences.category.nature')});
    for (const group of ['categories', 'travelStyles', 'cuisines', 'activities', 'destinationTypes']) {
      expect(screen.getByText(t(`profile.preferences.groups.${group}`))).toBeInTheDocument();
    }
    expect(option('travelStyle', 'adventure')).toHaveAttribute('aria-pressed', 'false');
    expect(option('cuisine', 'seafood')).toHaveAttribute('aria-pressed', 'false');
    expect(option('activity', 'hiking')).toHaveAttribute('aria-pressed', 'false');
    expect(option('destinationType', 'island')).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows the saved travel type, food, activity and destination choices when the page opens', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue({
      ...stored,
      travelStyles: ['family'],
      cuisines: ['streetFood'],
      activities: ['photography'],
      destinationTypes: ['beach'],
    } as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await waitFor(() => expect(option('travelStyle', 'family')).toHaveAttribute('aria-pressed', 'true'));
    expect(option('cuisine', 'streetFood')).toHaveAttribute('aria-pressed', 'true');
    expect(option('activity', 'photography')).toHaveAttribute('aria-pressed', 'true');
    expect(option('destinationType', 'beach')).toHaveAttribute('aria-pressed', 'true');
    expect(option('destinationType', 'island')).toHaveAttribute('aria-pressed', 'false');
  });

  it('saves choices from the new groups', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(empty);
    vi.mocked(profileApi.savePreferences).mockResolvedValue({message: 'ok', preferences: empty} as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await screen.findByRole('button', {name: t('profile.preferences.category.nature')});
    await userEvent.click(option('travelStyle', 'adventure'));
    await userEvent.click(option('cuisine', 'cafe'));
    await userEvent.click(option('activity', 'hiking'));
    await userEvent.click(option('destinationType', 'island'));
    await userEvent.click(screen.getByRole('button', {name: t('profile.save')}));

    await waitFor(() =>
      expect(profileApi.savePreferences).toHaveBeenCalledWith({
        categories: [],
        travelStyles: ['adventure'],
        cuisines: ['cafe'],
        activities: ['hiking'],
        destinationTypes: ['island'],
        notes: '',
      }),
    );
  });

  it('lets the user skip the step when nothing is saved, and goes back to the account page', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(empty);
    vi.mocked(profileApi.skipPreferences).mockResolvedValue({message: 'ok', preferences: {...empty, skipped: true}} as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await userEvent.click(await screen.findByRole('button', {name: t('profile.preferences.skip')}));

    await waitFor(() => expect(profileApi.skipPreferences).toHaveBeenCalled());
    expect(await currentPath()).toBe('/profile');
    expect(profileApi.savePreferences).not.toHaveBeenCalled();
  });

  it('in the first-time setup, skipping goes on to the page the user was heading to', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(empty);
    vi.mocked(profileApi.skipPreferences).mockResolvedValue({message: 'ok', preferences: {...empty, skipped: true}} as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences', state: {setup: true, next: '/ranking'}});

    expect(await screen.findByText(t('profile.preferences.setupIntro'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('profile.preferences.skip')}));

    expect(await currentPath()).toBe('/ranking');
  });

  it('in the first-time setup, saving goes on to the page the user was heading to', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(empty);
    vi.mocked(profileApi.savePreferences).mockResolvedValue({message: 'ok', preferences: {...empty, cuisines: ['cafe']}} as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences', state: {setup: true, next: '/home'}});

    await userEvent.click(await screen.findByRole('button', {name: t('profile.preferences.cuisine.cafe')}));
    await userEvent.click(screen.getByRole('button', {name: t('profile.save')}));

    expect(await currentPath()).toBe('/home');
  });

  it('outside the setup, saving stays on the page', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(empty);
    vi.mocked(profileApi.savePreferences).mockResolvedValue({message: 'ok', preferences: {...empty, cuisines: ['cafe']}} as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await userEvent.click(await screen.findByRole('button', {name: t('profile.preferences.cuisine.cafe')}));
    await userEvent.click(screen.getByRole('button', {name: t('profile.save')}));

    expect(await screen.findByText(t('profile.preferences.saved'))).toBeInTheDocument();
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  });

  it('does not offer to skip once preferences are saved', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(stored as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await screen.findByRole('button', {name: t('profile.preferences.delete')});
    expect(screen.queryByRole('button', {name: t('profile.preferences.skip')})).not.toBeInTheDocument();
  });

  it('says so when skipping fails', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(empty);
    vi.mocked(profileApi.skipPreferences).mockRejectedValue(networkError());
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await userEvent.click(await screen.findByRole('button', {name: t('profile.preferences.skip')}));

    expect(await screen.findByText(t('common.networkError'))).toBeInTheDocument();
  });

  it('says so when saving fails', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(stored as never);
    vi.mocked(profileApi.savePreferences).mockRejectedValue(new Error('boom'));
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await waitFor(() => expect(chip('nature')).toHaveAttribute('aria-pressed', 'true'));
    await userEvent.click(screen.getByRole('button', {name: t('profile.save')}));

    expect(await screen.findByText(t('profile.preferences.saveFailed'))).toBeInTheDocument();
  });

  it('asks for confirmation before deleting, then deletes', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(stored as never);
    vi.mocked(profileApi.deletePreferences).mockResolvedValue({message: 'ok', preferences: empty} as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await userEvent.click(await screen.findByRole('button', {name: t('profile.preferences.delete')}));
    expect(screen.getByText(t('profile.preferences.deleteTitle'))).toBeInTheDocument();
    expect(profileApi.deletePreferences).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', {name: t('common.delete')}));

    await waitFor(() => expect(profileApi.deletePreferences).toHaveBeenCalled());
    expect(await screen.findByText(t('profile.preferences.deleted'))).toBeInTheDocument();
    await waitFor(() => expect(chip('nature')).toHaveAttribute('aria-pressed', 'false'));
  });

  it('keeps the preferences when the user cancels the deletion', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(stored as never);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await userEvent.click(await screen.findByRole('button', {name: t('profile.preferences.delete')}));
    await userEvent.click(screen.getByRole('button', {name: t('common.cancel')}));

    expect(screen.queryByText(t('profile.preferences.deleteTitle'))).not.toBeInTheDocument();
    expect(profileApi.deletePreferences).not.toHaveBeenCalled();
  });

  it('says so when the deletion fails', async () => {
    vi.mocked(profileApi.preferences).mockResolvedValue(stored as never);
    vi.mocked(profileApi.deletePreferences).mockRejectedValue(networkError());
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});

    await userEvent.click(await screen.findByRole('button', {name: t('profile.preferences.delete')}));
    await userEvent.click(screen.getByRole('button', {name: t('common.delete')}));

    expect(await screen.findByText(t('common.networkError'))).toBeInTheDocument();
  });

  it('shows a loading state, then an error with a retry', async () => {
    vi.mocked(profileApi.preferences).mockReturnValue(pending());
    const {unmount} = renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});
    expect(await screen.findByText(t('common.loading'))).toBeInTheDocument();
    unmount();

    vi.mocked(profileApi.preferences).mockRejectedValueOnce(new Error('x')).mockResolvedValue(empty);
    renderWithProviders(<PreferencesPage />, {route: '/profile/preferences'});
    await userEvent.click(await screen.findByRole('button', {name: t('common.retry')}));
    expect(await screen.findByRole('button', {name: t('profile.preferences.category.nature')})).toBeInTheDocument();
  });
});

describe('ProfilePage', () => {
  it('links to the travel preferences', async () => {
    saveSession({accessToken: 't', data: {username: 'lan'}});
    renderWithProviders(<ProfilePage />, {route: '/profile'});

    expect(await screen.findByRole('link', {name: t('profile.preferences.link')})).toHaveAttribute('href', '/profile/preferences');
  });
});
