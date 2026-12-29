// Builds the Updates rows from backend data (what's saved) and TMDB metadata (what exists).
// Pure functions, no requests: they work from the cache and from fresh responses.

import { STATUSES } from '../../utils/status'
import { cleanCollectionName } from '../../utils/tmdb'
import { episodeKey, fromRanges } from '../../utils/seasonSplit'

// What brings a collection into the list: a movie watched, being watched or skipped (the next parts are still of
// interest). One dropped movie takes the whole collection to the Dropped view.
export const SEED_STATUSES = new Set([STATUSES.WATCHING, STATUSES.WATCHED, STATUSES.SKIPPED])
export const DROPPED_SEED_STATUSES = new Set([STATUSES.DROPPED])

// Handled = not new: watched, dropped, skipped. watching/planned are not handled, so they stay in the counters
// (watching is both seed and "new").
export const HANDLED_STATUSES = new Set([
    STATUSES.WATCHED,
    STATUSES.DROPPED,
    STATUSES.SKIPPED,
])

// Modes: normal ("new releases"), dropped (dropped series and franchises with a dropped movie) and muted, shown as
// "Skipped": franchises the user stopped following plus skipped series.
export const VIEWS = { ACTIVE: 'active', DROPPED: 'dropped', MUTED: 'muted' }

// A franchise the user stopped following (user.mutedCollections): forever, or until a part is released after the day
// it was muted. A TBA date ('') never counts as released after.
export const getMute = (mutedCollections, collectionId) => mutedCollections.find((m) => m.collectionId === collectionId) || null
export const isMuted = (mute, parts) =>
    Boolean(mute) && (mute.mode === 'forever' || !parts.some((p) => !p.upcoming && p.releaseDate > mute.mutedAt))

export function isCollectionVisible(view, row, mutedCollections) {
    const isDropped = row.parts.some((p) => p.status === STATUSES.DROPPED)
    if (view === VIEWS.DROPPED || isDropped) return view === VIEWS.DROPPED && isDropped
    const muted = isMuted(getMute(mutedCollections, row.id), row.parts)
    return view === VIEWS.MUTED ? muted : !muted
}

// Released = has a date that isn't in the future. Timeline shows other parts as SOON; Updates neither shows nor counts
// them.
// TMDB dates are yyyy-MM-dd, so string comparison works.
export const todayIso = () => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const isReleased = (date) => Boolean(date) && date <= todayIso()

// A season with episodes but no air date counts as released: TMDB leaves the date empty on many long-running series
// (One Piece has it on most seasons). A really upcoming season has a future date, or no episodes (slimTv drops those).
const isSeasonReleased = (date) => !date || isReleased(date)

// Parts in chronological order; no release date (TBA) goes last, like the Timeline on the movie page. An
// empty string would otherwise sort first.
const byReleaseDate = (a, b) => {
    if (!a.releaseDate && !b.releaseDate) return 0
    if (!a.releaseDate) return 1
    if (!b.releaseDate) return -1
    return a.releaseDate.localeCompare(b.releaseDate)
}

export const slimCollection = (data) => ({
    id: data.id,
    name: data.name,
    posterPath: data.poster_path,
    parts: [...(data.parts || [])]
        .map((p) => ({ id: p.id, title: p.title, posterPath: p.poster_path, releaseDate: p.release_date || '' }))
        .sort(byReleaseDate),
})

// Row activity in ms for the "Recently watched" sort: the last watch date only. No date = 0 (sorts last), not the
// edit time: that would put old, undated titles on top.
const toMs = (value) => {
    const t = value ? Date.parse(value) : NaN
    return Number.isNaN(t) ? 0 : t
}

const latestDateOf = (items, dateOf) => items.reduce((max, item) => (dateOf(item) > max ? dateOf(item) : max), '')

// Seasons as TMDB has them. refs ([season, episode] in TMDB numbers) are unknown until the episodes load: long series
// don't always start from 1.
const tmdbSeasons = (meta) => meta.seasons
    .filter((s) => isSeasonReleased(s.airDate))
    // Only released episodes count as new. Entries cached by an older version have no airedCount.
    .map((s) => ({ ...s, episodeCount: s.airedCount ?? s.episodeCount, refs: null }))

const splitSeasons = ({ sections, isArcs }) => sections.map((s) => {
    const refs = fromRanges(s.ranges)
    return {
        seasonNumber: s.number,
        isArc: isArcs,
        name: s.name,
        airDate: s.airDate,
        episodeCount: refs.length,
        refs,
        upcoming: fromRanges(s.upcoming),
    }
})

// Puts the watched episodes (Map-like object "season-episode" -> data) into the seasons
const withWatched = (seasons, watched) => {
    const countBySeason = {}
    Object.keys(watched).forEach((key) => {
        const season = key.split('-')[0]
        countBySeason[season] = (countBySeason[season] || 0) + 1
    })
    return seasons.map((s) => {
        const handled = s.refs
            ? s.refs.filter(([season, episode]) => watched[episodeKey(season, episode)]).length
            : countBySeason[s.seasonNumber] || 0
        return { ...s, unwatchedCount: Math.max(0, s.episodeCount - handled) }
    })
}

// New watched episodes of a shown series: counters and totals follow
export const setTvWatched = (row, watched) => {
    const seasons = withWatched(row.seasons, watched)
    return { ...row, watched, seasons, ...tvTotals(seasons) }
}

export function buildTvRow(entry, meta) {
    const seasons = (meta.split?.sections ? splitSeasons(meta.split) : tmdbSeasons(meta))
        .filter((s) => s.episodeCount > 0)
    const watched = Object.fromEntries(Object.entries(entry.watched).flatMap(([season, episodes]) =>
        Object.entries(episodes).map(([episode, data]) => [episodeKey(season, episode), data])))
    return setTvWatched({
        key: `tv-${entry.tmdbId}`,
        kind: 'tv',
        id: entry.tmdbId,
        mongoId: entry.mongoId,
        copies: entry.copies,
        customTypes: entry.customTypes || [],
        title: meta.name,
        posterPath: meta.posterPath,
        seasons,
        lastActivity: toMs(entry.lastWatched),
    }, watched)
}

// Series totals over the shown seasons (specials are filtered out) so "X of Y" are comparable.
function tvTotals(seasons) {
    return {
        unwatchedCount: seasons.reduce((sum, s) => sum + s.unwatchedCount, 0),
        episodeCount: seasons.reduce((sum, s) => sum + s.episodeCount, 0),
        latestDate: latestDateOf(seasons.filter((s) => s.unwatchedCount > 0), (s) => s.airDate),
    }
}

// Updates a shown series with fresh TMDB metadata. What's watched comes from the row on screen, not from the
// response fetched at load: the user may have marked something during the refresh.
export function mergeTvRow(existing, fresh) {
    return setTvWatched({ ...existing, title: fresh.title, posterPath: fresh.posterPath, seasons: fresh.seasons }, existing.watched)
}

export function buildCollectionRow(meta, savedByTmdbId) {
    const parts = [...meta.parts].sort(byReleaseDate).map((part) => {
        const saved = savedByTmdbId.get(part.id)
        return {
            id: part.id,
            title: part.title,
            posterPath: part.posterPath,
            releaseDate: part.releaseDate,
            // Not released yet: not shown or counted in the row, but kept in parts for the mute check.
            upcoming: !isReleased(part.releaseDate),
            status: saved?.status || null,
            mongoId: saved?.mongoId || null,
            saved: saved || null,
        }
    })
    // Planned parts don't count as activity: their dateAdded is when they were planned, not watched.
    const lastActivity = Math.max(0, ...parts
        .filter((p) => p.status && p.status !== STATUSES.PLANNED)
        .map((p) => toMs(p.saved?.dateAdded)))
    return { key: `collection-${meta.id}`, kind: 'collection', id: meta.id, title: cleanCollectionName(meta.name), posterPath: meta.posterPath, parts, lastActivity, ...collectionTotals(parts) }
}

export function collectionTotals(parts) {
    // Only watched/dropped lag behind. What's being watched (watching) or planned stays in the counter with a
    // different icon. Unreleased parts aren't counted.
    const released = parts.filter((p) => !p.upcoming)
    const unwatched = released.filter((p) => !HANDLED_STATUSES.has(p.status))
    return { unwatchedCount: unwatched.length, releasedCount: released.length, latestDate: latestDateOf(unwatched, (p) => p.releaseDate) }
}

// Updates a shown collection: part statuses come from the screen (see mergeTvRow).
export function mergeCollectionRow(existing, fresh) {
    const parts = fresh.parts.map((part) => existing.parts.find((p) => p.id === part.id) ? { ...part, ...pickState(existing.parts.find((p) => p.id === part.id)) } : part)
    return { ...existing, title: fresh.title, posterPath: fresh.posterPath, parts, ...collectionTotals(parts) }
}

const pickState = ({ status, mongoId, saved }) => ({ status, mongoId, saved })
