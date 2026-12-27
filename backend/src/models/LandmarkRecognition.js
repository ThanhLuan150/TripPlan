import mongoose from "mongoose";

// AI-014 Landmark Recognition: one analysed photo. Private to the person who uploaded it.
export const RECOGNITION_STATUSES = ["processing", "completed", "unknown", "failed"];

const LandmarkRecognitionSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    tripPlanId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", default: null },
    // id in the private "landmarkImages" bucket; null once the photo was deleted (retention rule or failed analysis)
    imageReference: { type: mongoose.Schema.ObjectId, default: null },
    status: { type: String, enum: RECOGNITION_STATUSES, default: "processing" },
    errorCode: { type: String, default: undefined },
    language: { type: String, default: "vi" },
    createdAt: { type: Date, default: Date.now },
});

LandmarkRecognitionSchema.index({ userId: 1, createdAt: -1 });
LandmarkRecognitionSchema.index({ imageReference: 1, createdAt: 1 }); // retention job

export default mongoose.model("LandmarkRecognition", LandmarkRecognitionSchema);
