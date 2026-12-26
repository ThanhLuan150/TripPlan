import mongoose from "mongoose";
import { MESSAGE_ROLES } from "../services/languageCoachConstants.js";

// AI-013: one line of a roleplay. `feedback` belongs to the person's lines, `translation` and `hint` to the AI's.
const LanguagePracticeMessageSchema = mongoose.Schema({
    sessionId: { type: mongoose.Schema.ObjectId, ref: "LanguagePracticeSession", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    role: { type: String, enum: MESSAGE_ROLES, required: true },
    content: { type: String, required: true, maxlength: 2000 },
    translation: { type: String, default: "" },
    hint: { type: String, default: "" },
    feedback: { type: mongoose.Schema.Types.Mixed, default: null },
    createdAt: { type: Date, default: Date.now },
});

LanguagePracticeMessageSchema.index({ sessionId: 1, createdAt: 1 });
LanguagePracticeMessageSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model("LanguagePracticeMessage", LanguagePracticeMessageSchema);
