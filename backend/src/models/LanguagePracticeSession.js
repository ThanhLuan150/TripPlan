import mongoose from "mongoose";
import { LEVELS, SESSION_STATUSES } from "../services/languageCoachConstants.js";

// AI-013: one roleplay of one person. Private to that person.
const LanguagePracticeSessionSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    scenarioId: { type: mongoose.Schema.ObjectId, ref: "LanguageScenario", required: true },
    // kept so history still reads well after the scenario is renamed or deleted
    scenarioName: { type: String, required: true },
    category: { type: String, required: true },
    sourceLanguage: { type: String, required: true },
    targetLanguage: { type: String, required: true },
    proficiencyLevel: { type: String, enum: LEVELS, required: true },
    status: { type: String, enum: SESSION_STATUSES, default: "active" },
    // answers the person has sent
    turnCount: { type: Number, default: 0 },
    vocabulary: { type: [{ _id: false, term: String, meaning: String, example: String }], default: [] },
    // set while the AI answers, so two sends cannot run at once
    lockedUntil: { type: Date, default: null },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
});

LanguagePracticeSessionSchema.index({ userId: 1, startedAt: -1 });
LanguagePracticeSessionSchema.index({ userId: 1, status: 1 });

export default mongoose.model("LanguagePracticeSession", LanguagePracticeSessionSchema);
