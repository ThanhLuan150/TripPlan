// Travel preferences the AI personalizes with (same groups, options and limits as the backend).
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

export const PREFERENCE_CATEGORIES = PREFERENCE_OPTIONS.categories;
export type PreferenceCategory = (typeof PREFERENCE_CATEGORIES)[number];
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
export const selectionOf = (preferences?: Partial<PreferenceSelection> | null): PreferenceSelection => ({
  ...emptySelection(),
  ...Object.fromEntries(PREFERENCE_GROUPS.map(group => [group, preferences?.[group] ?? []])),
});

export const hasSelection = (selection: PreferenceSelection) => PREFERENCE_GROUPS.some(group => selection[group].length > 0);

// i18n key of the problem with the form, or null when it can be saved
export const preferencesErrorKey = (selection: PreferenceSelection, notes: string): string | null => {
  if (notes.trim().length > MAX_PREFERENCE_NOTES) {
    return 'profile.preferences.errors.notesLong';
  }
  if (!hasSelection(selection) && !notes.trim()) {
    return 'profile.preferences.errors.empty';
  }
  return null;
};

// First-time setup: asked once after sign-in while nothing is saved and the step was not skipped
export const needsPreferencesSetup = (preferences?: Partial<TravelPreferences> | null) =>
  Boolean(preferences) &&
  !hasSelection(selectionOf(preferences)) &&
  !preferences?.notes &&
  !preferences?.skipped;

export const PREFERENCES_KEY = ['travelPreferences'];
