import { tmdbGet } from './tmdbApi'
import { SPLIT_SEASONS, resolveSplit, slimSections } from './seasonSplit'

const todayIso = () => new Date().toLocaleDateString('sv')

// Released episodes of a season. Same rule as airedOf in the backend migration; the status of a series depends on it.
const countAired = (season, data) => {
    const last = data.last_episode_to_air
    if (last) {
        if (season.season_number < last.season_number) return season.episode_count
        if (season.season_number > last.season_number) return 0
        // min: some long series number episodes through all seasons
        return Math.min(last.episode_number, season.episode_count)
    }
    const isReleased = data.status === 'Ended' || (season.air_date && season.air_date <= todayIso())
    return isReleased ? season.episode_count : 0
}

export const slimTv = (data) => ({
    name: data.name,
    posterPath: data.poster_path,
    status: data.status,
    seasons: (data.seasons || [])
        .filter((s) => s.season_number > 0 && s.episode_count > 0)
        .map((s) => ({
            seasonNumber: s.season_number,
            name: s.name,
            posterPath: s.poster_path,
            airDate: s.air_date || '',
            episodeCount: s.episode_count,
            airedCount: countAired(s, data),
        })),
})

// Metadata of a series for the cache: slimTv plus how it is split into seasons. choice = its saved seasonSplit.
export const loadTvMeta = async (get, tmdbId, language, choice = SPLIT_SEASONS) => {
    const data = await get(`/tv/${tmdbId}`, { language, append_to_response: 'episode_groups' })
    const meta = slimTv(data)
    const { sections, isArcs } = await resolveSplit({ get, data, choice, language })
    const aired = new Map(meta.seasons.map((s) => [s.seasonNumber, s.airedCount]))
    meta.split = { choice, isArcs, sections: sections && slimSections(sections, aired) }
    return meta
}

export const hasSplit = (meta, choice = SPLIT_SEASONS) => meta.split?.choice === choice

// Entries cached before airedCount existed can't be used for statuses
export const hasAiredCounts = (meta) => meta.seasons.every((s) => s.airedCount !== undefined)

export const getAiredSeasons = (meta) => meta.seasons
    .filter((s) => s.airedCount > 0)
    .map((s) => ({ season: s.seasonNumber, episodes: s.airedCount }))

// Real numbers of released episodes: [{ season, episodes: [1, 2, ...] }]
export const loadAiredEpisodes = async (tmdbId) => {
    const meta = slimTv(await tmdbGet(`/tv/${tmdbId}`))
    return Promise.all(getAiredSeasons(meta).map(async ({ season, episodes }) => {
        const data = await tmdbGet(`/tv/${tmdbId}/season/${season}`)
        const numbers = (data.episodes || []).map((e) => e.episode_number).sort((a, b) => a - b)
        return { season, episodes: numbers.slice(0, episodes) }
    }))
}
