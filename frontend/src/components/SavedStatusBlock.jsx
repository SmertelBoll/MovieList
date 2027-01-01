import { Box, Chip, Typography } from '@mui/material'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import useStatusChange from '../hooks/useStatusChange'
import { selectSavedCopies } from '../redux/slices/SavedSlice'
import { formatDateOnly } from '../utils/dates'
import { getMainStatus, getStatusLabel } from '../utils/status'
import StatusChip from './StatusChip'
import RepeatMark from './RepeatMark'

// Movie/tv page header: the status (click to change) and, on an entry page, links to the other entries (repeat
// viewings). SavedPageLink leads to the entry from the TMDB page.
function SavedStatusBlock({ mediaType, tmdbId, title, currentId = null, onChanged }) {
    const copies = useSelector(selectSavedCopies(mediaType, tmdbId))
    const [changeStatus, dialog] = useStatusChange()
    if (!copies.length) return null

    // On an entry page the status of that entry, otherwise of the title
    const current = copies.find((copy) => copy.mongoId === currentId)
    const isMixed = copies.some((copy) => copy.status !== copies[0].status)

    const handleChange = async (status) => {
        const result = await changeStatus({ mediaType, tmdbId, mongoId: current?.mongoId, title, status })
        if (result) onChanged?.(result)
    }

    const others = currentId ? copies.filter((copy) => copy.mongoId !== currentId) : []

    return (
        <Box sx={{ display: 'flex', gap: { xs: 1, sm: 2 }, flexWrap: 'wrap', alignItems: 'center', width: '100%', justifyContent: { xs: 'center', sm: 'flex-start' } }}>
            <Typography variant="body1">Status:</Typography>
            <StatusChip status={current?.status ?? getMainStatus(copies)} onChange={handleChange} size="medium" />
            {current && <RepeatMark mediaType={mediaType} tmdbId={tmdbId} mongoId={current.mongoId} sx={{ color: 'overlay.onImage' }} />}
            {others.map((copy) => (
                <Chip
                    key={copy.mongoId}
                    label={`Other entry · ${formatDateOnly(copy.dateAdded) || 'no date'}${isMixed ? ` · ${getStatusLabel(copy.status)}` : ''}`}
                    variant="outlined"
                    component={Link}
                    to={`/user/${mediaType}/${copy.mongoId}`}
                    sx={{
                        cursor: 'pointer',
                        backgroundColor: 'overlay.chipSubtle',
                        color: 'overlay.onImage',
                        borderColor: 'overlay.chip',
                        '@media (hover: hover) and (pointer: fine)': {
                            '&.MuiChip-root:hover': { backgroundColor: 'yellow.main', color: 'text.dark', borderColor: 'text.dark' },
                        },
                    }}
                />
            ))}
            {dialog}
        </Box>
    )
}

export default SavedStatusBlock
