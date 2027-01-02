import {
    Box, FormControlLabel, Checkbox, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import instance from '../../axios'
import { alertError } from '../../alerts'
import CenteredState from '../../components/CenteredState'
import LoginRequired from '../../components/LoginRequired'
import SegmentedSwitch from '../../components/SegmentedSwitch'
import SecondaryButton from '../../components/Buttons/SecondaryButton'
import DropdownMenu from '../../components/_customMUI/DropdownMenu'
import useHistoryState from '../../hooks/useHistoryState'
import usePageTitle from '../../hooks/usePageTitle'
import { selectIsAuth } from '../../redux/slices/AuthSlice'
import { parseDateOnly } from '../../utils/dates'
import { getRatingLevels } from '../../utils/ratingSystem'
import { readThrough } from '../../utils/sync'
import ActivityCalendar from './ActivityCalendar'
import BarChart from './BarChart'
import {
    applyRuntimes, buildEvents, buildForecast, compareYears, emptyGroup, filterData, findBulkDays, findMissing,
    groupEvents, sumEvents,
} from './buildStats'
import { loadRuntimes } from './loadRuntimes'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const pad = (value) => String(value).padStart(2, '0')
const dateToDay = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const toDay = (value) => {
    const date = parseDateOnly(value)
    return date ? dateToDay(date) : null
}

const formatNumber = (value) => Math.round(value).toLocaleString('en-US')
// Tenths matter only for a few hours
const formatHours = (minutes) => {
    const hours = minutes / 60
    return hours > 0 && hours < 10 ? String(Math.round(hours * 10) / 10) : formatNumber(hours)
}
const count = (value, one, many) => `${formatNumber(value)} ${value === 1 ? one : many}`

const Card = ({ children, sx }) => (
    <Box bgcolor="bg.second" sx={{ borderRadius: 2, p: { xs: 2, sm: 3 }, minWidth: 0, color: 'text.main', ...sx }}>{children}</Box>
)

const Tile = ({ label, value, note }) => (
    <Card sx={{ p: 2 }}>
        <Typography variant="body2" sx={{ color: 'text.second' }}>{label}</Typography>
        <Typography variant="heroTitle" component="div">{value}</Typography>
        {note && <Typography variant="body2" sx={{ color: 'text.second' }}>{note}</Typography>}
    </Card>
)

const Legend = ({ items }) => (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
        {items.map(({ label, color }) => (
            <Box key={label} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: color }} />
                <Typography variant="body2" sx={{ color: 'text.second' }}>{label}</Typography>
            </Box>
        ))}
    </Box>
)

// label | value | note rows of the comparison and the forecast
const Rows = ({ rows }) => (
    <Box sx={{ mt: 1.5, display: 'grid', gridTemplateColumns: 'auto auto 1fr', columnGap: 2, rowGap: 1, alignItems: 'baseline' }}>
        {rows.map(({ label, value, note }) => (
            <Box key={label} sx={{ display: 'contents' }}>
                <Typography variant="body2" sx={{ color: 'text.second' }}>{label}</Typography>
                <Typography variant="cardTitle" sx={{ textAlign: 'right' }}>{value}</Typography>
                <Typography variant="body2" sx={{ color: 'text.second' }}>{note}</Typography>
            </Box>
        ))}
    </Box>
)

function StatsPage() {
    usePageTitle('Statistics')
    const isAuth = useSelector(selectIsAuth)
    const userId = useSelector((state) => state.auth.data?._id)
    const ratingSystem = useSelector((state) => state.auth.data?.ratingSystem)
    const { typeTMDB, customTypes } = useSelector((state) => state.config)

    const today = dateToDay(new Date())
    const [data, setData] = useState(null)
    const [hasFailed, setHasFailed] = useState(false)
    const [progress, setProgress] = useState(null)

    const [period, setPeriod] = useHistoryState('stats:period', 'years')
    const [metric, setMetric] = useHistoryState('stats:metric', 'count')
    const [year, setYear] = useHistoryState('stats:year', () => Number(today.slice(0, 4)))
    const [showBulk, setShowBulk] = useState(false)
    const [showTable, setShowTable] = useState(false)

    useEffect(() => {
        if (!isAuth) return undefined
        let cancelled = false
        const isCancelled = () => cancelled

        readThrough({
            key: `stats:${userId}`,
            request: () => instance.get('/stats').then((res) => res.data.results),
            isCancelled,
            onData: (results, { stale }) => {
                setData(results)
                if (stale) return
                const missing = findMissing(results)
                if (!missing.length) return
                setProgress({ done: 0, total: missing.length })
                loadRuntimes(missing, {
                    isCancelled,
                    onBatch: (items, done) => {
                        setData((prev) => applyRuntimes(prev, items))
                        setProgress({ done, total: missing.length })
                    },
                }).finally(() => { if (!cancelled) setProgress(null) })
            },
        }).catch((error) => {
            if (cancelled) return
            console.warn(error)
            alertError(error, 'Failed to load statistics')
            setHasFailed(true)
        })

        return () => { cancelled = true }
    }, [isAuth, userId])

    const stats = useMemo(() => {
        if (!data) return null
        const filtered = filterData(data, typeTMDB, customTypes)
        const events = buildEvents(filtered, toDay)
        const bulkDays = findBulkDays(events)
        const ratings = [...filtered.movies, ...filtered.tv].map(({ rating }) => rating).filter((rating) => rating != null)
        const eventYears = events.filter(({ day }) => day).map(({ day }) => Number(day.slice(0, 4)))
        const thisYear = Number(today.slice(0, 4))
        const firstYear = Math.min(thisYear, ...eventYears)
        const lastYear = Math.max(thisYear, ...eventYears)
        return {
            totals: sumEvents(events),
            undated: sumEvents(events.filter(({ day }) => !day)),
            bulk: sumEvents(events.filter(({ day }) => day && bulkDays.has(day))),
            unknownRuntimes: events.filter(({ minutes }) => minutes == null).length,
            bulkDays,
            finished: filtered.tv.filter(({ status }) => status === 'watched').length,
            rating: ratings.length ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length : null,
            ratedCount: ratings.length,
            years: Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i),
            byYear: groupEvents(events, bulkDays, (day) => day.slice(0, 4)),
            byMonth: groupEvents(events, bulkDays, (day) => day.slice(0, 7)),
            byDay: groupEvents(events, bulkDays, (day) => day),
            comparison: compareYears(events, bulkDays, today),
            forecast: buildForecast(events, bulkDays, today),
        }
    }, [data, typeTMDB, customTypes, today])

    if (!isAuth) return <LoginRequired>Log in to see your statistics</LoginRequired>
    if (!stats) return hasFailed ? <CenteredState>Statistics are unavailable</CenteredState> : <CenteredState minHeight={400} loading />

    const { totals, undated, bulk, bulkDays, comparison, forecast, years } = stats
    if (totals.episodes + totals.movies === 0) return <CenteredState>Nothing watched yet</CenteredState>

    const hasTv = typeTMDB.includes('tv')
    const hasMovies = typeTMDB.includes('movie')
    const isHours = metric === 'hours'
    const describe = (sums) => [
        sums.episodes > 0 && count(sums.episodes, 'episode', 'episodes'),
        sums.movies > 0 && count(sums.movies, 'movie', 'movies'),
    ].filter(Boolean).join(' and ')
    const describeDay = (group, isBulk) => {
        if (!group) return 'nothing'
        const sums = isBulk ? group.bulk : group.regular
        return `${describe(sums)}, ${formatHours(sums.minutes)} h${isBulk ? ' (marked in bulk)' : ''}`
    }

    const nearestLevel = stats.rating == null ? null : getRatingLevels(ratingSystem)
        .reduce((best, level) => (!best || Math.abs(level.value - stats.rating) < Math.abs(best.value - stats.rating) ? level : best), null)

    const selectedYear = years.includes(year) ? year : years[years.length - 1]
    const periods = period === 'years'
        ? years.map((value) => ({ key: value, label: String(value), title: String(value), group: stats.byYear.get(String(value)) }))
        : MONTHS.map((month, i) => ({
            key: month, label: month, title: `${month} ${selectedYear}`, group: stats.byMonth.get(`${selectedYear}-${pad(i + 1)}`),
        }))
    const groups = periods.map((item) => ({ ...item, group: item.group || emptyGroup() }))

    const EPISODES = { key: 'episodes', label: 'Episodes', color: 'chart.episodes' }
    const MOVIES = { key: 'movies', label: 'Movies', color: 'chart.movies' }
    const BULK = { key: 'bulk', label: 'Marked in bulk', color: 'chart.bulk' }
    const toColumns = (series, bulkField) => groups.map(({ group, ...column }) => ({
        ...column,
        segments: [
            ...series.map(({ field, ...segment }) => ({ ...segment, value: group.regular[field] })),
            ...(showBulk ? [{ ...BULK, value: group.bulk[bulkField] }] : []),
        ],
    }))
    const charts = isHours
        ? [{
            title: 'Hours',
            columns: toColumns([
                ...(hasTv ? [{ ...EPISODES, field: 'episodeMinutes' }] : []),
                ...(hasMovies ? [{ ...MOVIES, field: 'movieMinutes' }] : []),
            ], 'minutes'),
        }]
        : [
            hasTv && { title: 'Episodes', columns: toColumns([{ ...EPISODES, field: 'episodes' }], 'episodes') },
            hasMovies && { title: 'Movies', columns: toColumns([{ ...MOVIES, field: 'movies' }], 'movies') },
        ].filter(Boolean)
    const legend = [
        ...(hasTv ? [EPISODES] : []),
        ...(hasMovies ? [MOVIES] : []),
        ...(showBulk ? [BULK] : []),
    ]

    const metrics = [
        hasTv && { label: 'Episodes', field: 'episodes', format: formatNumber },
        hasMovies && { label: 'Movies', field: 'movies', format: formatNumber },
        { label: 'Hours', field: 'minutes', format: formatHours },
    ].filter(Boolean)
    const getChange = (now, before) => {
        if (!before) return now ? '' : 'no change'
        const percent = Math.round(((now - before) / before) * 100)
        if (percent === 0) return 'no change'
        return `${percent > 0 ? '▲' : '▼'} ${formatNumber(Math.abs(percent))}%`
    }

    const notes = [
        bulk.episodes + bulk.movies > 0
            && `Marked in bulk on ${count(bulkDays.size, 'day', 'days')}: ${describe(bulk)}. They count in the totals, but not in the comparison and the forecast.`,
        undated.episodes + undated.movies > 0
            && `Without a watch date: ${describe(undated)}. They count only in the totals.`,
        !progress && stats.unknownRuntimes > 0
            && `Without a known runtime: ${count(stats.unknownRuntimes, 'title or episode', 'movies and episodes')}. They aren't in the hours.`,
    ].filter(Boolean)

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Typography variant="sectionTitle" component="h1" sx={{ color: 'text.main' }}>Statistics</Typography>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(auto-fit, minmax(160px, 1fr))' }, gap: { xs: 1, sm: 2 } }}>
                <Tile
                    label="Time watched"
                    value={`${formatHours(totals.minutes)} h`}
                    note={progress ? `Calculating… ${progress.done} / ${progress.total}` : `${formatNumber(totals.minutes / 1440)} full days`}
                />
                {hasTv && <Tile label="Episodes" value={formatNumber(totals.episodes)} />}
                {hasMovies && <Tile label="Movies" value={formatNumber(totals.movies)} />}
                {hasTv && <Tile label="Series finished" value={formatNumber(stats.finished)} />}
                {stats.rating != null && (
                    <Tile
                        label="Average rating"
                        value={`${Math.round(stats.rating)} / 100`}
                        note={[nearestLevel?.name, `${formatNumber(stats.ratedCount)} rated`].filter(Boolean).join(' · ')}
                    />
                )}
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, gap: 2 }}>
                <Card>
                    <Typography variant="cardTitle">{comparison.year} so far</Typography>
                    <Typography variant="body2" sx={{ color: 'text.second' }}>Against the same part of {comparison.year - 1}</Typography>
                    <Rows rows={metrics.map(({ label, field, format }) => ({
                        label,
                        value: format(comparison.current[field]),
                        note: `was ${format(comparison.previous[field])} ${getChange(comparison.current[field], comparison.previous[field])}`,
                    }))} />
                </Card>
                <Card>
                    <Typography variant="cardTitle">Forecast for {comparison.year + 1}</Typography>
                    <Typography variant="body2" sx={{ color: 'text.second' }}>
                        {forecast ? 'At the pace of the last 12 months' : 'Needs at least three months of history'}
                    </Typography>
                    {forecast && (
                        <Rows rows={metrics.map(({ label, field, format }) => ({
                            label,
                            value: `≈ ${format(forecast[field].value)}`,
                            note: `likely ${format(forecast[field].low)}–${format(forecast[field].high)}`,
                        }))} />
                    )}
                </Card>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: { xs: 1, sm: 2 }, mt: 1 }}>
                <DropdownMenu
                    width={120}
                    items={[...years].reverse().map((value) => ({
                        key: value, label: String(value), selected: value === selectedYear, onClick: () => setYear(value),
                    }))}
                    renderTrigger={({ onClick }) => (
                        <SecondaryButton onClick={onClick} aria-label={`Year: ${selectedYear}`} sx={{ pr: 1 }}>
                            {selectedYear}<ArrowDropDownIcon />
                        </SecondaryButton>
                    )}
                />
                <SegmentedSwitch compact value={period} onChange={setPeriod} options={[{ value: 'years', label: 'Years' }, { value: 'months', label: 'Months' }]} />
                <SegmentedSwitch compact value={metric} onChange={setMetric} options={[{ value: 'count', label: 'Count' }, { value: 'hours', label: 'Hours' }]} />
                {bulkDays.size > 0 && (
                    <FormControlLabel
                        sx={{ color: 'text.main' }}
                        control={<Checkbox size="small" checked={showBulk} onChange={(e) => setShowBulk(e.target.checked)} />}
                        label="Show bulk-marked"
                    />
                )}
            </Box>

            <Card>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 2 }}>
                    <Typography variant="cardTitle">{period === 'years' ? 'By year' : `By month, ${selectedYear}`}</Typography>
                    <SecondaryButton onClick={() => setShowTable((prev) => !prev)}>{showTable ? 'Chart' : 'Table'}</SecondaryButton>
                </Box>
                {showTable ? (
                    <TableContainer>
                        <Table size="small" sx={{ '& td, & th': { color: 'text.main', fontVariantNumeric: 'tabular-nums' } }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell>{period === 'years' ? 'Year' : 'Month'}</TableCell>
                                    {metrics.map(({ label }) => <TableCell key={label} align="right">{label}</TableCell>)}
                                    {bulkDays.size > 0 && metrics.map(({ label }) => <TableCell key={label} align="right">{label} in bulk</TableCell>)}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {groups.map(({ key, title, group }) => (
                                    <TableRow key={key}>
                                        <TableCell>{title}</TableCell>
                                        {metrics.map(({ field, format }) => <TableCell key={field} align="right">{format(group.regular[field])}</TableCell>)}
                                        {bulkDays.size > 0 && metrics.map(({ field, format }) => <TableCell key={field} align="right">{format(group.bulk[field])}</TableCell>)}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                ) : (
                    <>
                        {legend.length > 1 && <Legend items={legend} />}
                        <Box sx={{ mt: 2, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: `repeat(${charts.length}, minmax(0, 1fr))` }, gap: 3 }}>
                            {charts.map(({ title, columns }) => (
                                <Box key={title}>
                                    <Typography variant="body2" sx={{ color: 'text.second' }}>{title}</Typography>
                                    <BarChart
                                        columns={columns}
                                        format={isHours ? formatHours : formatNumber}
                                        selectHint="Click to see the months"
                                        onSelect={period === 'years' ? (value) => { setYear(value); setPeriod('months') } : undefined}
                                    />
                                </Box>
                            ))}
                        </Box>
                    </>
                )}
            </Card>

            <Card>
                <Typography variant="cardTitle" component="div" sx={{ mb: 1 }}>Activity in {selectedYear}</Typography>
                <ActivityCalendar
                    year={selectedYear}
                    days={stats.byDay}
                    bulkDays={bulkDays}
                    metric={metric}
                    today={today}
                    describe={describeDay}
                />
            </Card>

            {notes.length > 0 && (
                <Box>
                    {notes.map((note) => <Typography key={note} variant="body2" sx={{ color: 'text.second' }}>{note}</Typography>)}
                </Box>
            )}
        </Box>
    )
}

export default StatsPage
