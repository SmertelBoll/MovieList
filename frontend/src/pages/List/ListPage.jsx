import { Box, Chip, Typography } from '@mui/material'
import { useMemo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useSearchParams } from 'react-router-dom'
import CenteredState from '../../components/CenteredState'
import GeneralItemList from '../../components/GereralItemList/GeneralItemList'
import useStatusOrder from '../../hooks/useStatusOrder'
import { selectIsAuth } from '../../redux/slices/AuthSlice'
import { NO_TAG, setCustomTypes } from '../../redux/slices/ConfigSlice'
import { getStatusChipSx, getStatusLabel } from '../../utils/status'

const toggle = (list, value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value])

function FilterChip({ label, count, selected, selectedSx, onClick }) {
    const colors = selected
        ? { border: '1px solid transparent', ...selectedSx }
        : { bgcolor: 'transparent', color: 'text.main', border: '1px solid', borderColor: 'text.secondary' }
    return (
        <Chip
            label={`${label} · ${count}`}
            onClick={onClick}
            aria-pressed={selected}
            sx={{
                ...colors,
                // MUI substitutes its own background on hover and focus
                '&.MuiChip-clickable:hover, &.MuiChip-clickable.Mui-focusVisible': { bgcolor: colors.bgcolor },
                '@media (hover: hover) and (pointer: fine)': { '&.MuiChip-clickable:hover': { opacity: 0.8 } },
            }}
        />
    )
}

function FilterRow({ title, children }) {
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary', minWidth: 48 }}>{title}</Typography>
            {children}
        </Box>
    )
}

// Everything the user saved, filtered by status and/or tag. Statuses live in the URL, tags are shared with the filter in
// the header.
function ListPage() {
    const dispatch = useDispatch()
    const isAuth = useSelector(selectIsAuth)
    const { typeTMDB, customTypes } = useSelector((state) => state.config)
    const userTags = useSelector((state) => state.auth.data?.typeCustom) || []
    const savedIndex = useSelector((state) => state.saved.byKey)
    const statusOrder = useStatusOrder()
    const [searchParams, setSearchParams] = useSearchParams()

    const statusParam = searchParams.get('status') || ''
    const statuses = useMemo(
        () => statusParam.split(',').filter((status) => statusOrder.includes(status)),
        [statusParam, statusOrder]
    )

    const setStatuses = (next) => {
        const params = new URLSearchParams(searchParams)
        if (next.length) params.set('status', next.join(','))
        else params.delete('status')
        setSearchParams(params, { replace: true })
    }

    // Each row counts with the other row's filter applied, so a number is what a click on the chip gives.
    const { byStatus, byTag } = useMemo(() => {
        const counts = { byStatus: {}, byTag: {} }
        for (const [key, copies] of Object.entries(savedIndex)) {
            if (!typeTMDB.includes(key.split(':')[0])) continue
            for (const { status, tags } of copies) {
                const tagKeys = tags?.length ? tags : [NO_TAG]
                if (!customTypes.length || tagKeys.some((tag) => customTypes.includes(tag))) {
                    counts.byStatus[status] = (counts.byStatus[status] || 0) + 1
                }
                if (!statuses.length || statuses.includes(status)) {
                    tagKeys.forEach((tag) => { counts.byTag[tag] = (counts.byTag[tag] || 0) + 1 })
                }
            }
        }
        return counts
    }, [savedIndex, typeTMDB, customTypes, statuses])

    if (!isAuth) {
        return <CenteredState minHeight={300}>Please log in to see your list</CenteredState>
    }

    const filters = (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <FilterRow title="Status">
                {statusOrder.map((status) => (
                    <FilterChip
                        key={status}
                        label={getStatusLabel(status)}
                        count={byStatus[status] || 0}
                        selected={statuses.includes(status)}
                        selectedSx={getStatusChipSx(status)}
                        onClick={() => setStatuses(toggle(statuses, status))}
                    />
                ))}
            </FilterRow>
            {userTags.length > 0 && (
                <FilterRow title="Tags">
                    {[...userTags, NO_TAG].map((tag) => (
                        <FilterChip
                            key={tag}
                            label={tag === NO_TAG ? 'No tag' : tag}
                            count={byTag[tag] || 0}
                            selected={customTypes.includes(tag)}
                            selectedSx={{ bgcolor: 'yellow.main', color: 'yellow.contrastText' }}
                            onClick={() => dispatch(setCustomTypes(toggle(customTypes, tag)))}
                        />
                    ))}
                </FilterRow>
            )}
        </Box>
    )

    return (
        <GeneralItemList
            dbType="mongo"
            urlParams={{}}
            isPreperedData={false}
            preperedData={false}
            pageType="list"
            pageTitle="My list"
            filters={filters}
            statuses={statuses}
            isSearch={true}
            isSort={true}
        />
    )
}

export default ListPage
