import {lazy, Suspense} from 'react';
import {BrowserRouter, Navigate, Route, Routes} from 'react-router-dom';
import {adminRoutes, routes} from './routes';
import RequireAuth from './RequireAuth';
import Spinner from '@/components/ui/Spinner';
import MainLayout from '@/components/layout/MainLayout';
import AssistantLayout from '@/components/layout/AssistantLayout';
import LandingPage from '@/features/auth/pages/LandingPage';
import LoginPage from '@/features/auth/pages/LoginPage';
import RegisterPage from '@/features/auth/pages/RegisterPage';
import ForgotPasswordPage from '@/features/auth/pages/ForgotPasswordPage';
import NewPasswordPage from '@/features/auth/pages/NewPasswordPage';
import HomePage from '@/features/home/pages/HomePage';
import TripListPage from '@/features/trips/pages/TripListPage';
import CreateTripPage from '@/features/trips/pages/CreateTripPage';
import GenerateTripsPage from '@/features/trips/pages/GenerateTripsPage';
import BudgetOverviewPage from '@/features/trips/pages/BudgetOverviewPage';
import TripDetailPage from '@/features/trips/pages/TripDetailPage';
import TripMapPage from '@/features/trips/pages/TripMapPage';
import CopilotPage from '@/features/travelAssistant/pages/CopilotPage';
import DisruptionPage from '@/features/disruption/pages/DisruptionPage';
import DisruptionsPage from '@/features/disruption/pages/DisruptionsPage';
import FoodPage from '@/features/food/pages/FoodPage';
import AnalysisPage from '@/features/food/pages/AnalysisPage';
import DishPage from '@/features/food/pages/DishPage';
import SavedDishesPage from '@/features/food/pages/SavedDishesPage';
import FoodPreferencesPage from '@/features/food/pages/FoodPreferencesPage';
import AccessibilityPage from '@/features/accessibility/pages/AccessibilityPage';
import AccessibilityPreferencesPage from '@/features/accessibility/pages/AccessibilityPreferencesPage';
import PlacePage from '@/features/accessibility/pages/PlacePage';
import AssessmentPage from '@/features/accessibility/pages/AssessmentPage';
import ComparePage from '@/features/accessibility/pages/ComparePage';
import LandmarksPage from '@/features/landmarks/pages/LandmarksPage';
import RecognitionPage from '@/features/landmarks/pages/RecognitionPage';
import LandmarkDetailPage from '@/features/landmarks/pages/LandmarkDetailPage';
import SavedLandmarksPage from '@/features/landmarks/pages/SavedLandmarksPage';
import SavedLandmarkPage from '@/features/landmarks/pages/SavedLandmarkPage';
import CulturalPage from '@/features/cultural/pages/CulturalPage';
import GuidePage from '@/features/cultural/pages/GuidePage';
import AskPage from '@/features/cultural/pages/AskPage';
import CoachPage from '@/features/language/pages/CoachPage';
import ProgressPage from '@/features/language/pages/ProgressPage';
import SessionPage from '@/features/language/pages/SessionPage';
import ExplorePage from '@/features/trips/pages/ExplorePage';
import InvitationsPage from '@/features/trips/pages/InvitationsPage';
import SavedPostsPage from '@/features/trips/pages/SavedPostsPage';
import RecentDestinationsPage from '@/features/destinations/pages/RecentDestinationsPage';
import RecommendPage from '@/features/destinations/pages/RecommendPage';
import DestinationPage from '@/features/destinations/pages/DestinationPage';
import PublicTripPage from '@/features/trips/pages/PublicTripPage';
import SharedTripPage from '@/features/trips/pages/SharedTripPage';
import RankingPage from '@/features/ranking/pages/RankingPage';
import ProfilePage from '@/features/profile/pages/ProfilePage';
import EditProfilePage from '@/features/profile/pages/EditProfilePage';
import UserProfilePage from '@/features/community/pages/UserProfilePage';
import FollowListPage from '@/features/community/pages/FollowListPage';
import UserPostsPage from '@/features/community/pages/UserPostsPage';
import SearchPage from '@/features/search/pages/SearchPage';
import PeopleSearchPage from '@/features/community/pages/PeopleSearchPage';
import PreferencesPage from '@/features/profile/pages/PreferencesPage';
import NotificationPreferencesPage from '@/features/profile/pages/NotificationPreferencesPage';
import ReminderSettingsPage from '@/features/profile/pages/ReminderSettingsPage';
import NotificationsPage from '@/features/profile/pages/NotificationsPage';
import VideosPage from '@/features/videos/pages/VideosPage';
import WhatAlocaPage from '@/features/about/pages/WhatAlocaPage';
import BenefitPage from '@/features/about/pages/BenefitPage';

// Admin panel: its own chunk, downloaded only when an admin opens /admin.
const AdminRoutes = lazy(() => import('@/features/admin/AdminRoutes'));

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* public */}
        <Route path={routes.LandingPage} element={<LandingPage />} />
        <Route path={routes.Login} element={<LoginPage />} />
        <Route path={routes.Registration} element={<RegisterPage />} />
        <Route path={routes.ForgotPassword} element={<ForgotPasswordPage />} />
        <Route path={routes.NewPassword} element={<NewPasswordPage />} />

        {/* public, read only view of a shared trip */}
        <Route path="/shared/:token" element={<SharedTripPage />} />
        <Route path="/trip/:id" element={<PublicTripPage />} />
        <Route path="/destination/:name" element={<DestinationPage />} />

        {/* signed in (any role) */}
        <Route element={<RequireAuth />}>
          <Route element={<MainLayout />}>
            <Route path={routes.Home} element={<HomePage />} />
            <Route path={routes.FoodScreen} element={<FoodPage />} />
            <Route path="/food/analyses/:analysisId" element={<AnalysisPage />} />
            <Route path="/food/dishes/:dishId" element={<DishPage />} />
            <Route path={routes.FoodSaved} element={<SavedDishesPage />} />
            <Route path={routes.FoodPreferences} element={<FoodPreferencesPage />} />
            <Route path={routes.AccessibilityScreen} element={<AccessibilityPage />} />
            <Route path={routes.AccessibilityPreferences} element={<AccessibilityPreferencesPage />} />
            <Route path="/accessibility/places/:placeId" element={<PlacePage />} />
            <Route path="/accessibility/assessments/:assessmentId" element={<AssessmentPage />} />
            <Route path={routes.AccessibilityCompare} element={<ComparePage />} />
            <Route path={routes.LandmarkScreen} element={<LandmarksPage />} />
            <Route path={routes.LandmarkSaved} element={<SavedLandmarksPage />} />
            <Route path="/landmarks/saved/:savedId" element={<SavedLandmarkPage />} />
            <Route path="/landmarks/:recognitionId" element={<RecognitionPage />} />
            <Route path="/landmarks/:recognitionId/:candidateId" element={<LandmarkDetailPage />} />
            <Route path={routes.CulturalScreen} element={<CulturalPage />} />
            <Route path="/culture/guides/:guideId" element={<GuidePage />} />
            <Route path={routes.CulturalAsk} element={<AskPage />} />
            <Route path={routes.LanguageCoach} element={<CoachPage />} />
            <Route path="/language-coach/sessions/:sessionId" element={<SessionPage />} />
            <Route path={routes.LanguageCoachProgress} element={<ProgressPage />} />
            <Route path={routes.Assistant} element={<AssistantLayout />}>
              <Route index element={<Navigate to="chat" replace />} />
              {/* the chat is rendered by AssistantLayout so it stays mounted */}
              <Route path="chat" element={null} />
              <Route path="trips" element={<TripListPage />} />
              <Route path="recommend" element={<RecommendPage />} />
              <Route path="trips/new" element={<CreateTripPage />} />
              <Route path="trips/generate" element={<GenerateTripsPage />} />
              <Route path="trips/:idTrip" element={<TripDetailPage />} />
              <Route path="trips/:idTrip/map" element={<TripMapPage />} />
              <Route path="trips/:idTrip/budget" element={<BudgetOverviewPage />} />
              <Route path="trips/:idTrip/copilot" element={<CopilotPage />} />
              <Route path="trips/:idTrip/disruptions" element={<DisruptionsPage />} />
              <Route path="trips/:idTrip/disruptions/:disruptionId" element={<DisruptionPage />} />
            </Route>
            {/* public plans of everyone: a main tab (the old address still works) */}
            <Route path={routes.Explore} element={<ExplorePage />} />
            <Route path="/assistant/explore" element={<Navigate to={routes.Explore} replace />} />
            <Route path={routes.SavedPosts} element={<SavedPostsPage />} />
            <Route path={routes.TripInvitations} element={<InvitationsPage />} />
            <Route path={routes.RecentDestinations} element={<RecentDestinationsPage />} />
            <Route path={routes.Ranking} element={<RankingPage />} />
            <Route path={routes.Profile} element={<ProfilePage />} />
            <Route path={routes.Search} element={<SearchPage />} />
            <Route path={routes.People} element={<PeopleSearchPage />} />
            <Route path="/user/:id" element={<UserProfilePage />} />
            <Route path="/user/:id/posts" element={<UserPostsPage />} />
            <Route path="/user/:id/followers" element={<FollowListPage kind="followers" />} />
            <Route path="/user/:id/following" element={<FollowListPage kind="following" />} />
          </Route>
          <Route path={routes.Editprofile} element={<EditProfilePage />} />
          <Route path={routes.Preferences} element={<PreferencesPage />} />
          <Route path={routes.Notification} element={<NotificationsPage />} />
          <Route path={routes.NotificationPreferences} element={<NotificationPreferencesPage />} />
          <Route path={routes.ReminderSettings} element={<ReminderSettingsPage />} />
          <Route path={routes.VideoTravel} element={<VideosPage />} />
          <Route path={routes.WhatAloca} element={<WhatAlocaPage />} />
          <Route path={routes.Benefit} element={<BenefitPage />} />
        </Route>

        {/* admin panel (role "admin"; other users are sent home) */}
        <Route element={<RequireAuth roles={['admin']} />}>
          <Route
            path={`${adminRoutes.root}/*`}
            element={
              <Suspense
                fallback={
                  <div className="grid min-h-dvh place-items-center">
                    <Spinner size={32} />
                  </div>
                }>
                <AdminRoutes />
              </Suspense>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to={routes.LandingPage} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
