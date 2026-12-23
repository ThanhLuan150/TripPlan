import type {TravelAssistantBounds, TravelAssistantSettings} from './types';

// The settings form of the Live Travel Copilot: the text of its fields and the checks that are the same as the
// backend's (travelAssistantSettingsService): whole numbers inside the bounds, a day never allows less than an hour.

export interface SettingsDraft {
  enabled: boolean;
  hourlyLimit: string;
  dailyLimit: string;
  timeoutSeconds: string;
  preferredModel: string;
}

export type NumberField = keyof TravelAssistantBounds;
export const NUMBER_FIELDS: NumberField[] = ['hourlyLimit', 'dailyLimit', 'timeoutSeconds'];

export interface SettingsError {
  key: string;
  params?: Record<string, number>;
}

export const draftOf = (settings: TravelAssistantSettings): SettingsDraft => ({
  enabled: settings.enabled,
  hourlyLimit: String(settings.hourlyLimit),
  dailyLimit: String(settings.dailyLimit),
  timeoutSeconds: String(settings.timeoutSeconds),
  preferredModel: settings.preferredModel,
});

// "12" -> 12; anything else (empty, "1.5", "1e3", "-2") -> NaN
export const wholeNumber = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN);

// i18n key (and values) of what is wrong, by field; {} when the draft can be saved
export const validateSettings = (draft: SettingsDraft, bounds: TravelAssistantBounds) => {
  const errors: Partial<Record<NumberField, SettingsError>> = {};
  for (const field of NUMBER_FIELDS) {
    const [min, max] = bounds[field];
    const value = wholeNumber(draft[field]);
    if (!Number.isInteger(value) || value < min || value > max) {
      errors[field] = {key: 'admin.travelAssistant.errors.range', params: {min, max}};
    }
  }
  if (!errors.hourlyLimit && !errors.dailyLimit && wholeNumber(draft.dailyLimit) < wholeNumber(draft.hourlyLimit)) {
    errors.dailyLimit = {key: 'admin.travelAssistant.errors.dailyBelowHourly'};
  }
  return errors;
};

export const isDirty = (draft: SettingsDraft, settings: TravelAssistantSettings) =>
  draft.enabled !== settings.enabled ||
  draft.preferredModel !== settings.preferredModel ||
  NUMBER_FIELDS.some(field => wholeNumber(draft[field]) !== settings[field]);
