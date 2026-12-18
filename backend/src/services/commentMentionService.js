import mongoose from "mongoose";
import postCommentRepository from "../repositories/postCommentRepository.js";
import userRepository from "../repositories/userRepository.js";
import postAccessService from "./postAccessService.js";
import { extractMentions } from "../utils/mentions.js";

// @mentions of comments (COMMUNITY-009).
//  - resolve(): the @usernames of a text that are VALID: an existing, active account that may read the post.
//    Anything else stays plain text (nothing is stored, nobody is notified). The result is stored on the comment.
//  - suggest(): the autocomplete list shown while the user types "@lan".

const SUGGESTION_LIMIT = 8;
// what a username may contain (3-30 chars in the app); a prefix may be shorter
const PREFIX = /^[a-z0-9._-]{0,30}$/i;

const card = (user) => ({ id: String(user._id), username: user.username, fullname: user.fullname || user.username, image: user.image ?? "" });

// [{ userId, username }] of the valid mentions of `content`, in the order they were written.
const resolve = async (post, content) => {
    const names = extractMentions(content);
    if (names.length === 0) {
        return [];
    }
    const users = await userRepository.findActiveByUsernames(names);
    const valid = [];
    for (const name of names) {
        const user = users.find((u) => u.username === name);
        if (user && (await postAccessService.canView(post, user))) {
            valid.push({ userId: user._id, username: user.username });
        }
    }
    return valid;
};

// Accounts to suggest after "@" + q. No q yet: the people of the conversation (the post's owner and the latest
// commenters). With q: active accounts whose username starts with it. The writer is never suggested and an
// account that may not read the post is left out. An invalid q simply gives no suggestion.
const suggest = async (actor, post, rawQ) => {
    const q = String(rawQ ?? "").trim().replace(/^@/, "");
    if (!PREFIX.test(q)) {
        return [];
    }
    let users;
    if (q) {
        users = await userRepository.findMentionable(q, SUGGESTION_LIMIT + 1);
    } else {
        const writers = await postCommentRepository.recentWriterIds(post._id, SUGGESTION_LIMIT);
        const ids = [post.userId, ...writers].filter(Boolean).map(String);
        users = await userRepository.findMentionableByIds([...new Set(ids)].filter((id) => mongoose.isValidObjectId(id)));
    }
    const out = [];
    for (const user of users) {
        if (String(user._id) !== String(actor._id) && (await postAccessService.canView(post, user))) {
            out.push(card(user));
        }
        if (out.length === SUGGESTION_LIMIT) {
            break;
        }
    }
    return out;
};

export default { resolve, suggest };
