import { Box, Chip, Typography } from '@mui/material'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import useStatusChange from '../hooks/useStatusChange'
import { selectSavedCopies } from '../redux/slices/SavedSlice'
import { formatDateOnly } from '../utils/dates'
import StatusChip from './StatusChip'

// Movie/tv page header: the status (click to change) and links to the saved entries.
function SavedStatusBlock({ mediaType, tmdbId, title, currentId = null, onChanged }) {
    const copies = useSelector(selectSavedCopies(mediaType, tmdbId))
    const [changeStatus, dialog] = useStatusChange()
    if (!copies.length) return null

    const handleChange = async (status) => {
        const result = await changeStatus({ mediaType, tmdbId, title, status })
        if (result) onChanged?.(result)
    }

    const others = copies.filter((copy) => copy.mongoId !== currentId)

    return (
        <Box sx={{ display: 'flex', gap: { xs: 1, sm: 2 }, flexWrap: 'wrap', alignItems: 'center', width: '100%', justifyContent: { xs: 'center', sm: 'flex-start' } }}>
            <Typography variant="body1">Status:</Typography>
            <StatusChip status={copies[0].status} onChange={handleChange} size="medium" />
            {others.map((copy) => (
                <Chip
                    key={copy.mongoId}
                    label={copies.length === 1 ? 'My entry' : `My entry · ${formatDateOnly(copy.dateAdded) || 'no date'}`}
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
