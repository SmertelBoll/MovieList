import instance from '../../axios'
import { tmdbFetch } from '../../utils/tmdbApi'

const WORKERS = 6
const BATCH = 40
// TMDB's limit of append_to_response
const SEASONS_PER_REQUEST = 20
const MAX_FAILURES_IN_ROW = 5
const ATTEMPTS = 4
const RETRY_MS = 1500

const positive = (value) => (value > 0 ? value : null)

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// TMDB turns requests away for a moment when they come too fast
async function fetchPatiently(path, params) {
    for (let attempt = 1; ; attempt += 1) {
        try {
            return await tmdbFetch(path, params)
        } catch (error) {
            const status = error.response?.status
            const isTemporary = !status || status === 429 || status >= 500
            if (!isTemporary || attempt === ATTEMPTS) throw error
            await wait(RETRY_MS * attempt)
        }
    }
}

async function fetchMinutes({ mediaType, tmdbId, keys }) {
    if (mediaType === 'movie') {
        const movie = await fetchPatiently(`/movie/${tmdbId}`)
        return { movie: positive(movie.runtime) }
    }

    const seasons = [...new Set(keys.map((key) => key.split('-')[0]))]
    const known = {}
    let usual = null
    for (let i = 0; i < seasons.length; i += SEASONS_PER_REQUEST) {
        const parts = seasons.slice(i, i + SEASONS_PER_REQUEST).map((season) => `season/${season}`)
        const show = await fetchPatiently(`/tv/${tmdbId}`, { append_to_response: parts.join(',') })
        usual = usual ?? positive(show.episode_run_time?.[0])
        for (const part of parts) {
            for (const episode of show[part]?.episodes || []) {
                known[`${episode.season_number}-${episode.episode_number}`] = positive(episode.runtime)
            }
        }
    }
    return Object.fromEntries(keys.map((key) => [key, known[key] ?? usual]))
}

// Gets the missing runtimes from TMDB and saves them on the server in batches, so an interrupted run continues where it
// stopped. onBatch(items, done) after each batch.
export async function loadRuntimes(missing, { onBatch, isCancelled }) {
    const queue = [...missing]
    let ready = []
    let done = 0
    let failures = 0

    const flush = () => {
        if (!ready.length) return
        const items = ready
        ready = []
        onBatch(items, done)
        // Not saved = fetched again on the next visit
        instance.post('/stats/runtimes', { items }).catch((error) => console.warn(error))
    }

    const work = async () => {
        while (queue.length && !isCancelled() && failures < MAX_FAILURES_IN_ROW) {
            const title = queue.shift()
            try {
                // Awaited apart: inside push() the array would be the one from before the wait, already sent by then
                const minutes = await fetchMinutes(title)
                ready.push({ mediaType: title.mediaType, tmdbId: title.tmdbId, minutes })
                failures = 0
            } catch (error) {
                if (error.response?.status === 404) {
                    // Removed from TMDB
                    const minutes = Object.fromEntries(title.keys.map((key) => [key, null]))
                    ready.push({ mediaType: title.mediaType, tmdbId: title.tmdbId, minutes })
                } else {
                    failures += 1
                    console.warn(error.message)
                }
            }
            done += 1
            if (ready.length >= BATCH && !isCancelled()) flush()
        }
    }
    await Promise.all(Array.from({ length: WORKERS }, work))
    if (!isCancelled()) flush()
}
