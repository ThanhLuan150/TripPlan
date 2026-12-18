// UX-006 Global search: what GET /search, /search/suggest and /search/popular answer.
export const SEARCH_TYPES = ['all', 'trips', 'posts', 'users', 'places'] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];
export type SearchGroup = Exclude<SearchType, 'all'>;
export const SEARCH_GROUPS: SearchGroup[] = ['trips', 'posts', 'users', 'places'];

export interface TripHit {
  id: string;
  nameTrip: string;
  location: string;
  startDate?: string;
  endDate?: string;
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
  postedAt?: string;
  audience: 'public' | 'followers' | 'only_me';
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
  tripCount?: number;
  tripAccess?: 'own' | 'member' | 'public';
}

export interface HitsByGroup {
  trips: TripHit;
  posts: PostHit;
  users: UserHit;
  places: PlaceHit;
}

export type GroupResult<G extends SearchGroup> = {items: HitsByGroup[G][]; total: number};

export interface SearchResponse {
  q: string;
  type: SearchType;
  page: number;
  limit: number;
  counts: Partial<Record<SearchGroup, number>>;
  groups: {[G in SearchGroup]?: GroupResult<G>};
}

export interface Suggestion {
  type: SearchGroup;
  id: string;
  label: string;
  subtitle: string;
}
