import StatusLogModel from "../models/statusLog.js";

// Changes of one copy this close together are one action (a misclick, or a series added and marked watched at once).
const MERGE_MS = 60 * 1000;

// item: the document before the change (after it for a new one). A failed log never fails the user's request.
export const logStatusChange = async (mediaType, item, { from, to, dateBefore = item.dateAdded, dateAfter = item.dateAdded }) => {
  try {
    if (from === to) return;
    const at = new Date();
    const last = await StatusLogModel.findOne({ itemId: item._id }).sort({ at: -1 });
    if (last && last.to === from && at - last.at < MERGE_MS) {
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
