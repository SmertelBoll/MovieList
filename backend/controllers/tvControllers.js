import TvModel from "../models/tv.js";
import { isStatus } from "../utils/statuses.js";
import { getHandledEpisodes, refreshTvStatus, setTvStatus } from "../utils/itemStatus.js";
import { logStatusChange } from "../utils/statusLog.js";
import { normalizeTags } from "../utils/tags.js";

export const addTv = async (req, res) => {
  try {
    const userId = req.userId;
    const { status, tmdbId, tmdbTitle, language, dateAdded, rating, comment, customType } = req.body;

    if (!isStatus(status)) {
      return res.status(400).json({ title: "Status error", message: "no status selected" });
    }
    if (!tmdbId) {
      return res.status(400).json({ title: "Status error", message: "no item selected" });
    }

    const copy = await TvModel.findOne({ user: userId, tmdbId, seasonSplit: { $nin: [null, ""] } }, { seasonSplit: 1 }).lean();
    const item = await new TvModel({
      seasonSplit: copy?.seasonSplit,
      tmdbId,
      tmdbTitle,
      language,
      dateAdded,
      rating,
      comment,
      customType: normalizeTags(customType),
      status,
      user: userId
    }).save();
    await logStatusChange("tv", item, { from: null, to: item.status });
    const finalStatus = await setTvStatus(userId, item.tmdbId, status, item._id);

    res.json({ success: true, results: { ...item.toObject(), status: finalStatus } });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Save error", message: "failed to add TV show" });
  }
};

export const updateTvByMongoId = async (req, res) => {
  try {
    const userId = req.userId;
    const { status, dateAdded, rating, comment, customType } = req.body;

    if (status !== undefined && !isStatus(status)) {
      return res.status(400).json({ title: "Status error", message: "unknown status" });
    }

    const filter = { _id: req.params.mongoId, user: userId };
    const before = await TvModel.findOne(filter, { status: 1, dateAdded: 1 }).lean();
    const item = await TvModel.findOneAndUpdate(
      filter,
      // Tags: omitted = unchanged, [] = clear.
      { rating, comment, dateAdded, customType: customType === undefined ? undefined : normalizeTags(customType) },
      { new: true }
    );
    if (!item) {
      return res.status(404).json({ title: "Update error", message: "item not found" });
    }
    const finalStatus = status
      ? await setTvStatus(userId, item.tmdbId, status, item._id, { dateBefore: before.dateAdded ?? null })
      : item.status;
    // A changed status is logged by setTvStatus; a date alone is not
    if (finalStatus === before.status) {
      await logStatusChange("tv", before, { from: finalStatus, to: finalStatus, dateAfter: item.dateAdded });
    }

    res.json({ success: true, results: { ...item.toObject(), status: finalStatus } });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Update error", message: "failed to update item" });
  }
};

export const removeTv = async (req, res) => {
  try {
    const { mongoId } = req.body;
    if (!mongoId) {
      return res.status(400).json({ title: "Delete error", message: "insufficient data" });
    }

    const item = await TvModel.findOneAndDelete({ _id: mongoId, user: req.userId });
    if (!item) {
      return res.status(404).json({ title: "Delete error", message: "item not found" });
    }
    await logStatusChange("tv", item, { from: item.status ?? null, to: null });
    // The remaining copy may have fewer watched episodes.
    await refreshTvStatus(req.userId, item.tmdbId);

    res.json({ success: true });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Delete error", message: "failed to remove item" });
  }
};

const cleanAired = (seasons) => (Array.isArray(seasons) ? seasons : [])
  .map((s) => ({ season: Number(s?.season), episodes: Number(s?.episodes) }))
  .filter((s) => Number.isInteger(s.season) && s.season > 0 && Number.isInteger(s.episodes) && s.episodes > 0);

// Released episodes from TMDB: a watched series with new ones moves to watching.
export const reportAired = async (req, res) => {
  try {
    const userId = req.userId;
    const items = (Array.isArray(req.body?.items) ? req.body.items : []).slice(0, 1000)
      .map((item) => ({ tmdbId: Number(item?.tmdbId), airedSeasons: cleanAired(item?.seasons) }))
      .filter((item) => Number.isInteger(item.tmdbId) && item.airedSeasons.length > 0);

    if (items.length) {
      await TvModel.bulkWrite(items.map(({ tmdbId, airedSeasons }) => ({
        updateMany: { filter: { user: userId, tmdbId }, update: { $set: { airedSeasons } }, timestamps: false },
      })), { ordered: false });
      for (const { tmdbId } of items) await refreshTvStatus(userId, tmdbId, { keepPlanned: true });
    }

    res.json({ success: true });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Status error", message: "failed to refresh statuses" });
  }
};

// "Watched" chosen by hand: marks the given episodes, then the status follows from them.
export const markTvWatched = async (req, res) => {
  try {
    const userId = req.userId;
    const { seasons, dateAdded } = req.body;

    const tv = await TvModel.findOne({ _id: req.params.mongoId, user: userId });
    if (!tv) {
      return res.status(404).json({ title: "Update error", message: "tv not found" });
    }

    const copies = await TvModel.find({ user: userId, tmdbId: tv.tmdbId }).lean();
    // A copy without episodes of its own is a separate viewing: what other copies have doesn't count
    const own = getHandledEpisodes([tv]);
    const handled = own.size ? getHandledEpisodes(copies) : own;
    const parsed = dateAdded ? new Date(dateAdded) : null;
    const watchDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
    const list = (Array.isArray(seasons) ? seasons : [])
      .map((s) => ({ season: Number(s?.season), episodes: (Array.isArray(s?.episodes) ? s.episodes : []).map(Number).filter(Number.isInteger) }))
      .filter((s) => Number.isInteger(s.season) && s.season > 0 && s.episodes.length > 0);

    for (const { season, episodes } of list) {
      let seasonDoc = tv.seasons.find((s) => s.season === season);
      if (!seasonDoc) {
        tv.seasons.push({ season });
        seasonDoc = tv.seasons[tv.seasons.length - 1];
      }
      for (const episode of episodes) {
        if (handled.has(`${season}-${episode}`)) continue;
        const episodeDoc = seasonDoc.episodes.find((e) => e.episode === episode);
        if (episodeDoc) {
          episodeDoc.watchedCount = 1;
          if (!episodeDoc.dateAdded) episodeDoc.dateAdded = watchDate;
        } else {
          seasonDoc.episodes.push({ episode, watchedCount: 1, dateAdded: watchDate });
        }
      }
    }
    if (list.length) tv.airedSeasons = list.map(({ season, episodes }) => ({ season, episodes: episodes.length }));
    await tv.save();
    if (list.length) {
      await TvModel.updateMany({ user: userId, tmdbId: tv.tmdbId }, { $set: { airedSeasons: tv.airedSeasons } }, { timestamps: false });
    }
    const status = await setTvStatus(userId, tv.tmdbId, "watched", tv._id);

    res.json({ success: true, results: { ...tv.toObject(), status } });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Update error", message: "failed to mark the series watched" });
  }
};

const cleanSplitKey = (value) => (typeof value === "string" && /^[a-z0-9]{0,40}$/i.test(value) ? value : null);

// How the series is split into seasons, for all its copies.
export const setSeasonSplit = async (req, res) => {
  try {
    const tmdbId = Number(req.params.tmdbId);
    const seasonSplit = cleanSplitKey(req.body?.seasonSplit);
    if (!Number.isInteger(tmdbId) || seasonSplit === null) {
      return res.status(400).json({ title: "Update error", message: "unknown season split" });
    }

    await TvModel.updateMany({ user: req.userId, tmdbId }, { $set: { seasonSplit } }, { timestamps: false });
    res.json({ success: true });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Update error", message: "failed to change the season split" });
  }
};

export const updateSplitSeason = async (req, res) => {
  try {
    const { rating, comment, dateAdded } = req.body;
    const split = cleanSplitKey(req.body.split);
    const number = Number(req.body.number);
    if (!split || !Number.isInteger(number)) {
      return res.status(400).json({ title: "Update error", message: "unknown season" });
    }

    const tv = await TvModel.findOne({ _id: req.params.mongoId, user: req.userId });
    if (!tv) {
      return res.status(404).json({ title: "Update error", message: "tv not found" });
    }

    tv.splitSeasons = tv.splitSeasons.filter((s) => !(s.split === split && s.number === number));
    tv.splitSeasons.push({ split, number, rating, comment, dateAdded });
    await tv.save();

    res.json({ success: true, results: tv });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Update error", message: "failed to update season" });
  }
};

// Like deleteTvSeason: the season's rating together with its episodes ([{ season, episode }], TMDB numbers).
export const deleteSplitSeason = async (req, res) => {
  try {
    const split = cleanSplitKey(req.body?.split);
    const number = Number(req.body?.number);
    if (!split || !Number.isInteger(number) || !Array.isArray(req.body.episodes)) {
      return res.status(400).json({ title: "Delete error", message: "unknown season" });
    }

    const tv = await TvModel.findOne({ _id: req.params.mongoId, user: req.userId });
    if (!tv) {
      return res.status(404).json({ title: "Delete error", message: "tv not found" });
    }

    const keys = new Set(req.body.episodes.map((e) => `${e?.season}-${e?.episode}`));
    const isRemoved = (season) => (e) => keys.has(`${season.season}-${e.episode}`);
    const isSplitSeason = (s) => s.split === split && s.number === number;
    // Before the change: what the client sends back to undo it
    const removed = {
      seasons: tv.toObject().seasons
        .map((s) => ({ season: s.season, episodes: s.episodes.filter(isRemoved(s)) }))
        .filter((s) => s.episodes.length > 0),
      splitSeason: tv.toObject().splitSeasons.find(isSplitSeason) || null,
    };
    for (const season of tv.seasons) {
      season.episodes = season.episodes.filter((e) => !isRemoved(season)(e));
    }
    tv.splitSeasons = tv.splitSeasons.filter((s) => !isSplitSeason(s));
    await tv.save();
    await refreshTvStatus(req.userId, tv.tmdbId);

    res.json({ success: true, results: tv, removed });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Delete error", message: "failed to delete season" });
  }
};

const pickReview = ({ rating, comment, dateAdded }) => ({ rating, comment, dateAdded });

// Undo of a season delete: takes the "removed" part of its response. Anything saved since then is kept.
export const restoreSeason = async (req, res) => {
  try {
    const { seasons, splitSeason } = req.body;
    if (!Array.isArray(seasons)) {
      return res.status(400).json({ title: "Restore error", message: "nothing to restore" });
    }

    const tv = await TvModel.findOne({ _id: req.params.mongoId, user: req.userId });
    if (!tv) {
      return res.status(404).json({ title: "Restore error", message: "tv not found" });
    }

    for (const saved of seasons) {
      let seasonDoc = tv.seasons.find((s) => s.season === Number(saved.season));
      if (!seasonDoc) {
        tv.seasons.push({ season: saved.season, ...pickReview(saved) });
        seasonDoc = tv.seasons[tv.seasons.length - 1];
      }
      const existing = new Set(seasonDoc.episodes.map((e) => e.episode));
      const missing = (saved.episodes || [])
        .filter((e) => !existing.has(e.episode))
        .map((e) => ({ episode: e.episode, ...pickReview(e), watchedCount: e.watchedCount, skipped: e.skipped }));
      seasonDoc.episodes.push(...missing);
      seasonDoc.episodes.sort((a, b) => a.episode - b.episode);
    }

    const split = cleanSplitKey(splitSeason?.split);
    if (split && !tv.splitSeasons.some((s) => s.split === split && s.number === splitSeason.number)) {
      tv.splitSeasons.push({ split, number: splitSeason.number, ...pickReview(splitSeason) });
    }
    await tv.save();
    await refreshTvStatus(req.userId, tv.tmdbId);

    res.json({ success: true, results: tv });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Restore error", message: "failed to restore season" });
  }
};

export const updateTvSeason = async (req, res) => {
  try {
    const userId = req.userId;
    const { mongoId, season } = req.params;
    const { rating, comment, dateAdded } = req.body;

    const tv = await TvModel.findOne({ _id: mongoId, user: userId });
    if (!tv) {
      return res.status(404).json({ title: "Update error", message: "tv not found" });
    }

    const seasonNumber = Number(season);
    let seasonDoc = tv.seasons.find(s => s.season === seasonNumber);
    if (!seasonDoc) {
      tv.seasons.push({ season: seasonNumber });
      seasonDoc = tv.seasons[tv.seasons.length - 1];
    }

    seasonDoc.rating = rating;
    seasonDoc.comment = comment;
    seasonDoc.dateAdded = dateAdded;

    await tv.save();
    await refreshTvStatus(userId, tv.tmdbId);

    res.json({
      success: true,
      results: tv
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Update error", message: "failed to update season" });
  }
};

export const updateTvEpisode = async (req, res) => {
  try {
    const userId = req.userId;
    const { mongoId, season, episode } = req.params;
    const { rating, comment, dateAdded, watchedCount, skipped } = req.body;

    const tv = await TvModel.findOne({ _id: mongoId, user: userId });
    if (!tv) {
      return res.status(404).json({ title: "Update error", message: "tv not found" });
    }

    const seasonNumber = Number(season);
    const episodeNumber = Number(episode);

    let seasonDoc = tv.seasons.find(s => s.season === seasonNumber);
    if (!seasonDoc) {
      tv.seasons.push({ season: seasonNumber });
      seasonDoc = tv.seasons[tv.seasons.length - 1];
    }

    let episodeDoc = seasonDoc.episodes.find(e => e.episode === episodeNumber);
    if (!episodeDoc) {
      seasonDoc.episodes.push({ episode: episodeNumber });
      episodeDoc = seasonDoc.episodes[seasonDoc.episodes.length - 1];
    }

    episodeDoc.rating = rating;
    episodeDoc.comment = comment;
    episodeDoc.dateAdded = dateAdded;
    episodeDoc.watchedCount = watchedCount;
    // Omitted = unchanged (a quick "watched" must not reset the skipped flag).
    if (typeof skipped === "boolean") episodeDoc.skipped = skipped;

    await tv.save();
    await refreshTvStatus(userId, tv.tmdbId);

    res.json({
      success: true,
      results: tv
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Update error", message: "failed to update episode" });
  }
};

export const deleteTvEpisode = async (req, res) => {
  try {
    const userId = req.userId;
    const { mongoId, season, episode } = req.params;

    const tv = await TvModel.findOne({ _id: mongoId, user: userId });
    if (!tv) {
      return res.status(404).json({ title: "Delete error", message: "tv not found" });
    }

    const seasonNumber = Number(season);
    const episodeNumber = Number(episode);

    const seasonDoc = tv.seasons.find(s => s.season === seasonNumber);
    if (seasonDoc) {
      seasonDoc.episodes = seasonDoc.episodes.filter(e => e.episode !== episodeNumber);
      await tv.save();
      await refreshTvStatus(userId, tv.tmdbId);
    }

    res.json({
      success: true,
      results: tv
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Delete error", message: "failed to delete episode" });
  }
};

// Deletes the season together with its episodes.
export const deleteTvSeason = async (req, res) => {
  try {
    const userId = req.userId;
    const { mongoId, season } = req.params;

    const tv = await TvModel.findOne({ _id: mongoId, user: userId });
    if (!tv) {
      return res.status(404).json({ title: "Delete error", message: "tv not found" });
    }

    const seasonNumber = Number(season);
    const removed = { seasons: tv.toObject().seasons.filter(s => s.season === seasonNumber), splitSeason: null };
    tv.seasons = tv.seasons.filter(s => s.season !== seasonNumber);
    await tv.save();
    await refreshTvStatus(userId, tv.tmdbId);

    res.json({
      success: true,
      results: tv,
      removed
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Delete error", message: "failed to delete season" });
  }
};

// Marks the given episodes watched (watchedCount = 1); episodes that already have views or a rating are
// untouched.
export const markSeasonEpisodesWatched = async (req, res) => {
  try {
    const userId = req.userId;
    const { mongoId, season } = req.params;
    const { episodes, dateAdded } = req.body;

    const tv = await TvModel.findOne({ _id: mongoId, user: userId });
    if (!tv) {
      return res.status(404).json({ title: "Update error", message: "tv not found" });
    }

    const seasonNumber = Number(season);
    let seasonDoc = tv.seasons.find(s => s.season === seasonNumber);
    if (!seasonDoc) {
      tv.seasons.push({ season: seasonNumber });
      seasonDoc = tv.seasons[tv.seasons.length - 1];
    }

    // dateAdded: null = no date, omitted = today.
    const parsed = dateAdded ? new Date(dateAdded) : null;
    const hasDate = Object.prototype.hasOwnProperty.call(req.body, "dateAdded");
    const watchDate = hasDate ? (parsed && !Number.isNaN(parsed.getTime()) ? parsed : null) : new Date();

    const epNumbers = Array.isArray(episodes) ? episodes.map(Number) : [];
    for (const epNum of epNumbers) {
      let episodeDoc = seasonDoc.episodes.find(e => e.episode === epNum);
      if (!episodeDoc) {
        seasonDoc.episodes.push({ episode: epNum, watchedCount: 1, dateAdded: watchDate });
      } else if (!episodeDoc.skipped && !(episodeDoc.watchedCount > 0)) {
        // Skipped episodes stay skipped when marking everything watched.
        episodeDoc.watchedCount = 1;
        if (!episodeDoc.dateAdded) episodeDoc.dateAdded = watchDate;
      }
    }

    await tv.save();
    await refreshTvStatus(userId, tv.tmdbId);

    res.json({
      success: true,
      results: tv
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Update error", message: "failed to mark season watched" });
  }
};

export const getTvByMongoId = async (req, res) => {
  try {
    const mongoId = req.params.mongoId;
    const userId = req.userId;

    const item = await TvModel.findOne({ _id: mongoId, user: userId });

    if (!item) {
      return res.status(404).json({ title: "Not found", message: "Item not found in your database" });
    }

    res.json({
      success: true,
      results: item
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Error", message: "Failed to get item by mongo ID" });
  }
};

export const getTvByTmdbId = async (req, res) => {
  try {
    const tmdbId = req.params.tmdbId;
    const userId = req.userId;

    let item = await TvModel.findOne({ tmdbId, user: userId });

    if (!item) {
      return res.status(404).json({ title: "Not found", message: "Item not found in your database" });
    }

    res.json({
      success: true,
      results: item
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Error", message: "Failed to get item by ID" });
  }
};
