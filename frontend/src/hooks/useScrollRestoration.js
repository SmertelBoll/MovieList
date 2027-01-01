import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

const STORAGE_KEY = 'MovieList-scroll'
const MAX_POSITIONS = 50
// How long a restored position is kept while the page is still loading its content
const HOLD_MS = 10000
const USER_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown']

const readPositions = () => {
    try {
        return JSON.parse(window.sessionStorage.getItem(STORAGE_KEY)) || {}
    } catch {
        return {}
    }
}

// New pages open at the top, "Back" and reload return to where the user was. The browser can't do it itself: it restores
// the position before the content is loaded.
function useScrollRestoration() {
    const { key, pathname } = useLocation()
    const navigationType = useNavigationType()
    const entry = `${key}:${pathname}`
    const positions = useRef(null)
    if (!positions.current) positions.current = readPositions()
    const current = useRef(null)
    const isHolding = useRef(false)

    useEffect(() => {
        window.history.scrollRestoration = 'manual'
        const onScroll = () => {
            if (!isHolding.current && current.current) positions.current[current.current.entry] = window.scrollY
        }
        const persist = () => {
            try {
                const last = Object.fromEntries(Object.entries(positions.current).slice(-MAX_POSITIONS))
                window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(last))
            } catch {
            }
        }
        window.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('pagehide', persist)
        return () => {
            window.removeEventListener('scroll', onScroll)
            window.removeEventListener('pagehide', persist)
        }
    }, [])

    useLayoutEffect(() => {
        const previous = current.current
        current.current = { entry, pathname }
        // Only the query changed (list filters): stay in place
        if (navigationType === 'REPLACE' && previous?.pathname === pathname) {
            positions.current[entry] = window.scrollY
            return
        }

        const target = navigationType === 'POP' ? positions.current[entry] || 0 : 0
        window.scrollTo(0, target)
        if (!target) return

        // The page may still be loading, or shrink to a spinner first: repeat on every size change until the user acts
        isHolding.current = true
        const observer = new ResizeObserver(() => {
            if (Math.abs(window.scrollY - target) > 1) window.scrollTo(0, target)
        })
        observer.observe(document.body)
        const release = () => {
            isHolding.current = false
            observer.disconnect()
            clearTimeout(timer)
            USER_EVENTS.forEach((name) => window.removeEventListener(name, release))
        }
        const timer = setTimeout(release, HOLD_MS)
        USER_EVENTS.forEach((name) => window.addEventListener(name, release, { passive: true }))
        return release
    }, [entry, pathname, navigationType])
}

export default useScrollRestoration
