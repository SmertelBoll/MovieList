import { useCallback, useRef, useState } from 'react'
import MarkWatchedDialog from '../components/MarkWatchedDialog/MarkWatchedDialog'
import { alertError } from '../alerts'
import { loadAiredEpisodes } from '../utils/airedEpisodes'
import { fetchSavedDoc } from '../utils/savedItems'

const getHandled = (docs) => new Set(docs.flatMap((doc) => (doc.seasons || []).flatMap((s) => (s.episodes || [])
    .filter((e) => e.watchedCount > 0 || e.skipped)
    .map((e) => `${s.season}-${e.episode}`))))

// "Watched" chosen for a series: asks whether to mark the unwatched released episodes. Returns [ask, dialog];
// ask({ tmdbId, title, mongoId, mongoIds, defaultDate }) -> { seasons, dateAdded } for PATCH /tv/:id/watched, or null if declined.
// mongoId: the entry being changed, null for a new one; mongoIds: all entries of the series.
function useWatchedPrompt() {
    const [prompt, setPrompt] = useState(null)
    // Every card of a list has this dialog: it isn't built until first needed
    const isUsed = useRef(false)
    if (prompt) isUsed.current = true

    const ask = useCallback(async ({ tmdbId, title, mongoId = null, mongoIds = [], defaultDate }) => {
        try {
            const [seasons, docs] = await Promise.all([
                loadAiredEpisodes(tmdbId),
                Promise.all(mongoIds.map((id) => fetchSavedDoc('tv', id))),
            ])
            // An entry without episodes of its own is a separate viewing (same rule in markTvWatched on the server)
            const own = getHandled(docs.filter((doc) => doc._id === mongoId))
            const handled = own.size ? getHandled(docs) : own
            const total = seasons.reduce((sum, s) => sum + s.episodes.length, 0)
            const remaining = seasons.reduce((sum, s) => sum + s.episodes.filter((n) => !handled.has(`${s.season}-${n}`)).length, 0)

            if (!total) {
                alertError(null, 'Not released yet', 'This series has no released episodes to mark as watched')
                return null
            }
            if (!remaining) return { seasons, dateAdded: null }
            return await new Promise((resolve) => setPrompt({ title, remaining, seasons, defaultDate, resolve }))
        } catch (err) {
            console.warn(err)
            alertError(err, 'Failed to load episodes', 'Try again in a moment')
            return null
        }
    }, [])

    const settle = (result) => {
        prompt?.resolve(result)
        setPrompt(null)
    }

    const dialog = isUsed.current && (
        <MarkWatchedDialog
            open={Boolean(prompt)}
            title={prompt?.title || ''}
            description={prompt
                ? `${prompt.remaining} released ${prompt.remaining === 1 ? 'episode is' : 'episodes are'} not watched yet. Mark ${prompt.remaining === 1 ? 'it' : 'them'} as watched? Choose the date.`
                : ''}
            defaultDate={prompt?.defaultDate}
            onClose={() => settle(null)}
            onConfirm={(dateAdded) => settle({ seasons: prompt.seasons, dateAdded })}
        />
    )

    return [ask, dialog]
}

export default useWatchedPrompt
