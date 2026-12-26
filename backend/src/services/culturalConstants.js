// AI-012 AI Cultural Intelligence: the fixed vocabulary shared by the models, the services and the AI prompt.

export const CULTURE_CATEGORIES = ["greetings", "dining", "tipping", "dress", "religious", "behavior", "photography", "social"];
export const CULTURE_SCENARIOS = ["home_visit", "restaurant", "religious_site", "locals", "public_transport", "market"];
// what a statement is: a legal rule or official regulation, a social custom, or practical advice
export const ITEM_TYPES = ["law", "custom", "recommendation"];
export const SOURCE_KINDS = ["official", "reputable"];
export const SOURCE_STATUSES = ["active", "revoked"];
export const GUIDE_STATUSES = ["visible", "hidden"];
export const CONTENT_FLAGS = ["stereotype_removed", "blocked_term_removed", "law_downgraded", "unsourced_removed"];

export const COUNTRY_CODES = [
    "AE", "AR", "AT", "AU", "BD", "BE", "BR", "BT", "CA", "CH", "CL", "CN", "CO", "CU", "CZ", "DE", "DK", "EG", "ES", "FI", "FR", "GB",
    "GR", "HK", "HR", "HU", "ID", "IE", "IL", "IN", "IR", "IS", "IT", "JO", "JP", "KE", "KH", "KR", "LA", "LK", "MA", "MM", "MN", "MO",
    "MV", "MX", "MY", "NL", "NO", "NP", "NZ", "OM", "PE", "PH", "PK", "PL", "PT", "QA", "RO", "RU", "SA", "SE", "SG", "TH", "TR", "TW",
    "TZ", "UA", "US", "UZ", "VN", "ZA",
];
export const DEFAULT_COUNTRY = "VN";

export const MAX_DESTINATION = 120;
export const MAX_QUESTION = 500;
export const MAX_LIST = 15;
export const MAX_LIST_ITEM = 120;
