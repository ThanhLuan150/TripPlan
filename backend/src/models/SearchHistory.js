import mongoose from "mongoose";

export const MAX_SEARCH_HISTORY = 20;

// "userId searched this keyword lately" (the Explore search). One row per (user, key): `key` is the
// keyword without accents / case, so "Đà Lạt" and "da lat" are the same entry and searching it again
// only moves `searchedAt` to now. Private to the user: nothing here is ever shown to anyone else.
const SearchHistorySchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    keyword: { type: String, required: true, trim: true, maxlength: 100 },
    key: { type: String, required: true },
    searchedAt: { type: Date, default: Date.now },
});

// one row per keyword and user (also guards concurrent requests)
SearchHistorySchema.index({ userId: 1, key: 1 }, { unique: true });
// "my recent searches, newest first"
SearchHistorySchema.index({ userId: 1, searchedAt: -1 });

const SearchHistory = mongoose.model("SearchHistory", SearchHistorySchema);

export default SearchHistory;
