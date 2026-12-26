import MovieModel from "../models/movie.js";
import TvModel from "../models/tv.js";
import { STATUSES } from "./statuses.js";

// "season-episode" of everything watched or skipped, over all copies of a series.
export const getHandledEpisodes = (docs) => {
  const handled = new Set();
  for (const doc of docs) {
    for (const season of doc.seasons || []) {
      for (const episode of season.episodes || []) {
        if (episode.watchedCount > 0 || episode.skipped) handled.add(`${season.season}-${episode.episode}`);
      }
    }
  }
  return handled;
};

// A series' status follows its episodes, except dropped/skipped, which only the user changes.
export const resolveTvStatus = (requested, docs) => {
  if (requested === STATUSES.DROPPED || requested === STATUSES.SKIPPED) return requested;

  const hasWatched = docs.some((doc) => (doc.seasons || []).some((s) => (s.episodes || []).some((e) => e.watchedCount > 0)));
  if (!hasWatched) return STATUSES.PLANNED;

  const aired = docs.map((doc) => doc.airedSeasons || []).find((seasons) => seasons.length > 0);
  // Released episodes not reported yet: keep what is known rather than guess.
  if (!aired) return requested === STATUSES.WATCHED ? STATUSES.WATCHED : STATUSES.WATCHING;

  const handledBySeason = new Map();
  for (const key of getHandledEpisodes(docs)) {
    const season = Number(key.split("-")[0]);
    handledBySeason.set(season, (handledBySeason.get(season) || 0) + 1);
  }
  const hasNew = aired.some(({ season, episodes }) => (handledBySeason.get(season) || 0) < episodes);
  return hasNew ? STATUSES.WATCHING : STATUSES.WATCHED;
};

// updatedAt is left alone: this isn't an edit of the item.
const writeStatus = (Model, filter, status) =>
  Model.updateMany({ ...filter, status: { $ne: status } }, { $set: { status } }, { timestamps: false });

// Every copy (repeat viewing) has its own status. Without mongoId all copies of the title change.
export const setMovieStatus = async (userId, tmdbId, status, mongoId) => {
  await writeStatus(MovieModel, { user: userId, tmdbId, ...(mongoId && { _id: mongoId }) }, status);
  return status;
};

// Status chosen by the user. Planned is kept as is, even with some episodes watched.
export const setTvStatus = async (userId, tmdbId, requested, mongoId) => {
  const docs = await TvModel.find({ user: userId, tmdbId }).lean();
  if (!docs.length) return null;
  const status = requested === STATUSES.PLANNED ? requested : resolveTvStatus(requested, docs);
  await writeStatus(TvModel, { user: userId, tmdbId, ...(mongoId && { _id: mongoId }) }, status);
  return status;
};

const hasOwnWatched = (doc) => (doc.seasons || []).some((s) => (s.episodes || []).some((e) => e.watchedCount > 0));

// After episode changes. Dropped and skipped copies stay, and so does a planned copy with nothing watched in it.
// keepPlanned: new released episodes alone don't move a planned series.
export const refreshTvStatus = async (userId, tmdbId, { keepPlanned = false } = {}) => {
  const docs = await TvModel.find({ user: userId, tmdbId }).lean();
  const targets = docs.filter((doc) => {
    if (doc.status === STATUSES.DROPPED || doc.status === STATUSES.SKIPPED) return false;
    return doc.status !== STATUSES.PLANNED || (!keepPlanned && hasOwnWatched(doc));
  });
  if (!targets.length) return;
  const status = resolveTvStatus(targets[0].status, docs);
  await writeStatus(TvModel, { _id: { $in: targets.map((doc) => doc._id) } }, status);
};
