import {api} from '../lib/apiClient';
import {registerCurrencies, type Currency} from '../lib/currency';
import type {StoredSession} from '../store/session';
import type {ReactionCounts, ReactionType} from '../lib/reactions';
import type {
  ReminderNotification,
  ReminderPage,
  ReminderSettingsChange,
  ReminderSettingsState,
} from '../lib/reminders';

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
  transportCost?: number;
  foodCost?: number;
  otherCost?: number;
  challenges: Challenge[];
}
// What a person may do with a trip (TRIP-001): the owner everything, an "edit" member changes the
// itinerary, a "view" member only reads it.
export type MemberRole = 'view' | 'edit';
export type TripRole = 'owner' | MemberRole;

// longest description of a trip (the backend refuses a longer one)
export const MAX_TRIP_DESCRIPTION = 500;

export interface TripDetail {
  // the caller's role (a missing value means the owner)
  role?: TripRole;
  nameTrip?: string;
  // written by the owner; searched by the global search
  description?: string;
  location: string;
  startDate: string;
  endDate: string;
  dataTripDays: TripDay[];
}
export interface RankItem {
  _id?: string;
  fullname?: string;
  image?: string;
  experience: number;
}
export interface VideoItem {
  id: string;
  title: string;
  location: string;
  youtubeLink: string;
  thumbnail: string;
}
export interface HomeContent {
  banners: {id: string; title: string; imageUrl: string}[];
  suggestions: {
    id: string;
    title: string;
    location: string;
    imageUrl: string;
  }[];
}
export interface ChatSummary {
  _id: string;
  title?: string;
  createdAt: string;
  updatedAt?: string;
}
export interface ChatMessageDto {
  role: 'user' | 'model';
  text: string;
  createdAt: string;
}
export interface SendMessageResponse {
  message: string;
  data?: {ChatResponse: string; chatAi?: {_id: string}};
  chatAi?: {_id: string};
}

export const authApi = {
  login: async (data: {username: string; password: string}) =>
    (await api.post<StoredSession>('/auth/login', data)).data,
  register: async (data: {
    email: string;
    username: string;
    password: string;
    confirmPassword: string;
  }) => (await api.post('/auth/register', data)).data,
  forgotPassword: async (email: string) =>
    (await api.post('/auth/forgot-password', {email})).data,
};

export interface Plan {
  [day: string]: {
    title: string;
    activities?: {
      challenge_summary: string;
      name_location?: string;
      province?: string;
      level_of_difficult?: number;
    }[];
    transportCost?: number;
    foodCost?: number;
    otherCost?: number;
  };
}
export type PlanDay = Plan[string];
export interface GenerateParams {
  location: string;
  quantity: number;
  budget: string;
  budgetTier: 'low' | 'mid' | 'high';
  areaTypes: string[];
  days: number;
  startDate: string;
  endDate: string;
  note?: string;
}

export const tripsApi = {
  generate: async (p: GenerateParams) =>
    (
      await api.post<{data?: Record<string, Plan>}>('/trip-plan/', {
        location: p.location,
        numberOfPeople: p.quantity,
        budget: p.budget,
        interest: p.areaTypes,
        userLocation: null,
        numberOfDay: p.days,
        startDate: p.startDate,
        endDate: p.endDate,
        note: p.note,
      })
    ).data.data ?? null,
  save: async (p: GenerateParams, nameTrip: string, days: PlanDay[]) =>
    (
      await api.post<{tripId: string}>('/trip-plan/save-trip', {
        jsonTrip: days,
        location: p.location,
        startDate: p.startDate,
        endDate: p.endDate,
        nameTrip,
      })
    ).data,
  list: async () =>
    (await api.get<{dataTrip: Trip[]}>('/trip-plan/get-trip')).data.dataTrip ??
    [],
  get: async (id: string) =>
    withRole(
      (await api.get<{tripDatas: TripDetail; role?: TripRole}>(`/trip-plan/get-trip/${id}`))
        .data,
    ),
  // trips other people shared with me (view / edit)
  sharedWithMe: async () =>
    (await api.get<{items: SharedWithMeTrip[]}>('/trip-plan/shared-with-me'))
      .data.items,
  // members of a trip: readable by the owner and every member
  members: async (id: string) =>
    (await api.get<TripMembers>(`/trip-plan/${id}/members`)).data,
  // owner only: invite by username or e-mail
  inviteMember: async (id: string, identifier: string, role: MemberRole) =>
    (await api.post(`/trip-plan/${id}/invitations`, {identifier, role})).data,
  // owner only: invitations of the trip with their status; taking a pending one back
  invitations: async (id: string) =>
    (await api.get<{items: TripInvitation[]}>(`/trip-plan/${id}/invitations`)).data.items,
  revokeInvitation: async (id: string, invitationId: string) =>
    (await api.delete(`/trip-plan/${id}/invitations/${invitationId}`)).data,
  // the invited person (TRIP-002)
  myInvitations: async () =>
    (await api.get<{items: MyInvitation[]}>('/trip-plan/invitations')).data.items,
  myInvitationCount: async () =>
    (await api.get<{count: number}>('/trip-plan/invitations/count')).data.count,
  acceptInvitation: async (invitationId: string) =>
    (await api.post<{tripId: string; role: MemberRole}>(`/trip-plan/invitations/${invitationId}/accept`)).data,
  declineInvitation: async (invitationId: string) =>
    (await api.post(`/trip-plan/invitations/${invitationId}/decline`)).data,
  changeMemberRole: async (id: string, userId: string, role: MemberRole) =>
    (await api.patch(`/trip-plan/${id}/members/${userId}`, {role})).data,
  // the owner removes anybody; a member can only remove themself (leave)
  removeMember: async (id: string, userId: string) =>
    (await api.delete(`/trip-plan/${id}/members/${userId}`)).data,
  // owner only: who changed what and when
  history: async (id: string, page = 1) =>
    (
      await api.get<TripHistoryPage>(`/trip-plan/${id}/history`, {
        params: {page, limit: 20},
      })
    ).data,
  remove: async (id: string) => (await api.delete(`/trip-plan/${id}`)).data,
  duplicate: async (id: string) =>
    (
      await api.post<{tripId: string; nameTrip: string}>(
        `/trip-plan/${id}/duplicate`,
      )
    ).data,
  // favorites of the signed-in user (deleted trips are left out by the backend)
  favorites: async () =>
    (await api.get<{dataTrip: Trip[]}>('/trip-plan/favorites')).data.dataTrip,
  addFavorite: async (id: string) =>
    (await api.post(`/trip-plan/${id}/favorite`)).data,
  removeFavorite: async (id: string) =>
    (await api.delete(`/trip-plan/${id}/favorite`)).data,
  // sharing by link (owner only; the link is read only)
  shareStatus: async (id: string) =>
    (await api.get<ShareStatus>(`/trip-plan/${id}/share`)).data,
  enableShare: async (id: string) =>
    (await api.post<ShareStatus>(`/trip-plan/${id}/share`)).data,
  disableShare: async (id: string) =>
    (await api.delete<ShareStatus>(`/trip-plan/${id}/share`)).data,
  // the public posts of one account (id or "me"), newest first
  listUserPosts: async (id: string, page: number) =>
    (await api.get<PublicTripsPage>(`/user/${id}/posts`, {params: {page}})).data,
  // public trips of everyone (cards only), newest first; q (optional) searches name, place and introduction
  listPublic: async (page: number, q = '') =>
    (await api.get<PublicTripsPage>('/public-trip', {params: q ? {page, q} : {page}})).data,
  // share the plan as a post of the Travel Community (owner only): the post is the plan made public
  // with an introduction; removing it makes the plan private again
  postStatus: async (id: string) =>
    (await api.get<TripPost>(`/trip-plan/${id}/post`)).data,
  sharePost: async (
    id: string,
    content: string,
    images?: string[],
    audience?: PostAudience,
  ) =>
    (
      await api.post<TripPost>(`/trip-plan/${id}/post`, {
        content,
        images,
        audience,
      })
    ).data,
  // change only who sees the post (owner only)
  setPostAudience: async (id: string, audience: PostAudience) =>
    (await api.put<TripPost>(`/trip-plan/${id}/post/audience`, {audience}))
      .data,
  removePost: async (id: string) =>
    (await api.delete<TripPost>(`/trip-plan/${id}/post`)).data,
  // report a public post: the reporter is never shown to the author
  reportPost: async (id: string, reason: ReportReason, description?: string) =>
    (
      await api.post<{message: string}>(`/public-trip/${id}/report`, {
        reason,
        ...(description ? {description} : {}),
      })
    ).data,
  // the accounts to suggest after "@" while writing a comment on this post (q: what follows the @)
  mentionSuggestions: async (id: string, q: string) =>
    (
      await api.get<{items: MentionSuggestion[]}>(`/public-trip/${id}/mention-suggestions`, {
        params: {q},
      })
    ).data.items,
  // report a comment: one report per user per comment, the writer is never told who sent it
  reportComment: async (id: string, commentId: string, reason: ReportReason, description?: string) =>
    (
      await api.post<{message: string}>(`/public-trip/${id}/comments/${commentId}/report`, {
        reason,
        ...(description ? {description} : {}),
      })
    ).data,
  // one public trip, read only (404: private, deleted or unknown)
  // (carries the like state of the post: likesCount and liked)
  getPublic: async (id: string): Promise<PublicTrip> => {
    const {tripDatas, likesCount, liked, saved, author, commentsCount, reaction, reactions} = (
      await api.get<{tripDatas: PublicTrip} & Partial<LikeState> & Partial<SaveState> & Pick<PublicTripCard, 'author' | 'commentsCount' | 'reaction' | 'reactions'>>(
        `/public-trip/${id}`,
      )
    ).data;
    return {
      ...tripDatas,
      likesCount,
      liked,
      saved,
      author,
      commentsCount,
      reaction,
      reactions,
    };
  },
  // who reacted to a public post (anyone reads), newest first, optionally one reaction only
  listReactions: async (
    id: string,
    params: {type?: ReactionType; page?: number; limit?: number} = {},
  ) =>
    (await api.get<ReactionsPage>(`/public-trip/${id}/reactions`, {params}))
      .data,
  // comments of a public post (anyone reads, signed in writes); the writer, the post's owner or an admin delete
  listComments: async (
    id: string,
    page = 1,
    sort: CommentSort = 'oldest',
  ) =>
    (
      await api.get<PostCommentsPage>(`/public-trip/${id}/comments`, {
        params: {page, sort},
      })
    ).data,
  // replies of one comment, oldest first
  listReplies: async (id: string, commentId: string, page = 1) =>
    (
      await api.get<PostCommentsPage>(
        `/public-trip/${id}/comments/${commentId}/replies`,
        {params: {page}},
      )
    ).data,
  // parentId: the comment this one replies to
  addComment: async (id: string, content: string, parentId?: string) =>
    (
      await api.post<{item: PostComment; commentsCount: number}>(
        `/public-trip/${id}/comments`,
        {content, parentId},
      )
    ).data,
  // only the writer edits a comment
  editComment: async (id: string, commentId: string, content: string) =>
    (
      await api.put<{item: PostComment}>(
        `/public-trip/${id}/comments/${commentId}`,
        {content},
      )
    ).data,
  // type: the reaction (like, love, haha...); none is a plain like
  likeComment: async (id: string, commentId: string, type?: ReactionType) =>
    (
      await api.post<CommentLikeState>(
        `/public-trip/${id}/comments/${commentId}/like`,
        type ? {type} : undefined,
      )
    ).data,
  unlikeComment: async (id: string, commentId: string) =>
    (
      await api.delete<CommentLikeState>(
        `/public-trip/${id}/comments/${commentId}/like`,
      )
    ).data,
  deleteComment: async (id: string, commentId: string) =>
    (
      await api.delete<{commentsCount: number}>(
        `/public-trip/${id}/comments/${commentId}`,
      )
    ).data,
  // like / unlike a public post; both answer with the real state
  likePublic: async (id: string, type?: ReactionType) =>
    (
      await (type
        ? api.post<LikeState>(`/public-trip/${id}/like`, {type})
        : api.post<LikeState>(`/public-trip/${id}/like`))
    ).data,
  unlikePublic: async (id: string) =>
    (await api.delete<LikeState>(`/public-trip/${id}/like`)).data,
  // save / unsave a public post to read later; both answer with the real state
  savePost: async (id: string) =>
    (await api.post<SaveState>(`/public-trip/${id}/save`)).data,
  unsavePost: async (id: string) =>
    (await api.delete<SaveState>(`/public-trip/${id}/save`)).data,
  // the user's own saved posts (private list; deleted / no longer public posts are left out)
  savedPosts: async (page: number) =>
    (await api.get<PublicTripsPage>('/user/saved-posts', {params: {page}})).data,
  // keep a private copy of a public trip (signed in)
  copyPublic: async (id: string) =>
    (await api.post<{tripId: string; nameTrip: string}>(`/public-trip/${id}/copy`)).data,
  // who can see the trip (owner only): "public" = anyone, read only; "private" = only the owner
  visibility: async (id: string) =>
    (await api.get<VisibilityStatus>(`/trip-plan/${id}/visibility`)).data,
  // owner only: text up to 500 characters; blank removes the description
  setDescription: async (id: string, description: string) =>
    (await api.put<{description: string}>(`/trip-plan/${id}/description`, {description})).data,
  setVisibility: async (id: string, visibility: TripVisibility) =>
    (await api.put<VisibilityStatus>(`/trip-plan/${id}/visibility`, {visibility})).data,
  // AI itinerary editing (owner only): propose changes (nothing saved), then apply the accepted proposal
  proposeAiEdit: async (id: string, instruction: string) =>
    (await api.post<{proposal: AiEditProposal}>(`/trip-plan/${id}/ai-edit`, {instruction})).data.proposal,
  // Accept: the server saves the proposal it stored (the client sends only its id)
  applyAiEdit: async (id: string, proposalId: string) =>
    (await api.post(`/trip-plan/${id}/ai-edit/apply`, {proposalId})).data,
  // Reject: the server forgets the proposal
  rejectAiEdit: async (id: string, proposalId: string) =>
    (await api.delete(`/trip-plan/${id}/ai-edit/${proposalId}`)).data,
  // AI regeneration of one day (owner only): propose a replacement (nothing saved), then apply it
  proposeDayRegeneration: async (id: string, dayId: string, instruction?: string) =>
    (await api.post<DayRegeneration>(`/trip-plan/${id}/day-regeneration`, {dayId, ...(instruction ? {instruction} : {})})).data,
  // Accept: the server saves the day it stored (the client sends only the proposal id)
  applyDayRegeneration: async (id: string, proposalId: string) =>
    (await api.post(`/trip-plan/${id}/day-regeneration/apply`, {proposalId})).data,
  // Reject: the server forgets the proposal
  rejectDayRegeneration: async (id: string, proposalId: string) =>
    (await api.delete(`/trip-plan/${id}/day-regeneration/${proposalId}`)).data,
  // AI route optimization of one day (owner only): propose an order (nothing saved), then apply it
  proposeRoute: async (id: string, dayId: string) =>
    (await api.post<RouteProposal>(`/trip-plan/${id}/route-optimization`, {dayId})).data,
  // Accept: the server saves the order it stored (the client sends only the proposal id)
  applyRoute: async (id: string, proposalId: string) =>
    (await api.post(`/trip-plan/${id}/route-optimization/apply`, {proposalId})).data,
  // Reject: the server forgets the proposal
  rejectRoute: async (id: string, proposalId: string) =>
    (await api.delete(`/trip-plan/${id}/route-optimization/${proposalId}`)).data,
  // AI budget estimate (owner only): an estimate, never an expense. null when none was made yet
  budgetEstimate: async (id: string, currency?: string) =>
    (
      await api.get<{estimate: BudgetEstimate | null}>(
        `/trip-plan/${id}/budget-estimate`,
        currency && currency !== 'VND' ? {params: {currency}} : undefined,
      )
    ).data.estimate,
  estimateBudget: async (id: string, body: {travelers: number; spendingLevel: SpendingLevel}) =>
    (await api.post<{estimate: BudgetEstimate}>(`/trip-plan/${id}/budget-estimate`, body)).data.estimate,
  // the user corrects amounts; the server recomputes the total
  updateBudgetEstimate: async (id: string, amounts: {key: BudgetCategoryKey; amount: number}[]) =>
    (await api.put<{estimate: BudgetEstimate}>(`/trip-plan/${id}/budget-estimate`, {categories: amounts})).data.estimate,
  // add one place to a day of the trip (owner only)
  addPlace: async (id: string, body: AddPlaceBody) =>
    (await api.post<AddPlaceResult>(`/trip-plan/${id}/places`, body)).data,
  // expense tracker (owner only): what the user really spent. Never changes the AI budget estimate
  expenses: async (id: string, filter: ExpenseFilter = {}) =>
    (await api.get<ExpenseList>(`/trip-plan/${id}/expenses`, {params: filter})).data,
  // currency (TRIP-006): also show every figure in that currency; VND / none: the report as it always was
  expenseSummary: async (id: string, currency?: string) =>
    (
      await api.get<ExpenseSummary>(
        `/trip-plan/${id}/expenses/summary`,
        currency && currency !== 'VND' ? {params: {currency}} : undefined,
      )
    ).data,
  addExpense: async (id: string, body: ExpenseInput) =>
    (await api.post<{expense: Expense}>(`/trip-plan/${id}/expenses`, body)).data.expense,
  updateExpense: async (id: string, expenseId: string, body: ExpenseInput) =>
    (await api.put<{expense: Expense}>(`/trip-plan/${id}/expenses/${expenseId}`, body)).data.expense,
  removeExpense: async (id: string, expenseId: string) =>
    (await api.delete(`/trip-plan/${id}/expenses/${expenseId}`)).data,
  // group expense splitting (TRIP-003): every member of the trip (owner, edit, view) takes part
  splitExpenses: async (id: string) =>
    (await api.get<SplitExpenseList>(`/trip-plan/${id}/split/expenses`)).data,
  addSplitExpense: async (id: string, body: SplitExpenseInput) =>
    (await api.post<{expense: SplitExpense}>(`/trip-plan/${id}/split/expenses`, body)).data.expense,
  updateSplitExpense: async (id: string, expenseId: string, body: SplitExpenseInput) =>
    (await api.put<{expense: SplitExpense}>(`/trip-plan/${id}/split/expenses/${expenseId}`, body)).data.expense,
  removeSplitExpense: async (id: string, expenseId: string) =>
    (await api.delete(`/trip-plan/${id}/split/expenses/${expenseId}`)).data,
  // who paid, who owes, who owes whom
  splitBalances: async (id: string) =>
    (await api.get<SplitOverview>(`/trip-plan/${id}/split/balances`)).data,
  // settlement history, newest first (undone payments included)
  settlements: async (id: string) =>
    (await api.get<{items: Settlement[]}>(`/trip-plan/${id}/split/settlements`)).data.items,
  // marks (a part of) a debt as paid; no money moves through the app
  settleDebt: async (id: string, body: SettlementInput) =>
    (await api.post<{settlement: Settlement}>(`/trip-plan/${id}/split/settlements`, body)).data.settlement,
  voidSettlement: async (id: string, settlementId: string) =>
    (await api.post<{settlement: Settlement}>(`/trip-plan/${id}/split/settlements/${settlementId}/void`)).data.settlement,

  // weather forecast (TRIP-005): everybody who can open the trip may read it. The AI suggestion only PROPOSES
  // (accept it with applyDayRegeneration)
  weather: async (id: string) => (await api.get<{weather: TripWeather}>(`/trip-plan/${id}/weather`)).data.weather,
  dayWeather: async (id: string, dayId: string) =>
    (await api.get<{weather: DayWeather}>(`/trip-plan/${id}/weather/days/${dayId}`)).data.weather,
  proposeWeatherSuggestion: async (id: string, dayId: string) =>
    (await api.post<WeatherSuggestion>(`/trip-plan/${id}/weather/ai-suggestion`, {dayId})).data,

  // packing list and travel checklist (TRIP-004): the list of the signed-in person (owner, edit and view members each have their own)
  packing: async (id: string) =>
    (await api.get<{packing: PackingList | null}>(`/trip-plan/${id}/packing`)).data.packing ?? null,
  createPacking: async (id: string) =>
    (await api.post<{packing: PackingList}>(`/trip-plan/${id}/packing`)).data.packing,
  deletePacking: async (id: string) => (await api.delete(`/trip-plan/${id}/packing`)).data,
  // AI suggestions put on the list; what the person added or packed stays
  generatePacking: async (id: string, body: PackingGenerateInput) =>
    (await api.post<PackingGenerateResult>(`/trip-plan/${id}/packing/generate`, body)).data,
  addPackingItem: async (id: string, body: PackingItemInput) =>
    (await api.post<{item: PackingItem; progress: PackingProgress}>(`/trip-plan/${id}/packing/items`, body)).data,
  updatePackingItem: async (id: string, itemId: string, body: Partial<PackingItemInput>) =>
    (await api.put<{item: PackingItem; progress: PackingProgress}>(`/trip-plan/${id}/packing/items/${itemId}`, body)).data,
  // marks / unmarks an item as packed
  setPackingItemPacked: async (id: string, itemId: string, packed: boolean) =>
    (await api.patch<{item: PackingItem; progress: PackingProgress}>(`/trip-plan/${id}/packing/items/${itemId}/packed`, {packed})).data,
  removePackingItem: async (id: string, itemId: string) =>
    (await api.delete<{progress: PackingProgress}>(`/trip-plan/${id}/packing/items/${itemId}`)).data,
  addPackingCategory: async (id: string, name: string) =>
    (await api.post<{packing: PackingList}>(`/trip-plan/${id}/packing/categories`, {name})).data.packing,
  renamePackingCategory: async (id: string, categoryId: string, name: string) =>
    (await api.put<{packing: PackingList}>(`/trip-plan/${id}/packing/categories/${categoryId}`, {name})).data.packing,
  // the items of a deleted category move to "other"
  removePackingCategory: async (id: string, categoryId: string) =>
    (await api.delete<{packing: PackingList}>(`/trip-plan/${id}/packing/categories/${categoryId}`)).data.packing,

  // personal notes of the trip (owner only; nobody else can read or change them)
  notes: async (id: string) =>
    (await api.get<{notes: TripNote[]}>(`/trip-plan/${id}/notes`)).data.notes,
  addNote: async (id: string, content: string) =>
    (await api.post<{note: TripNote}>(`/trip-plan/${id}/notes`, {content})).data.note,
  updateNote: async (id: string, noteId: string, content: string) =>
    (await api.put<{note: TripNote}>(`/trip-plan/${id}/notes/${noteId}`, {content})).data.note,
  removeNote: async (id: string, noteId: string) =>
    (await api.delete(`/trip-plan/${id}/notes/${noteId}`)).data,
};

export type TripVisibility = 'public' | 'private';

// A plan shared as a post of the Travel Community (the post is the public plan itself)
export const MAX_POST_LENGTH = 1000;
// Who sees a post: everybody, the owner's followers, or only the owner
export const AUDIENCES = ['public', 'followers', 'only_me'] as const;
export type PostAudience = (typeof AUDIENCES)[number];

export interface TripPost {
  isPosted: boolean;
  visibility: TripVisibility;
  // who sees the post; null while the plan is not a post
  audience?: PostAudience | null;
  content: string;
  images?: string[];
  postedAt: string | null;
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

// Reviews of a destination (a province): 1-5 stars and a comment, one review per user per destination
export const MAX_REVIEW_LENGTH = 1000;
export interface ReviewSummary {
  // average of all the ratings (one decimal), null while there is no review
  average: number | null;
  count: number;
}
export interface Review {
  _id: string;
  destination: string;
  rating: number;
  content: string;
  createdAt: string;
  updatedAt: string;
  author: {_id: string; username: string; image: string | null};
  // written by the signed-in user (the only one who may edit or delete it)
  mine: boolean;
}
export interface ReviewsPage {
  destination: string;
  summary: ReviewSummary;
  page: number;
  limit: number;
  total: number;
  items: Review[];
  // the user's own review of this destination, wherever it is in the list
  myReview: Review | null;
}
export interface ReviewResult {
  review: Review;
  summary: ReviewSummary;
}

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
  // TRIP-006: the same estimate converted for display when a currency was asked for (the VND amounts never change)
  display?: DisplayCurrencyInfo & {total: number; categories: {key: BudgetCategoryKey; amount: number}[]};
}

// TRIP-006: multi-currency. The ledger currency is VND: every expense keeps its amount in whole VND next to the amount
// the user really paid and the rate of the day it was recorded.
export interface RateProvider {
  name: string;
  url: string;
}
// 1 unit of `from` in `to`; updatedAt: when the PROVIDER computed it; stale: the last stored rates are shown
export interface ExchangeRate {
  from: string;
  to: string;
  rate: number;
  inverseRate: number;
  updatedAt: string | null;
  fetchedAt: string | null;
  stale: boolean;
  provider: RateProvider | null;
}
export interface TripCurrency {
  tripId: string;
  currency: string;
  decimals: number;
  ledgerCurrency: string;
}
export interface DisplayCurrencyInfo {
  currency: string;
  decimals: number;
  rate: ExchangeRate;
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
  amount: number;
  category: ExpenseCategory;
  // yyyy-mm-dd
  date: string;
  location: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  // TRIP-006: what was really paid and the rate of the day it was recorded (VND per 1 unit, never changed later).
  // Missing on an expense saved before multi-currency: it was paid in VND.
  currency?: string;
  originalAmount?: number;
  exchangeRate?: number;
  rateAt?: string | null;
  rateSource?: string;
  // the amount in the currency a report was asked in
  displayAmount?: number;
}
export interface ExpenseList {
  currency: string;
  total: number;
  expenses: Expense[];
  tripCurrency?: string;
  display?: DisplayCurrencyInfo & {total: number};
}
export interface ExpenseInput {
  name: string;
  amount: number;
  // TRIP-006: the currency of `amount`; missing: VND (or the expense's own when editing)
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
  // TRIP-006: the same report in another currency (every line converted on its own, so the columns add up)
  display?: DisplayCurrencyInfo & {
    total: number;
    budget: {total: number} | null;
    remaining: number | null;
    byCategory: {key: ExpenseCategory; spent: number}[];
    byDay: {date: string; total: number}[];
    comparison: ExpenseSummary['comparison'];
  };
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
}

export const MAX_PLACES_PER_DAY = 10;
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

export const MAX_RECOMMEND_QUERY_LENGTH = 500;
export const MAX_RECOMMEND_BUDGET_LENGTH = 50;

export interface RecommendParams {
  query: string;
  interests: string[];
  region: string;
  budget: string;
}
// A destination the app itself has data for (home page destination + its videos)
export interface RecommendPlace {
  id: string;
  title: string;
  location: string;
  imageUrl: string;
  videos: {id: string; title: string; youtubeLink: string; thumbnail: string}[];
}
export interface Recommendation {
  name: string;
  province: string;
  description: string;
  reason: string;
  // false: only the AI suggested it (not verified by the app), no place data
  inApp: boolean;
  place?: RecommendPlace;
}
export interface RecommendResult {
  recommendations: Recommendation[];
  // the saved copy in the history; null when the AI found nothing
  historyId: string | null;
  message: string;
}
// "draft": not used yet, "created": a plan was started from it
export type SearchStatus = 'draft' | 'created';
export interface SearchSummary {
  id: string;
  query: string;
  interests: string[];
  region: string;
  budget: string;
  count: number;
  names: string[];
  status: SearchStatus;
  tripId?: string;
  createdAt: string;
}
export interface SearchDetail extends SearchSummary {
  recommendations: Recommendation[];
}

// exchange rates (TRIP-006): the backend asks the provider and caches; the app never holds a rate
export const currencyApi = {
  list: async () => {
    const {data} = await api.get<{base: string; currencies: Currency[]}>('/currency/currencies');
    registerCurrencies(data.currencies);
    return data.currencies;
  },
  rate: async (from: string, to: string) =>
    (await api.get<{rate: ExchangeRate}>('/currency/rate', {params: {from, to}})).data.rate,
  tripCurrency: async (tripId: string) => (await api.get<TripCurrency>(`/trip-plan/${tripId}/currency`)).data,
  setTripCurrency: async (tripId: string, currency: string) =>
    (await api.put<TripCurrency>(`/trip-plan/${tripId}/currency`, {currency})).data,
};

export const destinationsApi = {
  // AI suggestions: the answer is kept in the history, no trip is touched
  recommend: async (params: RecommendParams) =>
    (
      await api.post<RecommendResult>('/destinations/recommend', {
        query: params.query.trim(),
        interests: params.interests,
        region: params.region.trim(),
        budget: params.budget.trim(),
      })
    ).data,
  // the user's earlier suggestions (newest first)
  history: async () =>
    (await api.get<{items: SearchSummary[]}>('/destinations/history')).data
      .items,
  open: async (id: string) =>
    (await api.get<{search: SearchDetail}>(`/destinations/history/${id}`)).data
      .search,
  // "created": the user started a plan from it
  setStatus: async (id: string, status: SearchStatus, tripId?: string) =>
    (
      await api.patch(`/destinations/history/${id}`, {
        status,
        ...(tripId && {tripId}),
      })
    ).data,
  remove: async (id: string) =>
    (await api.delete(`/destinations/history/${id}`)).data,
};

export const MAX_NOTE_LENGTH = 2000;

export const MAX_AI_EDIT_LENGTH = 500;
// A day of an AI proposal for a trip (only a preview until the user accepts it)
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

// What the AI proposed: kept on the server under this id until the user accepts or rejects it
export interface AiEditProposal {
  id: string;
  days: AiEditDay[];
}
// kept: a completed place the AI left out, put back because its photo and points are already earned
export interface AiEditDay {
  title: string;
  activities: {name_location: string; challenge_summary: string; level_of_difficult: number; province?: string; kept?: boolean}[];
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

// ---- weather forecast (TRIP-005) ----------------------------------------------------------------------
export type WeatherCondition =
  | 'clear' | 'mostly_clear' | 'partly_cloudy' | 'overcast' | 'fog' | 'drizzle' | 'showers'
  | 'rain' | 'heavy_rain' | 'snow' | 'thunderstorm' | 'unknown';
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
  location: {name: string; latitude: number; longitude: number; timezone: string} | null;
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
// accepted through the day-regeneration apply), with the forecast it was based on
export interface WeatherSuggestion extends DayRegeneration {
  weather: {mode: 'indoor' | 'outdoor' | 'balanced'; day: WeatherDay; provider: {name: string; url: string}};
}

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
export interface PublicTripCard {
  _id: string;
  // likes of the post and whether the signed-in user liked it
  likesCount?: number;
  liked?: boolean;
  reaction?: ReactionType | null;
  reactions?: ReactionCounts;
  // whether the signed-in user saved the post (read later)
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
  // who posted it (public profile card); null when the account is gone
  author?: {id: string; fullname: string; image: string} | null;
  // photos chosen for the post (urls of the owner's own uploads) and how many comments it has
  postImages?: string[];
  commentsCount?: number;
  // who sees the post (missing: everybody) and whether the signed-in viewer wrote it
  postAudience?: PostAudience;
  mine?: boolean;
}

// A comment on a post; canDelete: the viewer is its writer, the post's owner or an admin
export const MAX_POST_IMAGES = 5;
export const MAX_COMMENT_LENGTH = 500;
export type CommentSort = 'relevant' | 'newest' | 'oldest';
export interface CommentLikeState {
  liked: boolean;
  likesCount: number;
  reaction?: ReactionType | null;
  reactions?: ReactionCounts;
}
export interface PostComment {
  _id: string;
  parentId?: string | null;
  content: string;
  createdAt: string;
  editedAt?: string | null;
  author: {id: string; fullname: string; image: string} | null;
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
  mentions?: {id: string; username: string}[];
}
// An account suggested while typing "@..."
export interface MentionSuggestion {
  id: string;
  username: string;
  fullname: string;
  image: string;
}
export interface ReactionPerson {
  type: ReactionType;
  author: {id: string; fullname: string; image: string} | null;
}
export interface ReactionsPage {
  type: ReactionType | null;
  page: number;
  limit: number;
  total: number;
  reactions: ReactionCounts;
  items: ReactionPerson[];
}
export interface PostCommentsPage {
  page: number;
  limit: number;
  total: number;
  items: PostComment[];
}
export interface PublicTripsPage {
  // the keyword of the search (empty: the plain list)
  q?: string;
  page: number;
  limit: number;
  total: number;
  items: PublicTripCard[];
}
// What anyone sees of a public trip: the plan only (no owner, progress or photos)
export interface PublicTrip extends Omit<PublicTripCard, '_id'> {
  dataTripDays: {
    title: string;
    date: string;
    transportCost?: number;
    foodCost?: number;
    otherCost?: number;
    challenges: {_id: string; challengeSummary: string; location?: string; points: number}[];
  }[];
}

export interface VisibilityStatus {
  visibility: TripVisibility;
  // web page of a public trip (null: private, or the backend does not know WEB_URL)
  publicUrl?: string | null;
}

export interface ShareStatus {
  isShared: boolean;
  permission: 'view' | null;
  shareToken: string | null;
  // full link when the backend knows the web address (WEB_URL), else null
  shareUrl: string | null;
  sharedAt: string | null;
}

export const rankingApi = {
  get: async (period: 'weekly' | 'monthly' | 'highest') =>
    (
      await api.get<{dataRanks?: RankItem[]}>(
        period === 'highest'
          ? '/rankings/rankingUserHighest'
          : `/rankings/${period}`,
      )
    ).data.dataRanks ?? [],
};

export const contentApi = {
  home: async () => (await api.get<HomeContent>('/home')).data,
  videos: async () => (await api.get<VideoItem[]>('/videos')).data,
};

export const CHAT_SUCCESS = 'Send message successfully';
export const CHAT_ERROR = 'Đã xảy ra lỗi trong quá trình gửi tin nhắn, thử lại';

export const chatApi = {
  send: async (message: string, idChat: string | null) =>
    (await api.post<SendMessageResponse>('/chat', {message, idChat})).data,
  // the user's conversations, most recent first
  list: async () =>
    (await api.get<{data: ChatSummary[]}>('/chat')).data.data ?? [],
  // messages of one conversation, oldest first
  messages: async (id: string): Promise<ChatMessageDto[]> => {
    const body = (
      await api.get<{
        messages?: ChatMessageDto[];
        questions?: {content: string; createdAt: string}[];
        responses?: {content: string; createdAt: string}[];
      }>(`/chat/${id}`)
    ).data;
    if (body.messages) {return body.messages;}
    return [
      ...(body.questions ?? []).map(q => ({
        role: 'user' as const,
        text: q.content,
        createdAt: q.createdAt,
      })),
      ...(body.responses ?? []).map(r => ({
        role: 'model' as const,
        text: r.content,
        createdAt: r.createdAt,
      })),
    ].sort((x, y) => +new Date(x.createdAt) - +new Date(y.createdAt));
  },
  remove: async (id: string) => (await api.delete(`/chat/${id}`)).data,
};

export interface Announcement {
  id: string;
  title: string;
  message: string;
  // system = required notice; the other types can be turned off per account
  category?: 'system' | 'updates' | 'tips' | 'promotions';
  publishAt?: string;
}

// Optional notification types of an account (same as the backend). "system" notices are required:
// always sent, never switchable.
export const ANNOUNCEMENT_NOTIFICATION_TYPES = ['updates', 'tips', 'promotions'] as const;
// community activity (COMMUNITY-010): likes, comments, replies, follows, mentions, other interactions
export const ACTIVITY_NOTIFICATION_TYPES = ['likes', 'comments', 'replies', 'follows', 'mentions', 'interactions'] as const;
export const OPTIONAL_NOTIFICATION_TYPES = [...ANNOUNCEMENT_NOTIFICATION_TYPES, ...ACTIVITY_NOTIFICATION_TYPES] as const;
export type NotificationType = (typeof OPTIONAL_NOTIFICATION_TYPES)[number];
export type NotificationPreferences = Record<NotificationType, boolean>;
export interface NotificationPreferencesState {
  preferences: NotificationPreferences;
  mandatory: string[];
}

// Travel preferences the AI personalizes with (same groups, options and limits as the backend)
export const PREFERENCE_OPTIONS = {
  categories: ['nature', 'food', 'culture', 'shopping', 'discovery'],
  travelStyles: ['relaxation', 'adventure', 'cultural', 'family', 'romantic', 'backpacking', 'luxury', 'foodie'],
  cuisines: ['vietnamese', 'streetFood', 'seafood', 'vegetarian', 'cafe', 'bbq', 'asian', 'western'],
  activities: ['swimming', 'hiking', 'camping', 'photography', 'sightseeing', 'nightlife', 'museums', 'festivals', 'spa'],
  destinationTypes: ['beach', 'mountain', 'island', 'city', 'countryside', 'ancientTown', 'nationalPark', 'waterfall'],
} as const;
export type PreferenceGroup = keyof typeof PREFERENCE_OPTIONS;
export const PREFERENCE_GROUPS = Object.keys(PREFERENCE_OPTIONS) as PreferenceGroup[];
// i18n namespace of the option labels of each group: profile.preferences.<labelKey>.<option>
export const PREFERENCE_LABEL_KEYS: Record<PreferenceGroup, string> = {
  categories: 'category',
  travelStyles: 'travelStyle',
  cuisines: 'cuisine',
  activities: 'activity',
  destinationTypes: 'destinationType',
};
export const MAX_PREFERENCE_NOTES = 300;
export type PreferenceSelection = Record<PreferenceGroup, string[]>;
export interface TravelPreferences extends PreferenceSelection {
  notes: string;
  updatedAt: string | null;
  // the user passed on the setup step (only while nothing is saved)
  skipped?: boolean;
}
export const emptySelection = (): PreferenceSelection => ({
  categories: [],
  travelStyles: [],
  cuisines: [],
  activities: [],
  destinationTypes: [],
});
// the selection part of what is stored (groups missing from an older answer are empty)
export const selectionOf = (
  preferences?: Partial<PreferenceSelection> | null,
): PreferenceSelection => ({
  ...emptySelection(),
  ...Object.fromEntries(
    PREFERENCE_GROUPS.map(group => [group, preferences?.[group] ?? []]),
  ),
});
export const hasSelection = (selection: PreferenceSelection) =>
  PREFERENCE_GROUPS.some(group => selection[group].length > 0);
// First-time setup: asked once after sign-in while nothing is saved and the step was not skipped
export const needsPreferencesSetup = (
  preferences?: Partial<TravelPreferences> | null,
) =>
  !!preferences &&
  !hasSelection(selectionOf(preferences)) &&
  !preferences.notes &&
  !preferences.skipped;

export const profileApi = {
  update: async (data: {
    fullname: string;
    email?: string;
    phone: string;
    address: string;
    image: string;
  }) => (await api.post('/user/profile', data)).data,
  preferences: async () =>
    (await api.get<{preferences: TravelPreferences}>('/user/preferences')).data.preferences,
  savePreferences: async (data: PreferenceSelection & {notes: string}) =>
    (await api.put<{message: string; preferences: TravelPreferences}>('/user/preferences', data)).data,
  deletePreferences: async () =>
    (await api.delete<{message: string; preferences: TravelPreferences}>('/user/preferences')).data,
  // "Skip for now" on the preferences step
  skipPreferences: async () =>
    (await api.post<{message: string; preferences: TravelPreferences}>('/user/preferences/skip')).data,
  notifications: async () =>
    (await api.get<Announcement[]>('/announcements')).data ?? [],
  // which optional notification types the account receives
  notificationPreferences: async () =>
    (await api.get<NotificationPreferencesState>('/user/notification-preferences')).data,
  saveNotificationPreferences: async (changes: Partial<NotificationPreferences>) =>
    (await api.put<NotificationPreferencesState & {message: string}>('/user/notification-preferences', changes)).data,
};

// Schedule reminders of the signed-in user: the notification center (history, badge, read, delete)
// and the reminder settings. All of them concern the caller's own account.
export const reminderApi = {
  list: async (page = 1, limit = 20, unread = false) =>
    (await api.get<ReminderPage>('/notifications', {params: {page, limit, ...(unread ? {unread: true} : {})}})).data,
  unread: async () =>
    (await api.get<{unreadCount: number}>('/notifications/unread-count')).data.unreadCount,
  markRead: async (id: string) =>
    (await api.patch<{notification: ReminderNotification; unreadCount: number}>(`/notifications/${id}/read`)).data,
  markUnread: async (id: string) =>
    (await api.patch<{notification: ReminderNotification; unreadCount: number}>(`/notifications/${id}/unread`)).data,
  markAllRead: async () =>
    (await api.post<{unreadCount: number}>('/notifications/read-all')).data,
  remove: async (id: string) =>
    (await api.delete<{unreadCount: number}>(`/notifications/${id}`)).data,
  clear: async () =>
    (await api.delete<{unreadCount: number}>('/notifications')).data,
  settings: async () =>
    (await api.get<ReminderSettingsState>('/notifications/reminder-settings')).data,
  saveSettings: async (changes: ReminderSettingsChange) =>
    (await api.put<ReminderSettingsState & {message: string}>('/notifications/reminder-settings', changes)).data,
};

// Public profile of another account and the follow state of the signed-in user
export interface CommunityUser {
  id: string;
  fullname: string;
  image?: string;
  experience: number;
  isSelf: boolean;
  following: boolean;
  followersCount: number;
  followingCount: number;
  // activity numbers computed by the server; trips / favorites only for the owner (private data)
  stats?: {
    trips?: number;
    posts: number;
    favorites?: number;
    followers: number;
    following: number;
  };
}
export interface FollowState {
  message: string;
  following: boolean;
  followersCount: number;
  followingCount: number;
}

// One result of the people search: what a profile card shows, nothing private
export interface PersonCard {
  id: string;
  fullname: string;
  image?: string;
  experience: number;
  followersCount: number;
  following: boolean;
}
export interface PeoplePage {
  items: PersonCard[];
  page: number;
  limit: number;
  total: number;
}

// which list of an account: who follows it, or whom it follows
export type FollowKind = 'followers' | 'following';

export const communityApi = {
  // one page of who follows an account / whom it follows (id or "me")
  follows: async (id: string, kind: FollowKind, page = 1) =>
    (await api.get<PeoplePage>(`/user/${id}/${kind}`, {params: {page, limit: 10}})).data,
  searchPeople: async (q: string, page = 1) =>
    (await api.get<PeoplePage>('/user/search', {params: {q, page, limit: 10}})).data,
  profile: async (id: string) =>
    (await api.get<{user: CommunityUser}>(`/user/${id}/profile`)).data.user,
  follow: async (id: string) =>
    (await api.post<FollowState>(`/user/${id}/follow`)).data,
  unfollow: async (id: string) =>
    (await api.delete<FollowState>(`/user/${id}/follow`)).data,
};

// Reviews of a destination: public to read, one review per user per destination, only the author edits / deletes
export const reviewsApi = {
  list: async (destination: string, page: number) =>
    (
      await api.get<ReviewsPage>('/destination-reviews', {
        params: {destination, page},
      })
    ).data,
  create: async (destination: string, rating: number, content: string) =>
    (
      await api.post<ReviewResult>('/destination-reviews', {
        destination,
        rating,
        content,
      })
    ).data,
  update: async (id: string, rating: number, content: string) =>
    (
      await api.put<ReviewResult>(`/destination-reviews/${id}`, {
        rating,
        content,
      })
    ).data,
  remove: async (id: string) =>
    (
      await api.delete<{summary: ReviewSummary}>(
        `/destination-reviews/${id}`,
      )
    ).data,
};

export interface RecentDestination {
  id: string;
  destination: string;
  viewedAt: string;
}

// Recent destinations: the places the user opened lately (private, newest visit first, one per place)
export const recentApi = {
  // records a visit (a repeat visit only moves the place to the top)
  record: async (destination: string) =>
    (await api.post<{message: string}>('/recent-destinations', {destination}))
      .data,
  list: async () =>
    (
      await api.get<{limit: number; items: RecentDestination[]}>(
        '/recent-destinations',
      )
    ).data,
  remove: async (id: string) =>
    (await api.delete<{message: string}>(`/recent-destinations/${id}`)).data,
  clear: async () =>
    (await api.delete<{message: string}>('/recent-destinations')).data,
};

export interface SearchHistoryEntry {
  id: string;
  keyword: string;
  searchedAt: string;
}

// Search history of the Explore search: the keywords the user searched lately (private, newest
// first, one entry per keyword, at most 20 kept by the server)
export const searchHistoryApi = {
  // records a search (a repeat only moves the keyword to the top); 400 for an empty / invalid keyword
  record: async (keyword: string) =>
    (await api.post<{message: string}>('/search-history', {keyword})).data,
  list: async () =>
    (
      await api.get<{limit: number; items: SearchHistoryEntry[]}>(
        '/search-history',
      )
    ).data,
  remove: async (id: string) =>
    (await api.delete<{message: string}>(`/search-history/${id}`)).data,
  clear: async () =>
    (await api.delete<{message: string}>('/search-history')).data,
};

// ---- UX-006 Global search: one keyword over trips, posts, people and places ----
export type SearchType = 'all' | 'trips' | 'posts' | 'users' | 'places';
export type SearchGroup = Exclude<SearchType, 'all'>;
export const SEARCH_TYPES: SearchType[] = ['all', 'trips', 'posts', 'users', 'places'];
export const SEARCH_GROUPS: SearchGroup[] = ['trips', 'posts', 'users', 'places'];
export const SEARCH_PAGE_SIZE = 10;
export const MIN_SEARCH = 2;

export interface TripHit {
  id: string;
  nameTrip: string;
  location: string;
  imageUrl: string;
  visibility: 'private' | 'public';
  description: string;
  role: 'owner' | 'edit' | 'view';
}
export interface PostHit {
  id: string;
  nameTrip: string;
  location: string;
  content: string;
  image: string;
  author: {id: string; fullname: string; image: string} | null;
  mine: boolean;
}
export interface UserHit {
  id: string;
  fullname: string;
  username: string;
  image: string;
  experience: number;
  following: boolean;
}
export interface PlaceHit {
  id: string;
  source: 'destination' | 'trip';
  name: string;
  city: string;
  country: string;
  kind: string;
  imageUrl?: string;
  tripId?: string;
  tripName?: string;
  tripAccess?: 'own' | 'member' | 'public';
}
export interface HitsByGroup {
  trips: TripHit;
  posts: PostHit;
  users: UserHit;
  places: PlaceHit;
}
export interface SearchResponse {
  q: string;
  type: SearchType;
  page: number;
  limit: number;
  counts: Partial<Record<SearchGroup, number>>;
  groups: {[G in SearchGroup]?: {items: HitsByGroup[G][]; total: number}};
}
export interface SearchSuggestion {
  type: SearchGroup;
  id: string;
  label: string;
  subtitle: string;
}

export const globalSearchApi = {
  search: async (q: string, type: SearchType = 'all', page = 1) =>
    (
      await api.get<SearchResponse>('/search', {
        params: {q, type, page, limit: SEARCH_PAGE_SIZE},
      })
    ).data,
  suggest: async (q: string) =>
    (await api.get<{items: SearchSuggestion[]}>('/search/suggest', {params: {q}}))
      .data.items,
  popular: async () =>
    (await api.get<{items: {keyword: string}[]}>('/search/popular')).data.items,
};

export const challengeApi = {
  checkProgress: async (chaId: string, lat: number, lng: number) =>
    (
      await api.post<{distance: number; message: string}>(
        '/challenge/checkProgress',
        {chaId, lat, lng},
      )
    ).data,
  complete: async (chaId: string, imageUrl: string) =>
    (await api.post('/challenge/updateProgress', {chaId, imageUrl})).data,
};

const withRole = ({
  tripDatas,
  role,
}: {
  tripDatas: TripDetail;
  role?: TripRole;
}): TripDetail => (role ? {...tripDatas, role} : tripDatas);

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
  role: TripRole | 'admin';
  // the caller's own id (null for an admin)
  me: string | null;
  owner: TripPerson & {role: 'owner'};
  members: TripMember[];
  maxMembers: number;
}
// TRIP-002: lifecycle of an invitation to a trip
export type InvitationStatus = 'pending' | 'accepted' | 'declined' | 'revoked' | 'expired';
// an invitation as the owner sees it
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
  actor: TripPerson | null;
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

// ---- Group expense splitting (TRIP-003) ----
// An expense paid by one member and divided among some members (equal, or an amount for each person).
export const SPLIT_TYPES = ['equal', 'custom'] as const;
export type SplitType = (typeof SPLIT_TYPES)[number];
export const MAX_SETTLEMENT_NOTE = 200;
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
// `participants`: ids for an equal split, { userId, amount } for a custom one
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
  debts: SplitDebt[];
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

// ---- AI-008 Live Travel Copilot (routes/travelAssistantRoutes.js) ----

export interface CopilotTripSummary {
  id: string;
  name: string;
  location: string;
}
export interface CopilotConversation {
  id: string;
  tripPlanId: string;
  title: string;
  // the day the questions are about ("YYYY-MM-DD"), null = the whole trip
  selectedDate: string | null;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
  // false when the person can no longer open the trip: `trip` is null and the chat cannot go on
  tripAccessible: boolean;
  trip: CopilotTripSummary | null;
}
// An item of the itinerary a question or an answer points at (the ids are the real ones of the trip)
export interface CopilotReference {
  type: 'day' | 'activity';
  id: string;
  ref: string;
  day: number;
  date: string | null;
  label: string;
  dayId?: string;
  destination?: string | null;
}
export interface CopilotRecommendation {
  title: string;
  // why it fits this traveler
  why: string;
  ref: CopilotReference | null;
  // a fallback option
  alternative: boolean;
}
// What the AI was given: VERIFIED (it comes from the trip, the traveler or a provider)
export interface CopilotSource {
  type: 'itinerary' | 'preferences' | 'weather';
  label?: string;
  provider?: string;
}
export interface CopilotMessageMetadata {
  date?: string | null;
  // user messages: what the traveler pointed at
  references?: CopilotReference[];
  // assistant messages
  structured?: boolean;
  grounded?: boolean;
  sources?: CopilotSource[];
  recommendations?: CopilotRecommendation[];
  // what the AI itself assumed: NOT verified
  assumptions?: string[];
  context?: {days?: number; activities?: number; truncated?: boolean; historyMessages?: number};
}
export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  metadata: CopilotMessageMetadata;
  createdAt: string;
}
export interface CopilotItineraryDay {
  id: string;
  number: number;
  date: string | null;
  title: string;
  activities: {id: string; name: string; location: string | null}[];
}
// GET /travel-assistant/trips/:id/context: the trip and what a message can point at
export interface CopilotTripContext {
  trip: {id: string; name: string; location: string; startDate: string | null; endDate: string | null};
  role: 'owner' | 'edit' | 'view';
  itinerary: {days: CopilotItineraryDay[]; omittedDays: number};
}
export interface CopilotSendInput {
  message: string;
  // a day of the trip, null = the whole trip, undefined = keep the conversation's day
  date?: string | null;
  // today where the traveler is ("YYYY-MM-DD"), so "tomorrow" means what they mean
  today?: string;
  references?: {type: 'day' | 'activity'; id: string}[];
}
export interface CopilotExchange {
  conversation: CopilotConversation;
  userMessage: CopilotMessage;
  assistantMessage: CopilotMessage;
}
// limits of the backend (a longer message / name is refused)
export const COPILOT_MAX_MESSAGE = 1000;
export const COPILOT_MAX_REFERENCES = 5;
export const COPILOT_MAX_TITLE = 120;

export const travelAssistantApi = {
  tripContext: async (tripPlanId: string) =>
    (await api.get<CopilotTripContext>(`/travel-assistant/trips/${tripPlanId}/context`)).data,
  list: async (tripPlanId?: string) =>
    (
      await api.get<{conversations: CopilotConversation[]}>('/travel-assistant/conversations', {
        params: tripPlanId ? {tripPlanId} : undefined,
      })
    ).data.conversations ?? [],
  create: async (input: {tripPlanId: string; date?: string | null; title?: string}) =>
    (await api.post<{conversation: CopilotConversation}>('/travel-assistant/conversations', input)).data.conversation,
  get: async (id: string) =>
    (
      await api.get<{conversation: CopilotConversation; messages: CopilotMessage[]}>(
        `/travel-assistant/conversations/${id}`,
      )
    ).data,
  rename: async (id: string, title: string) =>
    (await api.patch<{conversation: CopilotConversation}>(`/travel-assistant/conversations/${id}`, {title})).data
      .conversation,
  remove: async (id: string) => (await api.delete(`/travel-assistant/conversations/${id}`)).data,
  send: async (id: string, input: CopilotSendInput): Promise<CopilotExchange> => {
    const body = (await api.post<CopilotExchange>(`/travel-assistant/conversations/${id}/messages`, input)).data;
    return {conversation: body.conversation, userMessage: body.userMessage, assistantMessage: body.assistantMessage};
  },
};

// ---- AI-009 AI Travel Disruption Recovery Assistant ----------------------------------------------------------
export const DISRUPTION_CATEGORIES = [
  'flight',
  'transport',
  'attraction_closure',
  'missed_reservation',
  'schedule_change',
  'personal',
  'other',
] as const;
export type DisruptionCategory = (typeof DISRUPTION_CATEGORIES)[number];
export type DisruptionStatus = 'reported' | 'analyzed' | 'options_ready' | 'applying' | 'applied' | 'undone';
export type RecoveryScenario = 'minor_adjust' | 'replace' | 'move' | 'skip';

export interface ImpactAnalysis {
  summary: string;
  affected: {
    activityId: string;
    day: number;
    name: string;
    impact: 'blocked' | 'delayed' | 'at_risk';
    explanation: string;
    completed: boolean;
  }[];
  subsequent: {activityId: string; day: number; name: string}[];
  dependencies: {from: string; to: string; reason: string}[];
  conflicts: string[];
  remainingTime: string;
  remainingDays: number;
  verify: string[];
}

export interface Disruption {
  id: string;
  tripPlanId: string;
  reportedBy: string;
  category: DisruptionCategory;
  customCategory: string;
  description: string;
  affectedActivityIds: string[];
  date: string | null;
  expectedDelayMinutes: number | null;
  attachments: string[];
  status: DisruptionStatus;
  analysis?: ImpactAnalysis | null;
  createdAt: string;
}

export interface PreviewDay {
  dayId: string;
  number: number;
  date: string | null;
  title: string;
  before: {id: string; name: string}[];
  after: {id: string; name: string; change: 'moved_in' | 'replaced' | null}[];
}

export interface ProposedChange {
  type: 'move' | 'skip' | 'replace' | 'reorder';
  // the place that changes (not for a reorder, which is about a whole day)
  name?: string;
  day: number | null;
  toDay?: number | null;
  replacement?: {name: string};
}

export interface RecoverySuggestion {
  id: string;
  scenario: RecoveryScenario;
  title: string;
  impactSummary: string;
  proposedChanges: ProposedChange[];
  timeImpactMinutes: number | null;
  // the app has no reliable price source: always null for now
  additionalCost: null;
  pros: string[];
  cons: string[];
  verify: string[];
  status: 'proposed' | 'applied' | 'undone';
  stale: boolean;
  applicable: boolean;
  preview: PreviewDay[] | null;
}

export interface RecoveryHistoryEntry {
  id: string;
  appliedBy: string;
  appliedAt: string;
  undoneAt: string | null;
  undoneBy: string | null;
  days: PreviewDay[];
}

export interface DisruptionDetail {
  disruption: Disruption;
  suggestions: RecoverySuggestion[];
  history: RecoveryHistoryEntry[];
  canEdit: boolean;
}

export interface DisruptionReport {
  category: DisruptionCategory;
  customCategory?: string;
  description: string;
  affectedActivityIds: string[];
  date: string | null;
  expectedDelayMinutes: number | null;
  attachments: string[];
}

// Only apply and undo change the trip, and both send `confirm`.
export const disruptionApi = {
  list: async (tripId: string) =>
    (await api.get<{disruptions: Disruption[]; canEdit: boolean}>(`/trips/${tripId}/disruptions`)).data,
  report: async (tripId: string, input: DisruptionReport) =>
    (await api.post<{disruption: Disruption}>(`/trips/${tripId}/disruptions`, input)).data.disruption,
  get: async (id: string) => (await api.get<DisruptionDetail>(`/disruptions/${id}`)).data,
  analyze: async (id: string) => (await api.post<DisruptionDetail>(`/disruptions/${id}/analyze`)).data,
  recoveryOptions: async (id: string) => (await api.post<DisruptionDetail>(`/disruptions/${id}/recovery-options`)).data,
  apply: async (id: string, suggestionId: string) =>
    (await api.post<DisruptionDetail>(`/disruptions/${id}/apply`, {suggestionId, confirm: true})).data,
  undo: async (id: string) => (await api.post<DisruptionDetail>(`/disruptions/${id}/undo`, {confirm: true})).data,
};

// ---- AI-010 AI Food & Menu Intelligence ------------------------------------------------------------------------

export const PREFERENCE_TYPES = ['vegetarian', 'vegan', 'halal', 'gluten_free', 'dairy_free'] as const;
export type PreferenceType = (typeof PREFERENCE_TYPES)[number];

export interface FoodPreferences {
  preferenceType: PreferenceType[];
  excludedIngredients: string[];
}

export interface CompatibilityReason {
  preference: PreferenceType | 'excluded';
  term?: string;
  ingredient: string;
  // "menu": printed on the menu; "inferred": the AI's estimate
  source: 'menu' | 'inferred';
  certainty: 'likely' | 'possible' | null;
  needsCertification?: boolean;
}

export interface FoodIngredient {
  name: string;
  certainty?: 'likely' | 'possible';
}

// "no_conflict_found" is not a guarantee: the app never says a dish is safe.
export interface DishInfo {
  name: string;
  translatedName: string;
  description: string;
  category: string;
  cookingMethod: string;
  listedIngredients: FoodIngredient[];
  inferredIngredients: FoodIngredient[];
  uncertainties: string[];
  price: {text: string} | null;
  confidence: number;
  compatibility: {status: 'conflict' | 'possible_conflict' | 'unknown' | 'no_conflict_found' | 'not_checked'; reasons: CompatibilityReason[]};
}
export interface Dish extends DishInfo {
  id: string;
  analysisId: string;
  alternatives: {id: string; name: string; translatedName: string}[];
  savedId: string | null;
}
export interface SavedDish extends DishInfo {
  id: string;
  dishId: string;
}

export interface MenuAnalysis {
  id: string;
  status: 'processing' | 'completed' | 'failed';
  dishCount: number;
  createdAt: string;
  hasImage: boolean;
  imageExpiresAt: string | null;
}
export interface AnalysisList {
  analyses: MenuAnalysis[];
  page: number;
  pages: number;
  limits: {enabled: boolean; maxImageMb: number; retentionDays: number};
}
export interface AnalysisDetail {
  analysis: MenuAnalysis;
  extractedText: string;
  preferences: FoodPreferences;
  dishes: Dish[];
}
export interface DishQuestion {
  question: string;
  answer: string;
  createdAt: string;
}
export interface MenuPhoto {
  uri?: string;
  fileName?: string;
  type?: string;
}

// reading a whole menu takes longer than the usual request timeout
const AI_TIMEOUT_MS = 180000;

export const foodApi = {
  analyze: async (photo: MenuPhoto, tripPlanId?: string, onProgress?: (percent: number) => void) => {
    const form = new FormData();
    form.append('image', {uri: photo.uri, name: photo.fileName ?? 'menu.jpg', type: photo.type ?? 'image/jpeg'} as unknown as Blob);
    if (tripPlanId) {
      form.append('tripPlanId', tripPlanId);
    }
    return (
      await api.post<AnalysisDetail>('/food-intelligence/analyze', form, {
        headers: {'Content-Type': 'multipart/form-data'},
        timeout: AI_TIMEOUT_MS,
        onUploadProgress: event => event.total && onProgress?.(Math.round((event.loaded / event.total) * 100)),
      })
    ).data;
  },
  list: async (page = 1) => (await api.get<AnalysisList>('/food-intelligence/analyses', {params: {page}})).data,
  get: async (id: string) => (await api.get<AnalysisDetail>(`/food-intelligence/analyses/${id}`)).data,
  remove: async (id: string) => {
    await api.delete(`/food-intelligence/analyses/${id}`);
  },
  dish: async (id: string) => (await api.get<{dish: Dish; questions: DishQuestion[]}>(`/food-intelligence/dishes/${id}`)).data,
  ask: async (id: string, question: string) =>
    (await api.post<{questions: DishQuestion[]}>(`/food-intelligence/dishes/${id}/questions`, {question}, {timeout: AI_TIMEOUT_MS})).data.questions,
  save: async (dishId: string) => {
    await api.post(`/food-intelligence/dishes/${dishId}/save`);
  },
  saved: async () => (await api.get<{dishes: SavedDish[]}>('/food-intelligence/saved-dishes')).data.dishes,
  unsave: async (savedId: string) => {
    await api.delete(`/food-intelligence/saved-dishes/${savedId}`);
  },
  preferences: async () => (await api.get<FoodPreferences>('/food-intelligence/preferences')).data,
  savePreferences: async (input: FoodPreferences) => (await api.put<FoodPreferences>('/food-intelligence/preferences', input)).data,
};

// ---- AI-011 AI Accessibility Travel Assistant -----------------------------------------------------------------

export const ACCESSIBILITY_CATEGORIES = [
  'wheelchair',
  'step_free',
  'elevator',
  'short_walking',
  'public_transport',
  'family_friendly',
  'quiet',
  'accessible_restroom',
] as const;

export interface AccessibilityCategory {
  key: string;
  builtin: boolean;
  labelEn: string;
  labelVi: string;
}
export interface AccessibilityPreferences {
  requirements: string[];
  customRequirements: string[];
}
export type RequirementStatus = 'met' | 'partial' | 'not_met' | 'unknown';
export type OverallMatch = 'compatible' | 'partial' | 'barriers' | 'unknown';
export interface AccessibilityFact {
  id: string;
  status: 'yes' | 'limited' | 'no';
  kind: 'verified' | 'open_data';
  note?: string;
  tag?: string;
  distanceM?: number;
}
export type AccessibilityBasis = 'verified' | 'open_data' | 'nearby' | 'ai' | null;
export interface CategoryResult {
  key: string;
  label?: string;
  status: RequirementStatus;
  basis: AccessibilityBasis;
  conflict: boolean;
  evidence: string[];
}
export interface AccessibilityObservation {
  type: 'place_steps' | 'elevation' | 'nearest_stop' | 'steps_nearby' | 'elevator_nearby';
  value?: string;
  distanceM?: number;
  count?: number;
}
export interface AccessibilityAnalysis {
  features: CategoryResult[];
  barriers: CategoryResult[];
  missing: {key: string; outdated: boolean}[];
  unverified: string[];
  facts: AccessibilityFact[];
  observations: AccessibilityObservation[];
  openDataStatus: 'found' | 'no_match' | 'unavailable' | 'not_located' | null;
}
export interface AccessibilitySource {
  id: string;
  kind: 'verified' | 'open_data';
  name: string;
  url: string;
  date: string;
}
export interface PlaceRef {
  id: string;
  name: string;
  province: string;
  address: string;
}
export interface PlaceSummary extends PlaceRef {
  features: string[];
  barriers: string[];
  verified: boolean;
  unverified: string[];
}
export interface PlaceDetail {
  destination: PlaceRef;
  analysis: AccessibilityAnalysis;
  sourceReferences: AccessibilitySource[];
}
export interface AccessibilityAssessment extends PlaceDetail {
  id: string;
  overall: OverallMatch;
  confidence: number;
  confidenceLevel: 'high' | 'medium' | 'low';
  summary: string;
  requirements: (CategoryResult & {explanation: string; difficulty: string})[];
  custom: {text: string; status: RequirementStatus; basis: AccessibilityBasis; evidence: string[]; explanation: string}[];
  difficulties: string[];
  alternatives: (PlaceRef & {met: number; total: number})[];
  aiStatus: 'used' | 'not_needed' | 'failed';
  assessedAt: string;
  stale: boolean;
}
export interface AccessibilityComparison {
  assessments: AccessibilityAssessment[];
  criteria: {key: string; label?: string; results: RequirementStatus[]; bases: AccessibilityBasis[]}[];
  best: string | null;
}

export const accessibilityApi = {
  categories: async () => (await api.get<{categories: AccessibilityCategory[]}>('/accessibility/categories')).data.categories,
  preferences: async () => (await api.get<AccessibilityPreferences>('/accessibility/preferences')).data,
  savePreferences: async (input: AccessibilityPreferences) =>
    (await api.put<AccessibilityPreferences>('/accessibility/preferences', input)).data,
  places: async (params: {q?: string; province?: string; features?: string}) =>
    (await api.get<{destinations: PlaceSummary[]}>('/accessibility/destinations', {params})).data.destinations,
  place: async (id: string) => (await api.get<PlaceDetail>(`/accessibility/destinations/${id}`)).data,
  assess: async (input: {destinationId: string} | {name: string; province?: string}) =>
    (await api.post<AccessibilityAssessment>('/accessibility/assessments', input, {timeout: AI_TIMEOUT_MS})).data,
  assessment: async (id: string) => (await api.get<AccessibilityAssessment>(`/accessibility/assessments/${id}`)).data,
  compare: async (destinationIds: string[]) =>
    (await api.post<AccessibilityComparison>('/accessibility/compare', {destinationIds}, {timeout: AI_TIMEOUT_MS})).data,
};

// AI-012 AI Cultural Intelligence
export type CulturalItemType = 'law' | 'custom' | 'recommendation';
export type CulturalBasis = 'official' | 'reputable' | 'ai';

export interface CulturalItem {
  text: string;
  type: CulturalItemType;
  basis: CulturalBasis;
  sourceIds: string[];
  verifyLocally: boolean;
}

export interface CulturalSection {
  key: string;
  items: CulturalItem[];
}

export interface CulturalSource {
  id: string;
  name: string;
  publisher: string;
  url: string;
  kind: 'official' | 'reputable';
}

export interface CulturalOptions {
  categories: string[];
  scenarios: string[];
  countries: {code: string; name: string}[];
  languages: {code: string; name: string}[];
}

export interface CulturalTripContext {
  tripPlanId: string;
  destination: string;
  startDate: string;
  endDate: string;
  pointsOfInterest: string[];
}

export interface CulturalGuideHead {
  id: string;
  destinationName: string;
  countryCode: string;
  language: string;
  startDate: string;
  endDate: string;
  saved: boolean;
  generatedAt: string;
  stale: boolean;
}

export interface CulturalGuide extends CulturalGuideHead {
  activities: string[];
  pointsOfInterest: string[];
  content: {
    overview: string;
    categories: CulturalSection[];
    scenarios: CulturalSection[];
    mistakes: CulturalItem[];
    personal: CulturalItem[];
  };
  sourceReferences: CulturalSource[];
}

export interface CulturalGenerateInput {
  destination: string;
  countryCode: string;
  language: string;
  tripPlanId?: string;
  startDate?: string;
  endDate?: string;
  activities?: string[];
  pointsOfInterest?: string[];
}

export interface CulturalQuestionInput {
  question: string;
  destination: string;
  countryCode: string;
  language: string;
  tripPlanId?: string;
}

export interface CulturalAnswer {
  id: string;
  question: string;
  answer: string;
  items: CulturalItem[];
  verifyLocally: boolean;
  sourceReferences: CulturalSource[];
  destinationName: string;
  createdAt: string;
}

export interface CulturalHistory {
  queries: CulturalAnswer[];
  page: number;
  total: number;
  hasMore: boolean;
}

const CULTURAL = '/cultural-intelligence';

export const culturalApi = {
  options: async () => (await api.get<CulturalOptions>(`${CULTURAL}/options`)).data,
  tripContext: async (id: string) => (await api.get<CulturalTripContext>(`${CULTURAL}/trips/${id}/context`)).data,
  guides: async (saved: boolean) => (await api.get<{guides: CulturalGuideHead[]}>(`${CULTURAL}/guides`, {params: {saved}})).data.guides,
  guide: async (id: string) => (await api.get<CulturalGuide>(`${CULTURAL}/guides/${id}`)).data,
  generate: async (input: CulturalGenerateInput) =>
    (await api.post<CulturalGuide>(`${CULTURAL}/guides/generate`, input, {timeout: AI_TIMEOUT_MS})).data,
  save: async (id: string, saved: boolean) => (await api.patch<CulturalGuide>(`${CULTURAL}/guides/${id}`, {saved})).data,
  removeGuide: async (id: string) => {
    await api.delete(`${CULTURAL}/guides/${id}`);
  },
  ask: async (input: CulturalQuestionInput) => (await api.post<CulturalAnswer>(`${CULTURAL}/questions`, input, {timeout: AI_TIMEOUT_MS})).data,
  history: async (page: number) => (await api.get<CulturalHistory>(`${CULTURAL}/history`, {params: {page}})).data,
  removeQuery: async (id: string) => {
    await api.delete(`${CULTURAL}/history/${id}`);
  },
};

// AI-013 AI Language Roleplay Coach
export type CoachLevel = 'beginner' | 'intermediate' | 'advanced';

export interface CoachScenario {
  id: string;
  name: string;
  description: string;
  category: string;
  difficulty: CoachLevel;
  supportedLanguages: string[];
}

export interface CoachCatalogue {
  enabled: boolean;
  scenarios: CoachScenario[];
  targetLanguages: {code: string; name: string}[];
  sourceLanguages: {code: string; name: string}[];
  levels: CoachLevel[];
  limits: {maxMessage: number; maxTurns: number};
}

export interface CoachWord {
  term: string;
  meaning: string;
  example: string;
}

export interface CoachFeedback {
  comment: string;
  grammar: {original: string; correction: string; explanation: string}[];
  natural: string[];
  alternatives: string[];
  vocabulary: CoachWord[];
  pronunciation: {term: string; guide: string}[];
}

export interface CoachMessage {
  id: string;
  role: 'assistant' | 'user';
  content: string;
  translation: string;
  hint: string;
  feedback: CoachFeedback | null;
}

export interface CoachSessionHead {
  id: string;
  scenarioId: string;
  scenarioName: string;
  category: string;
  sourceLanguage: string;
  targetLanguage: string;
  proficiencyLevel: CoachLevel;
  status: 'active' | 'completed';
  turnCount: number;
  startedAt: string;
}

export interface CoachSession extends CoachSessionHead {
  maxTurns: number;
  vocabulary: CoachWord[];
  messages: CoachMessage[];
}

export interface CoachProgress {
  completedSessions: number;
  practiceDays: number;
  streak: number;
  scenarios: {scenarioId: string; name: string; count: number}[];
  calendar: {date: string; answers: number}[];
  vocabulary: (CoachWord & {language: string})[];
}

export interface CoachStartInput {
  scenarioId: string;
  targetLanguage: string;
  sourceLanguage: string;
  proficiencyLevel: CoachLevel;
}

const COACH = '/language-coach';

export const coachApi = {
  catalogue: async () => (await api.get<CoachCatalogue>(`${COACH}/scenarios`)).data,
  start: async (input: CoachStartInput) =>
    (await api.post<{session: CoachSession}>(`${COACH}/sessions`, input, {timeout: AI_TIMEOUT_MS})).data.session,
  session: async (id: string) => (await api.get<{session: CoachSession}>(`${COACH}/sessions/${id}`)).data.session,
  sessions: async (page: number) =>
    (await api.get<{sessions: CoachSessionHead[]; hasMore: boolean}>(`${COACH}/sessions`, {params: {page}})).data,
  send: async (id: string, content: string) =>
    (
      await api.post<{messages: CoachMessage[]; session: Omit<CoachSession, 'messages'>}>(
        `${COACH}/sessions/${id}/messages`,
        {content},
        {timeout: AI_TIMEOUT_MS},
      )
    ).data,
  complete: async (id: string) => (await api.post<{session: CoachSession}>(`${COACH}/sessions/${id}/complete`)).data.session,
  remove: async (id: string) => {
    await api.delete(`${COACH}/sessions/${id}`);
  },
  progress: async () => (await api.get<CoachProgress>(`${COACH}/progress`)).data,
};

// ---- AI-014 AI Landmark Recognition ----------------------------------------------------------------------------

export const LANDMARK_SECTIONS = ['historicalBackground', 'culturalSignificance', 'architecture', 'interestingFacts', 'visitorInfo'] as const;

export interface Landmark {
  landmarkName: string;
  location: string;
  confidence: number;
  confidenceLevel: 'high' | 'medium' | 'low';
  description: string;
  details: Record<(typeof LANDMARK_SECTIONS)[number], {text: string; sourceIds: string[]}[]>;
  hasDetails: boolean;
  nearby: {name: string; distanceM: number; url: string}[];
  sourceReferences: {id: string; name: string; publisher: string; url: string}[];
}

export interface LandmarkCandidate extends Landmark {
  id: string;
  savedId: string | null;
}

export interface SavedLandmark extends Landmark {
  id: string;
  candidateId: string;
}

export interface LandmarkRecognition {
  id: string;
  status: 'processing' | 'completed' | 'unknown' | 'failed';
  createdAt: string;
  hasImage: boolean;
}

export interface LandmarkTurn {
  id: string;
  candidateId: string;
  question: string;
  answer: string;
  grounded: boolean;
}

export interface LandmarkDetailResult {
  recognition: LandmarkRecognition;
  // false = never say the photo IS this landmark
  certain: boolean;
  candidates: LandmarkCandidate[];
  conversation: LandmarkTurn[];
}

export interface LandmarkHistory {
  recognitions: (LandmarkRecognition & {top: {landmarkName: string; confidence: number; certain: boolean} | null})[];
  page: number;
  pages: number;
  limits: {enabled: boolean; maxImageMb: number; retentionDays: number};
}

export const landmarkApi = {
  analyze: async (photo: MenuPhoto, tripPlanId?: string, onProgress?: (percent: number) => void) => {
    const form = new FormData();
    form.append('image', {uri: photo.uri, name: photo.fileName ?? 'landmark.jpg', type: photo.type ?? 'image/jpeg'} as unknown as Blob);
    if (tripPlanId) {
      form.append('tripPlanId', tripPlanId);
    }
    return (
      await api.post<LandmarkDetailResult>('/landmark-recognition/analyze', form, {
        headers: {'Content-Type': 'multipart/form-data'},
        timeout: AI_TIMEOUT_MS,
        onUploadProgress: event => event.total && onProgress?.(Math.round((event.loaded / event.total) * 100)),
      })
    ).data;
  },
  history: async (page = 1) => (await api.get<LandmarkHistory>('/landmark-recognition/history', {params: {page}})).data,
  get: async (id: string) => (await api.get<LandmarkDetailResult>(`/landmark-recognition/${id}`)).data,
  remove: async (id: string) => {
    await api.delete(`/landmark-recognition/${id}`);
  },
  ask: async (id: string, candidateId: string, question: string) =>
    (await api.post<{turn: LandmarkTurn}>(`/landmark-recognition/${id}/questions`, {candidateId, question}, {timeout: AI_TIMEOUT_MS})).data.turn,
  save: async (id: string, candidateId: string) => {
    await api.post(`/landmark-recognition/${id}/save`, {candidateId});
  },
  saved: async () => (await api.get<{landmarks: SavedLandmark[]}>('/landmark-recognition/saved')).data.landmarks,
  unsave: async (savedId: string) => {
    await api.delete(`/landmark-recognition/saved/${savedId}`);
  },
};
