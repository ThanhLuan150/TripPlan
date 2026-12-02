import {needsPreferencesSetup, profileApi} from '../src/api';
import PreferencesSetupGate from '../src/components/PreferencesSetupGate';
import {nav, resetNav} from './helpers/nav';
import {flush, makeAuth, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  profileApi: {preferences: jest.fn()},
}));

const none = {categories: [], travelStyles: [], cuisines: [], activities: [], destinationTypes: []};
const empty = {...none, notes: '', updatedAt: null, skipped: false};

beforeEach(() => {
  jest.clearAllMocks();
  resetNav();
});

describe('needsPreferencesSetup', () => {
  it('is true only for an account with nothing saved that has not skipped', () => {
    expect(needsPreferencesSetup(empty)).toBe(true);
    expect(needsPreferencesSetup({...empty, skipped: true})).toBe(false);
    expect(needsPreferencesSetup({...empty, cuisines: ['cafe']})).toBe(false);
    expect(needsPreferencesSetup({...empty, notes: 'quiet'})).toBe(false);
    expect(needsPreferencesSetup(undefined)).toBe(false);
  });
});

describe('PreferencesSetupGate', () => {
  it('opens the setup once for an account without preferences', async () => {
    (profileApi.preferences as jest.Mock).mockResolvedValue(empty);
    const tree = renderApp(<PreferencesSetupGate />);
    await flush();
    expect(nav.navigate).toHaveBeenCalledWith('Preferences', {setup: true});

    tree.update(<PreferencesSetupGate />);
    await flush();
    expect(profileApi.preferences).toHaveBeenCalledTimes(1);
  });

  it('does nothing when preferences exist or the step was skipped', async () => {
    (profileApi.preferences as jest.Mock).mockResolvedValue({...empty, cuisines: ['cafe']});
    renderApp(<PreferencesSetupGate />);
    await flush();
    (profileApi.preferences as jest.Mock).mockResolvedValue({...empty, skipped: true});
    renderApp(<PreferencesSetupGate />);
    await flush();
    expect(nav.navigate).not.toHaveBeenCalled();
  });

  it('does not ask an admin', async () => {
    renderApp(<PreferencesSetupGate />, {auth: makeAuth({user: {username: 'a', role: 'admin'}})});
    await flush();
    expect(profileApi.preferences).not.toHaveBeenCalled();
    expect(nav.navigate).not.toHaveBeenCalled();
  });

  it('lets the user go on when the preferences cannot be read', async () => {
    (profileApi.preferences as jest.Mock).mockRejectedValue(new Error('offline'));
    renderApp(<PreferencesSetupGate />);
    await flush();
    expect(nav.navigate).not.toHaveBeenCalled();
  });
});
