import {Trip} from '../api';

const MAX_TRIPS = 3;

// The trips to continue first on the home screen: the ones that have not ended (soonest start
// first), then the latest finished ones.
export const pickHomeTrips = (trips: Trip[], now = Date.now()): Trip[] => {
  const time = (value: string) => new Date(value).getTime() || 0;
  const upcoming = trips
    .filter(trip => time(trip.endDate) >= now)
    .sort((a, b) => time(a.startDate) - time(b.startDate));
  const past = trips
    .filter(trip => time(trip.endDate) < now)
    .sort((a, b) => time(b.startDate) - time(a.startDate));
  return [...upcoming, ...past].slice(0, MAX_TRIPS);
};
