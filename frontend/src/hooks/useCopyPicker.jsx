import { useCallback, useRef, useState } from 'react'
import { Box, ButtonBase, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'
import { useSelector } from 'react-redux'
import MainButton from '../components/Buttons/MainButton'
import { formatDateOnly } from '../utils/dates'
import { getStatusLabel } from '../utils/status'
import { formatRatingLabel } from '../utils/ratingSystem'
import { sortCopies } from '../utils/repeats'

const NO_LEVELS = []

// A title saved several times (repeat viewings): picks one entry. Returns [pick, dialog]:
// pick({ copies, title, subtitle }) -> Promise<copy | null>.
function useCopyPicker() {
    const ratingSystem = useSelector((state) => state.auth.data?.ratingSystem || NO_LEVELS)
    const [config, setConfig] = useState(null)
    // Every card of a list has this dialog: it isn't built until first needed
    const isUsed = useRef(false)
    if (config) isUsed.current = true

    const pick = useCallback((options = {}) => {
        const copies = options.copies || []
        if (copies.length <= 1) return Promise.resolve(copies[0] || null)
        return new Promise((resolve) => setConfig({ ...options, resolve }))
    }, [])

    const settle = (result) => {
        config?.resolve(result)
        setConfig(null)
    }

    const dialog = isUsed.current && (
        <Dialog
            open={Boolean(config)}
            onClose={() => settle(null)}
            fullWidth
            maxWidth="xs"
            disableEnforceFocus
            // The dialog opens from a card: the click must not pass through it.
            onClick={(e) => e.stopPropagation()}
        >
            <DialogTitle sx={{ bgcolor: 'bg.second', color: 'text.main', pb: 0 }}>
                <Typography variant="p" component="div" sx={{ textAlign: 'left' }}>
                    {config?.title || 'Choose an entry'}
                </Typography>
                {config?.subtitle && (
                    <Typography variant="body2" sx={{ color: 'text.second' }}>
                        {config.subtitle}
                    </Typography>
                )}
            </DialogTitle>

            <DialogContent sx={{ bgcolor: 'bg.second' }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, pt: 2 }}>
                    {sortCopies(config?.copies || []).map((copy, index) => (
                        <ButtonBase
                            key={copy.mongoId}
                            onClick={() => settle(copy)}
                            sx={{
                                display: 'flex', justifyContent: 'space-between', gap: 2, p: 1.5,
                                borderRadius: 2, border: '1px solid', borderColor: 'divider', color: 'text.main',
                                '@media (hover: hover) and (pointer: fine)': { '&:hover': { bgcolor: 'yellow.main', color: 'yellow.contrastText' } },
                            }}
                        >
                            <Typography variant="body1" sx={{ color: 'inherit' }}>
                                {`${index + 1}. ${formatDateOnly(copy.dateAdded) || 'No date'} · ${getStatusLabel(copy.status)}`}
                            </Typography>
                            <Typography variant="body2" sx={{ color: 'inherit' }}>
                                {copy.rating == null ? 'No rating' : formatRatingLabel(copy.rating, ratingSystem)}
                            </Typography>
                        </ButtonBase>
                    ))}
                </Box>
            </DialogContent>

            <DialogActions sx={{ bgcolor: 'bg.second', p: 2 }}>
                <MainButton
                    onClick={() => settle(null)}
                    sx={{
                        m: 0,
                        bgcolor: 'transparent',
                        color: 'text.main',
                        border: '1px solid',
                        borderColor: 'text.secondary',
                        '@media (hover: hover) and (pointer: fine)': { ':hover': { bgcolor: 'bg.selected' } },
                    }}
                >
                    Cancel
                </MainButton>
            </DialogActions>
        </Dialog>
    )

    return [pick, dialog]
}

export default useCopyPicker
