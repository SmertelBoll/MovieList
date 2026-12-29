import { ButtonBase, Typography } from '@mui/material'
import { useSelector } from 'react-redux'
import { Link, useNavigate } from 'react-router-dom'
import BookmarkIcon from '@mui/icons-material/Bookmark'
import MovieIcon from '@mui/icons-material/Movie'
import TvIcon from '@mui/icons-material/Tv'
import useCopyPicker from '../hooks/useCopyPicker'
import { selectSavedCopies } from '../redux/slices/SavedSlice'

// Header button next to ItemStatusButton (tone "hero"): from the TMDB page to the saved entry and back.
function SavedPageLink({ mediaType, tmdbId, title, isSaved }) {
    const navigate = useNavigate()
    const copies = useSelector(selectSavedCopies(mediaType, tmdbId))
    const [pickCopy, pickerDialog] = useCopyPicker()
    if (!isSaved && !copies.length) return null

    const needsPick = !isSaved && copies.length > 1
    const handlePick = async () => {
        const copy = await pickCopy({ copies, title: 'Open which entry?', subtitle: title })
        if (copy) navigate(`/user/${mediaType}/${copy.mongoId}`)
    }
    const target = needsPick
        ? { onClick: handlePick }
        : { component: Link, to: isSaved ? `/${mediaType}/${tmdbId}` : `/user/${mediaType}/${copies[0].mongoId}` }

    const PageIcon = mediaType === 'tv' ? TvIcon : MovieIcon
    const Icon = isSaved ? PageIcon : BookmarkIcon
    const pageLabel = mediaType === 'tv' ? 'TV page' : 'Movie page'

    return (
        <>
            <ButtonBase
                {...target}
                disableRipple
                sx={{
                    // ItemStatusButton is 40px wide, plus an 8px gap
                    position: 'absolute', top: { xs: 12, sm: 20 }, right: { xs: 60, sm: 68 }, zIndex: 2,
                    display: 'inline-flex', gap: 1, height: 40, px: 1.5, borderRadius: 2,
                    bgcolor: 'overlay.onImage', color: 'text.dark', opacity: 0.9,
                    transition: 'background-color 0.15s, opacity 0.15s',
                    '@media (hover: hover) and (pointer: fine)': { '&:hover': { bgcolor: 'yellow.main', opacity: 1 } },
                }}
            >
                <Icon fontSize="small" />
                <Typography variant="body2" component="span" noWrap sx={{ color: 'inherit', fontWeight: 600 }}>
                    {isSaved ? pageLabel : 'My entry'}
                </Typography>
            </ButtonBase>
            {pickerDialog}
        </>
    )
}

export default SavedPageLink
