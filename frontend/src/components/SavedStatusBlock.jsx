import { Box, Typography } from '@mui/material'
import { useSelector } from 'react-redux'
import useStatusChange from '../hooks/useStatusChange'
import { selectSavedCopies } from '../redux/slices/SavedSlice'
import { getMainStatus } from '../utils/status'
import StatusChip from './StatusChip'
import RepeatMark from './RepeatMark'

// Movie/tv page header: the status (click to change). Moving between the entries is up to SavedPageLink.
function SavedStatusBlock({ mediaType, tmdbId, title, currentId = null, onChanged }) {
    const copies = useSelector(selectSavedCopies(mediaType, tmdbId))
    const [changeStatus, dialog] = useStatusChange()
    if (!copies.length) return null

    // On an entry page the status of that entry, otherwise of the title
    const current = copies.find((copy) => copy.mongoId === currentId)

    const handleChange = async (status) => {
        const result = await changeStatus({ mediaType, tmdbId, mongoId: current?.mongoId, title, status })
        if (result) onChanged?.(result)
    }

    return (
        <Box sx={{ display: 'flex', gap: { xs: 1, sm: 2 }, flexWrap: 'wrap', alignItems: 'center', width: '100%', justifyContent: { xs: 'center', sm: 'flex-start' } }}>
            <Typography variant="body1">Status:</Typography>
            <StatusChip status={current?.status ?? getMainStatus(copies)} onChange={handleChange} size="medium" />
            {current && <RepeatMark mediaType={mediaType} tmdbId={tmdbId} mongoId={current.mongoId} sx={{ color: 'overlay.onImage' }} />}
            {dialog}
        </Box>
    )
}

export default SavedStatusBlock
