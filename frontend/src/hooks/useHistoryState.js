import { useEffect, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { getHistoryValue, setHistoryValue } from '../utils/historyStore'

// useState whose value comes back together with the page on "Back"
function useHistoryState(name, initial) {
    const { key } = useLocation()
    const navigationType = useNavigationType()
    const [value, setValue] = useState(() => {
        const saved = navigationType === 'POP' ? getHistoryValue(key, name) : undefined
        if (saved !== undefined) return saved
        return typeof initial === 'function' ? initial() : initial
    })

    useEffect(() => { setHistoryValue(key, name, value) }, [key, name, value])

    return [value, setValue]
}

export default useHistoryState
