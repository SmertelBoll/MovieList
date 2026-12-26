import { Chip } from '@mui/material'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import useStatusOrder from '../hooks/useStatusOrder'
import { getStatusChipSx, getStatusLabel } from '../utils/status'
import DropdownMenu from './_customMUI/DropdownMenu'
import { buildStatusMenuItems } from './StatusMenu'

// Status label; with onChange it opens the status menu.
function StatusChip({ status, onChange, size = 'small', sx }) {
    const order = useStatusOrder()
    const chipSx = getStatusChipSx(status)
    if (!status) return null
    if (!onChange) return <Chip size={size} label={getStatusLabel(status)} sx={{ ...chipSx, ...sx }} />

    return (
        <DropdownMenu
            width={180}
            stopPropagation
            items={buildStatusMenuItems({ order, status, onChange })}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            transformOrigin={{ vertical: 'top', horizontal: 'left' }}
            renderTrigger={({ onClick }) => (
                <Chip
                    size={size}
                    label={getStatusLabel(status)}
                    onClick={onClick}
                    onDelete={onClick}
                    deleteIcon={<ArrowDropDownIcon />}
                    aria-label={`Status: ${getStatusLabel(status)}. Change`}
                    sx={{
                        ...chipSx,
                        cursor: 'pointer',
                        // Keep the chip's own color under hover/focus (MUI substitutes action.hover).
                        '&.MuiChip-clickable:hover, &.MuiChip-clickable.Mui-focusVisible': { bgcolor: chipSx.bgcolor },
                        '& .MuiChip-deleteIcon, & .MuiChip-deleteIcon:hover': { color: 'text.dark' },
                        ...sx,
                    }}
                />
            )}
        />
    )
}

export default StatusChip
