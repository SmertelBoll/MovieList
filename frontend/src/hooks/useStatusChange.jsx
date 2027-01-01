import { useCallback } from 'react'
import { useDispatch, useStore } from 'react-redux'
import instance from '../axios'
import { alertError, alertInfo } from '../alerts'
import { selectSavedCopies, setSavedStatus } from '../redux/slices/SavedSlice'
import { STATUSES, getStatusLabel, getStatusMismatchText } from '../utils/status'
import { toDateOnlyISO } from '../utils/dates'
import useCopyPicker from './useCopyPicker'
import useWatchedPrompt from './useWatchedPrompt'

// Changes the status of a saved entry. Returns [change, dialog]; change resolves to the final status, or null when
// nothing changed. Without mongoId a title with several entries asks which one.
function useStatusChange() {
    const dispatch = useDispatch()
    const store = useStore()
    const [askWatched, watchedDialog] = useWatchedPrompt()
    const [pickCopy, pickerDialog] = useCopyPicker()

    const change = useCallback(async ({ mediaType, tmdbId, mongoId, title, status }) => {
        const copies = selectSavedCopies(mediaType, tmdbId)(store.getState())
        const copy = copies.find((c) => c.mongoId === mongoId)
            || await pickCopy({ copies, title: `${getStatusLabel(status)}: which entry?`, subtitle: title })
        const current = copy?.status
        if (!copy || current === status) return null

        try {
            let res
            if (mediaType === 'tv' && status === STATUSES.WATCHED) {
                const plan = await askWatched({ tmdbId, title, mongoId: copy.mongoId, mongoIds: copies.map((c) => c.mongoId) })
                if (!plan) return null
                res = await instance.patch(`/tv/${copy.mongoId}/watched`, plan)
            } else {
                // The date of a planned movie is the day it was planned, not watched
                const isJustWatched = mediaType === 'movie' && current === STATUSES.PLANNED && status === STATUSES.WATCHED
                res = await instance.patch(`/items/${mediaType}/${tmdbId}/status`, {
                    status,
                    mongoId: copy.mongoId,
                    ...(isJustWatched && { dateAdded: toDateOnlyISO(new Date()) }),
                })
            }
            const result = res.data.results.status
            dispatch(setSavedStatus({ mediaType, tmdbId, mongoId: copy.mongoId, status: result }))
            if (result !== status) alertInfo(...getStatusMismatchText(result))
            return result
        } catch (err) {
            console.warn(err)
            alertError(err)
            return null
        }
    }, [askWatched, pickCopy, dispatch, store])

    return [change, <>{pickerDialog}{watchedDialog}</>]
}

export default useStatusChange
