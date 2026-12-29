import { Box, Tooltip } from '@mui/material'
import { useRef } from 'react'

const HOLD_MS = 350

// Tooltip for a clickable element that also works on a phone: press and hold shows it, and letting go doesn't count as
// a click.
function HoldTooltip({ title, children }) {
    const touchedAt = useRef(0)

    const handleClick = (e) => {
        const isHold = touchedAt.current && Date.now() - touchedAt.current >= HOLD_MS
        touchedAt.current = 0
        if (!isHold) return
        e.preventDefault()
        e.stopPropagation()
    }

    return (
        <Tooltip title={title} arrow placement="top" enterTouchDelay={HOLD_MS} leaveTouchDelay={3000}>
            <Box
                component="span"
                onTouchStartCapture={() => { touchedAt.current = title ? Date.now() : 0 }}
                onClickCapture={handleClick}
                sx={{ display: 'inline-flex', userSelect: 'none', WebkitTouchCallout: 'none' }}
            >
                {children}
            </Box>
        </Tooltip>
    )
}

export default HoldTooltip
