import { Box } from '@mui/material'
import FlagIcon from '@mui/icons-material/Flag'
import LocalOfferIcon from '@mui/icons-material/LocalOffer'
import { useMemo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useSearchParams } from 'react-router-dom'
import LoginRequired from '../../components/LoginRequired'
import GeneralItemList from '../../components/GereralItemList/GeneralItemList'
import { StatusDot } from '../../components/StatusMenu'
import usePageTitle from '../../hooks/usePageTitle'
import useStatusOrder from '../../hooks/useStatusOrder'
import { selectIsAuth } from '../../redux/slices/AuthSlice'
import { NO_TAG, setCustomTypes } from '../../redux/slices/ConfigSlice'
import { getStatusLabel } from '../../utils/status'
import { TAG_SEARCH_MIN } from '../../utils/tags'
import FilterSelect from './FilterSelect'

// Everything the user saved, filtered by status and/or tag. Statuses live in the URL, tags are shared with the filter in
// the header.
function ListPage() {
    usePageTitle('My list')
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

    // Each filter counts with the other one applied, so a number is what choosing only that option gives.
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
        return <LoginRequired>Log in to see your list</LoginRequired>
    }

    const filters = (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) minmax(0, 1fr)', sm: '240px 240px' }, gap: { xs: 1, sm: 2 } }}>
            <FilterSelect
                title="Status"
                allLabel="All statuses"
                Icon={FlagIcon}
                selected={statuses}
                onChange={setStatuses}
                options={statusOrder.map((status) => ({
                    value: status,
                    label: getStatusLabel(status),
                    count: byStatus[status] || 0,
                    icon: <StatusDot status={status} />,
                }))}
            />
            {userTags.length > 0 && (
                <FilterSelect
                    title="Tags"
                    allLabel="All tags"
                    Icon={LocalOfferIcon}
                    selected={customTypes}
                    searchable={userTags.length > TAG_SEARCH_MIN}
                    searchPlaceholder="Search tags..."
                    onChange={(tags) => dispatch(setCustomTypes(tags))}
                    options={[...userTags, NO_TAG].map((tag) => ({
                        value: tag,
                        label: tag === NO_TAG ? 'No tag' : tag,
                        count: byTag[tag] || 0,
                    }))}
                />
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
