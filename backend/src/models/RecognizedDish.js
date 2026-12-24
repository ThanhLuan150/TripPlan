import mongoose from "mongoose";

// AI-010: a dish read on a menu. Ingredients say where they come from: "menu" (printed on the menu) or
// "inferred" (the AI's estimate, never presented as a fact).
export const INGREDIENT_SOURCES = ["menu", "inferred"];
export const INGREDIENT_CERTAINTIES = ["likely", "possible"];
export const INGREDIENT_FLAGS = ["meat", "pork", "poultry", "fish", "shellfish", "egg", "dairy", "gluten", "honey", "gelatin", "alcohol", "nuts", "soy"];

const IngredientSchema = mongoose.Schema({
    name: { type: String, required: true },
    english: { type: String, default: "" },
    source: { type: String, enum: INGREDIENT_SOURCES, required: true },
    certainty: { type: String, enum: INGREDIENT_CERTAINTIES, default: undefined },
    flags: [{ type: String, enum: INGREDIENT_FLAGS }],
}, { _id: false });

const RecognizedDishSchema = mongoose.Schema({
    analysisId: { type: mongoose.Schema.ObjectId, ref: "MenuAnalysis", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    position: { type: Number, default: 0 },
    name: { type: String, required: true },
    translatedName: { type: String, default: "" },
    description: { type: String, default: "" },
    category: { type: String, default: "" },
    cookingMethod: { type: String, default: "" },
    ingredients: { type: [IngredientSchema], default: [] },
    // the price as printed on the menu; null when the menu shows none
    estimatedPrice: {
        type: mongoose.Schema({ text: String, amount: Number, currency: String }, { _id: false }),
        default: null,
    },
    confidence: { type: Number, default: 0 },
    metadata: {
        uncertainties: { type: [String], default: [] },
        questions: {
            type: [mongoose.Schema({ question: String, answer: String, createdAt: { type: Date, default: Date.now } }, { _id: false })],
            default: [],
        },
    },
});

RecognizedDishSchema.index({ analysisId: 1, position: 1 });

const RecognizedDish = mongoose.model("RecognizedDish", RecognizedDishSchema);

export default RecognizedDish;
