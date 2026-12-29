import { useEffect, useRef } from 'react'

// How far below the screen the next step starts loading, so it is usually ready before the user gets there
const PRELOAD_MARGIN = '2000px'

// Returns a ref for an element at the end of a list; onLoadMore runs when it comes close to the screen. step must change
// after every load: the observer reports only crossings, so it is started again to notice that the end is still near.
function useInfiniteScroll({ enabled, step, onLoadMore }) {
    const ref = useRef(null)
    const callback = useRef(onLoadMore)
    callback.current = onLoadMore

    useEffect(() => {
        if (!enabled || !ref.current) return
        const observer = new IntersectionObserver((entries) => {
            // Several changes can come at once when the browser is busy; the last one is the current state
            if (!entries[entries.length - 1].isIntersecting) return
            observer.disconnect()
            callback.current()
        }, { rootMargin: `0px 0px ${PRELOAD_MARGIN} 0px` })
        observer.observe(ref.current)
        return () => observer.disconnect()
    }, [enabled, step])

    return ref
}

export default useInfiniteScroll
