import type {Assessment} from './types';

// True when something counted in favour of the place was not checked by anyone.
export const restsOnUnverified = (data: Assessment) =>
  [...data.requirements, ...data.custom].some(
    item => (item.status === 'met' || item.status === 'partial') && item.basis !== 'verified',
  );
