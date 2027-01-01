import { Box, Typography } from '@mui/material'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import DropdownMenu from '../../components/_customMUI/DropdownMenu'

// Multi-select filter. options: [{ value, label, count, icon }], nothing selected = no filter.
function FilterSelect({ title, allLabel, Icon, options, selected, onChange, searchable = false, searchPlaceholder }) {
    const toggle = (value) => onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value])
    const selectedLabels = options.filter(({ value }) => selected.includes(value)).map(({ label }) => label)
    const text = selectedLabels.join(', ') || allLabel

    const items = [
        { key: '__all__', label: allLabel, selected: !selected.length, onClick: () => onChange([]) },
        { key: '__divider__', divider: true },
        ...options.map(({ value, label, count, icon }) => ({
            key: value,
            label,
            icon,
            selected: selected.includes(value),
            endAdornment: <Typography variant="body2" sx={{ color: 'inherit', opacity: 0.7 }}>{count}</Typography>,
            closeOnClick: false,
            onClick: () => toggle(value),
        })),
    ]

    return (
        <DropdownMenu
            width={220}
            items={items}
            searchable={searchable}
            searchPlaceholder={searchPlaceholder}
            searchAutoFocus={false}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            transformOrigin={{ vertical: 'top', horizontal: 'left' }}
            renderTrigger={({ onClick, open }) => (
                <Box
                    component="button"
                    type="button"
                    onClick={onClick}
                    aria-label={`${title}: ${text}`}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        px: { xs: 1, sm: 2 },
                        width: '100%',
                        height: 40,
                        boxSizing: 'border-box',
                        borderRadius: 2,
                        cursor: 'pointer',
                        font: 'inherit',
                        textAlign: 'left',
                        bgcolor: 'transparent',
                        border: '1px solid',
                        borderColor: 'text.main',
                        color: 'text.main',
                        transition: 'background-color 0.15s, color 0.15s',
                        '@media (hover: hover) and (pointer: fine)': { '&:hover': { bgcolor: 'yellow.main', color: 'yellow.contrastText', borderColor: 'yellow.main' } },
                    }}
                >
                    <Icon fontSize="small" />
                    <Typography variant="body2" noWrap sx={{ flexGrow: 1, minWidth: 0 }}>{text}</Typography>
                    <KeyboardArrowDownIcon fontSize="small" />
                </Box>
            )}
        />
    )
}

export default FilterSelect
