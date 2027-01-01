import { Tooltip } from '@mui/material'
import { useEffect, useRef, useState } from 'react'

// Tooltip that on a phone opens by a tap, so scrolling over the element doesn't show it. Another tap or a scroll closes
// it. A child with its own onClick keeps it and has no tooltip on touch. onTap(event) -> whether to show.
function TapTooltip({ children, onTap, ...props }) {
    const [open, setOpen] = useState(false)
    const [tapped, setTapped] = useState(null)
    const pointerType = useRef('mouse')

    const handleClick = (event) => {
        if (pointerType.current === 'mouse') return
        const isOpen = onTap ? onTap(event) : !open
        setTapped(isOpen ? event.currentTarget : null)
        setOpen(isOpen)
    }

    useEffect(() => {
        if (!tapped) return
        const close = () => {
            setTapped(null)
            setOpen(false)
        }
        const onPointerDown = (event) => { if (!tapped.contains(event.target)) close() }
        // capture: strips inside the page scroll too
        window.addEventListener('scroll', close, { capture: true, passive: true })
        document.addEventListener('pointerdown', onPointerDown)
        return () => {
            window.removeEventListener('scroll', close, { capture: true })
            document.removeEventListener('pointerdown', onPointerDown)
        }
    }, [tapped])

    return (
        <Tooltip
            {...props}
            open={open}
            onOpen={() => setOpen(true)}
            onClose={() => setOpen(false)}
            onPointerDown={(event) => { pointerType.current = event.pointerType }}
            onClick={handleClick}
        >
            {children}
        </Tooltip>
    )
}

export default TapTooltip
