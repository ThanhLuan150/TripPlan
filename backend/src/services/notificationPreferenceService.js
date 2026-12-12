import userRepository from "../repositories/userRepository.js";
import HttpError from "../utils/HttpError.js";

// Which notifications an account wants (stored on User.notificationPreferences).
// Notifications are admin announcements (see Announcement.category). Optional types can be turned
// off one by one; MANDATORY types (system: maintenance, security, policy) are always delivered and
// cannot be disabled. A new account has no stored value and gets DEFAULT_PREFERENCES (all on).
// Every function takes the id of the CALLER, never an id from the client.

// updates / tips / promotions are announcement categories; the others switch community activity
// notifications (COMMUNITY-010): likes, comments, replies, follows, mentions, interactions (comment likes, saves).
export const ANNOUNCEMENT_TYPES = ["updates", "tips", "promotions"];
export const ACTIVITY_PREFERENCES = ["likes", "comments", "replies", "follows", "mentions", "interactions"];
export const OPTIONAL_TYPES = [...ANNOUNCEMENT_TYPES, ...ACTIVITY_PREFERENCES];
export const MANDATORY_TYPES = ["system"];
export const DEFAULT_PREFERENCES = Object.freeze(Object.fromEntries(OPTIONAL_TYPES.map((type) => [type, true])));

const bad = (message) => new HttpError(400, message);

const present = (stored) =>
    Object.fromEntries(OPTIONAL_TYPES.map((type) => [type, typeof stored?.[type] === "boolean" ? stored[type] : DEFAULT_PREFERENCES[type]]));

const view = (stored) => ({ preferences: present(stored), mandatory: MANDATORY_TYPES });

// Only the types the client sent are changed; mandatory or unknown types are rejected.
const validate = (body) => {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw bad("Invalid notification preferences");
    }
    const keys = Object.keys(body);
    if (keys.length === 0) {
        throw bad("Please send at least one notification type");
    }
    for (const key of keys) {
        if (MANDATORY_TYPES.includes(key)) {
            throw bad(`"${key}" notifications are required and cannot be turned off`);
        }
        if (!OPTIONAL_TYPES.includes(key)) {
            throw bad(`Unknown notification type "${key.slice(0, 30)}"`);
        }
        if (typeof body[key] !== "boolean") {
            throw bad(`Invalid value for ${key}`);
        }
    }
    return Object.fromEntries(keys.map((key) => [key, body[key]]));
};

// The categories this account must NOT receive (never a mandatory one). Used when notifications are
// listed, so a turned-off type is never delivered.
const disabledCategories = (user) => {
    const prefs = present(user?.notificationPreferences);
    return ANNOUNCEMENT_TYPES.filter((type) => !prefs[type]);
};

// Should an announcement of this category reach this account? Missing/unknown category = mandatory.
const isEnabled = (user, category) => !disabledCategories(user).includes(category);

// Does this account want this kind of community notification (one of ACTIVITY_PREFERENCES)?
const wants = (user, preference) => present(user?.notificationPreferences)[preference] !== false;

const get = async (userId) => {
    const user = await userRepository.findById(userId);
    if (!user) {
        throw new HttpError(404, "User not found");
    }
    return view(user.notificationPreferences);
};

const save = async (userId, body) => {
    const changes = validate(body);
    const user = await userRepository.findById(userId);
    if (!user) {
        throw new HttpError(404, "User not found");
    }
    const next = { ...present(user.notificationPreferences), ...changes };
    await userRepository.updateById(userId, { notificationPreferences: next });
    return { message: "Notification preferences saved", ...view(next) };
};

export default { get, save, validate, disabledCategories, isEnabled, wants };
