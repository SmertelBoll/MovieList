import { IconButton, Tooltip } from '@mui/material'
import { useSelector } from 'react-redux'
import AddIcon from '@mui/icons-material/Add'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import BookmarkIcon from '@mui/icons-material/Bookmark'
import { selectSavedCopies } from '../redux/slices/SavedSlice'
import { STATUS_CORNER_ICON, getMainStatus, getStatusLabel } from '../utils/status'
import useCopyPicker from '../hooks/useCopyPicker'
import useStatusChange from '../hooks/useStatusChange'
import useStatusOrder from '../hooks/useStatusOrder'
import DropdownMenu from './_customMUI/DropdownMenu'
import { buildStatusMenuItems } from './StatusMenu'

// Button look: corner = on a card poster, hero = on the movie/tv page header. Buttons on posters are always
// top right.
const hoverSx = {
    '@media (hover: hover) and (pointer: fine)': { '&:hover': {
        opacity: 1,
        backgroundColor: 'yellow.main',
        '& svg': { color: 'text.dark' },
    } },
}
// On touch MUI sets a transparent IconButton background (specificity 0,2,0) under sticky :hover,
// so the own background is repeated under &.MuiIconButton-root.
const TONES = {
    corner: {
        plate: { position: 'absolute', right: 5, top: 5, backgroundColor: 'text.main', '&.MuiIconButton-root': { backgroundColor: 'text.main' }, opacity: 0.8, zIndex: 1, borderRadius: 2, ...hoverSx },
        icon: 'bg.second',
    },
    hero: {
        plate: { position: 'absolute', right: { xs: 12, sm: 20 }, top: { xs: 12, sm: 20 }, backgroundColor: 'overlay.onImage', '&.MuiIconButton-root': { backgroundColor: 'overlay.onImage' }, opacity: 0.9, zIndex: 2, borderRadius: 2, ...hoverSx },
        icon: 'text.dark',
    },
}

// Add / change status / edit button for a movie or tv. Not saved: plus -> onAdd(). Saved: variant "menu" = statuses and
// Edit/Add again/Delete, "direct" = edit right away. Several copies: an entry picker comes before the action.
function ItemStatusButton({
    mediaType,
    tmdbId,
    itemTitle,
    isCopy = false,
    // With isCopy: which entry the button belongs to
    mongoId,
    variant = 'menu',
    tone = 'corner',
    stopPropagation = false,
    onAdd,
    onEdit,
    onDelete,
    onStatusChanged,
    sx,
}) {
    const copies = useSelector(selectSavedCopies(mediaType, tmdbId))
    const [pickCopy, pickerDialog] = useCopyPicker()
    const [changeStatus, statusDialog] = useStatusChange()
    const order = useStatusOrder()
    const { plate, icon: iconColor } = TONES[tone]

    const isSaved = isCopy || copies.length > 0

    const status = copies.find((copy) => copy.mongoId === mongoId)?.status ?? getMainStatus(copies)
    const tooltipTitle = isSaved ? getStatusLabel(status) : 'Add to my list'

    const stop = (e) => { if (stopPropagation) e.stopPropagation() }

    // The copy to act on: itself on a copy page (null), otherwise the one the user picked. undefined = picker
    // dismissed, action cancelled.
    const resolveCopy = async (action) => {
        if (isCopy) return null
        const copy = await pickCopy({ copies, title: `${action} which entry?`, subtitle: itemTitle })
        return copy || undefined
    }

    const handleEdit = async () => {
        const copy = await resolveCopy('Edit')
        if (copy !== undefined) onEdit?.(copy)
    }
    const handleDelete = async () => {
        const copy = await resolveCopy('Delete')
        if (copy !== undefined) onDelete?.(copy)
    }

    const handleStatus = async (next) => {
        const result = await changeStatus({ mediaType, tmdbId, mongoId, title: itemTitle, status: next })
        if (result) onStatusChanged?.(result)
    }

    const buttonSx = { ...plate, ...sx }
    const iconSx = { opacity: 1, color: iconColor }

    let content
    if (!isSaved) {
        content = (
            <Tooltip title={tooltipTitle} arrow placement="top">
                <IconButton
                    aria-label="add to my list"
                    onClick={(e) => { stop(e); onAdd?.() }}
                    sx={buttonSx}
                >
                    <AddIcon sx={iconSx} />
                </IconButton>
            </Tooltip>
        )
    } else if (variant === 'direct') {
        const Icon = STATUS_CORNER_ICON[status] || BookmarkIcon
        content = (
            <Tooltip title={tooltipTitle} arrow placement="top">
                <IconButton
                    aria-label="edit saved"
                    onClick={(e) => { stop(e); handleEdit() }}
                    sx={buttonSx}
                >
                    <Icon sx={iconSx} />
                </IconButton>
            </Tooltip>
        )
    } else {
        content = (
            <DropdownMenu
                width={180}
                stopPropagation={stopPropagation}
                items={[
                    ...buildStatusMenuItems({ order, status, onChange: handleStatus }),
                    { key: '__divider__', divider: true },
                    { key: 'Edit', label: 'Edit', onClick: handleEdit },
                    { key: 'Add', label: 'Add again', onClick: () => onAdd?.() },
                    { key: 'Delete', label: 'Delete', onClick: handleDelete },
                ]}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                renderTrigger={({ onClick }) => (
                    <Tooltip title={tooltipTitle} arrow placement="top">
                        <IconButton aria-label="edit saved" onClick={onClick} sx={buttonSx}>
                            <MoreVertIcon sx={iconSx} />
                        </IconButton>
                    </Tooltip>
                )}
            />
        )
    }

    return (
        <>
            {content}
            {pickerDialog}
            {statusDialog}
        </>
    )
}

export default ItemStatusButton
