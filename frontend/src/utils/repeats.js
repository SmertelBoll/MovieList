import { parseDateOnly } from './dates'

// A Mongo id starts with its creation time in seconds: the day the entry was added to the database
const getCreatedAt = (mongoId) => parseInt(String(mongoId).slice(0, 8), 16) * 1000

const getTime = (copy) => parseDateOnly(copy.dateAdded)?.getTime() ?? getCreatedAt(copy.mongoId)

// Oldest first: by watch date, without one by the day the entry was added
export const sortCopies = (copies) =>
    [...copies].sort((a, b) => getTime(a) - getTime(b) || getCreatedAt(a.mongoId) - getCreatedAt(b.mongoId))

// Which time in a row this entry has its status: 1 = the first one, 2 = watched (dropped, planned...) again
export const getRepeatNumber = (copies, mongoId) => {
    const status = copies.find((copy) => copy.mongoId === mongoId)?.status
    return sortCopies(copies.filter((copy) => copy.status === status)).findIndex((copy) => copy.mongoId === mongoId) + 1
}
