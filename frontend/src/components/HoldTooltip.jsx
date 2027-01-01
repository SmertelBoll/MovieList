import { Box, Tooltip } from '@mui/material'
import { useRef, useState } from 'react'

const HOLD_MS = 350
const MOVE_TOLERANCE = 10

// Tooltip for a clickable element that also works on a phone: press and hold shows it, and letting go doesn't count as
// a click. A finger that moves is scrolling, not holding.
function HoldTooltip({ title, children, ...props }) {
    const [open, setOpen] = useState(false)
    const touchedAt = useRef(0)
    const start = useRef(null)
    const isMoved = useRef(false)

    const handleTouchStart = (e) => {
        touchedAt.current = title ? Date.now() : 0
        start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
        isMoved.current = false
    }
    const cancel = () => {
        isMoved.current = true
        setOpen(false)
    }
    const handleTouchMove = (e) => {
        if (isMoved.current || !start.current) return
        const { clientX, clientY } = e.touches[0]
        if (Math.hypot(clientX - start.current.x, clientY - start.current.y) > MOVE_TOLERANCE) cancel()
    }

    const handleClick = (e) => {
        const isHold = touchedAt.current && Date.now() - touchedAt.current >= HOLD_MS
        touchedAt.current = 0
        if (!isHold) return
        e.preventDefault()
        e.stopPropagation()
    }

    return (
        <Tooltip
            arrow
            placement="top"
            {...props}
            title={title}
            open={open}
            onOpen={() => { if (!isMoved.current) setOpen(true) }}
            onClose={() => setOpen(false)}
            disableTouchListener={false}
            enterTouchDelay={HOLD_MS}
            leaveTouchDelay={3000}
        >
            <Box
                component="span"
                onTouchStartCapture={handleTouchStart}
                onTouchMoveCapture={handleTouchMove}
                onTouchCancelCapture={cancel}
                onClickCapture={handleClick}
                sx={{ display: 'inline-flex', userSelect: 'none', WebkitTouchCallout: 'none' }}
            >
                {children}
            </Box>
        </Tooltip>
    )
}

export default HoldTooltip
