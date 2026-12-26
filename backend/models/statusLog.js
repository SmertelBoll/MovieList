import mongoose from "mongoose";
import { STATUS_VALUES } from "../utils/statuses.js";

// One status change of one saved copy. Kept after the copy is deleted.
const StatusLogSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    mediaType: { type: String, enum: ["movie", "tv"], required: true },
    tmdbId: { type: Number, required: true },
    itemId: { type: mongoose.Schema.Types.ObjectId, required: true },
    // null in from = just added, null in to = deleted
    from: { type: String, enum: [...STATUS_VALUES, null], default: null },
    to: { type: String, enum: [...STATUS_VALUES, null], default: null },
    at: { type: Date, required: true },
    // The item's own date before and after the change. For a movie planned -> watched these are the day it was planned
    // and the day it was watched, which may differ from `at` when entered later.
    dateBefore: { type: Date, default: null },
    dateAfter: { type: Date, default: null },
});

StatusLogSchema.index({ user: 1, mediaType: 1, tmdbId: 1, at: 1 });
StatusLogSchema.index({ itemId: 1, at: -1 });

export default mongoose.model("StatusLog", StatusLogSchema);
