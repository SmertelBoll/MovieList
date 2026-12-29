import { STATUSES } from "../utils/statuses.js";
import MovieModel from "../models/movie.js";
import TvModel from "../models/tv.js";
import { normalizeTags } from "../utils/tags.js";

// Data for the Updates page. watching/watched seed a collection; watched/dropped/skipped count as handled (not new).
const latestOf = (a, b) => {
  if (!a) return b || null;
  if (!b) return a;
  return new Date(a) >= new Date(b) ? a : b;
};

export const getUpdates = async (req, res) => {
  try {
    const userId = req.userId;
    // ?view=dropped / ?view=muted: dropped or skipped series, not followed. Movies are the same in every view.
    const tvStatusesByView = {
      dropped: [STATUSES.DROPPED],
      muted: [STATUSES.SKIPPED],
    };
    const tvStatuses = tvStatusesByView[req.query.view] || [STATUSES.WATCHING, STATUSES.WATCHED];

    // lean(): plain objects, much faster for hundreds of series with thousands of episodes.
    // Only the episode fields the page shows or passes to the edit dialog.
    const [movies, tvs] = await Promise.all([
      MovieModel.find({ user: userId }, { tmdbId: 1, status: 1, rating: 1, comment: 1, dateAdded: 1, customType: 1, updatedAt: 1 }).lean().exec(),
      TvModel.find({ user: userId, status: { $in: tvStatuses } }, {
        tmdbId: 1,
        customType: 1,
        updatedAt: 1,
        seasonSplit: 1,
        "seasons.season": 1,
        "seasons.episodes.episode": 1,
        "seasons.episodes.dateAdded": 1,
        "seasons.episodes.rating": 1,
        "seasons.episodes.comment": 1,
        "seasons.episodes.watchedCount": 1,
        "seasons.episodes.skipped": 1,
      }).lean().exec(),
    ]);

    // One entry per movie; its data comes from the copy watched last.
    const movieByTmdbId = new Map();
    for (const movie of movies) {
      const existing = movieByTmdbId.get(movie.tmdbId);
      const isNewer = !existing || latestOf(existing.dateAdded, movie.dateAdded) !== existing.dateAdded;
      const updatedAt = latestOf(existing?.updatedAt, movie.updatedAt);

      movieByTmdbId.set(movie.tmdbId, isNewer ? {
        tmdbId: movie.tmdbId,
        status: movie.status,
        mongoId: String(movie._id),
        // Needed by the edit dialog, otherwise saving would wipe the rating and comment.
        rating: movie.rating ?? null,
        comment: movie.comment || "",
        dateAdded: movie.dateAdded || null,
        updatedAt,
        customType: normalizeTags(movie.customType),
      } : { ...existing, updatedAt });
    }

    const tvByTmdbId = new Map();
    for (const tv of tvs) {
      let entry = tvByTmdbId.get(tv.tmdbId);
      if (!entry) {
        entry = { tmdbId: tv.tmdbId, copies: 0, mongoId: null, customTypes: new Set(), watched: new Map() };
        tvByTmdbId.set(tv.tmdbId, entry);
      }
      entry.copies += 1;
      entry.seasonSplit = entry.seasonSplit || tv.seasonSplit || "";
      // Episodes can be edited only when exactly one copy is saved.
      entry.mongoId = entry.copies === 1 ? String(tv._id) : null;
      // No tags = empty string (the client treats it as "no tag").
      const tvTags = normalizeTags(tv.customType);
      for (const tag of tvTags.length ? tvTags : [""]) entry.customTypes.add(tag);

      entry.updatedAt = latestOf(entry.updatedAt, tv.updatedAt);
      for (const season of tv.seasons) {
        if (!entry.watched.has(season.season)) entry.watched.set(season.season, new Map());
        const episodes = entry.watched.get(season.season);
        for (const episode of season.episodes) {
          entry.lastWatched = latestOf(entry.lastWatched, episode.dateAdded);
          if (episodes.has(episode.episode)) continue;
          // Send only non-default values (no rating/comment, 1 view, not skipped); the client fills defaults.
          // ~3x smaller response.
          const data = {};
          if (episode.dateAdded) data.dateAdded = episode.dateAdded;
          if (episode.rating != null) data.rating = episode.rating;
          if (episode.comment) data.comment = episode.comment;
          if ((episode.watchedCount ?? 1) !== 1) data.watchedCount = episode.watchedCount;
          // A skipped episode counts as handled (not new) but is shown with a cross.
          if (episode.skipped) data.skipped = true;
          episodes.set(episode.episode, data);
        }
      }
    }

    const watchedTv = [...tvByTmdbId.values()].map((entry) => ({
      tmdbId: entry.tmdbId,
      copies: entry.copies,
      mongoId: entry.mongoId,
      seasonSplit: entry.seasonSplit,
      customTypes: [...entry.customTypes],
      lastWatched: entry.lastWatched || null,
      updatedAt: entry.updatedAt || null,
      watched: Object.fromEntries(
        [...entry.watched.entries()].map(([season, episodes]) => [
          String(season),
          Object.fromEntries([...episodes.entries()].map(([n, data]) => [String(n), data])),
        ])
      ),
    }));

    res.json({
      success: true,
      results: {
        movies: [...movieByTmdbId.values()],
        tv: watchedTv,
      },
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Updates error", message: "failed to collect updates" });
  }
};
