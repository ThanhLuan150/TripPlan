import type {DisplayCurrencyInfo} from '@/features/currency/types';
import type {ReactionCounts, ReactionType} from './reactions';
export interface Trip {
  _id: string;
  nameTrip: string;
  location: string;
  startDate: string;
  endDate: string;
  status: string;
}

export interface Challenge {
  _id: string;
  challengeSummary: string;
  nameLocation?: string;
  location?: string;
  latitude?: string;
  longitude?: string;
  points: number;
  imageUrl?: string;
  completed?: boolean;
}

export interface TripDay {
  _id?: string;
  title: string;
  date: string;
  challenges: Challenge[];
  transportCost?: number;
  foodCost?: number;
  otherCost?: number;
}

// What a person may do with a trip (TRIP-001): the owner can do everything, an "edit" member can change the
// itinerary, a "view" member can only read it.
export type MemberRole = 'view' | 'edit';
export type TripRole = 'owner' | MemberRole;

// longest description of a trip (the backend refuses a longer one)
export const MAX_TRIP_DESCRIPTION = 500;

export interface TripDetail {
  // the caller's role (the backend sends it; a missing value means the owner)
  role?: TripRole;
  nameTrip?: string;
  // written by the owner; searched by the global search
  description?: string;
  location: string;
  startDate: string;
  endDate: string;
  dataTripDays: TripDay[];
}

export interface PublicTripCard {
  _id: string;
  // true when the signed-in viewer wrote the post
  mine?: boolean;
  // likes of the post and whether the signed-in viewer liked it
  likesCount?: number;
  liked?: boolean;
  // what the viewer reacted with and how many of each reaction the post has
  reaction?: ReactionType | null;
  reactions?: ReactionCounts;
  // whether the signed-in viewer saved the post (read later)
  saved?: boolean;
  nameTrip?: string;
  location: string;
  startDate: string;
  endDate: string;
  transportCostTotal?: number;
  foodCostTotal?: number;
  otherCostTotal?: number;
  // the author's introduction when the plan was shared as a post
  postContent?: string;
  postedAt?: string;
  postImages?: string[];
  // who sees the post (missing: everybody)
  postAudience?: PostAudience;
  commentsCount?: number;
  // who posted it (name and photo of the public profile); null when the account is gone
  author?: PostAuthor | null;
}

export interface PostAuthor {
  id: string;
  fullname: string;
  image: string;
}

export interface PublicTripsPage {
  // the keyword of the search (empty: the plain list)
  q?: string;
  page: number;
  limit: number;
  total: number;
  items: PublicTripCard[];
}

export const MAX_NOTE_LENGTH = 2000;

// A private note of the signed-in user on one of their trips
export interface TripNote {
  _id: string;
  tripId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

// What like / unlike answers: the real state after the change
export interface LikeState {
  liked: boolean;
  likesCount: number;
  // what the viewer reacted with (null: nothing) and how many of each reaction the post has
  reaction?: ReactionType | null;
  reactions?: ReactionCounts;
}

// What save / unsave answers: the real state after the change
export interface SaveState {
  saved: boolean;
}

export type TripVisibility = 'public' | 'private';

// Who sees a post: everybody, the owner's followers, or only the owner
export const AUDIENCES = ['public', 'followers', 'only_me'] as const;
export type PostAudience = (typeof AUDIENCES)[number];

// A plan shared as a post of the Travel Community (the post is the public plan itself)
export const MAX_POST_LENGTH = 1000;
export const MAX_POST_IMAGES = 5;
export const MAX_COMMENT_LENGTH = 500;

export interface TripPost {
  isPosted: boolean;
  visibility: TripVisibility;
  // who sees the post; null while the plan is not a post
  audience?: PostAudience | null;
  content: string;
  // photos chosen for the post (urls of the owner's own uploads)
  images?: string[];
  postedAt: string | null;
}

// One person who reacted to a post, with what they reacted with
export interface ReactionPerson {
  type: ReactionType;
  author: PostAuthor | null;
}

export interface ReactionsPage {
  type: ReactionType | null;
  page: number;
  limit: number;
  total: number;
  reactions: ReactionCounts;
  items: ReactionPerson[];
}

// A comment on a post, or a reply to one (parentId). canEdit: the viewer wrote it; canDelete: the viewer is its
// writer, the post's owner or an admin
export interface PostComment {
  _id: string;
  parentId?: string | null;
  content: string;
  createdAt: string;
  editedAt?: string | null;
  author: PostAuthor | null;
  likesCount?: number;
  liked?: boolean;
  // what the viewer reacted with, and how many of each reaction the comment has
  reaction?: ReactionType | null;
  reactions?: ReactionCounts;
  repliesCount?: number;
  canEdit?: boolean;
  // the viewer may report it (signed in, not the writer, not hidden)
  canReport?: boolean;
  canDelete: boolean;
  // COMMUNITY-009: hidden by a moderator (the text is empty for everybody but admins); the valid @mentions
  hidden?: boolean;
  mentions?: CommentMention[];
}

export interface CommentMention {
  id: string;
  username: string;
}

// An account suggested while typing "@..." (GET /public-trip/:id/mention-suggestions)
export interface MentionSuggestion {
  id: string;
  username: string;
  fullname: string;
  image: string;
}

export type CommentSort = 'relevant' | 'newest' | 'oldest';
export interface CommentLikeState {
  liked: boolean;
  likesCount: number;
  reaction?: ReactionType | null;
  reactions?: ReactionCounts;
}

export interface PostCommentsPage {
  page: number;
  limit: number;
  total: number;
  // comments and replies together (the number shown on the post)
  commentsCount?: number;
  items: PostComment[];
}

// Why a post can be reported (same list as the backend)
export const REPORT_REASONS = [
  'spam',
  'inappropriate',
  'wrongLocation',
  'copyright',
  'misinformation',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const MAX_REPORT_LENGTH = 500;

export interface ShareStatus {
  isShared: boolean;
  permission: 'view' | null;
  shareToken: string | null;
  sharedAt: string | null;
}

// What a share link shows: the plan only (no progress, photos or owner)
export interface SharedTrip {
  // like state of a public post (not present on a share link)
  likesCount?: number;
  liked?: boolean;
  reaction?: ReactionType | null;
  reactions?: ReactionCounts;
  saved?: boolean;
  // the author's introduction when the plan was shared as a post
  postContent?: string;
  postedAt?: string;
  postImages?: string[];
  commentsCount?: number;
  author?: PostAuthor | null;
  nameTrip?: string;
  location: string;
  startDate: string;
  endDate: string;
  dataTripDays: {
    title: string;
    date: string;
    transportCost?: number;
    foodCost?: number;
    otherCost?: number;
    challenges: {
      _id: string;
      challengeSummary: string;
      location?: string;
      points: number;
    }[];
  }[];
}

// Form values passed from "create" to "generate" (router state)
export type BudgetTier = 'low' | 'mid' | 'high';

export interface GenerateTripParams {
  location: string;
  quantity: number;
  // Vietnamese text sent to the AI prompt, e.g. "Dưới 1.000.000 VND"
  budget: string;
  budgetTier: BudgetTier;
  areaTypes: string[];
  userLocation: string | null;
  days: number;
  startDate: string;
  endDate: string;
  // free text for the AI, e.g. places suggested in the chat
  note?: string;
}

// Router state that pre-fills the "create plan" form (home search, chat)
export interface TripFormPrefill {
  location?: string;
  days?: number;
  people?: number;
  note?: string;
  fromChat?: boolean;
  // filled from an AI destination suggestion
  fromSuggestion?: boolean;
}

// AI suggestion: plans -> days -> activities
export interface PlanActivity {
  challenge_summary: string;
  name_location?: string;
  province?: string;
  level_of_difficult?: number;
}
export interface PlanDay {
  title: string;
  activities?: PlanActivity[];
  transportCost?: number;
  foodCost?: number;
  otherCost?: number;
}
export type Plan = Record<string, PlanDay>;

// AI itinerary editing: the proposal is only a preview until the user accepts it
export const MAX_AI_EDIT_LENGTH = 500;
// What the AI proposed: kept on the server under this id until the user accepts or rejects it
export interface AiEditProposal {
  id: string;
  days: AiEditDay[];
}
export interface AiEditDay {
  title: string;
  // kept: a completed place the AI left out, put back because its photo and points are already earned
  activities: {
    name_location: string;
    challenge_summary: string;
    level_of_difficult: number;
    province?: string;
    kept?: boolean;
  }[];
  transportCost: number;
  foodCost: number;
  otherCost: number;
  // why the AI changed the day (e.g. the weather), when it said
  reason?: string;
}

// AI regeneration of ONE day: the replacement proposed for the day and the day as it is now. Kept on the
// server under proposal.id until the user accepts or rejects it; the other days are never part of it.
export interface DayRegeneration {
  proposal: {id: string; dayId: string; day: AiEditDay};
  current: AiEditDay & {id: string; day?: number};
}

// One place added to a day of an existing trip (e.g. a destination the AI recommended)
export interface AddPlaceBody {
  name: string;
  dayId: string;
  province?: string;
  summary?: string;
}

export interface AddPlaceResult {
  challengeId: string;
  day: {id: string; title: string};
  // false: the place has no position on the map yet
  located: boolean;
}

export const MAX_PLACES_PER_DAY = 10;

// AI budget estimation: an ESTIMATE of the cost of the trip, never an expense or money actually spent
export const BUDGET_CATEGORIES = ['accommodation', 'food', 'transport', 'activities', 'other'] as const;
export type BudgetCategoryKey = (typeof BUDGET_CATEGORIES)[number];
export const SPENDING_LEVELS = ['budget', 'moderate', 'premium'] as const;
export type SpendingLevel = (typeof SPENDING_LEVELS)[number];
export const MAX_TRAVELERS = 1000;

export interface BudgetEstimate {
  id: string;
  // always true: lets the UI tell an estimate from a real expense
  isEstimate: true;
  currency: string;
  travelers: number;
  spendingLevel: SpendingLevel;
  categories: {key: BudgetCategoryKey; amount: number; note: string}[];
  // the sum of the categories, computed by the server
  total: number;
  assumptions: string[];
  // "manual": the user adjusted the amounts after the AI answered
  source: 'ai' | 'manual';
  updatedAt: string;
  // TRIP-006: the same estimate converted for display when a currency was asked for (the VND amounts above never change)
  display?: DisplayCurrencyInfo & {
    total: number;
    categories: {key: BudgetCategoryKey; amount: number}[];
  };
}

// AI route optimization of one day: the current visiting order and the proposed one, with the distances
// and times given by the routing service ("road") or measured on the map ("straight-line": no time)
export interface RoutePlace {
  id: string;
  name: string;
  location: string | null;
}
export interface RouteTotals {
  distance: number;
  // seconds; null when only straight-line distances are known
  duration: number | null;
}
export interface RouteProposal {
  dayId: string;
  source: 'road' | 'straight-line';
  // places of the day without a position: they are not moved and have no distance
  missingCoordinates: RoutePlace[];
  current: RouteTotals;
  proposed: RouteTotals;
  currentOrder: RoutePlace[];
  proposedOrder: RoutePlace[];
  // false: the current order is already the shortest, there is nothing to accept
  improved: boolean;
  proposalId: string | null;
}

// Expense tracker: money the user ACTUALLY spent on a trip. Compared with the AI budget estimate
// above but never written into it.
export const EXPENSE_CATEGORIES = ['transport', 'accommodation', 'food', 'activities', 'shopping', 'other'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export const MAX_EXPENSE_AMOUNT = 100_000_000_000;
export const MAX_EXPENSE_NAME = 120;
export const MAX_EXPENSE_LOCATION = 200;
export const MAX_EXPENSE_NOTE = 500;

export interface Expense {
  _id: string;
  tripId: string;
  name: string;
  // the LEDGER amount: whole VND (originalAmount x exchangeRate), what every total is made of
  amount: number;
  // TRIP-006: what the user really paid and the rate of the day it was recorded (VND per 1 unit, never changed later)
  currency: string;
  originalAmount: number;
  exchangeRate: number;
  rateAt: string | null;
  rateSource: string;
  // the amount in the currency a report was asked in (only when one was asked)
  displayAmount?: number;
  category: ExpenseCategory;
  // yyyy-mm-dd
  date: string;
  location: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseList {
  currency: string;
  // default currency of the trip: new expenses start with it
  tripCurrency?: string;
  total: number;
  // the same list shown in another currency: the sum of the lines shown, with the rate used
  display?: DisplayCurrencyInfo & {total: number};
  expenses: Expense[];
}

export interface ExpenseInput {
  name: string;
  // the amount in `currency` (decimals allowed when that currency has them)
  amount: number;
  // missing: VND, or the currency the expense already has when editing
  currency?: string;
  category: ExpenseCategory;
  date: string;
  location: string;
  note: string;
}

export interface ExpenseFilter {
  from?: string;
  to?: string;
  category?: ExpenseCategory;
  // show every amount in this currency too (TRIP-006)
  currency?: string;
}

export interface ExpenseSummary {
  currency: string;
  count: number;
  total: number;
  // the AI estimate it is compared with; null when there is none yet
  budget: {isEstimate: true; total: number; source: 'ai' | 'manual'} | null;
  // budget total - spent (negative: over budget); null without an estimate
  remaining: number | null;
  percentUsed: number | null;
  status: 'none' | 'ok' | 'near' | 'over';
  comparison: {
    key: BudgetCategoryKey;
    budget: number | null;
    spent: number;
    remaining: number | null;
    over: boolean;
  }[];
  byCategory: {key: ExpenseCategory; spent: number}[];
  byDay: {date: string; total: number}[];
  // TRIP-006: the same report in another currency (every line converted on its own, so the columns add up)
  display?: DisplayCurrencyInfo & {
    total: number;
    budget: {total: number} | null;
    remaining: number | null;
    byCategory: {key: ExpenseCategory; spent: number}[];
    byDay: {date: string; total: number}[];
    comparison: ExpenseSummary['comparison'];
  };
}

export interface TripPerson {
  id: string;
  fullname: string;
  username: string;
  image: string;
}

export interface TripMember extends TripPerson {
  role: MemberRole;
  addedAt?: string;
}

export interface TripMembers {
  // the caller's own role on this trip
  role: TripRole | 'admin';
  // the caller's own id (null for an admin looking at a trip)
  me: string | null;
  owner: TripPerson & {role: 'owner'};
  members: TripMember[];
  maxMembers: number;
}

// TRIP-002: lifecycle of an invitation to a trip
export type InvitationStatus = 'pending' | 'accepted' | 'declined' | 'revoked' | 'expired';

// an invitation as the owner (or an admin) sees it
export interface TripInvitation {
  id: string;
  tripId: string;
  role: MemberRole;
  status: InvitationStatus;
  invitee: TripPerson;
  inviter: TripPerson | null;
  expiresAt: string;
  createdAt: string;
  respondedAt: string | null;
}

// a pending invitation as the invited person sees it
export interface MyInvitation {
  id: string;
  role: MemberRole;
  status: 'pending';
  inviter: TripPerson | null;
  expiresAt: string;
  createdAt: string;
  trip: {
    id: string;
    nameTrip: string;
    location: string;
    startDate: string;
    endDate: string;
    imageUrl: string;
  };
}

export type TripChangeAction =
  | 'addPlace'
  | 'applyAiEdit'
  | 'applyRoute'
  | 'applyDayRegeneration'
  | 'applyRecovery'
  | 'undoRecovery'
  | 'inviteMember'
  | 'revokeInvitation'
  | 'acceptInvitation'
  | 'declineInvitation'
  | 'changeMemberRole'
  | 'removeMember'
  | 'leaveTrip';

export interface TripChange {
  id: string;
  action: TripChangeAction;
  summary: string;
  actorRole: string;
  actor: {
    id: string;
    fullname: string;
    username: string;
    image: string;
  } | null;
  createdAt: string;
}

export interface TripHistoryPage {
  items: TripChange[];
  page: number;
  limit: number;
  total: number;
}

// a trip another person shared with the caller
export interface SharedWithMeTrip {
  id: string;
  nameTrip: string;
  location: string;
  startDate: string;
  endDate: string;
  imageUrl: string;
  role: MemberRole;
  owner: TripPerson | null;
  sharedAt: string;
}

// ---- Group expense splitting (TRIP-003) ----------------------------------------------------
// An expense paid by one member and divided among some members. Equal: the amount / the number of people (the
// remainder goes to the first people); custom: an amount for each person that adds up to the expense.
export const SPLIT_TYPES = ['equal', 'custom'] as const;
export type SplitType = (typeof SPLIT_TYPES)[number];

export interface SplitShare {
  user: TripPerson;
  amount: number;
}

export interface SplitExpense {
  _id: string;
  tripId: string;
  name: string;
  amount: number;
  category: ExpenseCategory;
  date: string;
  location: string;
  note: string;
  splitType: SplitType;
  paidBy: TripPerson;
  createdBy: TripPerson;
  shares: SplitShare[];
  createdAt: string;
  updatedAt: string;
}

export interface SplitExpenseList {
  tripId: string;
  currency: string;
  total: number;
  expenses: SplitExpense[];
}

// what the form sends: `participants` are ids for an equal split ({userId, amount} for a custom one)
export interface SplitExpenseInput extends ExpenseInput {
  splitType: SplitType;
  paidBy: string;
  participants: string[] | {userId: string; amount: number}[];
}

// "owed": the group owes this person; "owes": this person owes the group; "settled": nothing left to pay
export type BalanceStatus = 'owed' | 'owes' | 'settled';

export interface SplitMemberBalance {
  user: TripPerson;
  paid: number;
  owed: number;
  sent: number;
  received: number;
  net: number;
  status: BalanceStatus;
  isMember: boolean;
}

export interface SplitDebt {
  from: TripPerson;
  to: TripPerson;
  amount: number;
}

export interface SplitOverview {
  tripId: string;
  currency: string;
  count: number;
  total: number;
  settledAmount: number;
  members: SplitMemberBalance[];
  // who pays whom, the fewest payments
  debts: SplitDebt[];
  // the debts that involve the caller
  mine: SplitDebt[];
  allSettled: boolean;
}

export type SettlementStatus = 'paid' | 'voided';

export interface Settlement {
  id: string;
  tripId: string;
  from: TripPerson;
  to: TripPerson;
  amount: number;
  note: string;
  status: SettlementStatus;
  createdBy: TripPerson;
  voidedBy: TripPerson | null;
  voidedAt: string | null;
  createdAt: string;
}

export interface SettlementInput {
  from: string;
  to: string;
  amount?: number;
  note?: string;
}

// admin: everything about one trip's group money, to look into a dispute
export interface AdminSplitOverview extends SplitOverview {
  expenses: SplitExpense[];
  settlements: Settlement[];
}
export const MAX_SETTLEMENT_NOTE = 200;

// Packing list and travel checklist (TRIP-004): the list of the signed-in person for one trip. A category is one of
// the standard ones (translated by the app) or the id of a category the person made up.
export const PACKING_CATEGORIES = ['clothing', 'toiletries', 'medical', 'documents', 'electronics', 'accessories', 'other'] as const;
export type PackingCategoryKey = (typeof PACKING_CATEGORIES)[number];
// kinds of trip the AI can be told about (the same list as the travel preferences)
export const PACKING_TRIP_TYPES = ['relaxation', 'adventure', 'cultural', 'family', 'romantic', 'backpacking', 'luxury', 'foodie'] as const;
export type PackingTripType = (typeof PACKING_TRIP_TYPES)[number];
export const MAX_PACKING_NAME = 80;
export const MAX_PACKING_NOTE = 200;
export const MAX_PACKING_QUANTITY = 99;
export const MAX_PACKING_CATEGORY_NAME = 40;
export const MAX_PACKING_CUSTOM_CATEGORIES = 10;
export const MAX_PACKING_HINT = 300;

export interface PackingItem {
  id: string;
  name: string;
  // a PackingCategoryKey or the id of a custom category
  category: string;
  quantity: number;
  note: string;
  packed: boolean;
  packedAt: string | null;
  // "ai": suggested by the AI; "manual": added or edited by the person
  source: 'ai' | 'manual';
  createdAt: string;
}

export interface PackingProgress {
  total: number;
  packed: number;
  // 0 to 100
  percent: number;
  // every item is packed (and there is at least one)
  complete: boolean;
  byCategory: {category: string; total: number; packed: number}[];
}

export interface PackingList {
  id: string;
  tripId: string;
  customCategories: {id: string; name: string}[];
  // what the AI said the last time it wrote suggestions (weather, assumptions)
  aiNotes: string[];
  aiGeneratedAt: string | null;
  items: PackingItem[];
  progress: PackingProgress;
}

export interface PackingItemInput {
  name: string;
  category: string;
  quantity: number;
  note: string;
}

export interface PackingGenerateInput {
  tripType?: PackingTripType;
  notes?: string;
}

export interface PackingGenerateResult {
  packing: PackingList;
  summary: {added: number; removed: number; kept: number};
}

// ---- weather forecast (TRIP-005) -----------------------------------------------------------------------

export type WeatherCondition =
  | 'clear'
  | 'mostly_clear'
  | 'partly_cloudy'
  | 'overcast'
  | 'fog'
  | 'drizzle'
  | 'showers'
  | 'rain'
  | 'heavy_rain'
  | 'snow'
  | 'thunderstorm'
  | 'unknown';

// why a day is a poor one for being outside
export type WeatherReason = 'storm' | 'heavy_rain' | 'rain' | 'snow' | 'heat' | 'cold' | 'wind' | 'fog';

export interface WeatherForecast {
  date: string;
  condition: WeatherCondition;
  weatherCode: number | null;
  tempMin: number | null;
  tempMax: number | null;
  // % chance of rain: null when the provider has none for that day
  precipProbability: number | null;
  precipSum: number | null;
  windMax: number | null;
}

export interface WeatherWarning {
  level: 'caution' | 'severe';
  reasons: WeatherReason[];
}

// forecast: the provider has it. past: the date has gone. beyond_range: further away than the provider
// forecasts (availableFrom says when it should appear). no_date / no_location / unavailable: nothing to ask for.
export type WeatherStatus = 'forecast' | 'past' | 'beyond_range' | 'no_date' | 'no_location' | 'unavailable';

export interface WeatherEntry {
  status: WeatherStatus;
  forecast: WeatherForecast | null;
  warning: WeatherWarning | null;
  availableFrom: string | null;
}

export interface WeatherDay extends WeatherEntry {
  dayId: string;
  day: number;
  title: string;
  date: string | null;
}

export interface WeatherPlace extends WeatherEntry {
  challengeId: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
}

interface WeatherBase {
  // false: the destination could not be located (reason NO_LOCATION), so there is no forecast at all
  available: boolean;
  reason: 'NO_LOCATION' | null;
  provider: {name: string; url: string};
  location: {
    name: string;
    latitude: number;
    longitude: number;
    timezone: string;
  } | null;
  // the dates the provider really forecasts (local dates of the destination); null when unavailable
  range: {from: string; to: string} | null;
  today: string | null;
  maxDays: number;
  fetchedAt: string | null;
  expiresAt: string | null;
}

export interface TripWeather extends WeatherBase {
  days: WeatherDay[];
  warningDays: number;
}

export interface DayWeather extends WeatherBase {
  day: WeatherDay;
  places: WeatherPlace[];
}

// AI proposal for ONE day because of its weather: the same proposal as a day regeneration (nothing saved,
// accepted through the day-regeneration apply), with the reason the AI gave and the forecast it was based on
export interface WeatherSuggestion extends DayRegeneration {
  weather: {
    mode: 'indoor' | 'outdoor' | 'balanced';
    day: WeatherDay;
    provider: {name: string; url: string};
  };
}
