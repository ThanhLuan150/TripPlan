import {Navigate, Route, Routes} from 'react-router-dom';
import {adminRoutes} from '@/app/routes';
import AdminLayout from './components/layout/AdminLayout';
import ActivityLogsPage from './pages/ActivityLogsPage';
import AiPage from './pages/AiPage';
import ChallengesPage from './pages/ChallengesPage';
import CulturalAdminPage from './pages/CulturalAdminPage';
import LandmarkAdminPage from './pages/LandmarkAdminPage';
import LanguageCoachAdminPage from './pages/LanguageCoachAdminPage';
import DashboardPage from './pages/DashboardPage';
import HomeContentPage from './pages/HomeContentPage';
import CommentModerationPage from './pages/CommentModerationPage';
import ModerationHistoryPage from './pages/ModerationHistoryPage';
import ModerationPage from './pages/ModerationPage';
import NotificationsPage from './pages/NotificationsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import ReportsPage from './pages/ReportsPage';
import ReviewsPage from './pages/ReviewsPage';
import TravelAssistantPage from './pages/TravelAssistantPage';
import DisruptionsPage from './pages/DisruptionsPage';
import FoodIntelligencePage from './pages/FoodIntelligencePage';
import AccessibilityAdminPage from './pages/AccessibilityAdminPage';
import RolesPage from './pages/RolesPage';
import SettingsPage from './pages/SettingsPage';
import TripsPage from './pages/TripsPage';
import UserDetailsPage from './pages/UserDetailsPage';
import UsersPage from './pages/UsersPage';
import VideosPage from './pages/VideosPage';

// Pages under /admin/* (paths relative to /admin, see adminRoutes in
// app/routes.ts). The app router loads this module on demand, behind the
// admin role guard, so the user app does not download it.
export default function AdminRoutes() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<Navigate to={adminRoutes.dashboard} replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="users/:id" element={<UserDetailsPage />} />
        <Route path="trips" element={<TripsPage />} />
        <Route path="reviews" element={<ReviewsPage />} />
        <Route path="challenges" element={<ChallengesPage />} />
        <Route path="ai" element={<AiPage />} />
        <Route path="travel-assistant" element={<TravelAssistantPage />} />
        <Route path="disruptions" element={<DisruptionsPage />} />
        <Route path="food-intelligence" element={<FoodIntelligencePage />} />
        <Route path="accessibility" element={<AccessibilityAdminPage />} />
        <Route path="landmarks" element={<LandmarkAdminPage />} />
        <Route path="cultural" element={<CulturalAdminPage />} />
        <Route path="language-coach" element={<LanguageCoachAdminPage />} />
        <Route path="home" element={<HomeContentPage />} />
        <Route path="videos" element={<VideosPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="activity-logs" element={<ActivityLogsPage />} />
        <Route path="moderation" element={<ModerationPage />} />
        <Route path="comment-moderation" element={<CommentModerationPage />} />
        <Route path="moderation-history" element={<ModerationHistoryPage />} />
        <Route path="roles" element={<RolesPage />} />
        <Route path="*" element={<Navigate to={adminRoutes.dashboard} replace />} />
      </Route>
    </Routes>
  );
}
