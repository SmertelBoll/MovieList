// Alternative splits of a series (TMDB episode groups): TMDB often keeps a whole anime in one season. Only the display
// changes: episodes are saved, marked and counted under their real TMDB season and episode numbers.

// Saved choice of a series: '' = seasons, 'arcs' = story arcs. Older saves may hold 'tmdb' or an episode group id.
export const SPLIT_SEASONS = ''
export const SPLIT_ARCS = 'arcs'

const ARCS_TYPE = 5
const SEASONS_TYPE = 6
// Arcs covering less of the series than this aren't offered
const MIN_ARCS_COVERAGE = 0.8
const ANIMATION_GENRE = 16
const ANIME_LANGUAGES = new Set(['ja', 'zh', 'ko'])
const SEASONS_PER_REQUEST = 20
// More episodes than this in one of several seasons: TMDB merged them. Less is usually a season of two cours.
const MERGED_SEASON_EPISODES = 30
const NEW_SEASON_GAP_MS = 45 * 24 * 3600 * 1000

export const episodeKey = (season, episode) => `${season}-${episode}`

const regularSeasons = (data) => (data.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0)
const listGroups = (data) => data.episode_groups?.results || []

export const isArcsChoice = (data, choice) => choice === SPLIT_ARCS
    || listGroups(data).some((g) => g.id === choice && g.type === ARCS_TYPE)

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
    if (!parts.length) return { sections: [], isClean: false, coverage: 0 }
    const coverage = used.size / episodes.length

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
        coverage,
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
    const splits = groups.map((group) => buildSections(group, episodes)).filter((s) => s.isClean)
    if (count > 1 && splits.some((s) => s.sections.length <= count)) return null
    return splits.find((s) => s.sections.length >= count * 1.5) || null
}

// episode_count of a group includes specials, so it can only overstate the coverage
const getArcCandidates = (data) => {
    const total = regularSeasons(data).reduce((sum, s) => sum + s.episode_count, 0)
    return listGroups(data).filter((g) => g.type === ARCS_TYPE && g.group_count > 1 && g.episode_count >= total * MIN_ARCS_COVERAGE)
}

// The fullest group; of equal ones, one called "arc" (this type also holds sagas and watch orders), then the most detailed.
const pickArcs = async (get, candidates, episodes) => {
    const splits = await Promise.all(candidates.map(async ({ id, name }) => {
        const group = await loadGroup(get, id)
        const split = group ? buildSections(group, episodes) : { sections: [], coverage: 0 }
        return { ...split, isNamedArc: /\barcs?\b/i.test(name) }
    }))
    return splits
        .filter((s) => s.sections.length > 1 && s.coverage >= MIN_ARCS_COVERAGE)
        .sort((a, b) => b.isClean - a.isClean || Math.round((b.coverage - a.coverage) * 20)
            || b.isNamedArc - a.isNamedArc || b.sections.length - a.sections.length)[0] || null
}

// Whether two splits divide the episodes in the same way; names don't matter
const partition = (lists) => lists
    .map((list) => list.map((e) => episodeKey(e.season_number, e.episode_number)).sort().join())
    .sort().join('|')
const isSameSplit = (sections, seasons, episodes) => {
    const seasonLists = seasons
        ? seasons.map((s) => s.episodes)
        : [...new Set(episodes.map((e) => e.season_number))].map((n) => episodes.filter((e) => e.season_number === n))
    return partition(sections.map((s) => s.episodes)) === partition(seasonLists)
}

// "S1", "Season 2": says nothing the season's own label doesn't
const isPlainNumber = (name) => /^(s|season)?\s*\d+$/i.test(name)
const nameByEpisode = (sections) => Object.fromEntries(sections
    .filter((s) => !isPlainNumber(s.name))
    .flatMap((s) => s.episodes.map((e) => [episodeKey(e.season_number, e.episode_number), s.name])))

// data: /tv/:id with episode_groups appended. sections = null: TMDB's own seasons. key identifies the split in saved
// season ratings; it doesn't name the group, so ratings survive a switch to an equivalent one.
// needCounts: also find how many seasons and arcs there are (arcCount 0 = no arcs to offer, or they are the same as the seasons).
// arcNames: "season-episode" -> arc, only when arcs and seasons are the same, to name the seasons.
export async function resolveSplit({ get, data, choice, language, episodes = null, needCounts = false }) {
    const wantsArcs = isArcsChoice(data, choice)
    const arcCandidates = wantsArcs || needCounts ? getArcCandidates(data) : []
    const seasonCandidates = getAutoCandidates(data)
    const all = episodes || (arcCandidates.length || seasonCandidates.length ? await loadEpisodes(get, data, language) : [])

    const seasons = seasonCandidates.length ? await pickAuto(get, data, seasonCandidates, all) : null
    const foundArcs = arcCandidates.length ? await pickArcs(get, arcCandidates, all) : null
    const isSame = Boolean(foundArcs) && isSameSplit(foundArcs.sections, seasons?.sections, all)
    const arcs = isSame ? null : foundArcs

    const counts = {
        seasonCount: seasons ? seasons.sections.length : regularSeasons(data).length,
        arcCount: arcs ? arcs.sections.length : 0,
        arcNames: isSame ? nameByEpisode(foundArcs.sections) : {},
    }
    if (wantsArcs && arcs) return { ...counts, key: SPLIT_ARCS, isArcs: true, sections: arcs.sections }
    return { ...counts, key: seasons ? 'auto' : null, isArcs: false, sections: seasons ? seasons.sections : null }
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
