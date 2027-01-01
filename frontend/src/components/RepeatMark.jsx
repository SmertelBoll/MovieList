import { Typography } from '@mui/material'
import { useSelector } from 'react-redux'
import { selectSavedCopies } from '../redux/slices/SavedSlice'
import { getRepeatNumber } from '../utils/repeats'

// "x2" next to the status of an entry: the second time the title is in this status. Nothing for the first one.
function RepeatMark({ mediaType, tmdbId, mongoId, sx }) {
    const copies = useSelector(selectSavedCopies(mediaType, tmdbId))
    const number = copies.length > 1 ? getRepeatNumber(copies, mongoId) : 1
    if (number < 2) return null
    return (
        <Typography variant="body2" component="span" sx={{ fontWeight: 600, color: 'text.main', ...sx }}>
            x{number}
        </Typography>
    )
}

export default RepeatMark
