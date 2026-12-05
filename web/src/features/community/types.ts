// Public profile of another account (GET /user/:id/profile), with the follow state of the signed-in user.
export interface CommunityUser {
  id: string;
  fullname: string;
  image?: string;
  backgroundImage?: string;
  experience: number;
  // the signed-in user looking at their own profile: no Follow button
  isSelf: boolean;
  following: boolean;
  followersCount: number;
  followingCount: number;
  // activity numbers computed by the server; trips / favorites only for the owner (private data)
  stats?: ProfileStatsData;
}

export interface ProfileStatsData {
  trips?: number;
  posts: number;
  favorites?: number;
  followers: number;
  following: number;
}

// Answer of POST / DELETE /user/:id/follow
export interface FollowState {
  message: string;
  following: boolean;
  followersCount: number;
  followingCount: number;
}

// One result of the people search (GET /user/search?q=): what a profile card shows, nothing private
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
