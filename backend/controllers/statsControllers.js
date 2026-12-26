import FolderModel, { FOLDER_STATUSES, betterStatus } from "../models/folder.js";
import MovieModel from "../models/movie.js";
import TvModel from "../models/tv.js";
import RuntimeModel from "../models/runtime.js";
import { normalizeTags } from "../utils/tags.js";

// A runtime TMDB didn't know is asked for again after this long.
const UNKNOWN_TTL_MS = 30 * 24 * 3600 * 1000;
const MAX_BATCH = 200;
const MINUTES_KEY = /^(movie|\d{1,4}-\d{1,5})$/;

// Midnight UTC = a plain calendar day; old records with a time go whole, the client picks their local day.
const toDay = (date) => {
  if (!date) return null;
  const iso = new Date(date).toISOString();
  return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso;
};

const earliest = (a, b) => {
  if (!a) return b || null;
  if (!b) return a;
  return new Date(a) <= new Date(b) ? a : b;
};

export const getStats = async (req, res) => {
  try {
    const userId = req.userId;
    const [folders, movies, tvs, runtimes] = await Promise.all([
      FolderModel.find({ user: userId }, { status: 1, "folderElements.itemId": 1 }).lean().exec(),
      MovieModel.find({ user: userId }, { tmdbId: 1, dateAdded: 1, rating: 1, customType: 1 }).lean().exec(),
      TvModel.find({ user: userId }, {
        tmdbId: 1,
        rating: 1,
        customType: 1,
        "seasons.season": 1,
        "seasons.episodes.episode": 1,
        "seasons.episodes.dateAdded": 1,
        "seasons.episodes.watchedCount": 1,
      }).lean().exec(),
      RuntimeModel.find({ user: userId }).lean().exec(),
    ]);

    const statusByItem = new Map();
    for (const folder of folders) {
      for (const element of folder.folderElements) statusByItem.set(String(element.itemId), folder.status);
    }

    const minutesByTitle = new Map();
    for (const { mediaType, tmdbId, minutes, updatedAt } of runtimes) {
      const isOld = Date.now() - new Date(updatedAt).getTime() > UNKNOWN_TTL_MS;
      minutesByTitle.set(`${mediaType}:${tmdbId}`, { minutes: minutes || {}, isOld });
    }
    // undefined = the client should ask TMDB, null = TMDB doesn't know
    const getMinutes = (title, key) => {
      const entry = minutesByTitle.get(title);
      const value = entry?.minutes[key];
      return value === null && entry.isOld ? undefined : value;
    };

    // A planned movie also has dateAdded (the day it was planned), so the folder decides what was watched. Folders
    // without a status say nothing: there a date or a rating counts.
    const movieByTmdbId = new Map();
    for (const movie of movies) {
      const id = String(movie._id);
      if (!statusByItem.has(id)) continue;
      const status = statusByItem.get(id);
      const isWatched = status === FOLDER_STATUSES.WATCHED
        || (!status && (movie.dateAdded || movie.rating != null));
      if (!isWatched) continue;

      const existing = movieByTmdbId.get(movie.tmdbId);
      movieByTmdbId.set(movie.tmdbId, {
        date: earliest(existing?.date, movie.dateAdded),
        rating: existing?.rating ?? movie.rating ?? null,
        tags: [...new Set([...(existing?.tags || []), ...normalizeTags(movie.customType)])],
      });
    }

    const tvByTmdbId = new Map();
    for (const tv of tvs) {
      const id = String(tv._id);
      if (!statusByItem.has(id)) continue;
      let entry = tvByTmdbId.get(tv.tmdbId);
      if (!entry) {
        entry = { status: null, rating: null, tags: new Set(), episodes: new Map() };
        tvByTmdbId.set(tv.tmdbId, entry);
      }
      entry.status = betterStatus(entry.status, statusByItem.get(id));
      entry.rating = entry.rating ?? tv.rating ?? null;
      normalizeTags(tv.customType).forEach((tag) => entry.tags.add(tag));

      for (const season of tv.seasons || []) {
        for (const episode of season.episodes || []) {
          if (!(episode.watchedCount > 0)) continue;
          const key = `${season.season}-${episode.episode}`;
          entry.episodes.set(key, earliest(entry.episodes.get(key), episode.dateAdded));
        }
      }
    }

    res.json({
      success: true,
      results: {
        movies: [...movieByTmdbId].map(([tmdbId, { date, rating, tags }]) => ({
          tmdbId, date: toDay(date), rating, tags, minutes: getMinutes(`movie:${tmdbId}`, "movie"),
        })),
        tv: [...tvByTmdbId]
          .filter(([, { status, episodes }]) => episodes.size > 0 || status === FOLDER_STATUSES.WATCHED)
          .map(([tmdbId, { status, rating, tags, episodes }]) => ({
            tmdbId,
            status: status || null,
            rating,
            tags: [...tags],
            // Tuples keep thousands of episodes small: ["season-episode", day, minutes?]
            episodes: [...episodes].map(([key, date]) => {
              const minutes = getMinutes(`tv:${tmdbId}`, key);
              return minutes === undefined ? [key, toDay(date)] : [key, toDay(date), minutes];
            }),
          })),
      },
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Statistics error", message: "Failed to load statistics" });
  }
};

const cleanItem = (item) => {
  const tmdbId = Number(item?.tmdbId);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return null;
  if (item.mediaType !== "movie" && item.mediaType !== "tv") return null;
  if (!item.minutes || typeof item.minutes !== "object") return null;

  const minutes = {};
  for (const [key, value] of Object.entries(item.minutes)) {
    if (!MINUTES_KEY.test(key)) continue;
    minutes[key] = Number.isFinite(value) && value > 0 && value <= 1500 ? Math.round(value) : null;
  }
  return { tmdbId, mediaType: item.mediaType, minutes };
};

export const saveRuntimes = async (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, MAX_BATCH) : [];
    const valid = items.map(cleanItem).filter(Boolean);
    if (valid.length) {
      await RuntimeModel.bulkWrite(valid.map(({ tmdbId, mediaType, minutes }) => ({
        updateOne: {
          filter: { user: req.userId, mediaType, tmdbId },
          update: { $set: { minutes } },
          upsert: true,
        },
      })), { ordered: false });
    }
    res.json({ success: true, saved: valid.length });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Statistics error", message: "Failed to save runtimes" });
  }
};
