import { NO_TAG } from '../../redux/slices/ConfigSlice'

// Pure calculations of the Statistics page. A day is a "YYYY-MM-DD" string, so days compare as strings.

// More than this on one day is marking a whole back catalogue, not watching. A movie weighs as four episodes.
const BULK_DAY_WEIGHT = 40
const MOVIE_WEIGHT = 4
const DAY_MS = 24 * 3600 * 1000
const MIN_FORECAST_DAYS = 90

export const dayNumber = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS)
export const dayFromNumber = (number) => new Date(number * DAY_MS).toISOString().slice(0, 10)

const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length

const matchesTags = (tags, selected) => selected.length === 0
    || tags.some((tag) => selected.includes(tag))
    || (tags.length === 0 && selected.includes(NO_TAG))

export function filterData(data, types, selectedTags) {
    const pick = (type, list) => (types.includes(type) ? list.filter((item) => matchesTags(item.tags, selectedTags)) : [])
    return { movies: pick('movie', data.movies), tv: pick('tv', data.tv) }
}

// One event per watched movie or episode. minutes: null = unknown. An episode TMDB has no runtime for takes the average
// of its series.
export function buildEvents(data, toDay) {
    const events = data.movies.map((movie) => ({ type: 'movie', day: toDay(movie.date), minutes: movie.minutes ?? null }))
    for (const show of data.tv) {
        const known = show.episodes.map((episode) => episode[2]).filter((minutes) => minutes > 0)
        const fallback = known.length ? average(known) : null
        for (const [, date, minutes] of show.episodes) {
            events.push({ type: 'tv', day: toDay(date), minutes: minutes ?? fallback })
        }
    }
    return events
}

export function findBulkDays(events) {
    const weights = new Map()
    for (const { type, day } of events) {
        if (day) weights.set(day, (weights.get(day) || 0) + (type === 'movie' ? MOVIE_WEIGHT : 1))
    }
    return new Set([...weights].filter(([, weight]) => weight > BULK_DAY_WEIGHT).map(([day]) => day))
}

const emptyTotals = () => ({ episodes: 0, movies: 0, episodeMinutes: 0, movieMinutes: 0, minutes: 0 })

function addEvent(totals, { type, minutes }) {
    const isMovie = type === 'movie'
    totals[isMovie ? 'movies' : 'episodes'] += 1
    totals[isMovie ? 'movieMinutes' : 'episodeMinutes'] += minutes || 0
    totals.minutes += minutes || 0
}

export function sumEvents(events) {
    const totals = emptyTotals()
    events.forEach((event) => addEvent(totals, event))
    return totals
}

// Totals per key (year, month, day), with bulk days apart: { regular, bulk }
export function groupEvents(events, bulkDays, getKey) {
    const groups = new Map()
    for (const event of events) {
        if (!event.day) continue
        const key = getKey(event.day)
        if (!groups.has(key)) groups.set(key, { regular: emptyTotals(), bulk: emptyTotals() })
        addEvent(groups.get(key)[bulkDays.has(event.day) ? 'bulk' : 'regular'], event)
    }
    return groups
}

export const emptyGroup = () => ({ regular: emptyTotals(), bulk: emptyTotals() })

// This year so far against the same part of the previous one
export function compareYears(events, bulkDays, today) {
    const year = Number(today.slice(0, 4))
    const until = today.slice(5)
    const sumYear = (value) => sumEvents(events.filter(({ day }) => (
        day && !bulkDays.has(day) && day.startsWith(`${value}-`) && day.slice(5) <= until
    )))
    return { year, current: sumYear(year), previous: sumYear(year - 1) }
}

// Next year at the pace of the last 12 months. The range (about 80%) comes from how much the months differ, counting
// both the noise of the coming year and that of the pace itself. null = too little history.
export function buildForecast(events, bulkDays, today) {
    const todayNumber = dayNumber(today)
    const regular = events.filter(({ day }) => day && day <= today && !bulkDays.has(day))
    if (!regular.length) return null

    const firstDay = regular.reduce((min, { day }) => (day < min ? day : min), today)
    const history = Math.min(365, todayNumber - dayNumber(firstDay) + 1)
    if (history < MIN_FORECAST_DAYS) return null

    const bucketDays = 365 / 12
    const count = Math.max(1, Math.floor(history / bucketDays + 0.01))
    const buckets = Array.from({ length: count }, emptyTotals)
    for (const event of regular) {
        const index = Math.floor((todayNumber - dayNumber(event.day)) / bucketDays)
        if (index < count) addEvent(buckets[index], event)
    }

    const project = (field) => {
        const values = buckets.map((bucket) => bucket[field])
        const mean = average(values)
        const deviation = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, count - 1))
        const spread = 1.28 * deviation * Math.sqrt(12 + 144 / count)
        return { value: mean * 12, low: Math.max(0, mean * 12 - spread), high: mean * 12 + spread }
    }
    return {
        year: Number(today.slice(0, 4)) + 1,
        episodes: project('episodes'),
        movies: project('movies'),
        minutes: project('minutes'),
    }
}

// Titles whose runtimes the server doesn't have yet
export function findMissing(data) {
    return [
        ...data.movies.filter((movie) => movie.minutes === undefined)
            .map((movie) => ({ mediaType: 'movie', tmdbId: movie.tmdbId, keys: ['movie'] })),
        ...data.tv.filter((show) => show.episodes.some((episode) => episode.length < 3))
            .map((show) => ({ mediaType: 'tv', tmdbId: show.tmdbId, keys: show.episodes.map(([key]) => key) })),
    ]
}

export function applyRuntimes(data, items) {
    const byTitle = new Map(items.map((item) => [`${item.mediaType}:${item.tmdbId}`, item.minutes]))
    return {
        movies: data.movies.map((movie) => {
            const minutes = byTitle.get(`movie:${movie.tmdbId}`)
            return minutes ? { ...movie, minutes: minutes.movie } : movie
        }),
        tv: data.tv.map((show) => {
            const minutes = byTitle.get(`tv:${show.tmdbId}`)
            return minutes
                ? { ...show, episodes: show.episodes.map(([key, date]) => [key, date, minutes[key] ?? null]) }
                : show
        }),
    }
}
