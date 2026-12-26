import MovieModel from "../models/movie.js";
import TvModel from "../models/tv.js";
import { STATUSES } from "./statuses.js";
import { logStatusChange } from "./statusLog.js";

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

// docs: the copies to change, as they are now. updatedAt changes only together with the date: a status alone isn't an edit.
const writeStatus = async (mediaType, docs, status, { dateBefore, dateAdded } = {}) => {
  const Model = mediaType === "movie" ? MovieModel : TvModel;
  const changed = docs.filter((doc) => doc.status !== status);
  await Model.updateMany(
    { _id: { $in: docs.map((doc) => doc._id) } },
    { $set: { status, ...(dateAdded && { dateAdded }) } },
    { timestamps: Boolean(dateAdded) }
  );
  for (const doc of changed) {
    await logStatusChange(mediaType, doc, {
      from: doc.status ?? null,
      to: status,
      dateBefore: dateBefore === undefined ? doc.dateAdded : dateBefore,
      dateAfter: dateAdded ?? doc.dateAdded,
    });
  }
};

const pickCopies = (docs, mongoId) => (mongoId ? docs.filter((doc) => String(doc._id) === String(mongoId)) : docs);

// Every copy (repeat viewing) has its own status. Without mongoId all copies of the title change.
// dateAdded: a planned movie's date is the day it was planned; once watched it must become the watch date.
export const setMovieStatus = async (userId, tmdbId, status, mongoId, { dateAdded } = {}) => {
  const docs = await MovieModel.find({ user: userId, tmdbId }).lean();
  await writeStatus("movie", pickCopies(docs, mongoId), status, { dateAdded });
  return status;
};

// Status chosen by the user. Planned is kept as is, even with some episodes watched.
// dateBefore: the copy's date before the same request changed it (for the log).
export const setTvStatus = async (userId, tmdbId, requested, mongoId, { dateBefore } = {}) => {
  const docs = await TvModel.find({ user: userId, tmdbId }).lean();
  if (!docs.length) return null;
  const status = requested === STATUSES.PLANNED ? requested : resolveTvStatus(requested, docs);
  await writeStatus("tv", pickCopies(docs, mongoId), status, { dateBefore });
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
  await writeStatus("tv", targets, status);
};
