import {useInfiniteQuery, useQuery} from '@tanstack/react-query';
import {
  GenerateParams,
  MIN_SEARCH,
  SearchType,
  globalSearchApi,
  chatApi,
  communityApi,
  travelAssistantApi,
  currencyApi,
  ExpenseFilter,
  FollowKind,
  contentApi,
  profileApi,
  rankingApi,
  reminderApi,
  recentApi,
  reviewsApi,
  searchHistoryApi,
  tripsApi,
} from '../api';
import {REMINDER_POLL_MS} from '../lib/reminders';

export type RankingPeriod = 'weekly' | 'monthly' | 'highest';

// Every server read of the app goes through React Query; keys are defined here.
export const queryKeys = {
  home: ['home'] as const,
  videos: ['videos'] as const,
  ranking: (period: RankingPeriod) => ['ranking', period] as const,
  trips: ['trips'] as const,
  // AI-013: language coach
  coachCatalogue: ['coach', 'catalogue'] as const,
  coachSession: (id: string) => ['coach', 'session', id] as const,
  coachHistory: ['coach', 'history'] as const,
  coachHistoryPage: (page: number) => ['coach', 'history', page] as const,
  coachProgress: ['coach', 'progress'] as const,
  // AI-014: everything under `landmarks` is read again after a change
  landmarks: ['landmarks'] as const,
  landmarkHistory: (page: number) => ['landmarks', 'history', page] as const,
  landmarkRecognition: (id: string) => ['landmarks', 'recognition', id] as const,
  landmarkSaved: ['landmarks', 'saved'] as const,
  // AI-012: cultural guides, questions and history
  culturalOptions: ['cultural', 'options'] as const,
  culturalTrip: (id: string) => ['cultural', 'trip', id] as const,
  culturalGuides: ['cultural', 'guides'] as const,
  culturalGuideList: (saved: boolean) => ['cultural', 'guides', saved] as const,
  culturalGuide: (id: string) => ['cultural', 'guide', id] as const,
  culturalHistory: ['cultural', 'history'] as const,
  culturalHistoryPage: (page: number) => ['cultural', 'history', page] as const,
  // AI-011: compatibility depends on the saved requirements, so all of it is read again after a change
  accessibility: ['accessibility'] as const,
  accessibilityCategories: ['accessibility', 'categories'] as const,
  accessibilityPreferences: ['accessibility', 'preferences'] as const,
  accessibilityPlaces: (q: string, province: string, features: string) => ['accessibility', 'places', q, province, features] as const,
  accessibilityPlace: (id: string) => ['accessibility', 'place', id] as const,
  accessibilityAssessment: (id: string) => ['accessibility', 'assessment', id] as const,
  accessibilityCompare: (ids: string) => ['accessibility', 'compare', ids] as const,
  // AI-010: everything under `food` is read again after a change
  food: ['food'] as const,
  foodAnalyses: (page: number) => ['food', 'analyses', page] as const,
  foodAnalysis: (id: string) => ['food', 'analysis', id] as const,
  foodDish: (id: string) => ['food', 'dish', id] as const,
  foodSaved: ['food', 'saved'] as const,
  foodPreferences: ['food', 'preferences'] as const,
  disruptions: (tripId: string) => ['disruptions', tripId] as const,
  disruption: (id: string) => ['disruption', id] as const,
  favoriteTrips: ['favoriteTrips'] as const,
  trip: (id: string) => ['trip', id] as const,
  tripShare: (id: string) => ['tripShare', id] as const,
  tripMembers: (id: string) => ['tripMembers', id] as const,
  tripHistory: (id: string, page: number) => ['tripHistory', id, page] as const,
  sharedWithMe: ['sharedWithMe'] as const,
  tripInvitations: (id: string) => ['tripInvitations', id] as const,
  myInvitations: ['myInvitations'] as const,
  myInvitationCount: ['myInvitationCount'] as const,
  tripVisibility: (id: string) => ['tripVisibility', id] as const,
  tripNotes: (id: string) => ['tripNotes', id] as const,
  tripBudget: (id: string) => ['tripBudget', id] as const,
  tripExpenses: (id: string) => ['tripExpenses', id] as const,
  tripExpenseSummary: (id: string) => ['tripExpenseSummary', id] as const,
  splitExpenses: (id: string) => ['splitExpenses', id] as const,
  splitBalances: (id: string) => ['splitBalances', id] as const,
  splitSettlements: (id: string) => ['splitSettlements', id] as const,
  tripPacking: (id: string) => ['tripPacking', id] as const,
  tripWeather: (id: string) => ['tripWeather', id] as const,
  tripDayWeather: (id: string, dayId: string) => ['tripWeather', id, dayId] as const,
  publicTrips: ['publicTrips'] as const,
  tripPost: (id: string) => ['tripPost', id] as const,
  destinationReviews: (destination: string) =>
    ['destinationReviews', destination] as const,
  savedPosts: ['savedPosts'] as const,
  recentDestinations: ['recentDestinations'] as const,
  searchHistory: ['searchHistory'] as const,
  globalSearch: (q: string, type: string) => ['globalSearch', q, type] as const,
  searchSuggest: (q: string) => ['searchSuggest', q] as const,
  searchPopular: ['searchPopular'] as const,
  destinationHistory: ['destinationHistory'] as const,
  publicTrip: (id: string) => ['publicTrip', id] as const,
  notifications: ['notifications'] as const,
  preferences: ['travelPreferences'] as const,
  notificationPreferences: ['notificationPreferences'] as const,
  reminders: ['reminders'] as const,
  reminderUnread: ['reminders', 'unread'] as const,
  reminderSettings: ['reminderSettings'] as const,
  communityUser: (id: string) => ['communityUser', id] as const,
  people: (q: string) => ['people', q] as const,
  follows: (id: string, kind: string) => ['follows', id, kind] as const,
  userPosts: (id: string) => ['userPosts', id] as const,
  chats: ['chats'] as const,
  copilotContext: (tripId: string) => ['copilotContext', tripId] as const,
  copilotConversations: (tripId: string) => ['copilotConversations', tripId] as const,
  generate: (params: GenerateParams) => ['generate', params] as const,
};

export const useHome = () =>
  useQuery({queryKey: queryKeys.home, queryFn: contentApi.home});

export const useVideos = () =>
  useQuery({queryKey: queryKeys.videos, queryFn: contentApi.videos});

export const useRanking = (period: RankingPeriod) =>
  useQuery({
    queryKey: queryKeys.ranking(period),
    queryFn: () => rankingApi.get(period),
  });

// People search (2+ characters): pages of cards, "load more" asks for the next one
export const usePeopleSearch = (q: string) =>
  useInfiniteQuery({
    queryKey: queryKeys.people(q),
    queryFn: ({pageParam}) => communityApi.searchPeople(q, pageParam),
    initialPageParam: 1,
    getNextPageParam: last =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
    enabled: q.length >= 2,
    retry: false,
  });

// Who follows an account / whom it follows: pages of people cards
export const useFollows = (id: string, kind: FollowKind) =>
  useInfiniteQuery({
    queryKey: queryKeys.follows(id, kind),
    queryFn: ({pageParam}) => communityApi.follows(id, kind, pageParam),
    initialPageParam: 1,
    getNextPageParam: last =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
    retry: false,
  });

// The public posts of one account
export const useUserPosts = (id: string) =>
  useInfiniteQuery({
    queryKey: queryKeys.userPosts(id),
    queryFn: ({pageParam}) => tripsApi.listUserPosts(id, pageParam),
    initialPageParam: 1,
    getNextPageParam: last =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
    retry: false,
  });

export const useCommunityUser = (id: string) =>
  useQuery({
    queryKey: queryKeys.communityUser(id),
    queryFn: () => communityApi.profile(id),
    retry: false,
  });

export const useTrips = () =>
  useQuery({queryKey: queryKeys.trips, queryFn: tripsApi.list});

export const useFavoriteTrips = () =>
  useQuery({queryKey: queryKeys.favoriteTrips, queryFn: tripsApi.favorites});

export const useShareStatus = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.tripShare(id),
    queryFn: () => tripsApi.shareStatus(id),
    enabled,
  });

export const useTripMembers = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.tripMembers(id),
    queryFn: () => tripsApi.members(id),
    enabled,
  });

export const useTripHistory = (id: string, page: number, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.tripHistory(id, page),
    queryFn: () => tripsApi.history(id, page),
    enabled,
  });

export const useTripInvitations = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.tripInvitations(id),
    queryFn: () => tripsApi.invitations(id),
    enabled,
  });

export const useMyInvitations = () =>
  useQuery({queryKey: queryKeys.myInvitations, queryFn: tripsApi.myInvitations});

export const useMyInvitationCount = () =>
  useQuery({
    queryKey: queryKeys.myInvitationCount,
    queryFn: tripsApi.myInvitationCount,
  });

export const useSharedWithMe = () =>
  useQuery({queryKey: queryKeys.sharedWithMe, queryFn: tripsApi.sharedWithMe});

export const useTripVisibility = (id: string) =>
  useQuery({
    queryKey: queryKeys.tripVisibility(id),
    queryFn: () => tripsApi.visibility(id),
  });

export const useTripNotes = (id: string) =>
  useQuery({
    queryKey: queryKeys.tripNotes(id),
    queryFn: () => tripsApi.notes(id),
  });

export const useTripExpenses = (id: string, filter: ExpenseFilter = {}) =>
  useQuery({
    queryKey: [...queryKeys.tripExpenses(id), filter],
    queryFn: () => tripsApi.expenses(id, filter),
  });

// currency: the currency to show the report in too (TRIP-006); VND / none: as always
export const useTripExpenseSummary = (id: string, currency = 'VND') =>
  useQuery({
    queryKey: [...queryKeys.tripExpenseSummary(id), currency],
    queryFn: () => (currency === 'VND' ? tripsApi.expenseSummary(id) : tripsApi.expenseSummary(id, currency)),
  });

// supported currencies (they hold no rate: it never goes stale)
export const useCurrencies = () => useQuery({queryKey: ['currencies'], queryFn: currencyApi.list, staleTime: Infinity});

// 1 `from` in `to`. A currency against itself is 1 and asks nothing; the backend caches, a few minutes here too.
export const useExchangeRate = (from: string, to: string, enabled = true) =>
  useQuery({
    queryKey: ['currencyRate', from, to],
    queryFn: () => currencyApi.rate(from, to),
    enabled: enabled && !!from && !!to && from !== to,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

// group expense splitting (TRIP-003)
export const useSplitExpenses = (id: string) =>
  useQuery({queryKey: queryKeys.splitExpenses(id), queryFn: () => tripsApi.splitExpenses(id)});

export const useSplitBalances = (id: string) =>
  useQuery({queryKey: queryKeys.splitBalances(id), queryFn: () => tripsApi.splitBalances(id)});

export const useSplitSettlements = (id: string) =>
  useQuery({queryKey: queryKeys.splitSettlements(id), queryFn: () => tripsApi.settlements(id)});

// packing list of the signed-in person (TRIP-004): null while they have none
export const useTripPacking = (id: string) =>
  useQuery({queryKey: queryKeys.tripPacking(id), queryFn: () => tripsApi.packing(id)});

// weather of the trip (TRIP-005). The server keeps the forecast for a while, so there is no point asking more often.
export const WEATHER_STALE_MS = 10 * 60 * 1000;
export const useTripWeather = (id: string) =>
  useQuery({queryKey: queryKeys.tripWeather(id), queryFn: () => tripsApi.weather(id), staleTime: WEATHER_STALE_MS, retry: false});

export const useTripBudget = (id: string, currency = 'VND') =>
  useQuery({
    queryKey: currency === 'VND' ? queryKeys.tripBudget(id) : [...queryKeys.tripBudget(id), currency],
    queryFn: () => (currency === 'VND' ? tripsApi.budgetEstimate(id) : tripsApi.budgetEstimate(id, currency)),
  });

// q: the keyword of the search (empty: every public plan); a new keyword starts again at page 1
export const usePublicTrips = (q = '') =>
  useInfiniteQuery({
    queryKey: [...queryKeys.publicTrips, q],
    queryFn: ({pageParam}) => tripsApi.listPublic(pageParam, q),
    initialPageParam: 1,
    getNextPageParam: last =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
  });

// The destinations the user opened lately (private list), newest visit first
export const useRecentDestinations = () =>
  useQuery({
    queryKey: queryKeys.recentDestinations,
    queryFn: recentApi.list,
  });

// The keywords the user searched lately in Explore (private list), newest first
export const useSearchHistory = () =>
  useQuery({
    queryKey: queryKeys.searchHistory,
    queryFn: searchHistoryApi.list,
    retry: false,
  });

// Global search results: the first few of every group ("all") or pages of one type
export const useGlobalSearch = (q: string, type: SearchType) =>
  useInfiniteQuery({
    queryKey: queryKeys.globalSearch(q, type),
    queryFn: ({pageParam}) => globalSearchApi.search(q, type, pageParam),
    initialPageParam: 1,
    getNextPageParam: last => {
      const group = last.type === 'all' ? undefined : last.groups[last.type];
      return group && last.page * last.limit < group.total ? last.page + 1 : undefined;
    },
    enabled: q.length >= MIN_SEARCH,
    retry: false,
  });

// A few mixed rows while typing (the caller waits for the pause in typing)
export const useSearchSuggest = (q: string) =>
  useQuery({
    queryKey: queryKeys.searchSuggest(q),
    queryFn: () => globalSearchApi.suggest(q),
    enabled: q.length >= MIN_SEARCH,
    retry: false,
  });

export const usePopularSearches = () =>
  useQuery({
    queryKey: queryKeys.searchPopular,
    queryFn: globalSearchApi.popular,
    retry: false,
    staleTime: 5 * 60_000,
  });

// The user's own saved posts (private list), newest save first
export const useSavedPosts = () =>
  useInfiniteQuery({
    queryKey: queryKeys.savedPosts,
    queryFn: ({pageParam}) => tripsApi.savedPosts(pageParam),
    initialPageParam: 1,
    getNextPageParam: last =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
  });

export const usePublicTrip = (id: string) =>
  useQuery({
    queryKey: queryKeys.publicTrip(id),
    queryFn: () => tripsApi.getPublic(id),
    retry: false,
  });

export const useTrip = (id: string) =>
  useQuery({queryKey: queryKeys.trip(id), queryFn: () => tripsApi.get(id)});

export const usePreferences = () =>
  useQuery({queryKey: queryKeys.preferences, queryFn: profileApi.preferences});

export const useNotificationPreferences = () =>
  useQuery({
    queryKey: queryKeys.notificationPreferences,
    queryFn: profileApi.notificationPreferences,
  });

// unread schedule reminders (the bell badge), asked again every minute while the app is open
export const useReminderUnread = () =>
  useQuery({
    queryKey: queryKeys.reminderUnread,
    queryFn: reminderApi.unread,
    refetchInterval: REMINDER_POLL_MS,
  });

export const useReminders = (limit: number, unreadOnly = false) =>
  useQuery({
    queryKey: [...queryKeys.reminders, limit, unreadOnly],
    queryFn: () => reminderApi.list(1, limit, unreadOnly),
  });

export const useReminderSettings = () =>
  useQuery({
    queryKey: queryKeys.reminderSettings,
    queryFn: reminderApi.settings,
  });

export const useNotifications = () =>
  useQuery({
    queryKey: queryKeys.notifications,
    queryFn: profileApi.notifications,
  });

// AI suggestions: asked once per set of answers, never refetched by itself.
export const useGeneratedPlans = (params: GenerateParams) =>
  useQuery({
    queryKey: queryKeys.generate(params),
    queryFn: () => tripsApi.generate(params),
    staleTime: Infinity,
    retry: false,
  });

// Saved conversations (loaded when the history drawer opens).
export const useChats = (enabled: boolean) =>
  useQuery({queryKey: queryKeys.chats, queryFn: chatApi.list, enabled});

// AI-008: the trip a Live Travel Copilot conversation works from (what a question can point at)
export const useCopilotContext = (tripId: string) =>
  useQuery({
    queryKey: queryKeys.copilotContext(tripId),
    queryFn: () => travelAssistantApi.tripContext(tripId),
    retry: false,
  });

// AI-008: one saved conversation and its messages (not kept: it is read again every time it is opened)
export const useCopilotConversation = (id: string | null) =>
  useQuery({
    queryKey: ['copilotConversation', id] as const,
    queryFn: () => travelAssistantApi.get(id as string),
    enabled: !!id,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });

// AI-008: the conversations about one trip (loaded when the history opens)
export const useCopilotConversations = (tripId: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.copilotConversations(tripId),
    queryFn: () => travelAssistantApi.list(tripId),
    enabled,
  });

// Is the plan shared as a post (owner only), and its introduction
export const useTripPost = (id: string, enabled = true) =>
  useQuery({
    queryKey: queryKeys.tripPost(id),
    queryFn: () => tripsApi.postStatus(id),
    enabled,
  });

// Reviews of a destination, page by page (the average is over ALL the reviews)
export const useDestinationReviews = (destination: string) =>
  useInfiniteQuery({
    queryKey: queryKeys.destinationReviews(destination),
    queryFn: ({pageParam}) => reviewsApi.list(destination, pageParam),
    initialPageParam: 1,
    getNextPageParam: last =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
    retry: false,
  });
