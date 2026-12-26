import mongoose from "mongoose";
import MovieModel from "../models/movie.js";
import TvModel from "../models/tv.js";
import { isStatus } from "../utils/statuses.js";
import { setMovieStatus, setTvStatus } from "../utils/itemStatus.js";
import { normalizeTags } from "../utils/tags.js";

const NO_TAG = "__none__";
const SORT_FIELDS = ["dateAdded", "updatedAt", "rating", "tmdbTitle"];

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const parseList = (str) => String(str || "").split(",").filter(Boolean);
const parseIds = (str) => parseList(str).map(Number).filter(Number.isInteger).slice(0, 100);

// Everything the user saved, filtered by status and tags. A search matches the saved title or a TMDB id the client found
// for the same query (so a search in the UI language also finds titles saved in English).
export const getItems = async (req, res) => {
  try {
    const user = new mongoose.Types.ObjectId(req.userId);
    const { query = "", sort_by: sortParam = "" } = req.query;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 24));

    const match = { user };
    const statuses = parseList(req.query.status).filter(isStatus);
    if (statuses.length) match.status = { $in: statuses };

    const and = [];
    const tags = parseList(req.query.customType);
    if (tags.length) {
      const anyTag = [{ customType: { $in: tags.filter((tag) => tag !== NO_TAG) } }];
      // Old documents have no field at all, or a single empty string.
      if (tags.includes(NO_TAG)) anyTag.push({ customType: { $in: [null, "", []] } });
      and.push({ $or: anyTag });
    }

    const stagesFor = (mediaType, ids) => {
      const conditions = [...and];
      const text = String(query).trim();
      if (text) {
        conditions.push({ $or: [{ tmdbTitle: { $regex: escapeRegex(text), $options: "i" } }, { tmdbId: { $in: ids } }] });
      }
      return [
        { $match: conditions.length ? { ...match, $and: conditions } : match },
        { $project: { seasons: 0, airedSeasons: 0 } },
        { $addFields: { media_type: mediaType } },
      ];
    };

    const types = parseList(req.query.type);
    const withMovies = !types.length || types.includes("movie");
    const withTv = !types.length || types.includes("tv");
    const movieStages = stagesFor("movie", parseIds(req.query.movieIds));
    const tvStages = stagesFor("tv", parseIds(req.query.tvIds));

    const Model = withMovies ? MovieModel : TvModel;
    const pipeline = withMovies ? movieStages : tvStages;
    if (withMovies && withTv) {
      pipeline.push({ $unionWith: { coll: TvModel.collection.name, pipeline: tvStages } });
    }

    const [field, direction] = String(sortParam).split(".");
    pipeline.push(
      // _id keeps the order stable between pages when the values are equal.
      { $sort: { [SORT_FIELDS.includes(field) ? field : "dateAdded"]: direction === "asc" ? 1 : -1, _id: 1 } },
      { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: "count" }] } }
    );

    const [result] = await Model.aggregate(pipeline).collation({ locale: "en", strength: 2 }).exec();
    const totalCount = result?.total[0]?.count || 0;

    res.json({
      success: true,
      results: (result?.items || []).map((item) => ({ ...item, customType: normalizeTags(item.customType) })),
      pagination: { currentPage: page, totalPages: Math.ceil(totalCount / limit), totalCount, limit },
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "List error", message: "failed to get items" });
  }
};

// Index of all saved items. Key is "movie:<tmdbId>" / "tv:<tmdbId>", value is its copies (repeat viewings).
export const getSavedIndex = async (req, res) => {
  try {
    const fields = { tmdbId: 1, status: 1, customType: 1, dateAdded: 1, rating: 1 };
    const [movies, tvs] = await Promise.all([
      MovieModel.find({ user: req.userId }, fields).lean(),
      TvModel.find({ user: req.userId }, fields).lean(),
    ]);

    const results = {};
    const add = (mediaType) => (doc) => {
      const key = `${mediaType}:${doc.tmdbId}`;
      (results[key] = results[key] || []).push({
        mongoId: String(doc._id),
        status: doc.status,
        tags: normalizeTags(doc.customType),
        dateAdded: doc.dateAdded ?? null,
        rating: doc.rating ?? null,
      });
    };
    movies.forEach(add("movie"));
    tvs.forEach(add("tv"));

    res.json({ success: true, results });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "List error", message: "could not get saved items" });
  }
};

// Status alone, without the other fields; mongoId = only that copy. A series may end up with another status: it follows the watched episodes.
export const updateItemStatus = async (req, res) => {
  try {
    const { mediaType } = req.params;
    const tmdbId = Number(req.params.tmdbId);
    const { status, dateAdded, mongoId } = req.body;

    if (!isStatus(status) || !["movie", "tv"].includes(mediaType) || !Number.isInteger(tmdbId)
      || (mongoId !== undefined && !mongoose.isValidObjectId(mongoId))) {
      return res.status(400).json({ title: "Status error", message: "unknown status or item" });
    }

    const Model = mediaType === "movie" ? MovieModel : TvModel;
    const filter = { user: req.userId, tmdbId, ...(mongoId && { _id: mongoId }) };
    if (!(await Model.exists(filter))) {
      return res.status(404).json({ title: "Status error", message: "item not found" });
    }

    const result = await (mediaType === "movie" ? setMovieStatus : setTvStatus)(req.userId, tmdbId, status, mongoId);
    // A planned movie's date is the day it was planned; once watched it must become the watch date.
    if (mediaType === "movie" && dateAdded) {
      await MovieModel.updateMany(filter, { $set: { dateAdded: new Date(dateAdded) } });
    }

    res.json({ success: true, results: { status: result } });
  } catch (error) {
    console.log(error);
    res.status(500).json({ title: "Status error", message: "failed to change status" });
  }
};
