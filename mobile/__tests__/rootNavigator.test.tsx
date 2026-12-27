import React from 'react';
import RootNavigator from '../src/navigation/RootNavigator';
import {makeAuth, renderApp} from './helpers/render';

// The navigators are replaced by light fakes that render the first screen of a stack and
// every tab, so what is checked is the app's own configuration: which screens exist for a
// signed-in / signed-out user and how the tabs look.
const mockNames: string[] = [];
const mockTabOptions: any[] = [];

jest.mock('@react-navigation/native-stack', () => {
  const R = require('react');
  const Screen = ({name, component}: any) => {
    mockNames.push(name);
    // the tab navigator is a private component: mount it to check its configuration
    return name === 'Tabs' ? R.createElement(component) : null;
  };
  const Navigator = ({children}: {children: any}) => R.createElement(R.Fragment, null, children);
  return {createNativeStackNavigator: () => ({Navigator, Screen})};
});

jest.mock('@react-navigation/bottom-tabs', () => {
  const R = require('react');
  const Screen = ({name, options}: any) => {
    mockTabOptions.push({name, options});
    return null;
  };
  const Navigator = ({children, tabBar, screenOptions}: any) => {
    (global as any).__tabBar = tabBar;
    (global as any).__screenOptions = screenOptions;
    return R.createElement(R.Fragment, null, children);
  };
  return {
    createBottomTabNavigator: () => ({Navigator, Screen}),
    BottomTabBar: () => null,
  };
});

// the screens themselves are tested elsewhere
jest.mock('../src/components/SearchFab', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/About', () => ({Benefit: () => null, WhatAloca: () => null}));
jest.mock('../src/screens/Assistant', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/CreateTrip', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/EditProfile', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/ForgotPassword', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/GenerateTrips', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Home', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Landing', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Login', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Notifications', () => ({__esModule: true, default: () => null}));
jest.mock('../src/components/PreferencesSetupGate', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Preferences', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/NotificationPreferences', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/ReminderSettings', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/UserProfile', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/People', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Search', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/FollowList', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/UserPosts', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Profile', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/PublicTripDetail', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/SavedPosts', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Invitations', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/RecentDestinations', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/DestinationReviews', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/PublicTrips', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Recommend', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Ranking', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Register', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/TripDetail', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/TripMap', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/TripCopilot', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/TripDisruptions', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Disruption', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Accessibility', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/AccessibilityPreferences', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/AccessibilityPlace', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/AccessibilityResult', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/AccessibilityCompare', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Landmarks', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/LandmarkResult', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/LandmarkDetail', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/LandmarkSaved', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Culture', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/CultureGuide', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/CultureAsk', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/LanguageCoach', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/LanguageSession', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/LanguageProgress', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/FoodMenu', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/FoodAnalysis', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/FoodDish', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/FoodSaved', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/FoodPreferences', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/TripBudget', () => ({__esModule: true, default: () => null}));
jest.mock('../src/screens/Videos', () => ({__esModule: true, default: () => null}));

let mockKeyboard = false;
jest.mock('../src/hooks/useKeyboard', () => ({useKeyboardVisible: () => mockKeyboard}));

beforeEach(() => {
  mockNames.length = 0;
  mockTabOptions.length = 0;
  mockKeyboard = false;
});

describe('RootNavigator', () => {
  it('offers the sign-in screens to a signed-out visitor', () => {
    renderApp(<RootNavigator />, {auth: makeAuth({user: null})});
    expect(mockNames).toEqual(['Landing', 'Login', 'Register', 'ForgotPassword']);
  });

  it('offers the app to a signed-in user, with five tabs', () => {
    renderApp(<RootNavigator />);
    expect(mockNames).toEqual([
      'Tabs', 'CreateTrip', 'GenerateTrips', 'TripDetail', 'TripMap', 'TripCopilot', 'TripDisruptions', 'Disruption', 'FoodMenu', 'FoodAnalysis', 'FoodDish', 'FoodSaved', 'FoodPreferences', 'Accessibility', 'AccessibilityPreferences', 'AccessibilityPlace', 'AccessibilityResult', 'AccessibilityCompare', 'Landmarks', 'LandmarkResult', 'LandmarkDetail', 'LandmarkSaved', 'Culture', 'CultureGuide', 'CultureAsk', 'LanguageCoach', 'LanguageSession', 'LanguageProgress', 'TripBudget', 'Recommend', 'PublicTripDetail', 'SavedPosts', 'Invitations', 'RecentDestinations', 'DestinationReviews', 'Notifications', 'NotificationPreferences', 'ReminderSettings', 'EditProfile', 'Preferences', 'UserProfile', 'People', 'Search', 'FollowList', 'UserPosts', 'Videos', 'WhatAloca', 'Benefit',
    ]);
  });
});

describe('tabs', () => {
  const mountTabs = () => renderApp(<RootNavigator />);

  it('has Home, Assistant, Explore, Ranking and Profile (in that order) with a label and an icon each', () => {
    mountTabs();
    expect(mockTabOptions.map(t => t.name)).toEqual(['Home', 'Assistant', 'Explore', 'Ranking', 'Profile']);
    mockTabOptions.forEach(({options}) => {
      expect(typeof options.tabBarLabel).toBe('string');
      expect(options.tabBarIcon({focused: true, color: '#000', size: 20})).toBeTruthy();
      expect(options.tabBarIcon({focused: false, color: '#000', size: 20})).toBeTruthy();
    });
    expect((global as any).__tabBar({})).toBeTruthy();
    expect((global as any).__screenOptions.headerShown).toBe(false);
  });

  it('hides the tab bar while the keyboard is open', () => {
    mockKeyboard = true;
    mountTabs();
    expect((global as any).__tabBar({})).toBeNull();
  });
});
