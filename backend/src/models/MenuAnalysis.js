import mongoose from "mongoose";

// AI-010 Food & Menu Intelligence: one analysed menu photo. Private to the person who uploaded it.
export const ANALYSIS_STATUSES = ["processing", "completed", "failed"];

const MenuAnalysisSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    tripPlanId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", default: null },
    // id in the private "menuImages" bucket; null once the photo was deleted (retention rule or failed analysis)
    imageReference: { type: mongoose.Schema.ObjectId, default: null },
    // language of the app of the person (what the AI wrote in) and the language printed on the menu
    language: { type: String, default: "vi" },
    menuLanguage: { type: String, default: "" },
    // the text read on the menu (OCR)
    extractedText: { type: String, default: "" },
    status: { type: String, enum: ANALYSIS_STATUSES, default: "processing" },
    errorCode: { type: String, default: undefined },
    dishCount: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
});

MenuAnalysisSchema.index({ userId: 1, createdAt: -1 });
MenuAnalysisSchema.index({ imageReference: 1, createdAt: 1 }); // retention job

const MenuAnalysis = mongoose.model("MenuAnalysis", MenuAnalysisSchema);

export default MenuAnalysis;
