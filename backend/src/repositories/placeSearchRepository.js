import Challenge from "../models/Challenge.js";
import TripDay from "../models/TripDay.js";
import TripPlan from "../models/TripPlan.js";
import { keywordPattern } from "../utils/searchPattern.js";
import { kindPatterns } from "../utils/placeKinds.js";
import { COUNTRY, PROVINCES } from "../utils/provinces.js";

// Global search, places: the places (challenges) planned inside the trips the viewer may read: their own,
// the ones shared with them and the public posts they are allowed to see. The trip access test runs in the
// same pipeline as the keyword, so a place of a private trip is never returned to somebody else.
// Places with the same name are folded into one row (with how many trips plan it).

const accessMatch = ({ viewerId, memberTripIds, followingIds }) => {
    const readablePost = [{ "trip.postAudience": { $in: [null, "public"] } }];
    if (followingIds.length) {
        readablePost.push({ "trip.postAudience": "followers", "trip.userId": { $in: followingIds } });
    }
    return {
        "trip.status": { $ne: "delete" },
        $or: [
            { "trip.userId": viewerId },
            ...(memberTripIds.length ? [{ "trip._id": { $in: memberTripIds } }] : []),
            { "trip.visibility": "public", $or: readablePost },
        ],
    };
};

// keyword on the name, the address and the summary; with a place kind named by the keyword ("beach"), also its words
const keywordMatch = (keyword, kindIds) => {
    const pattern = new RegExp(keywordPattern(keyword), "i");
    const or = [{ nameLocation: pattern }, { location: pattern }];
    if (kindIds.length) {
        const kinds = new RegExp(kindPatterns(kindIds).join("|"), "i");
        or.push({ nameLocation: kinds }, { challengeSummary: kinds });
    }
    return { $or: or };
};

// Days of the trips whose destination matches the keyword (a city / province, or the country: "Việt Nam" is
// every trip in the app's provinces). Bounded, so a very common word stays cheap; the access test still runs
// afterwards on every row, so this only widens what the keyword can reach, never who may read it.
const MAX_TRIPS_BY_DESTINATION = 200;
const MAX_DAYS_BY_DESTINATION = 2000;
const dayIdsByDestination = async (keyword) => {
    const pattern = new RegExp(keywordPattern(keyword), "i");
    const domestic = pattern.test(COUNTRY);
    const filter = { status: { $ne: "delete" }, $or: [{ location: pattern }, ...(domestic ? [{ location: { $in: PROVINCES } }] : [])] };
    const trips = await TripPlan.find(filter).sort({ _id: -1 }).limit(MAX_TRIPS_BY_DESTINATION).select("_id").lean();
    if (trips.length === 0) {
        return [];
    }
    const days = await TripDay.find({ tripId: { $in: trips.map((trip) => trip._id) } }).limit(MAX_DAYS_BY_DESTINATION).select("_id").lean();
    return days.map((day) => day._id);
};

const searchPlaces = async ({ keyword, kindIds = [], access, skip, limit }) => {
    const dayIds = await dayIdsByDestination(keyword);
    const match = keywordMatch(keyword, kindIds);
    if (dayIds.length) {
        match.$or.push({ tripDayId: { $in: dayIds } });
    }
    const rows = await Challenge.aggregate([
        { $match: { ...match, nameLocation: { $type: "string", $ne: "" } } },
        { $lookup: { from: TripDay.collection.name, localField: "tripDayId", foreignField: "_id", as: "day" } },
        { $unwind: "$day" },
        { $lookup: { from: TripPlan.collection.name, localField: "day.tripId", foreignField: "_id", as: "trip" } },
        { $unwind: "$trip" },
        { $match: accessMatch(access) },
        { $sort: { _id: -1 } },
        {
            $group: {
                _id: { $toLower: { $trim: { input: "$nameLocation" } } },
                id: { $first: "$_id" },
                name: { $first: "$nameLocation" },
                address: { $first: "$location" },
                summary: { $first: "$challengeSummary" },
                imageUrl: { $first: "$imageUrl" },
                tripId: { $first: "$trip._id" },
                tripName: { $first: "$trip.nameTrip" },
                tripLocation: { $first: "$trip.location" },
                tripOwner: { $first: "$trip.userId" },
                tripVisibility: { $first: "$trip.visibility" },
                trips: { $addToSet: "$trip._id" },
            },
        },
        { $addFields: { tripCount: { $size: "$trips" } } },
        { $sort: { tripCount: -1, _id: 1 } },
        { $facet: { items: [{ $skip: skip }, { $limit: Math.max(1, limit) }], total: [{ $count: "n" }] } },
    ]);
    const { items = [], total = [] } = rows[0] ?? {};
    return {
        items: items.map(({ trips, ...place }) => place),
        total: total[0]?.n ?? 0,
    };
};

export default { searchPlaces };
