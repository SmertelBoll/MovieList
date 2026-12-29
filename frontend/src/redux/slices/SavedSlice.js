import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import axios from "../../axios";

// Saved-items index: copies of each title (usually one, several = repeat viewings) each with its own status. Full copy
// data is fetched by mongoId when needed.
// byKey: { "movie:<tmdbId>": [{ mongoId, status, tags, dateAdded, rating }], "tv:<tmdbId>": [{ ..., seasonSplit }] }

export const savedKey = (mediaType, tmdbId) => `${mediaType}:${tmdbId}`;

export const fetchSaved = createAsyncThunk("saved/fetchSaved", async () => {
  const res = await axios.get("/items/saved");
  return res.data.results;
});

const initialState = {
  byKey: {},
  isLoaded: false,
};

const savedSlice = createSlice({
  name: "saved",
  initialState,
  reducers: {
    clearSaved: () => initialState,
    // Shows a new status at once, before the index is refetched
    setSavedStatus: (state, action) => {
      const { mediaType, tmdbId, mongoId, status } = action.payload;
      state.byKey[savedKey(mediaType, tmdbId)]?.forEach((copy) => { if (copy.mongoId === mongoId) copy.status = status; });
    },
    // The last known index, shown while the server (possibly asleep) hasn't answered yet. Never over a fresh one.
    hydrateSaved: (state, action) => {
      if (state.isLoaded) return;
      state.byKey = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(fetchSaved.fulfilled, (state, action) => {
      state.byKey = action.payload;
      state.isLoaded = true;
    });
    // No error shown: the index is auxiliary, without it the buttons just behave as for an unsaved item.
  },
});

// One shared empty array so useSelector doesn't re-render components for no reason.
const EMPTY = [];
export const selectSavedCopies = (mediaType, tmdbId) => (state) =>
  state.saved.byKey[savedKey(mediaType, tmdbId)] || EMPTY;

export const { clearSaved, hydrateSaved, setSavedStatus } = savedSlice.actions;
export const savedReducer = savedSlice.reducer;
