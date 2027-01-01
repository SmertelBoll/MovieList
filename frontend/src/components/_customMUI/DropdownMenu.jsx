import React, { useState, useMemo, useRef } from 'react';
import { Box, Menu, MenuItem, Typography, Divider, InputAdornment } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import useInputBox from './useInputBox'
import useCloseOnScroll from '../../hooks/useCloseOnScroll'

// Generic dropdown. items: { key, label, subLabel, icon, endAdornment, selected, disabled, onClick, closeOnClick };
// renderTrigger: ({ onClick, open }) => node.
function DropdownMenu({
    renderTrigger,
    items = [],
    searchable = false,
    searchPlaceholder = 'Search...',
    // Off where the list is usually just tapped: on a phone the focus opens the keyboard over it
    searchAutoFocus = true,
    filterItem,
    width = 200,
    paperSx = {},
    anchorOrigin,
    transformOrigin,
    stopPropagation = false,
    emptyText = 'No results',
}) {
    const [anchorEl, setAnchorEl] = useState(null);
    const [open, setOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    const SearchBox = useInputBox({ background: 'main' })

    const handleOpen = (event) => {
        if (stopPropagation) {
            event.stopPropagation();
            // The trigger may sit inside a link (a card): without preventDefault the browser would
            // follow the href instead of opening the menu.
            event.preventDefault();
        }
        setAnchorEl(event.currentTarget);
        setIsInstant(false);
        setOpen(true);
    };

    const handleClose = (event) => {
        if (stopPropagation && event?.stopPropagation) event.stopPropagation();
        setOpen(false);
        setSearchQuery('');
    };

    const handleExited = () => {
        setAnchorEl(null);
    };

    const handleItemClick = (event, item) => {
        if (stopPropagation) event.stopPropagation();
        if (item.disabled) return;
        item.onClick?.(event);
        if (item.closeOnClick !== false) handleClose(event);
    };

    const popoverActions = useRef(null);
    // A menu fading out over a moving page looks stuck to the screen: closing by scroll is instant
    const [isInstant, setIsInstant] = useState(false);
    const handleScroll = () => {
        setIsInstant(true);
        handleClose();
    };
    useCloseOnScroll(open, handleScroll, () => popoverActions.current?.updatePosition());

    const filteredItems = useMemo(() => {
        if (!searchable || searchQuery.trim() === '') return items;
        const q = searchQuery.toLowerCase();
        const defaultFilter = (item) =>
            [item.label, item.subLabel]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q));
        return items.filter((item) => (filterItem ? filterItem(item, q) : defaultFilter(item)));
    }, [items, searchable, searchQuery, filterItem]);

    return (
        <Box>
            {renderTrigger({ onClick: handleOpen, open })}

            {/* anchorEl stays until the closing animation ends. Long lists have a menu in every card, so closed ones aren't built. */}
            {(open || anchorEl) && <Menu
                action={popoverActions}
                transitionDuration={isInstant ? 0 : 'auto'}
                anchorEl={anchorEl}
                open={open}
                onClose={handleClose}
                disableScrollLock
                disableAutoFocusItem={searchable}
                anchorOrigin={anchorOrigin}
                transformOrigin={transformOrigin}
                TransitionProps={{ onExited: handleExited }}
                slotProps={{
                    paper: {
                        sx: {
                            mt: 1,
                            width,
                            borderRadius: 2,
                            boxShadow: 4,
                            bgcolor: 'bg.second',
                            color: 'text.main',
                            // The end of a long menu doesn't scroll the page, which would close it
                            overscrollBehavior: 'contain',
                            '& .MuiList-root': { p: 0 },
                            ...paperSx,
                        },
                    },
                }}
            >
                {searchable && (
                    <Box>
                        <Box sx={{ p: 2, pb: 1 }}>
                            <SearchBox
                                fullWidth
                                size="small"
                                placeholder={searchPlaceholder}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                autoFocus={searchAutoFocus}
                                slotProps={{
                                    input: {
                                        startAdornment: (
                                            <InputAdornment position="start">
                                                <SearchIcon fontSize="small" />
                                            </InputAdornment>
                                        ),
                                    },
                                }}
                                sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                            />
                        </Box>
                        <Divider />
                    </Box>
                )}

                <Box sx={{ py: searchable ? 0 : 1, overflowY: 'auto', overscrollBehavior: searchable ? 'contain' : undefined, maxHeight: searchable ? 300 : undefined }}>
                    {filteredItems.length > 0 ? (
                        filteredItems.map((item) => (
                            item.divider ? (
                                <Divider key={item.key} sx={{ my: 0.5 }} />
                            ) : (
                            <MenuItem
                                key={item.key ?? item.label}
                                onClick={(e) => handleItemClick(e, item)}
                                selected={Boolean(item.selected)}
                                disabled={Boolean(item.disabled)}
                                sx={{
                                    py: 1,
                                    px: 2,
                                    gap: 1,
                                    '&.Mui-selected': {
                                        bgcolor: 'yellow.main',
                                        color: 'yellow.contrastText',
                                        // Selected stays yellow even under sticky touch hover (see theme.js).
                                        '&:hover': { bgcolor: 'yellow.main', color: 'yellow.contrastText' },
                                        '@media (hover: hover) and (pointer: fine)': { '&:hover': { bgcolor: 'yellow.dark', color: 'yellow.contrastText' } },
                                    },
                                    '@media (hover: hover) and (pointer: fine)': { '&:hover': {
                                        bgcolor: 'yellow.main',
                                        color: 'yellow.contrastText',
                                    } },
                                }}
                            >
                                {item.icon && (
                                    <Box sx={{ display: 'flex', alignItems: 'center' }}>{item.icon}</Box>
                                )}
                                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                    {typeof item.label === 'string' ? (
                                        <Typography variant="body2" noWrap>
                                            {item.label}
                                        </Typography>
                                    ) : (
                                        item.label
                                    )}
                                    {item.subLabel && (
                                        <Typography variant="caption" sx={{ opacity: 0.7 }} noWrap>
                                            {item.subLabel}
                                        </Typography>
                                    )}
                                </Box>
                                {item.endAdornment && (
                                    <Box sx={{ display: 'flex', alignItems: 'center' }}>{item.endAdornment}</Box>
                                )}
                            </MenuItem>
                            )
                        ))
                    ) : (
                        <Box sx={{ p: 2, textAlign: 'center' }}>
                            <Typography variant="body2" color="text.secondary">
                                {emptyText}
                            </Typography>
                        </Box>
                    )}
                </Box>
            </Menu>}
        </Box>
    );
}

export default DropdownMenu;
