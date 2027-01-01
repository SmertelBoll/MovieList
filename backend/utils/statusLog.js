import StatusLogModel from "../models/statusLog.js";
import { STATUSES } from "./statuses.js";

// Changes of one copy this close together are one action (a misclick, or a series added and marked watched at once).
const MERGE_MS = 60 * 1000;

const isSameDate = (a, b) => (a ? new Date(a).getTime() : null) === (b ? new Date(b).getTime() : null);

// An old movie entered as planned on one day and watched on another within seconds: both dates matter.
const isDatedWatch = (mediaType, { from, to }, plannedAt, watchedAt) =>
  mediaType === "movie" && from === STATUSES.PLANNED && to === STATUSES.WATCHED && !isSameDate(plannedAt, watchedAt);

// The status stays, only the date was corrected: the change that led to this status gets the right date.
const syncLoggedDate = async (item, status, dateAfter) => {
  const last = await StatusLogModel.findOne({ itemId: item._id }).sort({ at: -1 });
  if (last && last.to === status) await last.set({ dateAfter: dateAfter ?? null }).save();
};

// item: the document before the change (after it for a new one). A failed log never fails the user's request.
export const logStatusChange = async (mediaType, item, { from, to, dateBefore = item.dateAdded, dateAfter = item.dateAdded }) => {
  try {
    if (from === to) {
      if (!isSameDate(dateBefore, dateAfter)) await syncLoggedDate(item, to, dateAfter);
      return;
    }
    const at = new Date();
    const last = await StatusLogModel.findOne({ itemId: item._id }).sort({ at: -1 });
    const isMerged = last && last.to === from && at - last.at < MERGE_MS
      && !isDatedWatch(mediaType, { from, to }, dateBefore, dateAfter);
    if (isMerged) {
      if (last.from === to) await last.deleteOne();
      else await last.set({ to, at, dateAfter: dateAfter ?? null }).save();
      return;
    }
    await StatusLogModel.create({
      user: item.user,
      mediaType,
      tmdbId: item.tmdbId,
      itemId: item._id,
      from,
      to,
      at,
      dateBefore: from === null ? null : dateBefore ?? null,
      dateAfter: dateAfter ?? null,
    });
  } catch (error) {
    console.log(error);
  }
};
