import { Button, Snackbar } from '@mui/material'

const DURATION_MS = 12000

// "Deleted" message with an Undo button; an empty message = hidden.
function UndoSnackbar({ message, onUndo, onClose }) {
    if (!message) return null
    return (
        <Snackbar
            open
            message={message}
            autoHideDuration={DURATION_MS}
            // A click elsewhere on the page must not take the chance to undo away
            onClose={(event, reason) => { if (reason !== 'clickaway') onClose() }}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            action={(
                <Button
                    onClick={onUndo}
                    sx={{
                        color: 'yellow.contrastText', bgcolor: 'yellow.main', borderRadius: 2, px: 2, fontWeight: 700,
                        '&:hover': { bgcolor: 'yellow.dark' },
                    }}
                >
                    Undo
                </Button>
            )}
            sx={{
                // Phones: above the bottom nav and clear of the scroll-to-top button
                bottom: { xs: 'calc(56px + 16px + env(safe-area-inset-bottom))', sm: 24 },
                right: { xs: 80, sm: 'auto' },
                '& .MuiSnackbarContent-root': {
                    bgcolor: 'bg.second', color: 'text.main', borderRadius: 2, boxShadow: 4,
                    border: '1px solid', borderColor: 'yellow.main', flexWrap: 'nowrap',
                },
            }}
        />
    )
}

export default UndoSnackbar
