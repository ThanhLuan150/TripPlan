import User from "../models/User.js";

const findById = (id) => User.findById(id);

// Name and photo of these accounts (a post author).
const findCardsByIds = (ids) => User.find({ _id: { $in: ids } }).select("fullname username image").lean();

const findByUsername = (username) => User.findOne({ username: username?.toLowerCase() });

const findByEmail = (email) => User.findOne({ email: email?.toLowerCase() });

const findByUsernameOrEmail = (username, email) =>
    User.findOne({
        $or: [
            { username: username?.toLowerCase() },
            { email: email?.toLowerCase() },
        ],
    });

// Account confirmation: match the code, and the email when the client sends it.
const findByCode = (code, email) =>
    User.findOne(email ? { code, email: email.toLowerCase() } : { code });

const create = (data) => User.create(data);

const updateById = (id, update) => User.findByIdAndUpdate(id, update, { new: true });

const incrementExperience = (id, points) =>
    User.findByIdAndUpdate(id, { $inc: { experience: points } }, { new: true });

// "Điểm cao nhất" ranking
const topByExperience = (limit = 100) =>
    User.aggregate([
        { $match: { isActive: "active", role: { $ne: "admin" } } },
        { $sort: { experience: -1 } },
        { $limit: limit },
        { $project: { _id: "$_id", fullname: "$fullname", experience: "$experience", image: "$image" } },
    ]);

// accounts that set AI travel preferences (admin panel)
const countWithPreferences = () => User.countDocuments({ travelPreferences: { $exists: true } });

export default {
    findCardsByIds,
    countWithPreferences,
    findById,
    findByUsername,
    findByEmail,
    findByUsernameOrEmail,
    findByCode,
    create,
    updateById,
    incrementExperience,
    topByExperience,
};
