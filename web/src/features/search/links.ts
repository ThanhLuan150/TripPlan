import {routes} from '@/app/routes';
import type {PlaceHit, PostHit, SearchGroup, Suggestion, TripHit, UserHit} from './types';

// Where each kind of result opens.
export const tripLink = (trip: TripHit) => routes.DetailTripScreen(trip.id);
export const postLink = (post: PostHit) => routes.PublicTrip(post.id);
export const userLink = (user: UserHit) => routes.UserProfile(user.id);

// A destination opens its page; a place of a trip opens that trip (the planner when the trip is the
// caller's or shared with them, the read only page when it is a public post).
export const placeLink = (place: PlaceHit) => {
  if (place.source === 'destination' || !place.tripId) return routes.Destination(place.name);
  return place.tripAccess === 'public' ? routes.PublicTrip(place.tripId) : routes.DetailTripScreen(place.tripId);
};

const SUGGESTION_LINKS: Record<SearchGroup, (id: string, label: string) => string> = {
  trips: id => routes.DetailTripScreen(id),
  posts: id => routes.PublicTrip(id),
  users: id => routes.UserProfile(id),
  places: (id, label) => (id.startsWith('destination:') ? routes.Destination(label) : searchLink(label, 'places')),
};

export const suggestionLink = (item: Suggestion) => SUGGESTION_LINKS[item.type](item.id, item.label);

// the search page for a keyword (and a type)
export const searchLink = (q: string, type?: string) =>
  `${routes.Search}?q=${encodeURIComponent(q)}${type && type !== 'all' ? `&type=${type}` : ''}`;
