// Mobile screen name -> web path.
export const routes = {
  LandingPage: '/',
  Login: '/login',
  Registration: '/registration',
  ForgotPassword: '/forgot-password',
  NewPassword: '/new-password',
  // bottom tabs ("Homestack")
  Home: '/home', // 'Trang chủ'
  Assistant: '/assistant', // 'Trợ lý'
  Chat: '/assistant/chat',
  AddNewTrip: '/assistant/trips',
  TripInvitations: '/invitations', // page: pending invitations to other people's trips (also a tab of the trip list)
  TripPlanChoose: '/assistant/trips/new',
  GenerateTripsScreen: '/assistant/trips/generate',
  DetailTripScreen: (idTrip: string) => `/assistant/trips/${idTrip}`,
  MapScreen: (idTrip: string) => `/assistant/trips/${idTrip}/map`,
  BudgetOverviewScreen: (idTrip: string) => `/assistant/trips/${idTrip}/budget`,
  TripCopilotScreen: (idTrip: string) => `/assistant/trips/${idTrip}/copilot`, // AI-008 Live Travel Copilot (?c=<conversation id> or ?day=<day id>)
  DisruptionsScreen: (idTrip: string) => `/assistant/trips/${idTrip}/disruptions`, // AI-009 report a disruption, recovery history
  DisruptionScreen: (idTrip: string, id: string) => `/assistant/trips/${idTrip}/disruptions/${id}`, // AI-009 analysis, options, apply, undo
  FoodScreen: '/food', // AI-010 analyse a menu photo, history (?trip=<id>)
  FoodAnalysisScreen: (id: string) => `/food/analyses/${id}`, // AI-010 dishes of one menu
  FoodDishScreen: (id: string) => `/food/dishes/${id}`, // AI-010 dish detail and questions
  FoodSaved: '/food/saved', // AI-010 personal food collection
  FoodPreferences: '/food/preferences', // AI-010 what the person avoids
  AccessibilityScreen: '/accessibility', // AI-011 check a place, browse by features (?name=&province=)
  AccessibilityPreferences: '/accessibility/preferences', // AI-011 what the person needs (private)
  AccessibilityPlaceScreen: (id: string) => `/accessibility/places/${id}`, // AI-011 what is recorded about a place
  AccessibilityAssessmentScreen: (id: string) => `/accessibility/assessments/${id}`, // AI-011 compatibility
  AccessibilityCompare: '/accessibility/compare', // AI-011 comparison (?ids=a,b)
  LandmarkScreen: '/landmarks', // AI-014 recognise a landmark from a photo, history (?trip=<id>)
  LandmarkRecognitionScreen: (id: string) => `/landmarks/${id}`, // AI-014 candidates of one photo
  LandmarkDetailScreen: (id: string, candidateId: string) => `/landmarks/${id}/${candidateId}`, // AI-014 one landmark and questions
  LandmarkSaved: '/landmarks/saved', // AI-014 personal landmark collection
  LandmarkSavedDetail: (id: string) => `/landmarks/saved/${id}`,
  CulturalScreen: '/culture', // AI-012 cultural guide of a destination (?destination= or ?trip=)
  CulturalGuideScreen: (id: string) => `/culture/guides/${id}`, // AI-012 one guide
  CulturalAsk: '/culture/ask', // AI-012 questions and history
  LanguageCoach: '/language-coach', // AI-013 pick a roleplay (?scenario=&target=&level=)
  LanguageCoachSession: (id: string) => `/language-coach/sessions/${id}`, // AI-013 one conversation
  LanguageCoachProgress: '/language-coach/progress', // AI-013 history, progress, vocabulary
  Explore: '/explore', // public trips of everyone
  Recommend: '/assistant/recommend', // AI destination suggestions
  PublicTrip: (id: string) => `/trip/${id}`, // public, read only view of a public trip
  Destination: (name: string) => `/destination/${encodeURIComponent(name)}`, // public: reviews and average rating of a destination
  SharedTrip: (token: string) => `/shared/${token}`, // public, read only
  SavedPosts: '/saved', // the signed-in user's saved posts (private)
  RecentDestinations: '/recent-destinations', // destinations the signed-in user opened lately (private)
  Ranking: '/ranking', // 'Xếp hạng'
  Profile: '/profile', // 'Tài khoản'
  UserFollowers: (id: string) => `/user/${id}/followers`, // who follows an account (id or 'me')
  UserFollowing: (id: string) => `/user/${id}/following`, // whom an account follows
  UserPosts: (id: string) => `/user/${id}/posts`, // public posts of an account (id or 'me')
  People: '/people', // find people by name (then open their profile / follow)
  Search: '/search', // UX-006 global search: trips, posts, people and places (?q&type&page)
  UserProfile: (id: string) => `/user/${id}`, // public profile of another account (Follow)
  // stack screens without the tab bar
  Editprofile: '/profile/edit',
  Preferences: '/profile/preferences', // AI travel preferences
  NotificationPreferences: '/profile/notification-preferences', // which notification types to receive
  ReminderSettings: '/profile/reminder-settings', // schedule reminders: what, how long before, when
  Notification: '/notification',
  VideoTravel: '/videos',
  WhatAloca: '/what-aloca',
  Benefit: '/benefit',
} as const;

// Admin panel (web only, role "admin"): features/admin, loaded on demand.
export const adminRoutes = {
  root: '/admin',
  dashboard: '/admin/dashboard',
  users: '/admin/users',
  user: (id: string) => `/admin/users/${id}`,
  trips: '/admin/trips',
  reviews: '/admin/reviews',
  challenges: '/admin/challenges',
  ai: '/admin/ai',
  travelAssistant: '/admin/travel-assistant',
  disruptions: '/admin/disruptions',
  foodIntelligence: '/admin/food-intelligence',
  accessibility: '/admin/accessibility',
  cultural: '/admin/cultural',
  landmarks: '/admin/landmarks',
  languageCoach: '/admin/language-coach',
  videos: '/admin/videos',
  home: '/admin/home',
  notifications: '/admin/notifications',
  analytics: '/admin/analytics',
  reports: '/admin/reports',
  settings: '/admin/settings',
  activityLogs: '/admin/activity-logs',
  moderation: '/admin/moderation',
  moderationHistory: '/admin/moderation-history',
  commentModeration: '/admin/comment-moderation',
  roles: '/admin/roles',
} as const;

