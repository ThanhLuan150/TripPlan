// AI-014: the fixed vocabulary shared by the services and the AI prompt.

export const LANDMARK_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const DETAIL_SECTIONS = ["historicalBackground", "culturalSignificance", "architecture", "interestingFacts", "visitorInfo"];
// below MEDIUM = "low"; a candidate under MIN_CONFIDENCE is noise and is not shown
export const HIGH_CONFIDENCE = 0.8;
export const MEDIUM_CONFIDENCE = 0.5;
export const MIN_CONFIDENCE = 0.2;
// two candidates closer than this are not told apart
export const CLEAR_MARGIN = 0.2;
export const NEARBY_SOURCE_ID = "nearby";
