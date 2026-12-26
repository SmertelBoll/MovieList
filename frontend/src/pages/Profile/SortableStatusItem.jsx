import { Box, Typography } from '@mui/material'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import { getStatusChipSx, getStatusLabel } from '../../utils/status'

function SortableStatusItem({ status }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: status })

    return (
        <Box
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition }}
            {...attributes}
            {...listeners}
            sx={{
                ...getStatusChipSx(status),
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                px: 1,
                py: 1,
                borderRadius: 2,
                cursor: isDragging ? 'grabbing' : 'grab',
                touchAction: 'none',
                boxShadow: isDragging ? 4 : 0,
                zIndex: isDragging ? 1 : 'auto',
            }}
        >
            <DragIndicatorIcon fontSize="small" sx={{ opacity: 0.6 }} />
            <Typography variant="body2" sx={{ color: 'inherit', fontWeight: 600 }}>{getStatusLabel(status)}</Typography>
        </Box>
    )
}

export default SortableStatusItem
