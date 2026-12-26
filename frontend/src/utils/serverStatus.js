// Tells whether a backend request is stuck on a server that hasn't answered yet (Render's free tier sleeps after
// 15 idle minutes). Fed by the axios interceptors, so it covers every page.

// Below Render's 15 minutes: after a recent answer a long request is just slow, not a cold start.
const AWAKE_MS = 10 * 60 * 1000
// Longer than the 8 s pause between retries, so the indicator doesn't blink between them.
const FAILED_GRACE_MS = 10 * 1000

let inFlight = 0
let lastAnswer = 0
let failedRecently = false
let failedTimer = null
let isWaiting = false
const listeners = new Set()

function update() {
    const next = (inFlight > 0 || failedRecently) && Date.now() - lastAnswer > AWAKE_MS
    if (next === isWaiting) return
    isWaiting = next
    listeners.forEach((listener) => listener())
}

function setFailed(value) {
    clearTimeout(failedTimer)
    failedRecently = value
    if (value) {
        failedTimer = setTimeout(() => {
            failedRecently = false
            update()
        }, FAILED_GRACE_MS)
    }
}

export const subscribeServer = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
}
export const isServerWaiting = () => isWaiting

export function requestStarted() {
    inFlight += 1
    update()
}

// status: HTTP status, or null when there was no answer at all
export function requestEnded(status, isCanceled = false) {
    inFlight = Math.max(0, inFlight - 1)
    if (status && status < 500) {
        lastAnswer = Date.now()
        setFailed(false)
    } else if (!isCanceled && (!status || [502, 503, 504].includes(status))) {
        lastAnswer = 0
        setFailed(true)
    }
    update()
}
