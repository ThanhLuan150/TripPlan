import React from 'react';
import {useTranslation} from 'react-i18next';
import {StyleSheet} from 'react-native';
import {
  BottomTabBar,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import AntDesign from 'react-native-vector-icons/AntDesign';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {GenerateParams} from '../api';
import {useKeyboardVisible} from '../hooks/useKeyboard';
import {colors} from '../lib/theme';
import {useAuth} from '../store/session';
import {Benefit, WhatAloca} from '../screens/About';
import Assistant from '../screens/Assistant';
import CreateTrip from '../screens/CreateTrip';
import EditProfile from '../screens/EditProfile';
import ForgotPassword from '../screens/ForgotPassword';
import GenerateTrips from '../screens/GenerateTrips';
import Home from '../screens/Home';
import Landing from '../screens/Landing';
import Login from '../screens/Login';
import Notifications from '../screens/Notifications';
import NotificationPreferences from '../screens/NotificationPreferences';
import ReminderSettings from '../screens/ReminderSettings';
import Preferences from '../screens/Preferences';
import PreferencesSetupGate from '../components/PreferencesSetupGate';
import UserProfile from '../screens/UserProfile';
import People from '../screens/People';
import Search from '../screens/Search';
import SearchFab from '../components/SearchFab';
import FollowList from '../screens/FollowList';
import UserPosts from '../screens/UserPosts';
import Profile from '../screens/Profile';
import Ranking from '../screens/Ranking';
import Register from '../screens/Register';
import TripBudget from '../screens/TripBudget';
import TripCopilot from '../screens/TripCopilot';
import Disruption from '../screens/Disruption';
import Accessibility from '../screens/Accessibility';
import AccessibilityPreferences from '../screens/AccessibilityPreferences';
import AccessibilityPlace from '../screens/AccessibilityPlace';
import AccessibilityResult from '../screens/AccessibilityResult';
import AccessibilityCompare from '../screens/AccessibilityCompare';
import Landmarks from '../screens/Landmarks';
import LandmarkResult from '../screens/LandmarkResult';
import LandmarkDetail from '../screens/LandmarkDetail';
import LandmarkSaved from '../screens/LandmarkSaved';
import Culture from '../screens/Culture';
import CultureGuide from '../screens/CultureGuide';
import CultureAsk from '../screens/CultureAsk';
import LanguageCoach from '../screens/LanguageCoach';
import LanguageSession from '../screens/LanguageSession';
import LanguageProgress from '../screens/LanguageProgress';
import FoodAnalysis from '../screens/FoodAnalysis';
import FoodDish from '../screens/FoodDish';
import FoodMenu from '../screens/FoodMenu';
import FoodPreferences from '../screens/FoodPreferences';
import FoodSaved from '../screens/FoodSaved';
import TripDisruptions from '../screens/TripDisruptions';
import TripDetail from '../screens/TripDetail';
import TripMap from '../screens/TripMap';
import PublicTrips from '../screens/PublicTrips';
import PublicTripDetail from '../screens/PublicTripDetail';
import Invitations from '../screens/Invitations';
import SavedPosts from '../screens/SavedPosts';
import RecentDestinations from '../screens/RecentDestinations';
import DestinationReviews from '../screens/DestinationReviews';
import Recommend from '../screens/Recommend';
import Videos from '../screens/Videos';

export type RootStackParams = {
  Landing: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  Tabs: undefined;
  CreateTrip:
    | {location?: string; days?: number; people?: number; note?: string}
    | undefined;
  GenerateTrips: {params: GenerateParams};
  TripDetail: {id: string; dayId?: string};
  TripMap: {id: string};
  // AI-008: the Live Travel Copilot of a trip (optionally about one day of it, or on a saved conversation)
  TripCopilot: {id: string; dayId?: string; conversationId?: string};
  // AI-009: report a disruption of a trip / one report with its analysis and recovery options
  TripDisruptions: {id: string};
  Disruption: {tripId: string; id: string};
  // AI-010: menu photo analysis, its dishes, the collection and the food preferences
  FoodMenu: {tripId?: string} | undefined;
  FoodAnalysis: {id: string};
  FoodDish: {id: string};
  FoodSaved: undefined;
  FoodPreferences: undefined;
  // AI-011: the accessibility assistant
  Accessibility: {name?: string; province?: string} | undefined;
  AccessibilityPreferences: undefined;
  AccessibilityPlace: {id: string};
  AccessibilityResult: {id: string};
  AccessibilityCompare: {ids: string[]};
  // AI-013: the language coach
  LanguageCoach: {scenarioId?: string; targetLanguage?: string; level?: 'beginner' | 'intermediate' | 'advanced'} | undefined;
  LanguageSession: {id: string};
  LanguageProgress: undefined;
  // AI-014: landmark recognition, its candidates, one landmark and the collection
  Landmarks: {tripId?: string} | undefined;
  LandmarkResult: {id: string};
  LandmarkDetail: {id: string; candidateId: string};
  LandmarkSaved: undefined;
  // AI-012: the cultural guide
  Culture: {tripId?: string; destination?: string} | undefined;
  CultureGuide: {id: string};
  CultureAsk: {tripId?: string; destination?: string; countryCode?: string} | undefined;
  TripBudget: {id: string};
  Recommend: undefined;
  PublicTripDetail: {id: string};
  SavedPosts: undefined;
  Invitations: undefined;
  RecentDestinations: undefined;
  DestinationReviews: {destination: string};
  Notifications: undefined;
  NotificationPreferences: undefined;
  ReminderSettings: undefined;
  EditProfile: undefined;
  Preferences: {setup?: boolean} | undefined;
  UserProfile: {id: string};
  People: undefined;
  Search: {q?: string} | undefined;
  FollowList: {id: string; kind: 'followers' | 'following'};
  UserPosts: {id: string};
  Videos: undefined;
  WhatAloca: undefined;
  Benefit: undefined;
};

const Stack = createNativeStackNavigator<RootStackParams>();
const Tab = createBottomTabNavigator();

// Bottom tabs of the original app: light-teal bar, the active tab turns teal with white icon / text.
const tabs = [
  {
    name: 'Home',
    label: 'nav.home',
    component: Home,
    icon: (focused: boolean) => (focused ? 'home' : 'home-outline'),
  },
  {
    name: 'Assistant',
    label: 'nav.assistant',
    component: Assistant,
    icon: (focused: boolean) => (focused ? 'aliwangwang' : 'aliwangwang-o1'),
    ant: true,
  },
  {
    name: 'Explore',
    label: 'nav.explore',
    component: PublicTrips,
    icon: (focused: boolean) => (focused ? 'compass' : 'compass-outline'),
  },
  {
    name: 'Ranking',
    label: 'nav.ranking',
    component: Ranking,
    icon: (focused: boolean) => (focused ? 'podium' : 'podium-outline'),
  },
  {
    name: 'Profile',
    label: 'nav.account',
    component: Profile,
    icon: (focused: boolean) => (focused ? 'person' : 'person-outline'),
  },
];

function Tabs() {
  const {t} = useTranslation();
  // The bar floats (position: absolute) and would ride above the keyboard, so it is not rendered while the keyboard is open.
  const keyboard = useKeyboardVisible();
  return (
    <>
      <PreferencesSetupGate />
      <Tab.Navigator
        // not drawn at all while the keyboard is open
        tabBar={props =>
          keyboard ? null : (
            <>
              <SearchFab current={props.state?.routes?.[props.state.index]?.name} />
              <BottomTabBar {...props} />
            </>
          )
        }
        screenOptions={{
          headerShown: false,
          tabBarInactiveTintColor: '#000',
          tabBarActiveTintColor: '#fff',
          tabBarActiveBackgroundColor: colors.primary,
          tabBarStyle: styles.tabBar,
          tabBarItemStyle: styles.tabItem,
          tabBarHideOnKeyboard: false,
        }}>
        {tabs.map(tab => (
          <Tab.Screen
            key={tab.name}
            name={tab.name}
            component={tab.component}
            options={{
              tabBarLabel: t(tab.label),
              tabBarIcon: ({focused, color, size}) =>
                tab.ant ? (
                  <AntDesign
                    name={tab.icon(focused)}
                    size={size}
                    color={color}
                  />
                ) : (
                  <Ionicons
                    name={tab.icon(focused)}
                    size={size}
                    color={color}
                  />
                ),
            }}
          />
        ))}
      </Tab.Navigator>
    </>
  );
}

export default function RootNavigator() {
  const {user} = useAuth();
  return (
    <Stack.Navigator screenOptions={{headerShown: false}}>
      {user ? (
        <>
          <Stack.Screen name="Tabs" component={Tabs} />
          <Stack.Screen name="CreateTrip" component={CreateTrip} />
          <Stack.Screen name="GenerateTrips" component={GenerateTrips} />
          <Stack.Screen name="TripDetail" component={TripDetail} />
          <Stack.Screen name="TripMap" component={TripMap} />
          <Stack.Screen name="TripCopilot" component={TripCopilot} />
          <Stack.Screen name="TripDisruptions" component={TripDisruptions} />
          <Stack.Screen name="Disruption" component={Disruption} />
          <Stack.Screen name="FoodMenu" component={FoodMenu} />
          <Stack.Screen name="FoodAnalysis" component={FoodAnalysis} />
          <Stack.Screen name="FoodDish" component={FoodDish} />
          <Stack.Screen name="FoodSaved" component={FoodSaved} />
          <Stack.Screen name="FoodPreferences" component={FoodPreferences} />
          <Stack.Screen name="Accessibility" component={Accessibility} />
          <Stack.Screen name="AccessibilityPreferences" component={AccessibilityPreferences} />
          <Stack.Screen name="AccessibilityPlace" component={AccessibilityPlace} />
          <Stack.Screen name="AccessibilityResult" component={AccessibilityResult} />
          <Stack.Screen name="AccessibilityCompare" component={AccessibilityCompare} />
          <Stack.Screen name="Landmarks" component={Landmarks} />
          <Stack.Screen name="LandmarkResult" component={LandmarkResult} />
          <Stack.Screen name="LandmarkDetail" component={LandmarkDetail} />
          <Stack.Screen name="LandmarkSaved" component={LandmarkSaved} />
          <Stack.Screen name="Culture" component={Culture} />
          <Stack.Screen name="CultureGuide" component={CultureGuide} />
          <Stack.Screen name="CultureAsk" component={CultureAsk} />
          <Stack.Screen name="LanguageCoach" component={LanguageCoach} />
          <Stack.Screen name="LanguageSession" component={LanguageSession} />
          <Stack.Screen name="LanguageProgress" component={LanguageProgress} />
          <Stack.Screen name="TripBudget" component={TripBudget} />
          <Stack.Screen name="Recommend" component={Recommend} />
          <Stack.Screen name="PublicTripDetail" component={PublicTripDetail} />
          <Stack.Screen name="SavedPosts" component={SavedPosts} />
          <Stack.Screen name="Invitations" component={Invitations} />
          <Stack.Screen
            name="RecentDestinations"
            component={RecentDestinations}
          />
          <Stack.Screen
            name="DestinationReviews"
            component={DestinationReviews}
          />
          <Stack.Screen name="Notifications" component={Notifications} />
          <Stack.Screen
            name="NotificationPreferences"
            component={NotificationPreferences}
          />
          <Stack.Screen name="ReminderSettings" component={ReminderSettings} />
          <Stack.Screen name="EditProfile" component={EditProfile} />
          <Stack.Screen name="Preferences" component={Preferences} />
          <Stack.Screen name="UserProfile" component={UserProfile} />
          <Stack.Screen name="People" component={People} />
          <Stack.Screen name="Search" component={Search} />
          <Stack.Screen name="FollowList" component={FollowList} />
          <Stack.Screen name="UserPosts" component={UserPosts} />
          <Stack.Screen name="Videos" component={Videos} />
          <Stack.Screen name="WhatAloca" component={WhatAloca} />
          <Stack.Screen name="Benefit" component={Benefit} />
        </>
      ) : (
        <>
          <Stack.Screen name="Landing" component={Landing} />
          <Stack.Screen name="Login" component={Login} />
          <Stack.Screen name="Register" component={Register} />
          <Stack.Screen name="ForgotPassword" component={ForgotPassword} />
        </>
      )}
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  // floating light-teal bar with rounded corners; the active tab is a teal rounded block
  tabBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 12,
    height: 64,
    borderRadius: 22,
    backgroundColor: colors.tabBar,
    borderTopWidth: 0,
    paddingHorizontal: 6,
    elevation: 10,
    shadowColor: '#0F172A',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: {width: 0, height: 4},
  },
  tabItem: {borderRadius: 18, marginVertical: 7, paddingVertical: 2},
});
