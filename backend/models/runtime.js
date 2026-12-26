import mongoose from "mongoose";

// Runtimes from TMDB. Kept per user because the client supplies them (the backend has no TMDB key), so one account
// can't affect another's numbers.
const RuntimeSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        mediaType: { type: String, enum: ["movie", "tv"], required: true },
        tmdbId: { type: Number, required: true },
        // movie: { "movie": 120 }, tv: { "<season>-<episode>": 42 }; null = TMDB doesn't know it
        minutes: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    {
        timestamps: true,
        minimize: false,
    }
);

RuntimeSchema.index({ user: 1, mediaType: 1, tmdbId: 1 }, { unique: true });

export default mongoose.model("Runtime", RuntimeSchema);
