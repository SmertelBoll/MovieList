import { Box, ButtonBase, IconButton, Snackbar, Typography } from '@mui/material'
import { keyframes } from '@mui/system'
import CloseIcon from '@mui/icons-material/Close'
import UndoIcon from '@mui/icons-material/Undo'
import { BOTTOM_NAV_HEIGHT } from './Footer'

const DURATION_MS = 12000

const shrink = keyframes`
    from { transform: scaleX(1); }
    to { transform: scaleX(0); }
`

// "Deleted" message with an Undo button; an empty message = hidden. The line at the bottom shows the time left.
function UndoSnackbar({ message, onUndo, onClose }) {
    if (!message) return null
    return (
        <Snackbar
            open
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            sx={{
                left: { xs: 12, sm: 24 },
                // Phones: clear of the scroll-to-top button
                right: { xs: 80, sm: 'auto' },
                bottom: { xs: `calc(${BOTTOM_NAV_HEIGHT}px + 16px + env(safe-area-inset-bottom))`, sm: 64 },
                justifyContent: 'flex-start',
            }}
        >
            <Box
                role="status"
                sx={{
                    position: 'relative', overflow: 'hidden', minWidth: 0,
                    display: 'flex', alignItems: 'center', gap: 1, pl: 2, pr: 1, py: 1,
                    bgcolor: 'bg.second', color: 'text.main', borderRadius: 2, boxShadow: 6,
                    // Hovering stops the clock
                    '&:hover .undo-timer': { animationPlayState: 'paused' },
                }}
            >
                <Typography variant="body2" noWrap sx={{ minWidth: 0, mr: 1 }}>{message}</Typography>
                <ButtonBase
                    onClick={onUndo}
                    disableRipple
                    sx={{
                        display: 'inline-flex', gap: 0.5, flexShrink: 0, height: 32, px: 1.5, borderRadius: 1,
                        bgcolor: 'yellow.main', color: 'yellow.contrastText',
                        transition: 'background-color 0.15s',
                        '@media (hover: hover) and (pointer: fine)': { '&:hover': { bgcolor: 'yellow.dark' } },
                    }}
                >
                    <UndoIcon sx={{ fontSize: 18 }} />
                    <Typography variant="body2" component="span" sx={{ color: 'inherit', fontWeight: 600 }}>Undo</Typography>
                </ButtonBase>
                <IconButton size="small" aria-label="close" onClick={onClose} sx={{ color: 'text.second', flexShrink: 0 }}>
                    <CloseIcon fontSize="small" />
                </IconButton>
                <Box
                    className="undo-timer"
                    onAnimationEnd={onClose}
                    sx={{
                        position: 'absolute', left: 0, right: 0, bottom: 0, height: 3,
                        bgcolor: 'yellow.main', transformOrigin: 'left',
                        animation: `${shrink} ${DURATION_MS}ms linear forwards`,
                    }}
                />
            </Box>
        </Snackbar>
    )
}

export default UndoSnackbar
