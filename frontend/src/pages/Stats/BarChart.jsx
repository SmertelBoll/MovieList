import { Box, Typography } from '@mui/material'
import TapTooltip from '../../components/TapTooltip'

const PLOT_HEIGHT = 180

// Columns stacked from segments [{ key, label, color, value }]. Every column carries its total, so there is no axis.
// onSelect makes the columns buttons.
function BarChart({ columns, format, onSelect, selectHint }) {
    const totals = columns.map(({ segments }) => segments.reduce((sum, { value }) => sum + value, 0))
    const max = Math.max(...totals, 0)

    return (
        <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
            {columns.map((column, index) => {
                const total = totals[index]
                const visible = column.segments.filter(({ value }) => value > 0)
                const summary = visible.map(({ label, value }) => `${label} ${format(value)}`).join(', ') || 'Nothing'
                return (
                    <TapTooltip
                        key={column.key}
                        title={(
                            <Box>
                                <Typography variant="caption" component="div">{column.title}</Typography>
                                {visible.length === 0 && 'Nothing watched'}
                                {visible.map(({ key, label, color, value }) => (
                                    <Box key={key} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <Box sx={{ width: 12, height: 3, borderRadius: 1, bgcolor: color }} />
                                        <b>{format(value)}</b> {label}
                                    </Box>
                                ))}
                                {onSelect && <Typography variant="caption" component="div">{selectHint}</Typography>}
                            </Box>
                        )}
                    >
                        <Box
                            component={onSelect ? 'button' : 'div'}
                            type={onSelect ? 'button' : undefined}
                            role={onSelect ? undefined : 'img'}
                            tabIndex={0}
                            aria-label={`${column.title}: ${summary}`}
                            // onClick={undefined} would also switch off the tap of TapTooltip
                            {...(onSelect && { onClick: () => onSelect(column.key) })}
                            sx={{
                                p: 0, border: 0, bgcolor: 'transparent', font: 'inherit', color: 'text.main',
                                cursor: onSelect ? 'pointer' : 'default',
                                minWidth: 0,
                                borderRadius: 1,
                                '@media (hover: hover) and (pointer: fine)': {
                                    '&:hover .bar': { filter: 'brightness(1.15)' },
                                },
                            }}
                        >
                            <Box sx={{
                                height: PLOT_HEIGHT + 24,
                                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end',
                                borderBottom: '1px solid', borderColor: 'divider',
                            }}>
                                {total > 0 && (
                                    <Typography sx={{ fontSize: { xs: 10, sm: 13 }, lineHeight: 1.6 }}>{format(total)}</Typography>
                                )}
                                <Box className="bar" sx={{ width: '70%', maxWidth: 24, display: 'flex', flexDirection: 'column-reverse', gap: '2px' }}>
                                    {visible.map(({ key, color, value }, i) => (
                                        <Box
                                            key={key}
                                            sx={{
                                                height: Math.max(2, (value / max) * PLOT_HEIGHT),
                                                bgcolor: color,
                                                borderRadius: i === visible.length - 1 ? '4px 4px 0 0' : 0,
                                            }}
                                        />
                                    ))}
                                </Box>
                            </Box>
                            <Typography sx={{ mt: 0.5, fontSize: { xs: 11, sm: 13 }, color: 'text.second', textAlign: 'center' }}>
                                {column.label}
                            </Typography>
                        </Box>
                    </TapTooltip>
                )
            })}
        </Box>
    )
}

export default BarChart
