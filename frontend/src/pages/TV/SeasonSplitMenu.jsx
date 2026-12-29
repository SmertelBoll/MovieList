import { Box, ButtonBase, Typography } from '@mui/material'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import ViewAgendaOutlinedIcon from '@mui/icons-material/ViewAgendaOutlined'
import DropdownMenu from '../../components/_customMUI/DropdownMenu'
import { SPLIT_AUTO, SPLIT_TMDB, getSplitOptions } from '../../utils/seasonSplit'

// Chooses how the episodes are split into seasons: TMDB's own seasons or one of its episode groups.
function SeasonSplitMenu({ serial, split, choice, onChange }) {
    const options = getSplitOptions(serial)
    if (!options.length) return null

    const autoGroupId = split?.autoGroupId || null
    const selectedId = split ? split.groupId || SPLIT_TMDB : choice
    // Whatever would be picked automatically is saved as "automatic", so it follows TMDB's changes
    const toChoice = (id) => (id === (autoGroupId || SPLIT_TMDB) ? SPLIT_AUTO : id)

    const items = [
        { key: SPLIT_TMDB, label: 'TMDB seasons', subLabel: `Default · ${serial.number_of_seasons} parts` },
        ...options.map((o) => ({ key: o.id, label: o.name, subLabel: `${o.type} · ${o.parts} parts · ${o.episodes} episodes` })),
    ].map((item) => ({ ...item, selected: item.key === selectedId, onClick: () => onChange(toChoice(item.key)) }))
    const label = items.find((item) => item.selected)?.label || 'Seasons'

    return (
        <Box sx={{ display: 'flex', justifyContent: 'center', mb: 2 }}>
            <DropdownMenu
                width={280}
                items={items}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                transformOrigin={{ vertical: 'top', horizontal: 'center' }}
                renderTrigger={({ onClick, open }) => (
                    <ButtonBase
                        onClick={onClick}
                        disabled={!split}
                        disableRipple
                        aria-label="season split"
                        aria-haspopup="menu"
                        aria-expanded={open}
                        sx={{
                            // Same shape as the Sort control
                            display: 'inline-flex', alignItems: 'center', gap: 1, maxWidth: 280,
                            height: 40, px: 2, boxSizing: 'border-box', borderRadius: 2,
                            border: '1px solid', borderColor: 'text.main', color: 'text.main',
                            transition: 'background-color 0.15s, border-color 0.15s, color 0.15s',
                            '@media (hover: hover) and (pointer: fine)': { '&:hover': {
                                bgcolor: 'yellow.main', borderColor: 'yellow.main', color: 'yellow.contrastText',
                            } },
                        }}
                    >
                        <ViewAgendaOutlinedIcon fontSize="small" />
                        <Typography variant="body2" component="span" noWrap sx={{ color: 'inherit' }}>{label}</Typography>
                        <ArrowDropDownIcon fontSize="small" />
                    </ButtonBase>
                )}
            />
        </Box>
    )
}

export default SeasonSplitMenu
