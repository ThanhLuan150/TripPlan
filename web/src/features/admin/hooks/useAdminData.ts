import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import * as api from '../api';
import type {
  AnalyticsRange,
  AdminAnnouncementInput,
  CommentModerationFilter,
  ModerationHistoryFilters,
  Permission,
  AdminSettings,
  AdminShowcaseInput,
  AdminVideoInput,
  ReportPeriod,
} from '../types';

// Data of the admin pages, from the admin API (api.ts). Every query lives
// under ['admin', ...] so a change refetches what it affects.

export {useAdminUsers} from '../users/hooks';

export const useAdminDashboard = () => useQuery({queryKey: ['admin', 'dashboard'], queryFn: api.fetchDashboard});
export const useAdminAlerts = () =>
  useQuery({
    queryKey: ['admin', 'alerts'],
    queryFn: api.fetchAlerts,
    refetchInterval: 60_000,
  });
export const useAdminTrips = () => useQuery({queryKey: ['admin', 'trips'], queryFn: api.fetchTrips});
export const useAdminChallenges = () => useQuery({queryKey: ['admin', 'challenges'], queryFn: api.fetchChallenges});
export const useAdminAi = () => useQuery({queryKey: ['admin', 'ai'], queryFn: api.fetchAi});
export const useAdminReports = (period: ReportPeriod) =>
  useQuery({
    queryKey: ['admin', 'reports', period],
    queryFn: () => api.fetchReport(period),
  });
export const useAdminAnalytics = (range: AnalyticsRange) =>
  useQuery({
    queryKey: ['admin', 'analytics', range.from, range.to, range.granularity ?? ''],
    queryFn: () => api.fetchAnalytics(range),
  });
export const useAdminActivityLogs = () => useQuery({queryKey: ['admin', 'logs'], queryFn: api.fetchLogs});
export const useAdminModeration = () => useQuery({queryKey: ['admin', 'moderation'], queryFn: api.fetchModeration});
export const useAdminModerationHistory = (filters: ModerationHistoryFilters) =>
  useQuery({
    queryKey: ['admin', 'moderation', 'history', filters],
    queryFn: () => api.fetchModerationHistory(filters),
  });
export const useAdminModerationHistoryItem = (id: string) =>
  useQuery({
    queryKey: ['admin', 'moderation', 'history', 'item', id],
    queryFn: () => api.fetchModerationHistoryItem(id),
  });
export const useAdminReviews = () => useQuery({queryKey: ['admin', 'reviews'], queryFn: api.fetchReviews});
export const useAdminVideos = () => useQuery({queryKey: ['admin', 'videos'], queryFn: api.fetchVideos});
export const useAdminAnnouncements = () =>
  useQuery({
    queryKey: ['admin', 'announcements'],
    queryFn: api.fetchAnnouncements,
  });
export const useAdminShowcase = () => useQuery({queryKey: ['admin', 'showcase'], queryFn: api.fetchShowcase});
export const useAdminSettings = () => useQuery({queryKey: ['admin', 'settings'], queryFn: api.fetchSettings});
export const useAdminRoles = () => useQuery({queryKey: ['admin', 'roles'], queryFn: api.fetchRoles});

export const useSaveRolePermissions = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({role, permissions, confirm}: {role: string; permissions: Permission[]; confirm: boolean}) =>
      api.putRolePermissions(role, permissions, confirm),
    onSuccess: () => Promise.all(['roles', 'logs'].map(key => client.invalidateQueries({queryKey: ['admin', key]}))),
  });
};

// A change: refetch the lists it touches and the dashboard / alerts / log it feeds.
const useChange = <V, R>(fn: (variables: V) => Promise<R>, keys: string[]) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all(
        [...keys, 'dashboard', 'alerts', 'logs'].map(key => client.invalidateQueries({queryKey: ['admin', key]})),
      ),
  });
};

export const useClearWeatherCache = () => useChange(() => api.clearWeatherCache(), ['ai']);

export const useClearCurrencyCache = () => useChange(() => api.clearCurrencyCache(), ['ai']);

export const useDeleteTrip = () => useChange((id: string) => api.deleteTrip(id), ['trips', 'users']);

export const useUnpublishTrip = () => useChange((id: string) => api.unpublishTrip(id), ['trips', 'users']);
export const useRevokeShare = () => useChange((id: string) => api.revokeShare(id), ['trips']);
export const useDeleteReview = () => useChange((id: string) => api.deleteReview(id), ['reviews', 'users']);

export const useUpdateChallenge = () =>
  useChange(
    ({id, update}: {id: string; update: api.ChallengeUpdate}) => api.patchChallenge(id, update),
    ['challenges'],
  );
export const useDeleteChallenge = () => useChange((id: string) => api.deleteChallenge(id), ['challenges']);

export const useDecideModeration = () =>
  useChange(
    ({id, status}: {id: string; status: 'approved' | 'rejected'}) => api.decideModeration(id, status),
    ['moderation', 'trips'],
  );

export const useReportedComments = (filter: CommentModerationFilter) =>
  useQuery({queryKey: ['admin', 'commentModeration', filter], queryFn: () => api.fetchReportedComments(filter)});
export const useModerateComment = () =>
  useChange(
    ({id, hide, note}: {id: string; hide: boolean; note?: string}) =>
      hide ? api.hideComment(id, note) : api.restoreComment(id, note),
    ['commentModeration', 'moderation'],
  );

export const useSaveVideo = () =>
  useChange(
    ({id, video}: {id?: string; video: AdminVideoInput}) => (id ? api.patchVideo(id, video) : api.postVideo(video)),
    ['videos'],
  );
export const useDeleteVideo = () => useChange((id: string) => api.deleteVideo(id), ['videos']);

export const useSaveShowcase = () =>
  useChange(
    ({id, item}: {id?: string; item: AdminShowcaseInput}) =>
      id ? api.patchShowcase(id, item) : api.postShowcase(item),
    ['showcase'],
  );
export const useDeleteShowcase = () => useChange((id: string) => api.deleteShowcase(id), ['showcase']);

export const useSaveAnnouncement = () =>
  useChange(
    ({id, item}: {id?: string; item: AdminAnnouncementInput}) =>
      id ? api.patchAnnouncement(id, item) : api.postAnnouncement(item),
    ['announcements'],
  );
export const useDeleteAnnouncement = () => useChange((id: string) => api.deleteAnnouncement(id), ['announcements']);

export const useSaveSettings = () =>
  useChange((settings: Partial<AdminSettings>) => api.putSettings(settings), ['settings']);

export const useAdminTripMembers = (id: string) =>
  useQuery({
    queryKey: ['admin', 'trip-members', id],
    queryFn: () => api.fetchTripMembers(id),
  });
export const useAdminTripHistory = (id: string) =>
  useQuery({
    queryKey: ['admin', 'trip-history', id],
    queryFn: () => api.fetchTripHistory(id),
  });
export const useInvitationStats = () =>
  useQuery({
    queryKey: ['admin', 'invitation-stats'],
    queryFn: api.fetchInvitationStats,
  });
export const useAdminTripInvitations = (id: string) =>
  useQuery({
    queryKey: ['admin', 'trip-invitations', id],
    queryFn: () => api.fetchTripInvitations(id),
  });
export const useRevokeTripInvitation = () =>
  useChange(
    ({id, invitationId}: {id: string; invitationId: string}) => api.revokeTripInvitation(id, invitationId),
    ['trip-invitations', 'trip-history', 'invitation-stats'],
  );
export const useAdminTripSplit = (id: string) =>
  useQuery({
    queryKey: ['admin', 'trip-split', id],
    queryFn: () => api.fetchTripSplit(id),
  });
export const useSplitStats = () =>
  useQuery({
    queryKey: ['admin', 'split-stats'],
    queryFn: api.fetchSplitStats,
  });
export const useRemoveGroupExpense = () =>
  useChange(
    ({id, expenseId}: {id: string; expenseId: string}) => api.removeGroupExpense(id, expenseId),
    ['trip-split', 'split-stats'],
  );
export const useVoidSettlement = () =>
  useChange(
    ({id, settlementId}: {id: string; settlementId: string}) => api.voidTripSettlement(id, settlementId),
    ['trip-split', 'split-stats'],
  );
export const useRemoveTripMember = () =>
  useChange(
    ({id, userId}: {id: string; userId: string}) => api.removeTripMember(id, userId),
    ['trip-members', 'trip-history'],
  );
