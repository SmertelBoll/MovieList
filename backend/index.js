import express from "express";
import mongoose from "mongoose";
import multer from "multer";
import cors from "cors";
import compression from "compression";
import * as dotenv from "dotenv";
dotenv.config();

import { loginValidation, registerValidation } from "./validations/auth.js";
import { checkValidationError } from "./utils/checkValidationError.js";
import { getMe, loginUser, registerUser, updateSettings, updateProfile, deleteCustomType, renameCustomType, updateEmail, updatePassword, muteCollection, unmuteCollection } from "./controllers/userControllers.js";
import { checkAuth } from "./utils/checkAuth.js";
import { uploadFile } from "./controllers/imageControllers.js";
import { getUpdates } from "./controllers/updatesControllers.js";
import { getStats, saveRuntimes } from "./controllers/statsControllers.js";
import { getItems, getSavedIndex, updateItemStatus } from "./controllers/itemControllers.js";
import { addMovie, getMovieByTmdbId, getMovieByMongoId, updateMovieByMongoId, removeMovie } from "./controllers/movieControllers.js";
import { addTv, getTvByTmdbId, getTvByMongoId, removeTv, reportAired, markTvWatched, updateTvByMongoId, updateTvSeason, updateTvEpisode, markSeasonEpisodesWatched, deleteTvEpisode, deleteTvSeason, setSeasonSplit, updateSplitSeason, deleteSplitSeason, restoreSeason } from "./controllers/tvControllers.js";

const mongoConnection = process.env.MONGO_CONNECTION;
mongoose
  .connect(mongoConnection)
  .then(() => {
    console.log("DB ok");
  })
  .catch((err) => {
    console.log("DB error", err);
  });

const app = express();

const storage = multer.diskStorage({
  destination: (req, file, callBack) => {
    callBack(null, "uploads");
  },
  filename: (req, file, callBack) => {
    callBack(null, file.originalname);
  },
});
const upload = multer({ storage });

app.use(express.json({ limit: "50mb" }));
app.use(compression()); // gzip: /updates is hundreds of KB, noticeable on mobile.
app.use(cors());
app.use("/uploads", express.static("uploads"));

app.get("/", (req, res) => {
  res.send("Hello World!");
});
// app.post("/auth/register", registerValidation, checkValidationError, registerUser);
app.post("/auth/register", registerValidation, checkValidationError, registerUser);
app.post("/auth/login", loginValidation, checkValidationError, loginUser);
app.get("/auth/me", checkAuth, getMe);
app.patch("/auth/settings", checkAuth, updateSettings);
app.put("/auth/muted-collections/:collectionId", checkAuth, muteCollection);
app.delete("/auth/muted-collections/:collectionId", checkAuth, unmuteCollection);
app.patch("/auth/profile", checkAuth, updateProfile);
app.patch("/auth/email", checkAuth, updateEmail);
app.patch("/auth/password", checkAuth, updatePassword);
app.patch("/auth/types/:type", checkAuth, renameCustomType);
app.delete("/auth/types/:type", checkAuth, deleteCustomType);

// The frontend sends images as base64 JSON, so multer isn't needed.
// No checkAuth: avatar upload happens before registration/login.
app.post("/upload", uploadFile);

app.get("/movie/mongo/:mongoId", checkAuth, getMovieByMongoId)
app.get("/movie/:tmdbId", checkAuth, getMovieByTmdbId)
app.post("/movie", checkAuth, addMovie)
app.patch("/movie/:mongoId", checkAuth, updateMovieByMongoId)
app.delete("/movie", checkAuth, removeMovie)

app.get("/tv/mongo/:mongoId", checkAuth, getTvByMongoId)
app.get("/tv/:tmdbId", checkAuth, getTvByTmdbId)
app.post("/tv", checkAuth, addTv)
app.post("/tv/aired", checkAuth, reportAired)
app.patch("/tv/split/:tmdbId", checkAuth, setSeasonSplit)
app.patch("/tv/:mongoId/split-season", checkAuth, updateSplitSeason)
app.delete("/tv/:mongoId/split-season", checkAuth, deleteSplitSeason)
app.patch("/tv/:mongoId/restore-season", checkAuth, restoreSeason)
app.patch("/tv/:mongoId/watched", checkAuth, markTvWatched)
app.patch("/tv/:mongoId/season/:season/episode/:episode", checkAuth, updateTvEpisode)
app.patch("/tv/:mongoId/season/:season/watched", checkAuth, markSeasonEpisodesWatched)
app.patch("/tv/:mongoId/season/:season", checkAuth, updateTvSeason)
app.patch("/tv/:mongoId", checkAuth, updateTvByMongoId)
app.delete("/tv/:mongoId/season/:season/episode/:episode", checkAuth, deleteTvEpisode)
app.delete("/tv/:mongoId/season/:season", checkAuth, deleteTvSeason)
app.delete("/tv", checkAuth, removeTv)

app.get("/updates", checkAuth, getUpdates);
app.get("/stats", checkAuth, getStats);
app.post("/stats/runtimes", checkAuth, saveRuntimes);
app.get("/items/saved", checkAuth, getSavedIndex);
app.get("/items", checkAuth, getItems);
app.patch("/items/:mediaType/:tmdbId/status", checkAuth, updateItemStatus);



app.listen(4444, (err) => {
  if (err) {
    console.log("server error");
    console.log(err);
  }

  console.log("server ok");
});
