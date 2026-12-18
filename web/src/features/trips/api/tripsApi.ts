import {api} from '@/lib/apiClient';
import type {ReactionType} from '../reactions';
import type {
  AddPlaceBody,
  AddPlaceResult,
  AiEditProposal,
  DayRegeneration,
  DayWeather,
  TripWeather,
  WeatherSuggestion,
  BudgetCategoryKey,
  BudgetEstimate,
  PackingGenerateInput,
  PackingGenerateResult,
  PackingItem,
  PackingItemInput,
  PackingList,
  PackingProgress,
  Settlement,
  SettlementInput,
  SplitExpense,
  SplitExpenseInput,
  SplitExpenseList,
  SplitOverview,
  Expense,
  ExpenseFilter,
  ExpenseInput,
  ExpenseList,
  ExpenseSummary,
  GenerateTripParams,
  SpendingLevel,
  Plan,
  PlanDay,
  PublicTripsPage,
  LikeState,
  PostAuthor,
  CommentLikeState,
  CommentSort,
  MentionSuggestion,
  PostAudience,
  PostComment,
  PostCommentsPage,
  ReactionsPage,
  SaveState,
  RouteProposal,
  ShareStatus,
  SharedTrip,
  SharedWithMeTrip,
  MyInvitation,
  TripInvitation,
  MemberRole,
  TripHistoryPage,
  TripMembers,
  Trip,
  TripDetail,
  TripNote,
  TripPost,
  TripVisibility,
  ReportReason,
} from '../types';

export const tripsApi = {
  list: async () => (await api.get<{dataTrip: Trip[]}>('/trip-plan/get-trip')).data.dataTrip,

  get: async (id: string): Promise<TripDetail> => {
    const {data} = await api.get<{
      tripDatas: TripDetail;
      role?: TripDetail['role'];
    }>(`/trip-plan/get-trip/${id}`);
    return data.role ? {...data.tripDatas, role: data.role} : data.tripDatas;
  },

  // trips other people shared with me (view / edit)
  sharedWithMe: async () => (await api.get<{items: SharedWithMeTrip[]}>('/trip-plan/shared-with-me')).data.items,

  // members of a trip (TRIP-001): readable by the owner and every member
  members: async (id: string) => (await api.get<TripMembers>(`/trip-plan/${id}/members`)).data,

  // owner only: invite by username or e-mail
  inviteMember: async (id: string, identifier: string, role: MemberRole) =>
    (await api.post(`/trip-plan/${id}/invitations`, {identifier, role})).data,

  // owner only: every invitation of the trip with its status, and taking a pending one back
  invitations: async (id: string) =>
    (await api.get<{items: TripInvitation[]}>(`/trip-plan/${id}/invitations`)).data.items,
  revokeInvitation: async (id: string, invitationId: string) =>
    (await api.delete(`/trip-plan/${id}/invitations/${invitationId}`)).data,

  // the invited person (TRIP-002)
  myInvitations: async () => (await api.get<{items: MyInvitation[]}>('/trip-plan/invitations')).data.items,
  myInvitationCount: async () => (await api.get<{count: number}>('/trip-plan/invitations/count')).data.count,
  acceptInvitation: async (invitationId: string) =>
    (await api.post<{tripId: string; role: MemberRole}>(`/trip-plan/invitations/${invitationId}/accept`)).data,
  declineInvitation: async (invitationId: string) =>
    (await api.post(`/trip-plan/invitations/${invitationId}/decline`)).data,

  changeMemberRole: async (id: string, userId: string, role: MemberRole) =>
    (await api.patch(`/trip-plan/${id}/members/${userId}`, {role})).data,

  // the owner removes anybody; a member can only remove themself (leave)
  removeMember: async (id: string, userId: string) => (await api.delete(`/trip-plan/${id}/members/${userId}`)).data,

  // owner only: who changed what and when
  history: async (id: string, page = 1) =>
    (
      await api.get<TripHistoryPage>(`/trip-plan/${id}/history`, {
        params: {page, limit: 20},
      })
    ).data,

  remove: async (id: string) => (await api.delete(`/trip-plan/${id}`)).data,

  duplicate: async (id: string) =>
    (await api.post<{tripId: string; nameTrip: string}>(`/trip-plan/${id}/duplicate`)).data,

  // PDF of the trip (read only on the backend; only the owner can get it)
  exportPdf: async (id: string, lang: string) =>
    (
      await api.get<Blob>(`/trip-plan/${id}/export-pdf`, {
        params: {lang},
        responseType: 'blob',
      })
    ).data,

  // sharing by link (owner only; the link itself is read only)
  shareStatus: async (id: string) => (await api.get<ShareStatus>(`/trip-plan/${id}/share`)).data,

  enableShare: async (id: string) => (await api.post<ShareStatus>(`/trip-plan/${id}/share`)).data,

  disableShare: async (id: string) => (await api.delete<ShareStatus>(`/trip-plan/${id}/share`)).data,

  // visibility (owner only): "public" = anyone can read it, "private" = only the owner
  visibility: async (id: string) => (await api.get<{visibility: TripVisibility}>(`/trip-plan/${id}/visibility`)).data,

  // owner only: text up to 500 characters; blank removes the description
  setDescription: async (id: string, description: string) =>
    (await api.put<{description: string}>(`/trip-plan/${id}/description`, {description})).data,

  setVisibility: async (id: string, visibility: TripVisibility) =>
    (await api.put<{visibility: TripVisibility}>(`/trip-plan/${id}/visibility`, {visibility})).data,

  // share the plan as a post of the Travel Community (owner only): the post is the plan made public
  // with an introduction; removing it makes the plan private again
  postStatus: async (id: string) => (await api.get<TripPost>(`/trip-plan/${id}/post`)).data,

  sharePost: async (id: string, content: string, images?: string[], audience?: PostAudience) =>
    (
      await api.post<TripPost>(`/trip-plan/${id}/post`, {
        content,
        images,
        audience,
      })
    ).data,

  // who sees the post (the owner changes it without touching the text or the photos)
  setPostAudience: async (id: string, audience: PostAudience) =>
    (await api.put<TripPost>(`/trip-plan/${id}/post/audience`, {audience})).data,

  removePost: async (id: string) => (await api.delete<TripPost>(`/trip-plan/${id}/post`)).data,

  // report a public post (signed in): the reporter is never shown to the author
  reportPost: async (id: string, reason: ReportReason, description?: string) =>
    (
      await api.post<{message: string}>(`/public-trip/${encodeURIComponent(id)}/report`, {
        reason,
        ...(description ? {description} : {}),
      })
    ).data,

  // the accounts to suggest after "@" while writing a comment on this post (q: what follows the @)
  mentionSuggestions: async (id: string, q: string) =>
    (
      await api.get<{items: MentionSuggestion[]}>(`/public-trip/${encodeURIComponent(id)}/mention-suggestions`, {
        params: {q},
      })
    ).data.items,

  // report a comment (signed in): one report per user per comment, the writer is never told who sent it
  reportComment: async (id: string, commentId: string, reason: ReportReason, description?: string) =>
    (
      await api.post<{message: string}>(
        `/public-trip/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/report`,
        {reason, ...(description ? {description} : {})},
      )
    ).data,

  // AI itinerary editing (owner only): propose changes (nothing saved), then apply the accepted proposal
  proposeAiEdit: async (id: string, instruction: string) =>
    (
      await api.post<{proposal: AiEditProposal}>(`/trip-plan/${id}/ai-edit`, {
        instruction,
      })
    ).data.proposal,

  // Accept: the server saves the proposal it stored (the client sends only its id)
  applyAiEdit: async (id: string, proposalId: string) =>
    (await api.post(`/trip-plan/${id}/ai-edit/apply`, {proposalId})).data,

  // Reject: the server forgets the proposal
  rejectAiEdit: async (id: string, proposalId: string) =>
    (await api.delete(`/trip-plan/${id}/ai-edit/${proposalId}`)).data,

  // AI regeneration of one day (owner only): propose a replacement (nothing saved), then apply it
  proposeDayRegeneration: async (id: string, dayId: string, instruction?: string) =>
    (
      await api.post<DayRegeneration>(`/trip-plan/${id}/day-regeneration`, {
        dayId,
        ...(instruction ? {instruction} : {}),
      })
    ).data,

  // Accept: the server saves the day it stored (the client sends only the proposal id)
  applyDayRegeneration: async (id: string, proposalId: string) =>
    (await api.post(`/trip-plan/${id}/day-regeneration/apply`, {proposalId})).data,

  // Reject: the server forgets the proposal
  rejectDayRegeneration: async (id: string, proposalId: string) =>
    (await api.delete(`/trip-plan/${id}/day-regeneration/${proposalId}`)).data,

  // weather forecast (TRIP-005): everybody who can open the trip may read it. The server says which days the
  // provider can forecast; the AI suggestion only PROPOSES (accept it with applyDayRegeneration)
  weather: async (id: string) => (await api.get<{weather: TripWeather}>(`/trip-plan/${id}/weather`)).data.weather,

  dayWeather: async (id: string, dayId: string) =>
    (await api.get<{weather: DayWeather}>(`/trip-plan/${id}/weather/days/${dayId}`)).data.weather,

  proposeWeatherSuggestion: async (id: string, dayId: string) =>
    (await api.post<WeatherSuggestion>(`/trip-plan/${id}/weather/ai-suggestion`, {dayId})).data,

  // AI route optimization of one day (owner only): propose an order (nothing saved), then apply it
  proposeRoute: async (id: string, dayId: string) =>
    (
      await api.post<RouteProposal>(`/trip-plan/${id}/route-optimization`, {
        dayId,
      })
    ).data,

  // Accept: the server saves the order it stored (the client sends only the proposal id)
  applyRoute: async (id: string, proposalId: string) =>
    (
      await api.post(`/trip-plan/${id}/route-optimization/apply`, {
        proposalId,
      })
    ).data,

  // Reject: the server forgets the proposal
  rejectRoute: async (id: string, proposalId: string) =>
    (await api.delete(`/trip-plan/${id}/route-optimization/${proposalId}`)).data,

  // AI budget estimate (owner only): an estimate, never an expense. null when none was made yet
  // `currency`: also return it converted for display (the stored VND estimate never changes)
  budgetEstimate: async (id: string, currency?: string) =>
    (
      await (currency && currency !== 'VND'
        ? api.get<{estimate: BudgetEstimate | null}>(`/trip-plan/${id}/budget-estimate`, {params: {currency}})
        : api.get<{estimate: BudgetEstimate | null}>(`/trip-plan/${id}/budget-estimate`))
    ).data.estimate,

  estimateBudget: async (id: string, body: {travelers: number; spendingLevel: SpendingLevel}) =>
    (await api.post<{estimate: BudgetEstimate}>(`/trip-plan/${id}/budget-estimate`, body)).data.estimate,

  // the user corrects amounts; the server recomputes the total
  updateBudgetEstimate: async (id: string, amounts: {key: BudgetCategoryKey; amount: number}[]) =>
    (await api.put<{estimate: BudgetEstimate}>(`/trip-plan/${id}/budget-estimate`, {categories: amounts})).data
      .estimate,

  // add one place to a day of the trip (owner only)
  addPlace: async (id: string, body: AddPlaceBody) =>
    (await api.post<AddPlaceResult>(`/trip-plan/${id}/places`, body)).data,

  // expense tracker (owner only): what the user really spent. Never changes the AI budget estimate
  expenses: async (id: string, filter: ExpenseFilter = {}) =>
    (
      await api.get<ExpenseList>(`/trip-plan/${id}/expenses`, {
        params: filter,
      })
    ).data,

  expenseSummary: async (id: string, currency?: string) =>
    (
      await (currency && currency !== 'VND'
        ? api.get<ExpenseSummary>(`/trip-plan/${id}/expenses/summary`, {
            params: {currency},
          })
        : api.get<ExpenseSummary>(`/trip-plan/${id}/expenses/summary`))
    ).data,

  addExpense: async (id: string, body: ExpenseInput) =>
    (await api.post<{expense: Expense}>(`/trip-plan/${id}/expenses`, body)).data.expense,

  updateExpense: async (id: string, expenseId: string, body: ExpenseInput) =>
    (await api.put<{expense: Expense}>(`/trip-plan/${id}/expenses/${expenseId}`, body)).data.expense,

  removeExpense: async (id: string, expenseId: string) =>
    (await api.delete(`/trip-plan/${id}/expenses/${expenseId}`)).data,

  // PDF report of the spending (read only)
  exportExpensesPdf: async (id: string, lang: string) =>
    (
      await api.get<Blob>(`/trip-plan/${id}/expenses/export-pdf`, {
        params: {lang},
        responseType: 'blob',
      })
    ).data,

  // group expense splitting (TRIP-003): every member of the trip (owner, edit, view) takes part
  splitExpenses: async (id: string) => (await api.get<SplitExpenseList>(`/trip-plan/${id}/split/expenses`)).data,

  addSplitExpense: async (id: string, body: SplitExpenseInput) =>
    (await api.post<{expense: SplitExpense}>(`/trip-plan/${id}/split/expenses`, body)).data.expense,

  updateSplitExpense: async (id: string, expenseId: string, body: SplitExpenseInput) =>
    (await api.put<{expense: SplitExpense}>(`/trip-plan/${id}/split/expenses/${expenseId}`, body)).data.expense,

  removeSplitExpense: async (id: string, expenseId: string) =>
    (await api.delete(`/trip-plan/${id}/split/expenses/${expenseId}`)).data,

  // who paid, who owes, who owes whom
  splitBalances: async (id: string) => (await api.get<SplitOverview>(`/trip-plan/${id}/split/balances`)).data,

  // settlement history, newest first (undone payments included)
  settlements: async (id: string) => (await api.get<{items: Settlement[]}>(`/trip-plan/${id}/split/settlements`)).data.items,

  // marks (a part of) a debt as paid; no money moves through the app
  settleDebt: async (id: string, body: SettlementInput) =>
    (await api.post<{settlement: Settlement}>(`/trip-plan/${id}/split/settlements`, body)).data.settlement,

  voidSettlement: async (id: string, settlementId: string) =>
    (await api.post<{settlement: Settlement}>(`/trip-plan/${id}/split/settlements/${settlementId}/void`)).data.settlement,

  // packing list (TRIP-004): the caller's OWN list for the trip (owner and every member have one). null: not made yet
  packing: async (id: string) => (await api.get<{packing: PackingList | null}>(`/trip-plan/${id}/packing`)).data.packing ?? null,

  createPacking: async (id: string) => (await api.post<{packing: PackingList}>(`/trip-plan/${id}/packing`)).data.packing,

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

  // personal notes (owner only; nobody else can read or change them)
  notes: async (id: string) => (await api.get<{notes: TripNote[]}>(`/trip-plan/${id}/notes`)).data.notes,

  addNote: async (id: string, content: string) =>
    (await api.post<{note: TripNote}>(`/trip-plan/${id}/notes`, {content})).data.note,

  updateNote: async (id: string, noteId: string, content: string) =>
    (
      await api.put<{note: TripNote}>(`/trip-plan/${id}/notes/${noteId}`, {
        content,
      })
    ).data.note,

  removeNote: async (id: string, noteId: string) => (await api.delete(`/trip-plan/${id}/notes/${noteId}`)).data,

  // public: the trip behind a share link (404 when invalid or turned off)
  getShared: async (token: string) =>
    (await api.get<{tripDatas: SharedTrip}>(`/shared/${encodeURIComponent(token)}`)).data.tripDatas,

  // public: a trip its owner made public (404 when private, deleted or unknown)
  // (carries the like state of the post: likesCount, and liked when signed in)
  getPublic: async (id: string): Promise<SharedTrip> => {
    const {tripDatas, likesCount, liked, saved, author, commentsCount, reaction, reactions} = (
      await api.get<
        {tripDatas: SharedTrip} & Partial<LikeState> &
          Partial<SaveState> & {
            author?: PostAuthor | null;
            commentsCount?: number;
          }
      >(`/public-trip/${encodeURIComponent(id)}`)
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

  // the public posts of one account (:id or "me"), newest first
  listUserPosts: async (id: string, page: number) =>
    (await api.get<PublicTripsPage>(`/user/${id}/posts`, {params: {page}})).data,

  // public trips of everyone (cards only), newest first; q (optional) searches name, place and introduction
  listPublic: async (page: number, q = '') =>
    (
      await api.get<PublicTripsPage>('/public-trip', {
        params: q ? {page, q} : {page},
      })
    ).data,

  // keep a private copy of a public trip (signed in)
  copyPublic: async (id: string) =>
    (await api.post<{tripId: string; nameTrip: string}>(`/public-trip/${encodeURIComponent(id)}/copy`)).data,

  // like / unlike a public post (signed in); both answer with the real state
  likePublic: async (id: string, type?: ReactionType) =>
    (
      await (type
        ? api.post<LikeState>(`/public-trip/${encodeURIComponent(id)}/like`, {
            type,
          })
        : api.post<LikeState>(`/public-trip/${encodeURIComponent(id)}/like`))
    ).data,

  unlikePublic: async (id: string) => (await api.delete<LikeState>(`/public-trip/${encodeURIComponent(id)}/like`)).data,

  // who reacted to a public post (anyone reads), newest first, optionally one reaction only
  listReactions: async (id: string, params: {type?: ReactionType; page?: number; limit?: number} = {}) =>
    (await api.get<ReactionsPage>(`/public-trip/${encodeURIComponent(id)}/reactions`, {params})).data,

  // comments of a public post (anyone reads, signed in writes); the writer, the post's owner or an admin delete
  listComments: async (id: string, page = 1, sort: CommentSort = 'oldest') =>
    (await api.get<PostCommentsPage>(`/public-trip/${encodeURIComponent(id)}/comments`, {params: {page, sort}})).data,

  // replies of one comment, oldest first
  listReplies: async (id: string, commentId: string, page = 1) =>
    (
      await api.get<PostCommentsPage>(
        `/public-trip/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/replies`,
        {params: {page}},
      )
    ).data,

  // parentId: the comment this one replies to
  addComment: async (id: string, content: string, parentId?: string) =>
    (
      await api.post<{item: PostComment; commentsCount: number}>(`/public-trip/${encodeURIComponent(id)}/comments`, {
        content,
        parentId,
      })
    ).data,

  // only the writer edits a comment
  editComment: async (id: string, commentId: string, content: string) =>
    (
      await api.put<{item: PostComment}>(
        `/public-trip/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`,
        {content},
      )
    ).data,

  // type: the reaction (like, love, haha...); none is a plain like
  likeComment: async (id: string, commentId: string, type?: ReactionType) =>
    (
      await api.post<CommentLikeState>(
        `/public-trip/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/like`,
        type ? {type} : undefined,
      )
    ).data,

  unlikeComment: async (id: string, commentId: string) =>
    (
      await api.delete<CommentLikeState>(
        `/public-trip/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/like`,
      )
    ).data,

  deleteComment: async (id: string, commentId: string) =>
    (
      await api.delete<{commentsCount: number}>(
        `/public-trip/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`,
      )
    ).data,

  // save / unsave a public post to read later (signed in); both answer with the real state
  savePost: async (id: string) => (await api.post<SaveState>(`/public-trip/${encodeURIComponent(id)}/save`)).data,

  unsavePost: async (id: string) => (await api.delete<SaveState>(`/public-trip/${encodeURIComponent(id)}/save`)).data,

  // the signed-in user's own saved posts (private list; deleted / no longer public posts are left out)
  savedPosts: async (page: number) => (await api.get<PublicTripsPage>('/user/saved-posts', {params: {page}})).data,

  // favorites of the signed-in user (deleted trips are left out by the backend)
  favorites: async () => (await api.get<{dataTrip: Trip[]}>('/trip-plan/favorites')).data.dataTrip,

  addFavorite: async (id: string) => (await api.post(`/trip-plan/${id}/favorite`)).data,

  removeFavorite: async (id: string) => (await api.delete(`/trip-plan/${id}/favorite`)).data,

  // AI suggestions (nothing is saved yet)
  generate: async (params: GenerateTripParams) =>
    (
      await api.post<{data?: Record<string, Plan>}>('/trip-plan/', {
        location: params.location,
        numberOfPeople: params.quantity,
        budget: params.budget,
        interest: params.areaTypes,
        userLocation: params.userLocation,
        numberOfDay: params.days,
        startDate: params.startDate,
        endDate: params.endDate,
        note: params.note,
      })
    ).data.data ?? null,

  save: async (params: GenerateTripParams, nameTrip: string, days: PlanDay[]) =>
    (
      await api.post<{tripId: string}>('/trip-plan/save-trip', {
        jsonTrip: days,
        location: params.location,
        startDate: params.startDate,
        endDate: params.endDate,
        nameTrip,
      })
    ).data,
};

export const challengeApi = {
  checkProgress: async (chaId: string, lat: number, lng: number) =>
    (await api.post<{distance: number; message: string}>('/challenge/checkProgress', {chaId, lat, lng})).data,

  complete: async (chaId: string, imageUrl: string) =>
    (await api.post('/challenge/updateProgress', {chaId, imageUrl})).data,
};
