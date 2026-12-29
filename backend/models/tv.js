import mongoose from "mongoose";
import { STATUSES, STATUS_VALUES } from "../utils/statuses.js";

const EpisodeSchema = new mongoose.Schema(
    {
        episode: { type: Number, required: true },
        rating: { type: Number },
        comment: { type: String },
        dateAdded: { type: Date },
        watchedCount: { type: Number, default: 0 },
        // Skipped on purpose: not watched (watchedCount 0) but not "new"; shown with a cross.
        skipped: { type: Boolean, default: false },
    },
    {
        timestamps: true,
    }
);

const SeasonSchema = new mongoose.Schema(
    {
        season: { type: Number, required: true },
        rating: { type: Number },
        comment: { type: String },
        dateAdded: { type: Date },
        episodes: { type: [EpisodeSchema], default: [] },
    },
    {
        timestamps: true,
    }
);

// Rating of a season that exists only in an alternative split (TMDB keeps it inside a bigger season).
const SplitSeasonSchema = new mongoose.Schema(
    {
        split: { type: String, required: true },
        number: { type: Number, required: true },
        rating: { type: Number },
        comment: { type: String },
        dateAdded: { type: Date },
    },
    { _id: false }
);

const TvSchema = new mongoose.Schema(
    {
        tmdbId: { type: Number, required: true },
        tmdbTitle: { type: String, required: true },
        // Language tmdbTitle was saved in ("en", "uk", ...). Older docs have none and count as English.
        language: { type: String, default: "en" },

        dateAdded: { type: Date },
        rating: { type: Number },
        comment: { type: String },

        status: { type: String, enum: STATUS_VALUES, default: STATUSES.PLANNED },
        // Released episodes per season as TMDB counts them, reported by the client (the server has no TMDB key).
        airedSeasons: { type: [{ _id: false, season: Number, episodes: Number }], default: [] },

        // Nested seasons (not created automatically when adding).
        seasons: { type: [SeasonSchema], default: [] },

        // How the client splits the series into seasons: "" = automatic, "tmdb", or a TMDB episode group id. Display only:
        // seasons above always use TMDB numbers. Same in all copies.
        seasonSplit: { type: String, default: "" },
        splitSeasons: { type: [SplitSeasonSchema], default: [] },

        // Tags: the field is still named customType but holds an array of strings.
        customType: { type: [String], default: [] },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
    },
    {
        timestamps: true,
    }
);

export default mongoose.model("Tv", TvSchema);
