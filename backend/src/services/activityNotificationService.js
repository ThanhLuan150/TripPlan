import notificationRepository from "../repositories/notificationRepository.js";
import userRepository from "../repositories/userRepository.js";
import notificationPreferenceService from "./notificationPreferenceService.js";
import postAccessService from "./postAccessService.js";

// Community activity notifications (COMMUNITY-010): somebody likes, comments on, replies to, follows or
// mentions the user, or interacts with what they posted. They are rows of the same Notification
// collection as the schedule reminders, so the notification center, the badge and the read / unread /
// delete endpoints are shared.
//
// The Like / Comment / Follow / Save services call the functions below AFTER their own action succeeded.
// A failure here is logged and swallowed: a notification must never make a like or a comment fail.
//
// Rules, applied in notify():
//  - nobody is notified about their own action;
//  - the recipient must be an active account that has not turned this kind of notification off;
//  - one notification per dedupeKey, so liking / unliking / following again does not notify again.

// notification type -> the preference that switches it (User.notificationPreferences)
export const PREFERENCE_OF = {
    post_like: "likes",
    post_comment: "comments",
    comment_reply: "replies",
    new_follower: "follows",
    mention: "mentions",
    comment_like: "interactions",
    post_save: "interactions",
};

const SNIPPET_LENGTH = 100;
const MAX_MENTIONS = 10;
// @username: the usernames of the app are lowercase letters, digits, "." "_" "-" (3 to 30 characters)
const MENTION = /(^|[^\w@.])@([a-z0-9][a-z0-9._-]{2,29})/gi;

const sameId = (a, b) => String(a) === String(b);

// A recipient is an account document (or lean row) or just an id.
const isAccount = (value) => Boolean(value) && typeof value === "object" && "isActive" in value;
const idOf = (recipient) => (isAccount(recipient) ? recipient._id : recipient);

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

const snippetOf = (text) => {
    const clean = String(text ?? "").replace(/\s+/g, " ").trim();
    return clean.length > SNIPPET_LENGTH ? `${clean.slice(0, SNIPPET_LENGTH - 1)}…` : clean;
};

// Creates ONE notification. Returns true only when a new row was created.
const notify = async ({ type, actor, recipient, post, comment, dedupeKey, data = {} }) => {
    try {
        const recipientId = idOf(recipient);
        if (!recipientId || !actor?._id || sameId(recipientId, actor._id)) {
            return false;
        }
        const user = isAccount(recipient) ? recipient : await userRepository.findById(recipientId);
        if (!user || user.isActive !== "active" || !notificationPreferenceService.wants(user, PREFERENCE_OF[type])) {
            return false;
        }
        return await notificationRepository.createOnce({
            userId: user._id,
            type,
            actorId: actor._id,
            tripId: post?._id,
            commentId: comment?._id,
            dedupeKey,
            data: { postTitle: post?.nameTrip ?? "", ...data },
            notificationDate: new Date(),
        });
    } catch (err) {
        console.error(`[activity-notification] ${err?.message ?? err}`);
        return false;
    }
};

// Somebody reacted to a post of the user.
const postLiked = (actor, post, reaction = "like") =>
    notify({ type: "post_like", actor, recipient: post.userId, post, dedupeKey: `post_like:${post._id}:${actor._id}`, data: { reaction } });

// Somebody saved a post of the user.
const postSaved = (actor, post) =>
    notify({ type: "post_save", actor, recipient: post.userId, post, dedupeKey: `post_save:${post._id}:${actor._id}` });

// Somebody followed the user.
const followed = (actor, target) => notify({ type: "new_follower", actor, recipient: target, dedupeKey: `new_follower:${target._id}:${actor._id}` });

// Somebody reacted to a comment of the user.
const commentLiked = (actor, post, comment, reaction = "like") =>
    notify({
        type: "comment_like",
        actor,
        recipient: comment.userId,
        post,
        comment,
        dedupeKey: `comment_like:${comment._id}:${actor._id}`,
        data: { reaction, snippet: snippetOf(comment.content) },
    });

// Mentions of a comment: one notification per mentioned account that may read the post. Dedupe by
// comment + recipient, so only a name that was not there before is notified when a comment is edited.
const mentionJobs = async (actor, post, comment, send) => {
    const names = extractMentions(comment.content);
    const mentioned = names.length ? await userRepository.findActiveByUsernames(names) : [];
    const jobs = [];
    for (const user of mentioned) {
        // somebody who may not read the post is not told what was written about it
        if (await postAccessService.canView(post, user)) {
            jobs.push(send("mention", user, (id) => `mention:${comment._id}:${id}`));
        }
    }
    return jobs;
};

// A new comment or reply. Each person gets at most ONE notification for it, the most specific one:
// mention > reply to their comment > comment on their post.
// parent: the comment that was answered (null for a comment of the post itself).
const commentAdded = async (actor, post, comment, parent = null) => {
    try {
        const data = { snippet: snippetOf(comment.content) };
        const done = new Set([String(actor._id)]);
        const send = (type, recipient, key) => {
            const id = String(idOf(recipient));
            if (done.has(id)) {
                return null;
            }
            done.add(id);
            return notify({ type, actor, recipient, post, comment, dedupeKey: key(id), data });
        };
        const jobs = [];

        jobs.push(...(await mentionJobs(actor, post, comment, send)));
        if (parent) {
            jobs.push(send("comment_reply", parent.userId, (id) => `comment_reply:${comment._id}:${id}`));
        }
        jobs.push(send("post_comment", post.userId, (id) => `post_comment:${comment._id}:${id}`));
        return (await Promise.all(jobs.filter(Boolean))).filter(Boolean).length;
    } catch (err) {
        console.error(`[activity-notification] ${err?.message ?? err}`);
        return 0;
    }
};

// A comment was edited: only NEW @mentions notify (the ones already notified are deduplicated).
const commentEdited = async (actor, post, comment) => {
    try {
        const data = { snippet: snippetOf(comment.content) };
        const done = new Set([String(actor._id)]);
        const send = (type, recipient, key) => {
            const id = String(idOf(recipient));
            if (done.has(id)) {
                return null;
            }
            done.add(id);
            return notify({ type, actor, recipient, post, comment, dedupeKey: key(id), data });
        };
        return (await Promise.all((await mentionJobs(actor, post, comment, send)).filter(Boolean))).filter(Boolean).length;
    } catch (err) {
        console.error(`[activity-notification] ${err?.message ?? err}`);
        return 0;
    }
};

// The comment was removed: its notifications have nothing to open any more.
const commentsRemoved = async (commentIds) => {
    try {
        await notificationRepository.removeByComments(commentIds);
    } catch (err) {
        console.error(`[activity-notification] ${err?.message ?? err}`);
    }
};

export default { notify, postLiked, postSaved, followed, commentLiked, commentAdded, commentEdited, commentsRemoved, extractMentions };
