// Values must match STATUSES in frontend/src/utils/status.js.
export const STATUSES = {
  PLANNED: "planned",
  WATCHING: "watching",
  WATCHED: "watched",
  DROPPED: "dropped",
  SKIPPED: "skipped",
};

export const STATUS_VALUES = Object.values(STATUSES);

export const isStatus = (value) => STATUS_VALUES.includes(value);
