// What a page looked like, per browser history entry: "Back" reopens it the same, a link opens it clean. In memory only.
const MAX_ENTRIES = 30
const entries = new Map()

export const getHistoryValue = (key, name) => entries.get(key)?.[name]

export const setHistoryValue = (key, name, value) => {
    if (!entries.has(key)) {
        entries.set(key, {})
        if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value)
    }
    entries.get(key)[name] = value
}
