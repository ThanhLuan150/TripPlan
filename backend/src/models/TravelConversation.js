import mongoose from "mongoose";

export const MAX_TITLE = 120;

const TravelConversationSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    tripPlanId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    // "" until the first message names it (autoTitle) or the user does
    title: { type: String, trim: true, maxlength: MAX_TITLE, default: "" },
    autoTitle: { type: Boolean, default: true },
    // the travel day ("YYYY-MM-DD") the user was asking about last, so reopening the chat restores it
    selectedDate: { type: String, default: undefined },
    // kept in step with the messages (read by the list without counting them)
    messageCount: { type: Number, default: 0, min: 0 },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

// "my conversations, newest first" and the same for one trip
TravelConversationSchema.index({ userId: 1, updatedAt: -1 });
TravelConversationSchema.index({ userId: 1, tripPlanId: 1, updatedAt: -1 });

const TravelConversation = mongoose.model("TravelConversation", TravelConversationSchema);

export default TravelConversation;
