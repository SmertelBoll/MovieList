import { useEffect, useRef } from 'react'

const MIN_DISTANCE = 60
const MAX_DURATION = 600

// Places with their own horizontal gesture, and open dialogs
const IGNORED = 'input, textarea, .MuiSlider-root, .MuiModal-root, .swal2-container, [aria-roledescription="sortable"]'

const isInsideHorizontalScroll = (target) => {
    for (let el = target; el && el !== document.body; el = el.parentElement) {
        if (el.scrollWidth > el.clientWidth && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
    }
    return false
}

// Works from any point of the screen: Android reserves the very edge for its Back gesture
function useSwipeLeft(onSwipe, enabled = true) {
    const callback = useRef(onSwipe)
    callback.current = onSwipe

    useEffect(() => {
        if (!enabled) return
        let start = null

        const onStart = (e) => {
            start = null
            // A zoomed page is panned with the same gesture
            if (e.touches.length !== 1 || window.visualViewport?.scale > 1.01) return
            if (e.target.closest(IGNORED) || isInsideHorizontalScroll(e.target)) return
            start = { x: e.touches[0].clientX, y: e.touches[0].clientY, time: Date.now() }
        }
        const onEnd = (e) => {
            if (!start) return
            const left = start.x - e.changedTouches[0].clientX
            const vertical = Math.abs(e.changedTouches[0].clientY - start.y)
            const isSwipe = left >= MIN_DISTANCE && left > vertical * 2 && Date.now() - start.time <= MAX_DURATION
            start = null
            if (isSwipe) callback.current()
        }
        const onCancel = () => { start = null }

        document.addEventListener('touchstart', onStart, { passive: true })
        document.addEventListener('touchend', onEnd, { passive: true })
        document.addEventListener('touchcancel', onCancel, { passive: true })
        return () => {
            document.removeEventListener('touchstart', onStart)
            document.removeEventListener('touchend', onEnd)
            document.removeEventListener('touchcancel', onCancel)
        }
    }, [enabled])
}

export default useSwipeLeft
