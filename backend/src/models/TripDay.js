import mongoose from "mongoose";

const TripDaySchema = mongoose.Schema({
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan" },
    imageUrl: String,
    day: Number,
    dayOfWeek: String,
    date: Date,
    title: String,
    transportCost: Number,
    foodCost: Number,
    otherCost: Number
})

TripDaySchema.index({ tripId: 1, day: 1 }); // days of a trip (every trip page and the place search)

const TripDay = mongoose.model("TripDay", TripDaySchema);

export default TripDay;
