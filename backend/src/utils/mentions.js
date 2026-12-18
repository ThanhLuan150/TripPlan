// @mentions in a text (COMMUNITY-010 / COMMUNITY-009).

const MAX_MENTIONS = 10;
// @username: the usernames of the app are lowercase letters, digits, "." "_" "-" (3 to 30 characters)
const MENTION = /(^|[^\w@.])@([a-z0-9][a-z0-9._-]{2,29})/gi;

// "lan_anh." -> "lan_anh". A plain loop (no regex backtracking on a long run of "." or "-").
const stripTrailingPunctuation = (name) => {
    let end = name.length;
    while (end > 0 && (name[end - 1] === "." || name[end - 1] === "-")) {
        end -= 1;
    }
    return name.slice(0, end);
};

// Usernames written as @name in a text, lowercase, without repeats (at most MAX_MENTIONS).
export const extractMentions = (text) => {
    const found = new Set();
    for (const match of String(text ?? "").matchAll(MENTION)) {
        found.add(stripTrailingPunctuation(match[2].toLowerCase()));
        if (found.size >= MAX_MENTIONS) {
            break;
        }
    }
    return [...found];
};
