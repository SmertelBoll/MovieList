import { useCallback } from 'react'
import { useDispatch, useStore } from 'react-redux'
import instance from '../axios'
import { alertError, alertInfo } from '../alerts'
import { selectSavedCopies, setSavedStatus } from '../redux/slices/SavedSlice'
import { STATUSES, getStatusMismatchText } from '../utils/status'
import { toDateOnlyISO } from '../utils/dates'
import useWatchedPrompt from './useWatchedPrompt'

// Changes the status of a saved title in one click. Returns [change, dialog]; change resolves to the final status, or
// null when nothing changed.
function useStatusChange() {
    const dispatch = useDispatch()
    const store = useStore()
    const [askWatched, dialog] = useWatchedPrompt()

    const change = useCallback(async ({ mediaType, tmdbId, title, status }) => {
        const copies = selectSavedCopies(mediaType, tmdbId)(store.getState())
        const current = copies[0]?.status
        if (!copies.length || current === status) return null

        try {
            let res
            if (mediaType === 'tv' && status === STATUSES.WATCHED) {
                const plan = await askWatched({ tmdbId, title, mongoIds: copies.map((c) => c.mongoId) })
                if (!plan) return null
                res = await instance.patch(`/tv/${copies[0].mongoId}/watched`, plan)
            } else {
                // The date of a planned movie is the day it was planned, not watched
                const isJustWatched = mediaType === 'movie' && current === STATUSES.PLANNED && status === STATUSES.WATCHED
                res = await instance.patch(`/items/${mediaType}/${tmdbId}/status`, {
                    status,
                    ...(isJustWatched && { dateAdded: toDateOnlyISO(new Date()) }),
                })
            }
            const result = res.data.results.status
            dispatch(setSavedStatus({ mediaType, tmdbId, status: result }))
            if (result !== status) alertInfo(...getStatusMismatchText(result))
            return result
        } catch (err) {
            console.warn(err)
            alertError(err)
            return null
        }
    }, [askWatched, dispatch, store])

    return [change, dialog]
}

export default useStatusChange
