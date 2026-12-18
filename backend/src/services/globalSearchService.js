import tripPlanRepository from "../repositories/tripPlanRepository.js";
import tripMemberRepository from "../repositories/tripMemberRepository.js";
import userRepository from "../repositories/userRepository.js";
import followRepository from "../repositories/followRepository.js";
import placeSearchRepository from "../repositories/placeSearchRepository.js";
import searchHistoryRepository from "../repositories/searchHistoryRepository.js";
import postAccessService, { audienceOf } from "./postAccessService.js";
import postAuthorService from "./postAuthorService.js";
import HttpError from "../utils/HttpError.js";
import { cleanKeyword, keywordPattern } from "../utils/searchPattern.js";
import { COUNTRY, PROVINCES, isDomesticLocation } from "../utils/provinces.js";
import { kindOf, kindsNamedBy } from "../utils/placeKinds.js";

// UX-006 Global search: one keyword over trips, community posts, people and places.
// Everything is read through the CALLER (the token), and every group applies its own access rule:
//   trips  -> only the caller's own trips and the ones shared with them (never deleted)
//   posts  -> public posts and the "followers" posts of accounts the caller follows (same rule as the feed)
//   users  -> active, non-admin accounts, public card only (no email / phone / address)
//   places -> places of trips the caller may read, plus the destinations catalog
// The keyword only ever narrows these filters, so a private item can not be reached through search.

export const SEARCH_TYPES = ["all", "trips", "posts", "users", "places"];
export const GROUPS = ["trips", "posts", "users", "places"];
export const MIN_SEARCH = 2;
export const PREVIEW_LIMIT = 5; // per group when searching "all"
export const MAX_LIMIT = 30;
export const SUGGEST_LIMIT = 8;
export const POPULAR_LIMIT = 8;
export const POPULAR_DAYS = 30;
export const POPULAR_MIN_USERS = 2; // a keyword is shown to others only when several accounts searched it

// Shown when too few keywords are popular yet (and always safe: public destinations).
export const CURATED_KEYWORDS = ["Đà Nẵng", "Hà Nội", "Phú Quốc", "Đà Lạt", "Hội An", "Sa Pa", "Nha Trang", "Hà Giang"];

const pageOf = (query) => ({
    page: Math.max(1, Number.parseInt(query.page, 10) || 1),
    limit: Math.min(MAX_LIMIT, Math.max(1, Number.parseInt(query.limit, 10) || 10)),
});

const parse = (query = {}) => {
    const { keyword, error } = cleanKeyword(query.q);
    if (error) {
        throw new HttpError(400, error);
    }
    if (keyword.length < MIN_SEARCH) {
        throw new HttpError(400, `q must be at least ${MIN_SEARCH} characters`);
    }
    const type = query.type === undefined || query.type === "" ? "all" : query.type;
    if (typeof type !== "string" || !SEARCH_TYPES.includes(type)) {
        throw new HttpError(400, `type must be one of: ${SEARCH_TYPES.join(", ")}`);
    }
    return { keyword, type };
};

const memberTripIdsOf = async (actor) => (await tripMemberRepository.findByUser(actor._id)).map((row) => row.tripId);

// ---- groups ----

const searchTrips = async (actor, keyword, { skip, limit }) => {
    const memberships = await tripMemberRepository.findByUser(actor._id);
    const roleOf = new Map(memberships.map((row) => [String(row.tripId), row.role]));
    const { items, total } = await tripPlanRepository.searchAccessibleTrips({
        keyword,
        userId: actor._id,
        memberTripIds: memberships.map((row) => row.tripId),
        skip,
        limit,
    });
    return {
        total,
        items: items.map((trip) => ({
            id: String(trip._id),
            nameTrip: trip.nameTrip,
            location: trip.location ?? "",
            startDate: trip.startDate,
            endDate: trip.endDate,
            imageUrl: trip.imageUrl ?? "",
            visibility: trip.visibility ?? "private",
            description: (trip.description || trip.postContent || "").slice(0, 160),
            // "owner" for the caller's own trips, otherwise the member role ("view" | "edit")
            role: String(trip.userId) === String(actor._id) ? "owner" : roleOf.get(String(trip._id)) ?? "view",
        })),
    };
};

const searchPosts = async (actor, keyword, { skip, limit }) => {
    const [access, authorIds] = await Promise.all([postAccessService.accessFor(actor), userRepository.findIdsByName(keyword)]);
    const { items, total } = await tripPlanRepository.searchPosts({ keyword, authorIds, access, skip, limit });
    const cards = postAuthorService.markMine(actor, await postAuthorService.decorate(items));
    return {
        total,
        items: cards.map((post) => ({
            id: String(post._id),
            nameTrip: post.nameTrip,
            location: post.location ?? "",
            content: (post.postContent ?? "").slice(0, 200),
            image: post.postImages?.[0] ?? "",
            postedAt: post.postedAt,
            audience: audienceOf(post),
            author: post.author,
            mine: post.mine,
        })),
    };
};

const searchUsers = async (actor, keyword, { skip, limit }) => {
    const { items, total } = await userRepository.searchProfiles({ keyword, excludeId: actor._id, skip, limit });
    const ids = items.map((user) => user._id);
    const followed = ids.length ? await followRepository.followedAmong(actor._id, ids) : new Set();
    return {
        total,
        items: items.map((user) => ({
            id: String(user._id),
            fullname: user.fullname || user.username,
            username: user.username,
            image: user.image ?? "",
            experience: user.experience ?? 0,
            following: followed.has(String(user._id)),
        })),
    };
};

// The app's destinations (provinces) that match, as place rows.
const catalogPlaces = (keyword) => {
    const pattern = new RegExp(keywordPattern(keyword), "i");
    // the country matches every destination of the app ("Việt Nam" lists them all)
    const byCountry = pattern.test(COUNTRY);
    return PROVINCES.filter((name) => byCountry || pattern.test(name)).map((name) => ({
        id: `destination:${name}`,
        source: "destination",
        name,
        city: name,
        country: COUNTRY,
        kind: "destination",
    }));
};

const tripAccessOf = (place, actor, memberTripIds) => {
    if (String(place.tripOwner) === String(actor._id)) {
        return "own";
    }
    return memberTripIds.some((id) => String(id) === String(place.tripId)) ? "member" : "public";
};

// Destinations first, then the places of readable trips. One window [skip, skip + limit) over both lists.
const searchPlaces = async (actor, keyword, { skip, limit }) => {
    const catalog = catalogPlaces(keyword);
    const fromCatalog = catalog.slice(skip, skip + limit);
    const need = limit - fromCatalog.length;
    const [memberTripIds, followingIds] = await Promise.all([memberTripIdsOf(actor), followRepository.followingIds(actor._id)]);
    const found = await placeSearchRepository.searchPlaces({
        keyword,
        kindIds: kindsNamedBy(keyword),
        access: { viewerId: actor._id, memberTripIds, followingIds },
        skip: Math.max(0, skip - catalog.length),
        limit: need,
    });
    const fromTrips = need > 0 ? found.items : [];
    return {
        total: catalog.length + found.total,
        items: [
            ...fromCatalog,
            ...fromTrips.map((place) => ({
                id: String(place.id),
                source: "trip",
                name: place.name,
                city: place.address || place.tripLocation || "",
                country: isDomesticLocation(place.tripLocation) ? COUNTRY : place.tripLocation,
                kind: kindOf(place.name, place.summary),
                imageUrl: place.imageUrl ?? "",
                tripId: String(place.tripId),
                tripName: place.tripName ?? "",
                tripCount: place.tripCount,
                // how the caller opens that trip: "own" and "member" in the planner, "public" as a read only post
                tripAccess: tripAccessOf(place, actor, memberTripIds),
            })),
        ],
    };
};

const RUNNERS = { trips: searchTrips, posts: searchPosts, users: searchUsers, places: searchPlaces };

// ---- public functions ----

// GET /search?q&type&page&limit. type "all": the first PREVIEW_LIMIT of every group (page ignored);
// one type: that group, paginated. counts always has the total of every group requested.
const search = async (actor, query = {}) => {
    const { keyword, type } = parse(query);
    const { page, limit } = type === "all" ? { page: 1, limit: PREVIEW_LIMIT } : pageOf(query);
    const wanted = type === "all" ? GROUPS : [type];
    const window = { skip: (page - 1) * limit, limit };
    const results = await Promise.all(wanted.map((group) => RUNNERS[group](actor, keyword, window)));
    const groups = {};
    const counts = {};
    wanted.forEach((group, index) => {
        groups[group] = { items: results[index].items, total: results[index].total };
        counts[group] = results[index].total;
    });
    return { message: "Search successfully", q: keyword, type, page, limit, counts, groups };
};

// GET /search/suggest?q: a few mixed rows to autocomplete while typing (2+ characters, else nothing).
const suggest = async (actor, query = {}) => {
    const { keyword, error } = cleanKeyword(query.q);
    if (error) {
        throw new HttpError(400, error);
    }
    if (keyword.length < MIN_SEARCH) {
        return { message: "Get suggestions successfully", q: keyword, items: [] };
    }
    const window = { skip: 0, limit: 3 };
    const [trips, posts, users, places] = await Promise.all(GROUPS.map((group) => RUNNERS[group](actor, keyword, window)));
    const items = [
        ...places.items.map((place) => ({ type: "places", id: place.id, label: place.name, subtitle: place.city || place.country })),
        ...trips.items.map((trip) => ({ type: "trips", id: trip.id, label: trip.nameTrip, subtitle: trip.location })),
        ...users.items.map((user) => ({ type: "users", id: user.id, label: user.fullname, subtitle: `@${user.username}` })),
        ...posts.items.map((post) => ({ type: "posts", id: post.id, label: post.nameTrip, subtitle: post.author?.fullname ?? post.location })),
    ].slice(0, SUGGEST_LIMIT);
    return { message: "Get suggestions successfully", q: keyword, items };
};

// GET /search/popular: keywords several accounts searched lately, topped up with the curated destinations.
// Only the keyword text is shared, and only once POPULAR_MIN_USERS different accounts searched it.
const popular = async () => {
    const since = new Date(Date.now() - POPULAR_DAYS * 24 * 60 * 60 * 1000);
    const rows = await searchHistoryRepository.popular(since, POPULAR_MIN_USERS, POPULAR_LIMIT);
    const seen = new Set();
    const items = [];
    for (const keyword of [...rows.map((row) => row.keyword), ...CURATED_KEYWORDS]) {
        const key = keyword.toLowerCase();
        if (!seen.has(key) && items.length < POPULAR_LIMIT) {
            seen.add(key);
            items.push({ keyword });
        }
    }
    return { message: "Get popular searches successfully", items };
};

export default { search, suggest, popular };
