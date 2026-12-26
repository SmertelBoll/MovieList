import MovieModel from "../models/movie.js";
import { isStatus } from "../utils/statuses.js";
import { logStatusChange } from "../utils/statusLog.js";
import { normalizeTags } from "../utils/tags.js";

export const addMovie = async (req, res) => {
  try {
    const userId = req.userId;
    const { status, tmdbId, tmdbTitle, language, dateAdded, rating, comment, customType } = req.body;

    if (!isStatus(status)) {
      return res.status(400).json({ title: "Status error", message: "no status selected" });
    }
    if (!tmdbId) {
      return res.status(400).json({ title: "Status error", message: "no item selected" });
    }

    const item = await new MovieModel({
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
    await logStatusChange("movie", item, { from: null, to: item.status });

    res.json({ success: true, results: item });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Save error", message: "failed to add movie" });
  }
};

export const updateMovieByMongoId = async (req, res) => {
  try {
    const userId = req.userId;
    const { status, dateAdded, rating, comment, customType } = req.body;

    if (status !== undefined && !isStatus(status)) {
      return res.status(400).json({ title: "Status error", message: "unknown status" });
    }

    const filter = { _id: req.params.mongoId, user: userId };
    const before = await MovieModel.findOne(filter).lean();
    const item = await MovieModel.findOneAndUpdate(
      filter,
      // Tags: omitted = unchanged, [] = clear.
      { status, rating, comment, dateAdded, customType: customType === undefined ? undefined : normalizeTags(customType) },
      { new: true }
    );
    if (!item) {
      return res.status(404).json({ title: "Update error", message: "item not found" });
    }
    await logStatusChange("movie", before, { from: before.status ?? null, to: item.status, dateAfter: item.dateAdded });

    res.json({ success: true, results: item });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Update error", message: "failed to update item" });
  }
};

export const removeMovie = async (req, res) => {
  try {
    const { mongoId } = req.body;
    if (!mongoId) {
      return res.status(400).json({ title: "Delete error", message: "insufficient data" });
    }

    const item = await MovieModel.findOneAndDelete({ _id: mongoId, user: req.userId });
    if (!item) {
      return res.status(404).json({ title: "Delete error", message: "item not found" });
    }
    await logStatusChange("movie", item, { from: item.status ?? null, to: null });

    res.json({ success: true });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Delete error", message: "failed to remove item" });
  }
};

export const getMovieByMongoId = async (req, res) => {
  try {
    const mongoId = req.params.mongoId;
    const userId = req.userId;

    const item = await MovieModel.findOne({ _id: mongoId, user: userId });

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

export const getMovieByTmdbId = async (req, res) => {
  try {
    const tmdbId = req.params.tmdbId;
    const userId = req.userId;

    let item = await MovieModel.findOne({ tmdbId, user: userId });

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
