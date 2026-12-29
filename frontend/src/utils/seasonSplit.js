// Alternative splits of a series (TMDB episode groups): TMDB often keeps a whole anime in one season. Only the display
// changes: episodes are saved, marked and counted under their real TMDB season and episode numbers.

// Saved choice of a series: '' = automatic, 'tmdb' = TMDB's own seasons, otherwise an episode group id.
export const SPLIT_AUTO = ''
export const SPLIT_TMDB = 'tmdb'

const SEASONS_TYPE = 6
const ANIMATION_GENRE = 16
const ANIME_LANGUAGES = new Set(['ja', 'zh', 'ko'])
const SEASONS_PER_REQUEST = 20
// More episodes than this in one of several seasons: TMDB merged them. Less is usually a season of two cours.
const MERGED_SEASON_EPISODES = 30
const NEW_SEASON_GAP_MS = 45 * 24 * 3600 * 1000

const GROUP_TYPES = {
    1: 'Air date', 2: 'Absolute', 3: 'DVD', 4: 'Digital', 5: 'Story arc', 6: 'Seasons', 7: 'TV',
}

export const episodeKey = (season, episode) => `${season}-${episode}`

const regularSeasons = (data) => (data.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0)
const listGroups = (data) => data.episode_groups?.results || []

// Groups worth offering: one part is no split
export const getSplitOptions = (data) => listGroups(data)
    .filter((g) => g.group_count > 1 && g.episode_count > 0)
    .map((g) => ({ id: g.id, name: g.name, type: GROUP_TYPES[g.type] || 'Other', parts: g.group_count, episodes: g.episode_count }))

// "Staffel 01", "Season1", "第1季" -> "Season 1"; names that say more ("Season 3 Part 1", an arc) are kept.
const sectionName = (name, number, isSeasons) => {
    const title = (name || '').trim()
    if (!isSeasons) return title || `Part ${number}`
    return !title || new RegExp(`^\\D*0*${number}\\D*$`).test(title) ? `Season ${number}` : title
}

const isAfter = (a, b) => a.season_number > b.season_number
    || (a.season_number === b.season_number && a.episode_number > b.episode_number)

// episodes: every regular episode of the series as TMDB has it. isClean = each one is in the group exactly once,
// except new ones the group doesn't have yet.
export function buildSections(group, episodes) {
    const isSeasons = group.type === SEASONS_TYPE
    const known = new Map(episodes.map((e) => [episodeKey(e.season_number, e.episode_number), e]))
    const used = new Set()
    let isClean = true

    const parts = [...(group.groups || [])]
        .sort((a, b) => a.order - b.order)
        .map((part) => ({
            name: part.name,
            episodes: [...(part.episodes || [])].sort((a, b) => a.order - b.order).flatMap((e) => {
                const key = episodeKey(e.season_number, e.episode_number)
                if (!known.has(key)) return []
                if (used.has(key)) {
                    isClean = false
                    return []
                }
                used.add(key)
                return [known.get(key)]
            }),
        }))
        .filter((part) => part.episodes.length > 0)
    if (!parts.length) return { sections: [], isClean: false }

    const rest = episodes.filter((e) => !used.has(episodeKey(e.season_number, e.episode_number)))
    if (rest.length) {
        const all = parts.flatMap((part) => part.episodes)
        const last = all.reduce((max, e) => (isAfter(e, max) ? e : max))
        if (rest.every((e) => isAfter(e, last))) {
            // A long break before the new episodes means a new season the group doesn't know about yet
            const gap = Date.parse(rest[0].air_date) - Date.parse(last.air_date)
            if (isSeasons && gap > NEW_SEASON_GAP_MS) parts.push({ name: '', episodes: rest })
            else parts.find((part) => part.episodes.includes(last)).episodes.push(...rest)
        } else {
            isClean = false
            parts.push({ name: 'Other episodes', episodes: rest })
        }
    }

    return {
        isClean,
        sections: parts.map((part, i) => ({ number: i + 1, name: sectionName(part.name, i + 1, isSeasons), episodes: part.episodes })),
    }
}

// Groups that may replace TMDB's seasons without asking: only for anime, and only when TMDB merged several seasons.
const getAutoCandidates = (data) => {
    const isAnime = (data.genres || []).some((g) => g.id === ANIMATION_GENRE) && ANIME_LANGUAGES.has(data.original_language)
    if (!isAnime) return []
    const seasons = regularSeasons(data)
    if (seasons.length > 1 && !seasons.some((s) => s.episode_count > MERGED_SEASON_EPISODES)) return []
    const total = seasons.reduce((sum, s) => sum + s.episode_count, 0)
    const groups = listGroups(data).filter((g) => g.type === SEASONS_TYPE)
    // A complete "seasons" group no longer than TMDB's list: TMDB is already split
    if (seasons.length > 1 && groups.some((g) => g.group_count <= seasons.length && g.episode_count >= total * 0.9)) return []
    return groups.filter((g) => g.group_count > seasons.length)
}

const isMissing = (error) => error.response?.status === 404

const loadGroup = (get, id) => get(`/tv/episode_group/${id}`).catch((error) => {
    // Groups are edited by the community and can be deleted
    if (isMissing(error)) return null
    throw error
})

const loadEpisodes = async (get, data, language) => {
    const numbers = regularSeasons(data).map((s) => s.season_number)
    const requests = []
    for (let i = 0; i < numbers.length; i += SEASONS_PER_REQUEST) {
        const parts = numbers.slice(i, i + SEASONS_PER_REQUEST).map((n) => `season/${n}`)
        requests.push(get(`/tv/${data.id}`, { language, append_to_response: parts.join(',') })
            .then((res) => parts.flatMap((part) => res[part]?.episodes || [])))
    }
    return (await Promise.all(requests)).flat()
}

const pickAuto = async (get, data, candidates, episodes) => {
    const count = regularSeasons(data).length
    const groups = (await Promise.all(candidates.map((g) => loadGroup(get, g.id)))).filter(Boolean)
    const splits = groups.map((group) => ({ groupId: group.id, ...buildSections(group, episodes) })).filter((s) => s.isClean)
    if (count > 1 && splits.some((s) => s.sections.length <= count)) return null
    return splits.find((s) => s.sections.length >= count * 1.5) || null
}

// data: /tv/:id with episode_groups appended. Returns { key, groupId, autoGroupId, isSeasons, sections } where sections
// is null for TMDB's own seasons. key identifies the split in saved season ratings: every automatic split shares one,
// so they survive a switch to an equivalent group.
export async function resolveSplit({ get, data, choice, language, episodes = null, needAuto = false }) {
    const none = { key: null, groupId: null, autoGroupId: null, isSeasons: true, sections: null }
    const isManual = Boolean(choice) && choice !== SPLIT_TMDB
    const candidates = choice === SPLIT_AUTO || needAuto || isManual ? getAutoCandidates(data) : []
    if (!candidates.length && !isManual) return none

    const all = episodes || await loadEpisodes(get, data, language)
    const auto = candidates.length ? await pickAuto(get, data, candidates, all) : null
    const autoGroupId = auto?.groupId || null
    if (choice === SPLIT_TMDB) return { ...none, autoGroupId }

    if (isManual) {
        const group = await loadGroup(get, choice)
        const { sections } = group ? buildSections(group, all) : { sections: [] }
        if (sections.length) {
            return { key: choice, groupId: choice, autoGroupId, isSeasons: group.type === SEASONS_TYPE, sections }
        }
    }
    return auto ? { key: 'auto', groupId: autoGroupId, autoGroupId, isSeasons: true, sections: auto.sections } : none
}

// [[season, episode], ...] -> [[season, [episodes]], ...]: episodes are saved per TMDB season
export const groupBySeason = (refs) => [...refs.reduce((map, [season, episode]) =>
    map.set(season, [...(map.get(season) || []), episode]), new Map())]

// Compact [season, from, to] ranges for the localStorage cache
export const toRanges = (refs) => refs.reduce((ranges, [season, episode]) => {
    const last = ranges[ranges.length - 1]
    if (last && last[0] === season && last[2] === episode - 1) last[2] = episode
    else ranges.push([season, episode, episode])
    return ranges
}, [])

export const fromRanges = (ranges) => ranges.flatMap(([season, from, to]) =>
    Array.from({ length: to - from + 1 }, (_, i) => [season, from + i]))

// Sections for the Updates page. aired: Map season -> how many of its episodes are out, the same count the statuses use.
export const slimSections = (sections, aired) => {
    const bySeason = new Map()
    sections.flatMap((s) => s.episodes).forEach((e) => {
        bySeason.set(e.season_number, [...(bySeason.get(e.season_number) || []), e.episode_number])
    })
    const released = new Set([...bySeason].flatMap(([season, numbers]) =>
        numbers.sort((a, b) => a - b).slice(0, aired.get(season) || 0).map((n) => episodeKey(season, n))))
    const isOut = (e) => released.has(episodeKey(e.season_number, e.episode_number))
    const refs = (list) => toRanges(list.map((e) => [e.season_number, e.episode_number]))

    return sections.map((s) => ({
        number: s.number,
        name: s.name,
        airDate: s.episodes[0].air_date || '',
        ranges: refs(s.episodes.filter(isOut)),
        upcoming: refs(s.episodes.filter((e) => !isOut(e))),
    }))
}
