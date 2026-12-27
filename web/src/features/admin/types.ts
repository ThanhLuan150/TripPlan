import type {Role} from '@/features/auth/types';

// Shapes of the admin panel data. They follow the MongoDB models of the
// backend (backend/src/models) so the mock data can be swapped for API calls.

export type AdminTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand';

// User.isActive: "notActive" = email not confirmed yet, "suspended" = blocked by an admin
export type UserStatus = 'active' | 'notActive' | 'suspended' | 'delete';

export interface AdminUser {
  id: string;
  username: string;
  fullname: string;
  email: string;
  phone: string;
  image: string;
  city: string;
  role: Role;
  status: UserStatus;
  // why an admin suspended the account (status "suspended")
  suspendReason: string;
  suspendedAt: string | null;
  // end of a temporary suspension; null = indefinite
  suspendedUntil: string | null;
  // admin who suspended the account
  suspendedBy: string;
  level: number;
  experience: number;
  createdAt: string;
  // last sign-in, null until the user signs in
  lastActiveAt: string | null;
  totalTrips: number;
  completedTrips: number;
  challengesJoined: number;
  challengesCompleted: number;
}

export interface AdminUserChallenge {
  id: string;
  name: string;
  location: string;
  points: number;
  completed: boolean;
  joinedAt: string | null;
  completedAt: string | null;
}

export interface AdminUserActivity {
  id: string;
  at: string;
  action: string;
  target: string;
  level: LogLevel;
}

// GET /admin/users/:id
export interface AdminUserDetail {
  user: AdminUser;
  aiConversations: number;
  // what the account does in the community
  community?: {
    posts: number;
    reviews: number;
    followers: number;
    following: number;
  };
  trips: AdminTrip[];
  challenges: AdminUserChallenge[];
  activity: AdminUserActivity[];
  // moderation history, newest first
  suspensions?: AdminSuspension[];
}

// One row of the moderation history of an account (GET /admin/users/:id/suspensions)
export type SuspensionKind = 'suspend' | 'restore' | 'expire';

export interface AdminSuspension {
  id: string;
  kind: SuspensionKind;
  reason: string;
  // end of the suspension; null = indefinite (and for restore / expire rows)
  until: string | null;
  days: number | null;
  // who did it: an admin, or "system" for an automatic expiry
  actor: string;
  at: string;
}

// Fields an admin may change (PATCH /admin/users/:id)
export interface AdminUserUpdate {
  fullname?: string;
  email?: string;
  phone?: string;
  role?: Role;
  status?: 'active' | 'suspended' | 'delete';
  suspendReason?: string;
  // length of a suspension in days; empty = indefinite
  suspendDays?: number | null;
  // note kept in the history when an account is restored
  restoreNote?: string;
  // URL of an uploaded photo
  image?: string;
}

// POST /admin/users: an account that is active at once
export interface AdminUserCreate {
  fullname: string;
  username: string;
  email: string;
  phone?: string;
  role: Role;
  password: string;
}

export interface AdminTripDay {
  id: string;
  day: number;
  date: string | null;
  title: string;
  imageUrl: string;
  cost: number;
}

// GET /admin/trips/:id
export interface AdminTripDetail extends AdminTrip {
  ownerId: string;
  // the plan day by day (`days` is how many)
  plan: AdminTripDay[];
}

// TripPlan.status
export type TripStatus = 'active' | 'delete';
export type TripPhase = 'upcoming' | 'ongoing' | 'completed';

export interface AdminTrip {
  id: string;
  nameTrip: string;
  location: string;
  owner: string;
  // cover photo, "" when the trip has none
  imageUrl?: string;
  // when the plan was saved
  createdAt?: string | null;
  // by the dates of the trip
  phase?: TripPhase;
  startDate: string;
  endDate: string;
  days: number;
  transportCostTotal: number;
  foodCostTotal: number;
  otherCostTotal: number;
  challenges: number;
  status: TripStatus;
  // community side: a public trip is a post of the Travel Community
  visibility?: 'public' | 'private';
  postContent?: string;
  postedAt?: string | null;
  // users who liked / saved the post
  likes?: number;
  saves?: number;
  // a share link is on: anyone with the link reads the trip, even a private one
  shared?: boolean;
}

export interface AdminChallenge {
  id: string;
  nameLocation: string;
  location: string;
  province: string;
  points: number;
  challengeSummary: string;
  participants: number;
  completed: number;
}

export interface AdminAiChat {
  id: string;
  title: string;
  user: string;
  messages: number;
  updatedAt: string;
}

export interface SeriesPoint {
  date: string;
  value: number;
}

export interface Metric {
  value: number;
  // change against the previous period, as a ratio (0.12 = +12 %); missing when there is no comparison
  delta?: number;
}

export interface AdminWeatherStatus {
  provider: {name: string; url: string};
  baseUrl: string;
  keyConfigured: boolean;
  forecastDays: number;
  cacheMinutes: number;
  cooldownMinutes: number;
  // set while the provider told us to wait (rate limit); no calls are made until then
  blockedUntil: string | null;
  cached: {forecasts: number; locations: number};
}

export interface AdminCurrencyStatus {
  provider: {name: string; url: string};
  baseUrl: string;
  keyConfigured: boolean;
  cacheMinutes: number;
  staleHours: number;
  cooldownMinutes: number;
  // set while the provider told us to wait (rate limit); no calls are made until then
  blockedUntil: string | null;
  // stored rate tables, and the currencies the apps offer
  cached: number;
  currencies: number;
}

export interface AdminAiOverview {
  stats: {
    conversations: Metric;
    messages: Metric;
    activeUsers: Metric;
    avgMessages: Metric;
  };
  // the other AI tools of the app
  features: {
    destinationSearches: number;
    plansFromSuggestions: number;
    budgetEstimates: number;
    expensesTracked: number;
    expenseTrackers: number;
    // packing lists (TRIP-004): counts only, the lists themselves are personal
    packingLists: number;
    packingAiLists: number;
    packingItems: number;
    usersWithPreferences: number;
    // weather forecast (TRIP-005): how the provider is set up and what is stored (never the key or a trip)
    weather?: AdminWeatherStatus;
    // exchange rates (TRIP-006): how the provider is set up and what is stored (never the key)
    currency?: AdminCurrencyStatus;
  };
  dailyMessages: SeriesPoint[];
  chats: AdminAiChat[];
}

export type VideoStatus = 'published' | 'hidden';

export interface AdminVideo {
  id: string;
  title: string;
  location: string;
  youtubeLink: string;
  // direct file URL (optional)
  src: string;
  durationSec: number;
  views: number;
  showOnHome: boolean;
  status: VideoStatus;
  createdAt: string;
}

// Body of POST / PATCH /admin/videos
export type AdminVideoInput = Partial<
  Pick<AdminVideo, 'title' | 'location' | 'youtubeLink' | 'src' | 'durationSec' | 'showOnHome' | 'status'>
>;

// Picture of the home page of the app (the slider, or a destination suggestion)
export type ShowcaseKind = 'banner' | 'suggestion';
export type ShowcaseStatus = 'published' | 'hidden';

export interface AdminShowcase {
  id: string;
  kind: ShowcaseKind;
  title: string;
  location: string;
  imageUrl: string;
  status: ShowcaseStatus;
  sortOrder: number;
  createdAt: string;
}

export type AdminShowcaseInput = Partial<Pick<AdminShowcase, 'kind' | 'title' | 'location' | 'imageUrl' | 'status' | 'sortOrder'>>;

// Announcement: written by an admin, shown in the notifications screen of the app
export type AnnouncementStatus = 'draft' | 'published';
// what the admin sees: a published announcement with a future date is "scheduled"
export type CampaignStatus = 'sent' | 'scheduled' | 'draft';

// "system" is required: every user gets it; the other types can be turned off by each user
export type AnnouncementCategory = 'system' | 'updates' | 'tips' | 'promotions';
export const ANNOUNCEMENT_CATEGORIES: AnnouncementCategory[] = ['system', 'updates', 'tips', 'promotions'];

export interface AdminAnnouncement {
  id: string;
  title: string;
  message: string;
  category: AnnouncementCategory;
  status: AnnouncementStatus;
  publishAt: string;
  createdAt: string;
}

export type AdminAnnouncementInput = Partial<Pick<AdminAnnouncement, 'title' | 'message' | 'category' | 'status' | 'publishAt'>>;

export type LogLevel = 'info' | 'warning' | 'error';
export type LogAction =
  | 'login'
  | 'register'
  | 'useAi'
  | 'createUser'
  | 'createTrip'
  | 'deleteTrip'
  | 'completeChallenge'
  | 'updateProfile'
  | 'deleteUser'
  | 'restoreUser'
  | 'suspendUser'
  | 'expireSuspension'
  | 'updateUser'
  | 'changeRole'
  | 'updatePermissions'
  | 'updateChallenge'
  | 'manageVideo'
  | 'manageShowcase'
  | 'manageAnnouncement'
  | 'moderate'
  | 'removePost'
  | 'hideComment'
  | 'restoreComment'
  | 'revokeShare'
  | 'revokeInvitation'
  | 'removeGroupExpense'
  | 'voidSettlement'
  | 'removeTranslation'
  | 'clearWeatherCache'
  | 'clearCurrencyCache'
  | 'deleteReview'
  | 'removeComment'
  | 'updateSettings'
  | 'updateTravelAssistant'
  | 'updateDisruptionAssistant'
  | 'updateFoodIntelligence'
  | 'updateAccessibility'
  | 'updateCultural'
  | 'updateLandmarks'
  | 'updateLanguageCoach';

export interface AdminActivityLog {
  id: string;
  at: string;
  actor: string;
  action: LogAction;
  target: string;
  ip: string;
  level: LogLevel;
}

export type ModerationStatus = 'pending' | 'approved' | 'rejected';
export type ModerationType = 'challengePhoto' | 'chatMessage' | 'profile' | 'video' | 'post' | 'comment';
export type ModerationReason = 'spam' | 'inappropriate' | 'wrongLocation' | 'copyright' | 'misinformation' | 'other';

export interface AdminModerationItem {
  id: string;
  type: ModerationType;
  reason: ModerationReason;
  content: string;
  author: string;
  reportedAt: string;
  status: ModerationStatus;
  // what the reporter wrote (never who reported)
  details?: string;
  // the post a report of type "post" is about
  targetId?: string | null;
  // answer of the decision: the reported post was taken down
  postRemoved?: boolean;
}

// A destination review, as the admin sees it (GET /admin/reviews)
export interface AdminReview {
  id: string;
  destination: string;
  rating: number;
  content: string;
  author: string;
  authorId: string;
  createdAt: string;
  updatedAt: string;
}

// Bell menu of the admin header
export type AdminAlertType = 'newUsers' | 'pendingModeration' | 'aiErrors' | 'reportReady';

export interface AdminAlert {
  id: string;
  type: AdminAlertType;
  count: number;
  at: string;
  read?: boolean;
}

export interface AdminDashboard {
  stats: {
    users: Metric;
    trips: Metric;
    challengesCompleted: Metric;
    aiChats: Metric;
    posts: Metric;
    reviews: Metric;
  };
  // first day of each month
  newUsers: SeriesPoint[];
  topDestinations: {name: string; trips: number}[];
}

// Analytics dashboard (GET /admin/analytics, ADMIN-005): the range asked for, the figures with the previous
// period of the same length, one series per metric and the moderation numbers. All counted by the server.
export type AnalyticsGranularity = 'day' | 'week' | 'month';

export interface AnalyticsRange {
  // yyyy-mm-dd (UTC days, both ends included); empty = the server default (the last 30 days)
  from: string;
  to: string;
  // missing = the server picks one for the length of the range
  granularity?: AnalyticsGranularity;
}

// `delta` is null when the previous period had nothing to compare with
export interface AnalyticsMetric {
  value: number;
  previous: number;
  delta: number | null;
}

export interface AdminAnalytics {
  range: {from: string; to: string; days: number; granularity: AnalyticsGranularity};
  previousRange: {from: string; to: string};
  totals: {users: number; trips: number; posts: number; reports: number};
  summary: {
    newUsers: AnalyticsMetric;
    trips: AnalyticsMetric;
    posts: AnalyticsMetric;
    reports: AnalyticsMetric;
    // only known for a period that reaches today
    activeUsers: {available: boolean; value: number | null};
  };
  series: {users: SeriesPoint[]; trips: SeriesPoint[]; posts: SeriesPoint[]; reports: SeriesPoint[]};
  reports: {
    byStatus: Record<ModerationStatus, number>;
    byReason: Record<ModerationReason, number>;
    byType: Record<ModerationType, number>;
  };
}

export type ReportPeriod = '7d' | '30d' | '90d';

export interface AdminReport {
  stats: {
    newUsers: Metric;
    tripsCreated: Metric;
    completionRate: Metric;
    avgTripCost: Metric;
    postsShared: Metric;
    newReviews: Metric;
  };
  tripsCreated: SeriesPoint[];
  provinces: {name: string; trips: number; avgCost: number}[];
}

export type Permission =
  | 'planTrips'
  | 'chatAi'
  | 'completeChallenges'
  | 'viewRanking'
  | 'deleteOwnAccount'
  | 'deleteAnyAccount'
  | 'manageContent'
  | 'moderate'
  | 'viewReports'
  | 'manageSettings';

// Settings the app reads (GET /settings) and the admin edits (PUT /admin/settings)
export interface AdminSettings {
  appName: string;
  supportEmail: string;
  hotline: string;
}

// GET /admin/roles
export interface AdminRoles {
  // valid roles, as the backend lists them
  roles: Role[];
  members: Record<Role, number>;
  // `editable`: an admin can switch it on / off for the role "user"
  permissions: {permission: Permission; roles: Role[]; editable: boolean}[];
}

// GET / PUT /admin/roles/:role/permissions
export interface AdminRolePermissions {
  role: Role;
  members: number;
  permissions: {
    permission: Permission;
    editable: boolean;
    allowed: boolean;
  }[];
}

// 409 of PUT when the change takes rights from existing accounts and was not confirmed
export interface PermissionImpact {
  role: Role;
  members: number;
  removed: Permission[];
}

// A decided report of the moderation history (GET /admin/moderation/history). `decidedBy` / `decidedAt` are
// null for reports decided before they were stored: nothing is made up for them.
export interface AdminModerationHistoryItem extends Omit<AdminModerationItem, 'status' | 'postRemoved'> {
  status: Exclude<ModerationStatus, 'pending'>;
  decidedAt: string | null;
  decidedBy: {id: string; name: string} | null;
}

// What the decision wrote to the activity log (GET /admin/moderation/history/:id)
export interface AdminModerationHistoryDetail extends AdminModerationHistoryItem {
  activity: {
    at: string;
    action: LogAction;
    target: string;
    level: LogLevel;
  }[];
}

// A reported comment (GET /admin/comments/reported): its reports (never who reported) and what moderators did
export type CommentModerationFilter = 'all' | 'pending' | 'hidden';
export interface AdminReportedComment {
  id: string;
  postId: string;
  postTitle: string;
  content: string;
  isReply: boolean;
  author: string;
  authorUsername: string;
  createdAt: string;
  hidden: boolean;
  reportsCount: number;
  pendingReports: number;
  reasons: Partial<Record<ModerationReason, number>>;
  details: {reason: ModerationReason; details: string; at: string}[];
  lastReportedAt: string;
  history: {action: 'hide' | 'restore'; by: string; note: string; at: string}[];
}

export interface ModerationHistoryFilters {
  status: '' | 'approved' | 'rejected';
  // yyyy-mm-dd, the day of the decision
  from: string;
  to: string;
}
