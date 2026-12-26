import { Box } from '@mui/material'
import CheckIcon from '@mui/icons-material/Check'
import { getStatusColorToken, getStatusLabel } from '../utils/status'

// Colored status dot. The 24x24 wrapper matches MUI icon size so menu labels line up.
export function StatusDot({ status, size = 10 }) {
    return (
        <Box sx={{ width: 24, height: 24, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Box sx={{ width: size, height: size, borderRadius: '50%', bgcolor: getStatusColorToken(status) || 'transparent' }} />
        </Box>
    )
}

// Status items for DropdownMenu, in the user's order.
export function buildStatusMenuItems({ order, status, onChange }) {
    return order.map((value) => ({
        key: value,
        label: getStatusLabel(value),
        selected: status === value,
        icon: <StatusDot status={value} />,
        endAdornment: status === value ? <CheckIcon fontSize="small" /> : null,
        onClick: () => onChange(value),
    }))
}
