// Item statuses. Values must match STATUSES in backend/utils/statuses.js.

import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import AccessTimeFilledIcon from '@mui/icons-material/AccessTimeFilled';
import SkipNextIcon from '@mui/icons-material/SkipNext';

export const STATUSES = {
    PLANNED: 'planned',
    WATCHING: 'watching',
    WATCHED: 'watched',
    DROPPED: 'dropped',
    SKIPPED: 'skipped',
};

// Status badge in a poster corner (New releases, Timeline). A clock in two states: filled = watching,
// outlined = planned (same symbol, visually distinct).
export const STATUS_CORNER_ICON = {
    [STATUSES.WATCHED]: CheckIcon,
    [STATUSES.WATCHING]: AccessTimeFilledIcon,
    [STATUSES.DROPPED]: CloseIcon,
    [STATUSES.SKIPPED]: SkipNextIcon,
    [STATUSES.PLANNED]: AccessTimeIcon,
};

export const STATUS_OPTIONS = [
    { value: STATUSES.PLANNED, label: 'Planned' },
    { value: STATUSES.WATCHING, label: 'Watching' },
    { value: STATUSES.WATCHED, label: 'Watched' },
    { value: STATUSES.DROPPED, label: 'Dropped' },
    { value: STATUSES.SKIPPED, label: 'Skipped' },
];

const BY_VALUE = STATUS_OPTIONS.reduce((acc, option) => {
    acc[option.value] = option;
    return acc;
}, {});

// Copies of one title may have different statuses. Where only one can be shown, the most "alive" one wins.
const MAIN_STATUS_PRIORITY = [STATUSES.WATCHING, STATUSES.WATCHED, STATUSES.PLANNED, STATUSES.SKIPPED, STATUSES.DROPPED];
export const getMainStatus = (copies = []) =>
    MAIN_STATUS_PRIORITY.find((status) => copies.some((copy) => copy.status === status)) || null;

export const getStatusLabel = (status) => BY_VALUE[status]?.label || '';

const STATUS_COLOR_TOKENS = {
    [STATUSES.PLANNED]: 'status.planned',
    [STATUSES.WATCHING]: 'status.watching',
    [STATUSES.WATCHED]: 'status.watched',
    [STATUSES.DROPPED]: 'status.dropped',
    [STATUSES.SKIPPED]: 'status.skipped',
};

export const getStatusColorToken = (status) => STATUS_COLOR_TOKENS[status] || null;

export const getStatusChipSx = (status) => {
    const token = STATUS_COLOR_TOKENS[status];
    if (!token) {
        return {
            bgcolor: 'transparent',
            color: 'text.secondary',
            border: '1px solid',
            borderColor: 'divider',
        };
    }
    return {
        bgcolor: token,
        color: 'text.dark',
        border: 'none',
        fontWeight: 600,
    };
};

// Dim the poster only of what's already behind: watched, dropped and skipped. What's being watched or planned
// stays bright. Same on New releases and in Timeline.
export const DIMMED_POSTER_SX = {
    filter: 'grayscale(0.6)',
    opacity: 0.65,
};
export const isDimmedStatus = (status) =>
    status === STATUSES.WATCHED || status === STATUSES.DROPPED || status === STATUSES.SKIPPED;

export const DEFAULT_STATUS_ORDER = [
    STATUSES.WATCHED,
    STATUSES.WATCHING,
    STATUSES.PLANNED,
    STATUSES.DROPPED,
    STATUSES.SKIPPED,
];

// The user's order from the profile, or the default one if it's missing or incomplete.
export const getStatusOrder = (user) => {
    const saved = user?.statusOrder;
    const isValid = Array.isArray(saved)
        && saved.length === DEFAULT_STATUS_ORDER.length
        && DEFAULT_STATUS_ORDER.every((status) => saved.includes(status));
    return isValid ? saved : DEFAULT_STATUS_ORDER;
};

// [title, text] for a series that ended up with a status other than the chosen one.
export const getStatusMismatchText = (result) => [
    `Status: ${getStatusLabel(result)}`,
    {
        [STATUSES.PLANNED]: 'No episodes are watched yet, so the series stays planned.',
        [STATUSES.WATCHING]: 'Some episodes are watched and some are not, so the series is being watched.',
        [STATUSES.WATCHED]: 'All released episodes are watched.',
    }[result] || '',
];
