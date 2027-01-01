import { useEffect } from 'react'

const SITE = 'MovieList'

// Browser tab and history title
function usePageTitle(title) {
    useEffect(() => {
        document.title = title ? `${title} · ${SITE}` : SITE
        return () => { document.title = SITE }
    }, [title])
}

export default usePageTitle
