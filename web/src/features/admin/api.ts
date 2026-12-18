import {api} from '@/lib/apiClient';
import type {PdfTable} from './exports';
import type {
  AdminActivityLog,
  AdminAiOverview,
  AdminAlert,
  AdminAnnouncement,
  AdminAnnouncementInput,
  AdminChallenge,
  AdminAnalytics,
  AdminDashboard,
  AdminModerationHistoryDetail,
  AdminModerationHistoryItem,
  AdminModerationItem,
  AdminReportedComment,
  CommentModerationFilter,
  AdminReport,
  AdminReview,
  AdminRolePermissions,
  AdminRoles,
  AdminSettings,
  ModerationHistoryFilters,
  Permission,
  AdminShowcase,
  AdminShowcaseInput,
  AdminTrip,
  AdminVideo,
  AdminVideoInput,
  AnalyticsRange,
  ReportPeriod,
} from './types';

// Admin API of the backend (routes/adminRoutes.js, role "admin"). The users
// have their own module: users/api.ts.

const get = async <T>(url: string, params?: Record<string, string>) => (await api.get<T>(url, {params})).data;

export const fetchDashboard = () => get<AdminDashboard>('/admin/dashboard');
export const fetchAlerts = () => get<AdminAlert[]>('/admin/alerts');
export const fetchTrips = () => get<AdminTrip[]>('/admin/trips');
export const fetchChallenges = () => get<AdminChallenge[]>('/admin/challenges');
export const fetchAi = () => get<AdminAiOverview>('/admin/ai');
// analytics of a date range (empty ends are not sent: the server answers the last 30 days)
export const fetchAnalytics = ({from, to, granularity}: AnalyticsRange) =>
  get<AdminAnalytics>('/admin/analytics', {...(from && {from}), ...(to && {to}), ...(granularity && {granularity})});
export const fetchReport = (period: ReportPeriod) => get<AdminReport>('/admin/reports', {period});
export const fetchLogs = () => get<AdminActivityLog[]>('/admin/logs');
export const fetchModeration = () => get<AdminModerationItem[]>('/admin/moderation');
// reports an admin already decided; empty filters are not sent. The days are the admin's own days (local time),
// sent as exact instants so a decision at 03:00 on the 1st is found by "from the 1st" in any time zone.
export const fetchModerationHistory = ({status, from, to}: ModerationHistoryFilters) =>
  get<AdminModerationHistoryItem[]>('/admin/moderation/history', {
    ...(status && {status}),
    ...(from && {from: new Date(`${from}T00:00:00`).toISOString()}),
    ...(to && {to: new Date(`${to}T23:59:59.999`).toISOString()}),
  });
export const fetchModerationHistoryItem = (id: string) =>
  get<AdminModerationHistoryDetail>(`/admin/moderation/history/${id}`);
export const fetchReviews = () => get<AdminReview[]>('/admin/reviews');
export const fetchVideos = () => get<AdminVideo[]>('/admin/videos');
export const fetchAnnouncements = () => get<AdminAnnouncement[]>('/admin/announcements');
export const fetchShowcase = () => get<AdminShowcase[]>('/admin/showcase');
export const fetchSettings = () => get<AdminSettings>('/admin/settings');
export const fetchRoles = () => get<AdminRoles>('/admin/roles');
// PUT: the role "user" only; without `confirm` a change that takes rights from members answers 409 (see PermissionImpact)
export const putRolePermissions = async (role: string, permissions: Permission[], confirm = false) =>
  (
    await api.put<AdminRolePermissions>(`/admin/roles/${role}/permissions`, {
      permissions,
      confirm,
    })
  ).data;

// weather cache (TRIP-005): forget every stored forecast, so the next view asks the provider again
export const clearWeatherCache = async () => (await api.delete<{removed: number}>('/admin/weather/cache')).data;
// exchange-rate cache (TRIP-006): forget the stored rates, so the next conversion asks the provider again (expenses keep their own rate)
export const clearCurrencyCache = async () => (await api.delete<{removed: number}>('/admin/currency/cache')).data;
export const deleteTrip = async (id: string) => (await api.delete(`/admin/trips/${id}`)).data;
// takes a community post down: the trip goes back to private (kept for its owner)
export const unpublishTrip = async (id: string) => (await api.post(`/admin/trips/${id}/unpublish`)).data;
// PDF of a table of the panel (users, activity log, report), laid out by the backend (Vietnamese font)
export const exportPdf = async (table: PdfTable) =>
  (await api.post<Blob>('/admin/export/pdf', table, {responseType: 'blob'})).data;

// turns the share link of a trip off (the old link stops working)
export const revokeShare = async (id: string) => (await api.delete(`/admin/trips/${id}/share`)).data;
export const deleteReview = async (id: string) => (await api.delete(`/admin/reviews/${id}`)).data;

export type ChallengeUpdate = Partial<Pick<AdminChallenge, 'nameLocation' | 'challengeSummary' | 'points'>>;

export const patchChallenge = async (id: string, update: ChallengeUpdate) =>
  (await api.patch<AdminChallenge>(`/admin/challenges/${id}`, update)).data;
export const deleteChallenge = async (id: string) => (await api.delete(`/admin/challenges/${id}`)).data;

// a rejected report of a post also takes the post down (answer: postRemoved)
export const decideModeration = async (id: string, status: 'approved' | 'rejected') =>
  (await api.patch<AdminModerationItem>(`/admin/moderation/${id}`, {status})).data;

// Comment moderation (COMMUNITY-009): the reported comments, and hiding / restoring one (note: why, optional)
export const fetchReportedComments = async (filter: CommentModerationFilter) =>
  (await api.get<{items: AdminReportedComment[]}>('/admin/comments/reported', {params: {filter}})).data.items;
export const hideComment = async (id: string, note?: string) =>
  (await api.post(`/admin/comments/${id}/hide`, note ? {note} : {})).data;
export const restoreComment = async (id: string, note?: string) =>
  (await api.post(`/admin/comments/${id}/restore`, note ? {note} : {})).data;

export const postVideo = async (video: AdminVideoInput) => (await api.post<AdminVideo>('/admin/videos', video)).data;
export const patchVideo = async (id: string, video: AdminVideoInput) =>
  (await api.patch<AdminVideo>(`/admin/videos/${id}`, video)).data;
export const deleteVideo = async (id: string) => (await api.delete(`/admin/videos/${id}`)).data;

export const postShowcase = async (item: AdminShowcaseInput) =>
  (await api.post<AdminShowcase>('/admin/showcase', item)).data;
export const patchShowcase = async (id: string, item: AdminShowcaseInput) =>
  (await api.patch<AdminShowcase>(`/admin/showcase/${id}`, item)).data;
export const deleteShowcase = async (id: string) => (await api.delete(`/admin/showcase/${id}`)).data;

export const postAnnouncement = async (item: AdminAnnouncementInput) =>
  (await api.post<AdminAnnouncement>('/admin/announcements', item)).data;
export const patchAnnouncement = async (id: string, item: AdminAnnouncementInput) =>
  (await api.patch<AdminAnnouncement>(`/admin/announcements/${id}`, item)).data;
export const deleteAnnouncement = async (id: string) => (await api.delete(`/admin/announcements/${id}`)).data;

export const putSettings = async (settings: Partial<AdminSettings>) =>
  (await api.put<AdminSettings>('/admin/settings', settings)).data;

// TRIP-001: who shares a trip, and what changed in it (admin sees every trip)
export const fetchTripMembers = (id: string) => get<import('../trips/types').TripMembers>(`/admin/trips/${id}/members`);
export const fetchTripHistory = (id: string) =>
  get<import('../trips/types').TripHistoryPage>(`/admin/trips/${id}/history`);
export interface InvitationStats {
  total: number;
  byStatus: Record<'pending' | 'accepted' | 'declined' | 'revoked' | 'expired', number>;
  acceptRate: number | null;
}
export const fetchInvitationStats = () => get<InvitationStats>('/admin/invitations/stats');
export const fetchTripInvitations = (id: string) =>
  get<{items: import('../trips/types').TripInvitation[]}>(`/admin/trips/${id}/invitations`);
export const revokeTripInvitation = async (id: string, invitationId: string) =>
  (await api.delete(`/admin/trips/${id}/invitations/${invitationId}`)).data;
// TRIP-003 admin: the group money of a trip, to look into a dispute
export const fetchTripSplit = (id: string) => get<import('../trips/types').AdminSplitOverview>(`/admin/trips/${id}/split`);
export interface SplitStats {
  groupExpenses: number;
  settlements: number;
  voidedSettlements: number;
  settledAmount: number;
}
export const fetchSplitStats = () => get<SplitStats>('/admin/split/stats');
export const removeGroupExpense = async (id: string, expenseId: string) =>
  (await api.delete(`/admin/trips/${id}/split/expenses/${expenseId}`)).data;
export const voidTripSettlement = async (id: string, settlementId: string) =>
  (await api.post(`/admin/trips/${id}/split/settlements/${settlementId}/void`)).data;
export const removeTripMember = async (id: string, userId: string) =>
  (await api.delete(`/admin/trips/${id}/members/${userId}`)).data;
