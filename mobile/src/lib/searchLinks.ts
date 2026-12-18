import type {PlaceHit, SearchSuggestion} from '../api';

// Where a result opens: [screen, params] for navigation.navigate.
export type Target = [string, Record<string, unknown>?];

export const placeTarget = (place: PlaceHit): Target => {
  if (place.source === 'destination' || !place.tripId) {
    return ['DestinationReviews', {destination: place.name}];
  }
  // the planner for the caller's own / shared trips, the read only page for a public post
  return place.tripAccess === 'public'
    ? ['PublicTripDetail', {id: place.tripId}]
    : ['TripDetail', {id: place.tripId}];
};

export const suggestionTarget = (item: SearchSuggestion): Target | null => {
  switch (item.type) {
    case 'trips':
      return ['TripDetail', {id: item.id}];
    case 'posts':
      return ['PublicTripDetail', {id: item.id}];
    case 'users':
      return ['UserProfile', {id: item.id}];
    default:
      // a destination opens its page; a place of a trip is searched by its name
      return item.id.startsWith('destination:')
        ? ['DestinationReviews', {destination: item.label}]
        : null;
  }
};
