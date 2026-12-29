import instance from '../axios'
import { STATUSES } from './status'
import { getAiredSeasons, hasAiredCounts, loadTvMeta } from './airedEpisodes'
import { cacheGet, cacheSet, isFresh } from './tmdbCache'
import { tmdbFetch } from './tmdbApi'

// Low on purpose: this runs in the background next to the page's own requests.
const CONCURRENCY = 4
const reported = new Set()

export const reportAired = async (userId, items) => {
    if (!items.length) return
    await instance.post('/tv/aired', { items })
    items.forEach(({ tmdbId }) => reported.add(`${userId}:${tmdbId}`))
}

// Tells the server how many episodes are out (it has no TMDB access), so a watched series with new ones returns to
// "Watching". Each series is reported once per app load.
export async function syncAired(userId, savedIndex, tmdbLanguage) {
    const ids = Object.entries(savedIndex)
        .filter(([key, copies]) => key.startsWith('tv:')
            && copies.some((copy) => [STATUSES.WATCHED, STATUSES.WATCHING].includes(copy.status))
            && !reported.has(`${userId}:${key.slice(3)}`))
        .map(([key]) => Number(key.slice(3)))
    // Marked at once so an overlapping call doesn't repeat the requests
    ids.forEach((id) => reported.add(`${userId}:${id}`))

    const items = []
    const queue = [...ids]
    await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
        for (let id = queue.pop(); id; id = queue.pop()) {
            try {
                const cached = cacheGet('tv', tmdbLanguage, id)
                let meta = cached?.d
                if (!isFresh('tv', cached) || !hasAiredCounts(meta)) {
                    meta = await loadTvMeta(tmdbFetch, id, tmdbLanguage, savedIndex[`tv:${id}`]?.[0]?.seasonSplit)
                    cacheSet('tv', tmdbLanguage, id, meta)
                }
                items.push({ tmdbId: id, seasons: getAiredSeasons(meta) })
            } catch (err) {
                console.warn(err)
                reported.delete(`${userId}:${id}`)
            }
        }
    }))

    try {
        await reportAired(userId, items)
    } catch (err) {
        console.warn(err)
        ids.forEach((id) => reported.delete(`${userId}:${id}`))
    }
}
