import mongoose from "mongoose";

export const MESSAGE_ROLES = ["user", "assistant"];

// One message of a TravelConversation. `metadata` is what the clients show next to the text:
//   user:      { inputType, date, references }
//   assistant: { date, sources, references, recommendations, assumptions, structured, context }
// (see travelAssistantService). The AI's own wording is `content`; everything that tells the reader what is
// verified (it came from the trip or a provider) and what is an AI assumption lives in the metadata.
const TravelMessageSchema = mongoose.Schema({
    conversationId: { type: mongoose.Schema.ObjectId, ref: "TravelConversation", required: true },
    role: { type: String, enum: MESSAGE_ROLES, required: true },
    content: { type: String, required: true, maxlength: 8000 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now },
});

// the messages of a conversation in order (and its latest ones for the AI history)
TravelMessageSchema.index({ conversationId: 1, createdAt: 1 });

const TravelMessage = mongoose.model("TravelMessage", TravelMessageSchema);

export default TravelMessage;
