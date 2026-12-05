import mongoose from "mongoose";

// UI texts of one app ("web" | "mobile") translated into one language by the AI, kept so every
// language is translated once. `sourceHash` ties it to the English file it came from: when the
// English texts change, the stored translation is stale and is made again.
const TranslationSchema = mongoose.Schema({
    lang: { type: String, required: true },
    platform: { type: String, enum: ["web", "mobile"], required: true },
    sourceHash: { type: String, required: true },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
    createdAt: { type: Date, default: Date.now },
});
TranslationSchema.index({ lang: 1, platform: 1 }, { unique: true });

const Translation = mongoose.model("Translation", TranslationSchema);

export default Translation;
