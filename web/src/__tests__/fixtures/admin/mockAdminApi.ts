import {vi} from 'vitest';
import * as admin from '@/features/admin/api';
import * as users from '@/features/admin/users/api';
import {
  analyticsFor,
  mockActivityLogs,
  mockAiOverview,
  mockAlerts,
  mockAnnouncements,
  mockChallenges,
  mockDashboard,
  mockReportedComments,
  mockModeration,
  mockModerationHistory,
  mockReviews,
  mockReports,
  mockRoles,
  mockSettingsData,
  mockShowcase,
  mockTrips,
  mockUsers,
  mockVideos,
} from './data';

// The admin API modules are automocked for every test (setup.ts). This gives
// each call the fixture the page expects; a test overrides what it needs.
export const mockAdminApi = () => {
  const m = vi.mocked(admin);
  m.fetchDashboard.mockResolvedValue(mockDashboard);
  m.fetchAlerts.mockResolvedValue(mockAlerts);
  m.fetchTrips.mockResolvedValue(mockTrips);
  m.fetchInvitationStats.mockResolvedValue({total: 6, byStatus: {pending: 1, accepted: 3, declined: 1, revoked: 0, expired: 1}, acceptRate: 75});
  m.fetchSplitStats.mockResolvedValue({groupExpenses: 7, settlements: 4, voidedSettlements: 1, settledAmount: 500000});
  m.fetchChallenges.mockResolvedValue(mockChallenges);
  m.fetchAi.mockResolvedValue(mockAiOverview);
  m.fetchAnalytics.mockImplementation(async range => analyticsFor(range));
  m.fetchReport.mockImplementation(async period => mockReports[period]);
  m.fetchLogs.mockResolvedValue(mockActivityLogs);
  m.fetchModeration.mockResolvedValue(mockModeration);
  m.fetchReportedComments.mockResolvedValue(mockReportedComments);
  m.fetchModerationHistory.mockResolvedValue(mockModerationHistory);
  m.fetchModerationHistoryItem.mockImplementation(async id => ({
    ...mockModerationHistory.find(item => item.id === id)!,
    activity: [],
  }));
  m.fetchReviews.mockResolvedValue(mockReviews);
  m.fetchVideos.mockResolvedValue(mockVideos);
  m.fetchAnnouncements.mockResolvedValue(mockAnnouncements);
  m.fetchSettings.mockResolvedValue(mockSettingsData);
  m.fetchShowcase.mockResolvedValue(mockShowcase);
  m.fetchRoles.mockResolvedValue(mockRoles);
  vi.mocked(users).fetchUsers.mockResolvedValue(mockUsers);
};
