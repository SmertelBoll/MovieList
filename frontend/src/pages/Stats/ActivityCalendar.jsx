import { Box, Typography } from '@mui/material'
import { useEffect, useMemo, useRef, useState } from 'react'
import TapTooltip from '../../components/TapTooltip'
import { formatDateOnly } from '../../utils/dates'
import { dayFromNumber, dayNumber } from './buildStats'

// Upper bounds of the first three shades; the fourth has none
const LEVELS = { count: [2, 5, 10], hours: [60, 180, 300] }
const HEAT = ['chart.heat1', 'chart.heat2', 'chart.heat3', 'chart.heat4']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// Bigger on phones, where a day is tapped with a finger
const CELL = { xs: 'minmax(16px, 1fr)', sm: 'minmax(11px, 1fr)' }

const Swatch = ({ color }) => <Box sx={{ width: 11, height: 11, borderRadius: '2px', bgcolor: color }} />

function ActivityCalendar({ year, days, bulkDays, metric, today, describe }) {
    const [hovered, setHovered] = useState(null)
    const scrollRef = useRef(null)

    const { cells, weeks, monthColumns } = useMemo(() => {
        const first = dayNumber(`${year}-01-01`)
        const last = dayNumber(`${year}-12-31`)
        // Monday first; day 0 of the epoch was a Thursday
        const offset = (first + 3) % 7
        return {
            cells: Array.from({ length: last - first + 1 }, (_, i) => ({ day: dayFromNumber(first + i), index: offset + i })),
            weeks: Math.floor((offset + last - first) / 7) + 1,
            monthColumns: MONTHS.map((_, month) => (
                Math.floor((offset + dayNumber(`${year}-${String(month + 1).padStart(2, '0')}-01`) - first) / 7) + 1
            )),
        }
    }, [year])

    // On a phone the year doesn't fit: open the current one at today
    useEffect(() => {
        const el = scrollRef.current
        if (!el) return
        const isCurrent = today.startsWith(`${year}-`)
        const part = isCurrent ? (dayNumber(today) - dayNumber(`${year}-01-01`)) / 365 : 0
        el.scrollLeft = part * el.scrollWidth - el.clientWidth * 0.8
    }, [year, today])

    const showDay = (event) => {
        const day = event.target.dataset.day || null
        setHovered(day)
        return Boolean(day)
    }

    const getColor = (day) => {
        const group = days.get(day)
        if (!group) return 'chart.empty'
        if (bulkDays.has(day)) return 'chart.bulk'
        const { episodes, movies, minutes } = group.regular
        const value = metric === 'hours' ? minutes : episodes + movies
        const level = LEVELS[metric].findIndex((limit) => value <= limit)
        return HEAT[level === -1 ? HEAT.length - 1 : level]
    }

    const activeDays = cells.filter(({ day }) => days.has(day) && !bulkDays.has(day)).length

    return (
        <Box>
            <TapTooltip
                followCursor
                onTap={showDay}
                title={hovered ? `${formatDateOnly(hovered)}: ${describe(days.get(hovered), bulkDays.has(hovered))}` : ''}
            >
                <Box
                    ref={scrollRef}
                    role="img"
                    aria-label={`${activeDays} days with something watched in ${year}`}
                    onPointerOver={(event) => { if (event.pointerType === 'mouse') showDay(event) }}
                    sx={{ overflowX: 'auto', pb: 1 }}
                >
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: `repeat(${weeks}, ${CELL.xs})`, sm: `repeat(${weeks}, ${CELL.sm})` }, gap: '3px', maxWidth: 1100 }}>
                        {MONTHS.map((month, i) => (
                            <Typography
                                key={month}
                                sx={{ gridRow: 1, gridColumn: `${monthColumns[i]} / span 4`, fontSize: 12, color: 'text.second' }}
                            >
                                {month}
                            </Typography>
                        ))}
                        {cells.map(({ day, index }) => (
                            <Box
                                key={day}
                                data-day={day}
                                sx={{
                                    gridRow: (index % 7) + 2,
                                    gridColumn: Math.floor(index / 7) + 1,
                                    aspectRatio: '1',
                                    borderRadius: '2px',
                                    bgcolor: getColor(day),
                                    opacity: day > today ? 0.4 : 1,
                                }}
                            />
                        ))}
                    </Box>
                </Box>
            </TapTooltip>

            <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, color: 'text.second' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                    <Typography variant="caption" sx={{ mr: 0.5 }}>Less</Typography>
                    {['chart.empty', ...HEAT].map((color) => <Swatch key={color} color={color} />)}
                    <Typography variant="caption" sx={{ ml: 0.5 }}>More</Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Swatch color="chart.bulk" />
                    <Typography variant="caption">Marked in bulk</Typography>
                </Box>
                <Typography variant="caption">
                    {activeDays} {activeDays === 1 ? 'active day' : 'active days'}
                </Typography>
            </Box>
        </Box>
    )
}

export default ActivityCalendar
