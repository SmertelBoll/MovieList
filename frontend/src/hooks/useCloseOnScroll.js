import { useEffect, useRef } from 'react'

const MIN_DISTANCE = 4

// Closes a menu once the user scrolls the page. A page that changed its height (a filter in the menu shortened the list)
// also scrolls by itself: then the menu stays and onShift is called to move it after its button.
function useCloseOnScroll(open, onClose, onShift) {
    const callbacks = useRef({})
    callbacks.current = { onClose, onShift }

    useEffect(() => {
        if (!open) return
        const page = document.documentElement
        let top = window.scrollY
        let height = page.scrollHeight
        const onScroll = () => {
            if (page.scrollHeight !== height) {
                top = window.scrollY
                height = page.scrollHeight
                callbacks.current.onShift?.()
            } else if (Math.abs(window.scrollY - top) > MIN_DISTANCE) {
                callbacks.current.onClose()
            }
        }
        window.addEventListener('scroll', onScroll, { passive: true })
        return () => window.removeEventListener('scroll', onScroll)
    }, [open])
}

export default useCloseOnScroll
