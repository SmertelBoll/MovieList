import { Box, CircularProgress, debounce, Grid2, Typography, useMediaQuery } from '@mui/material'
import React, { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { setViewMode, setCustomTypes } from '../../redux/slices/ConfigSlice'
import { getTmdbLanguage } from '../../utils/languages'
import Search from '../Sorting/Search'
import ItemCart from './ItemCart';
import ItemRow from './ItemRow';
import SegmentedSwitch from '../SegmentedSwitch';
import GridViewIcon from '@mui/icons-material/GridView';
import ViewListIcon from '@mui/icons-material/ViewList';
import instance, { SAVED_CHANGED_EVENT } from '../../axios';
import TapTooltip from '../TapTooltip';
import { getHistoryValue, setHistoryValue } from '../../utils/historyStore';
import { alertError } from '../../alerts';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import MainButton from '../Buttons/MainButton';
import { tmdbGet } from '../../utils/tmdbApi';
import { savedKey } from '../../redux/slices/SavedSlice';
import ItemSaveDialog from '../ItemSaveDialog/ItemSaveDialog';
import Sort from '../Sorting/Sort';
import { fetchSavedDoc } from '../../utils/savedItems';
import useInfiniteScroll from '../../hooks/useInfiniteScroll';


const CATEGORIES_SORT_BY = {
    tmdb: {
        'Popularity': {
            keys: { movie: 'popularity', tv: 'popularity' },
            order: 'desc'
        },
        'Rating': {
            keys: { movie: 'vote_average', tv: 'vote_average' },
            order: 'desc'
        },
        'Release Date': {
            keys: { movie: 'release_date', tv: 'first_air_date' },
            order: 'desc'
        },
        'Vote Count': {
            keys: { movie: 'vote_count', tv: 'vote_count' },
            order: 'desc'
        },
        'Title': {
            keys: { movie: 'title', tv: 'name' },
            order: 'asc'
        }

    },
    mongo: {
        'Add Date': {
            keys: { movie: 'dateAdded', tv: 'dateAdded' },
            order: 'desc'
        },
        'Update Date': {
            keys: { movie: 'updatedAt', tv: 'updatedAt' },
            order: 'desc'
        },
        'Rating': {
            keys: { movie: 'rating', tv: 'rating' },
            order: 'desc'
        },
        'Title': {
            keys: { movie: 'tmdbTitle', tv: 'tmdbTitle' },
            order: 'asc'
        }
    }
}

const LIMIT_ITEMS = 12;
const SAVED_PAGE_SIZE = 24;
// TMDB answers with an error past this page, even when total_pages is bigger
const TMDB_MAX_PAGE = 500;

// Tells whether a list kept for "Back" is out of date
let savedChanges = 0
window.addEventListener(SAVED_CHANGED_EVENT, () => { savedChanges += 1 })

// credit_id: a person can have several jobs in one movie
const itemKey = (item) => item._id || item.credit_id || `${item.media_type}:${item.id}`

// Lists shift between requests, so a page can repeat items of the previous ones
const appendNew = (prev, next) => {
    const keys = new Set(prev.map(itemKey))
    return [...prev, ...next.filter((item) => !keys.has(itemKey(item)) && keys.add(itemKey(item)))]
}

const CARD_SIZE = { xs: 6, sm: 6, md: 4, lg: 3, xl: 2, xxxl: 1 }

// Memoized: loading more renders only the new items, not the whole list
const ListCell = memo(function ListCell({ item, isRow, isStars, isJob, dbType, onAddItem, onEditItem, onDeleteItem }) {
    const isSavedList = dbType === "mongo"
    const props = {
        item,
        onAddItem,
        onEditItem,
        onDeleteItem,
        dbType,
        mediaType: item.media_type || "movie",
        isJob,
        isDate: true,
        isRating: true,
        isVoteCount: !isSavedList,
        isDescription: dbType === "tmdb",
        isComment: isSavedList,
        isCopy: isSavedList,
    }
    return isRow
        ? <ItemRow {...props} />
        : <Grid2 size={CARD_SIZE}><ItemCart {...props} isStars={isStars} isImage isTitle /></Grid2>
})

function GeneralItemList({
    dbType,
    urlParams = false,
    isPreperedData = false,
    preperedData = [],
    pageType = "NotFound",
    pageTitle = "Page don't have title",
    // Shown under the title (My list: status and tag filters)
    filters = null,
    // My list: only these statuses. Items whose status changes on the page leave the list at once.
    statuses = [],
    isSearch = false,
    isSort = false,
}) {
    const { typeTMDB, customTypes, language, viewMode } = useSelector((state) => state.config);
    const dispatch = useDispatch();
    const tmdbLanguage = getTmdbLanguage(language);
    // Custom types apply only to mongo pages; ignored for tmdb.
    const effectiveCustomTypes = dbType === "mongo" ? customTypes : [];
    const customTypesKey = effectiveCustomTypes.join(",");
    const statusesKey = statuses.join(",");
    const savedIndex = useSelector((state) => state.saved.byKey);
    const isSavedList = dbType === "mongo";
    const location = useLocation();
    const navigate = useNavigate();
    const navigationType = useNavigationType();

    // Search/sort/tags are kept in sessionStorage per page URL and restored only on back navigation (POP); entering via
    // a link starts clean.
    const listStateKey = `MovieList-list:${location.pathname}`;
    const [restored] = useState(() => {
        if (navigationType !== 'POP') return null;
        try {
            return JSON.parse(window.sessionStorage.getItem(listStateKey));
        } catch {
            return null;
        }
    });

    // A ?filter= URL param beats the stored search.
    const initialFilter = new URLSearchParams(location.search).get('filter') || restored?.search || "";

    const [inputText, setInputText] = useState(initialFilter);
    const [searchValue, setSearchValue] = useState(initialFilter);

    // On "Back" the list reopens as it was, with everything loaded so far; otherwise the scroll position has nowhere to
    // return to.
    const [snapshot] = useState(() => (
        navigationType === 'POP' && !isPreperedData ? getHistoryValue(location.key, 'list') : null
    ));

    const [isLoadedItems, setIsLoadedItems] = useState(true);
    const [items, setItems] = useState(snapshot?.items || [])
    const [displayedItems, setDisplayedItems] = useState(snapshot?.displayedItems || 0)
    // page counts the steps shown; the server page is tracked apart because a request returns more than one
    // display step (20-40 from TMDB, 24 from mongo).
    const [page, setPage] = useState(snapshot?.page || 0)
    const loadedPage = useRef(snapshot?.loadedPage || 0)
    // This step came with the snapshot and isn't loaded again
    const restoredPage = useRef(snapshot?.page || 0)
    // Grows on every filter change: answers to earlier requests are dropped
    const requestId = useRef(0)
    // requestId as of the last reset; the list loads only once the state has caught up with it
    const [listVersion, setListVersion] = useState(0)
    const [totalPages, setTotalPages] = useState(snapshot?.totalPages || 1)
    // Loading more failed: wait for a click instead of asking again and again
    const [isLoadFailed, setIsLoadFailed] = useState(false)

    const [isOpenDialogAdd, setIsOpenDialogAdd] = useState(false);
    const [isOpenDialogEdit, setIsOpenDialogEdit] = useState(false);
    const [isDeleteItem, setIsDeleteItem] = useState(false);
    const [selectedItem, setSelectedItem] = useState({});

    const [nameSortBy, setNameSortBy] = useState(
        restored?.sortBy in CATEGORIES_SORT_BY[dbType] ? restored.sortBy : Object.keys(CATEGORIES_SORT_BY[dbType])[0]
    );
    const [sortDirection, setSortDirection] = useState(
        restored?.sortBy in CATEGORIES_SORT_BY[dbType] && (restored.direction === 'asc' || restored.direction === 'desc') ? restored.direction : 'desc'
    );


    // -- HELP FUNCTIONS -- //
    const sortItems = useCallback((items, nameSortBy, order) => {
        return [...items].sort((a, b) => {
            let aValue = a[CATEGORIES_SORT_BY[dbType][nameSortBy]["keys"][a.media_type]]
            let bValue = b[CATEGORIES_SORT_BY[dbType][nameSortBy]["keys"][b.media_type]]

            if (nameSortBy === 'Release Date' || nameSortBy === 'Add Date' || nameSortBy === 'Update Date') {
                aValue = aValue ? new Date(aValue) : new Date(0);
                bValue = bValue ? new Date(bValue) : new Date(0);
            } else if (nameSortBy === 'Rating' || nameSortBy === 'Vote Count' || nameSortBy === 'Popularity') {
                aValue = aValue || 0;
                bValue = bValue || 0;
            } else if (nameSortBy === 'Title') {
                aValue = (aValue || '').toString().toLowerCase();
                bValue = (bValue || '').toString().toLowerCase();
            }

            if (order === 'asc') {
                return aValue > bValue ? 1 : aValue < bValue ? -1 : 0;
            } else {
                return aValue < bValue ? 1 : aValue > bValue ? -1 : 0;
            }
        });
    }, []);

    const getItemsById = useCallback(async (item) => {
        try {
            return await tmdbGet(`/${item.media_type}/${item.tmdbId}`, { language: tmdbLanguage })
        } catch (err) {
            console.warn(err);
            alertError(err);
            return null;
        }
    }, [tmdbLanguage]);

    // One page of My list. known: items already on the page, their TMDB data is reused.
    const fetchSavedPage = async (serverPage, known = new Map()) => {
        // TMDB search in the UI language finds titles saved under another name
        const query = searchValue.trim()
        let search = {}
        if (query) {
            const find = (type) => tmdbGet(`/search/${type}`, { language: tmdbLanguage, query })
                .then((data) => (data.results || []).map((r) => r.id).join(",")).catch(() => "")
            const [movieIds, tvIds] = await Promise.all([find("movie"), find("tv")])
            search = { query, movieIds, tvIds }
        }

        const { data } = await instance.get("/items", {
            params: {
                page: serverPage,
                sort_by: `${CATEGORIES_SORT_BY[dbType][nameSortBy]["keys"]["movie"]}.${sortDirection}`,
                limit: SAVED_PAGE_SIZE,
                type: typeTMDB.join(","),
                ...(customTypesKey ? { customType: customTypesKey } : {}),
                ...(statusesKey ? { status: statusesKey } : {}),
                ...urlParams,
                ...search,
            }
        })
        const results = await Promise.all(data.results.map(async (item) => ({
            ...(known.get(item._id) || await getItemsById(item)),
            ...item,
        })))
        return { results, totalPages: data.pagination.totalPages }
    }

    // Entries changed since the snapshot (rated or deleted on their own page): reload them under the shown list
    const refreshSnapshot = async () => {
        const request = requestId.current
        const known = new Map(snapshot.items.map((item) => [item._id, item]))
        try {
            const pages = await Promise.all(
                Array.from({ length: snapshot.loadedPage }, (_, i) => fetchSavedPage(i + 1, known))
            )
            // Something more was loaded meanwhile: replacing the list would lose it
            if (request !== requestId.current || loadedPage.current !== snapshot.loadedPage) return
            setItems(pages.reduce((all, { results }) => appendNew(all, results), []))
            setTotalPages(pages[pages.length - 1].totalPages)
        } catch (err) {
            console.warn(err)
        }
    }


    // -- USE EFFECTS -- //
    // Tags live in redux and are reset when leaving My list (TypeTMDBSelector), so restore them from the
    // saved state on back navigation.
    useEffect(() => {
        if (dbType === "mongo" && Array.isArray(restored?.tags)) dispatch(setCustomTypes(restored.tags));
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        try {
            window.sessionStorage.setItem(listStateKey, JSON.stringify({
                search: searchValue,
                sortBy: nameSortBy,
                direction: sortDirection,
                tags: dbType === "mongo" ? customTypes : [],
            }));
        } catch {
        }
    }, [listStateKey, searchValue, nameSortBy, sortDirection, customTypesKey, dbType]); // eslint-disable-line react-hooks/exhaustive-deps

    // Clear the filter param after loading so it isn't applied again.
    useEffect(() => {
        const queryParams = new URLSearchParams(location.search);
        if (queryParams.has('filter')) {
            queryParams.delete('filter');
            const newSearch = queryParams.toString();
            navigate({ search: newSearch }, { replace: true });
        }
    }, [location.search, navigate]);

    // Everything the list depends on; tmdbLanguage too: titles and descriptions must be refetched
    const filterKey = JSON.stringify([searchValue, nameSortBy, sortDirection, typeTMDB, customTypesKey, statusesKey, tmdbLanguage])
    const snapshotKey = useRef(snapshot?.filterKey ?? null)
    // The restored tags reach redux a render later: loading without them would be wasted and drop the snapshot
    const awaitedTags = useRef(isSavedList && Array.isArray(restored?.tags) ? restored.tags.join(",") : null)

    useEffect(() => {
        if (awaitedTags.current !== null) {
            if (customTypesKey !== awaitedTags.current) return
            awaitedTags.current = null
        }
        if (filterKey === snapshotKey.current) {
            if (isSavedList && snapshot.changes !== savedChanges) refreshSnapshot()
            return
        }
        snapshotKey.current = null
        restoredPage.current = 0

        requestId.current += 1
        setListVersion(requestId.current)
        setIsLoadedItems(false)
        setItems([])
        setDisplayedItems(0)
        setTotalPages(1)
        setIsLoadFailed(false)
        setPage(1)
        loadedPage.current = 0
    }, [filterKey]) // eslint-disable-line react-hooks/exhaustive-deps

    // Kept for "Back" when the page closes
    const latest = useRef(null)
    latest.current = { key: location.key, filterKey, items, displayedItems, page, totalPages }
    useEffect(() => () => {
        const { key, ...list } = latest.current
        if (isPreperedData || !list.items.length) return
        setHistoryValue(key, 'list', { ...list, loadedPage: loadedPage.current, changes: savedChanges })
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (listVersion !== requestId.current || !page || page === restoredPage.current) return
        setIsLoadedItems(false);

        if (isPreperedData && page === 1) {
            let resData = preperedData.filter(el => ((el?.title || el?.name) || "").toLowerCase().includes((searchValue || "").toLowerCase()))
            resData = sortItems(resData, nameSortBy, sortDirection)
            setDisplayedItems(resData.length)

            setItems(resData)
            setIsLoadedItems(true)
            setTotalPages(1)
            return
        }

        const showMore = (addItems) => {
            const update = () => {
                addItems?.()
                setDisplayedItems(prev => prev + LIMIT_ITEMS)
                setIsLoadedItems(true)
            }
            // A transition draws the new cards in small portions, so scrolling doesn't freeze meanwhile. The first
            // ones are awaited: show them at once.
            if (page === 1) update()
            else startTransition(update)
        }

        // Show from the buffer while it has a full step, or its remainder once the server has nothing more.
        const buffered = items.length - displayedItems
        if (page !== 1 && buffered > 0 && (buffered >= LIMIT_ITEMS || loadedPage.current >= totalPages)) {
            showMore()
            return
        }

        const serverPage = loadedPage.current + 1
        const request = requestId.current
        const isStale = () => request !== requestId.current
        // What is already on the page stays
        const handleError = (err) => {
            if (isStale()) return
            setIsLoadFailed(true)
            setIsLoadedItems(true)
            console.warn(err)
            alertError(err)
        }

        if (dbType === "tmdb") {
            const endpoint = `/${searchValue.trim() === "" ? "discover" : "search"}`

            let params = {
                language: tmdbLanguage,
                page: serverPage,
                ...urlParams
            };

            if (searchValue.trim() !== "") {
                params.query = searchValue;
            }

            Promise.all(
                typeTMDB.map(type =>
                    tmdbGet(`${endpoint}/${type}`, {
                        ...params,
                        sort_by: `${CATEGORIES_SORT_BY[dbType][nameSortBy]["keys"][type]}.${sortDirection}`,
                    })
                        .then(data => ({
                            results: data.results.map(item => ({ ...item, media_type: type })),
                            totalPages: data.total_pages
                        }))
                )
            )
                .then((responses) => {
                    if (isStale()) return
                    let combinedResults = responses.flatMap(r => r.results);
                    combinedResults = sortItems(combinedResults, nameSortBy, sortDirection);

                    loadedPage.current = serverPage
                    showMore(() => {
                        setItems(prev => appendNew(prev, combinedResults))
                        setTotalPages(Math.min(TMDB_MAX_PAGE, Math.max(...responses.map(r => r.totalPages || 1))))
                    })
                })
                .catch(handleError);
        }
        else if (dbType === "mongo") {
            fetchSavedPage(serverPage)
                .then(({ results, totalPages }) => {
                    if (isStale()) return
                    loadedPage.current = serverPage
                    showMore(() => {
                        setItems(prev => appendNew(prev, results))
                        setTotalPages(totalPages)
                    })
                })
                .catch(handleError);
        }
    }, [page, listVersion, preperedData]);


    // -- SEARCH FUNCTIONS -- //
    const updateSearchValue = useCallback(
        debounce((str) => {
            setSearchValue(str);
        }, 500),
        [setSearchValue]
    );
    const onChangeInput = (e, empty = false) => {
        if (empty) {
            setInputText("");
            updateSearchValue("");
        } else {
            setInputText(e.target.value);
            updateSearchValue(e.target.value);
        }
    };


    // -- DIALOG FUNCTIONS -- //
    // Stable functions: they go to the memoized cards
    const handleDialogAddItem = useCallback((item) => {
        setSelectedItem(item);
        setIsOpenDialogAdd(true);
    }, []);

    // copy = the copy chosen via the button on tmdb list pages: load its data (rating, comment...) by
    // mongoId. Without copy the card already is a copy.
    const handleDialogEditItem = useCallback(async (item, copy = null) => {
        if (!copy) {
            setSelectedItem(item);
            setIsOpenDialogEdit(true);
            return;
        }
        try {
            const doc = await fetchSavedDoc(item.media_type, copy.mongoId);
            setSelectedItem({ ...item, ...doc });
            setIsOpenDialogEdit(true);
        } catch (err) {
            console.warn(err);
            alertError(err);
        }
    }, []);
    const handleCloseDialog = () => {
        setIsOpenDialogAdd(false);
        setIsOpenDialogEdit(false);
        setIsDeleteItem(false)
    };
    // delete a movie or tv (copy comes from the saved index when the card isn't a copy itself)
    const handleDeleteItem = useCallback((item, copy = null) => {
        setSelectedItem(copy ? { ...item, _id: copy.mongoId } : item)
        setIsDeleteItem(true);
    }, []);


    const shownItems = useMemo(() => {
        if (!isSavedList) return items
        const allowed = statusesKey ? statusesKey.split(",") : null
        return items
            .map((item) => {
                const status = savedIndex[savedKey(item.media_type, item.tmdbId)]
                    ?.find((copy) => copy.mongoId === item._id)?.status ?? item.status
                return status === item.status ? item : { ...item, status }
            })
            .filter((item) => !allowed || allowed.includes(item.status))
    }, [items, isSavedList, savedIndex, statusesKey])

    const isStars = useMediaQuery((theme) => theme.breakpoints.up("sm"), { noSsr: true })

    // Memoized so typing in Search doesn't re-render the whole grid.
    const renderedItemGrid = useMemo(() => {
        const isRow = viewMode === "list"
        const cells = shownItems.slice(0, displayedItems).map((item) => (
            <ListCell
                key={itemKey(item)}
                item={item}
                isRow={isRow}
                isStars={isStars}
                isJob={pageType === "crew"}
                dbType={dbType}
                onAddItem={handleDialogAddItem}
                onEditItem={handleDialogEditItem}
                onDeleteItem={handleDeleteItem}
            />
        ))
        return isRow
            ? <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>{cells}</Box>
            : <Grid2 container spacing={2} justifyContent="center">{cells}</Grid2>
    }, [shownItems, displayedItems, dbType, pageType, viewMode, isStars, handleDialogAddItem, handleDialogEditItem, handleDeleteItem]);

    const hasMore = items.length > 0 && (totalPages > loadedPage.current || displayedItems < items.length);
    const loadMore = () => {
        setIsLoadFailed(false)
        setPage(prev => prev + 1)
    }
    const endRef = useInfiniteScroll({ enabled: hasMore && isLoadedItems && !isLoadFailed, step: page, onLoadMore: loadMore });

    const isEmpty = (isPreperedData && preperedData.length === 0)
        || (!isPreperedData && items.length === 0 && isLoadedItems && !isLoadFailed && page > 0 && searchValue.trim() === "");

    return (
        <Box bgcolor="bg.second" sx={{ borderRadius: 2, p: { xs: 1, sm: 2 }, display: "flex", flexDirection: "column", gap: 3 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", minWidth: 0 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", minWidth: 0 }}>
                    <Typography variant="p" color="text.main">{pageTitle}</Typography>
                </Box>

                <SegmentedSwitch
                    compact
                    value={viewMode}
                    onChange={(mode) => dispatch(setViewMode(mode))}
                    sx={{ ml: "auto" }}
                    options={[
                        { value: "cards", label: <GridViewIcon fontSize="small" />, ariaLabel: "Show as cards" },
                        { value: "list", label: <ViewListIcon fontSize="small" />, ariaLabel: "Show as list" },
                    ]}
                />
            </Box>

            {filters}

            {isEmpty
                ? <Typography variant="body1" color="text.secondary" textAlign="center" sx={{ py: 4 }}>
                    No items to display
                </Typography>
                : <>
                    {(isSearch || isSort) &&
                        <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: 2 }}>

                            {isSearch && <Box sx={{
                                flex: { xs: "0 0 auto", sm: isSort ? "75%" : "100%" },
                                width: { xs: "100%", sm: "auto" }
                            }}>
                                <Search inputText={inputText} onChangeInput={onChangeInput} />
                            </Box>}

                            {isSort && (() => {
                                const isSearching = searchValue.trim() !== "";
                                const isBothTypes = typeTMDB.length > 1;
                                const isSortDisabled = dbType === "tmdb" && !preperedData && (isSearching || isBothTypes);
                                const disabledReason = [
                                    isBothTypes && "Select only movies or only TV shows",
                                    isSearching && "clear the search",
                                ].filter(Boolean).join(" and ");
                                return (
                                    <TapTooltip
                                        title={isSortDisabled ? `Sorting is not available for the current filters. ${disabledReason}.` : ""}
                                        arrow
                                        placement="top"
                                    >
                                        <Box sx={{
                                            flex: { xs: "0 0 auto", sm: isSearch ? "25%" : "0%" },
                                            width: { xs: "100%", sm: "auto" }
                                        }}>
                                            <Box sx={{
                                                opacity: isSortDisabled ? 0.5 : 1,
                                                pointerEvents: isSortDisabled ? "none" : "auto"
                                            }}>
                                                <Sort
                                                    nameSortBy={nameSortBy}
                                                    setNameSortBy={setNameSortBy}
                                                    sortDirection={sortDirection}
                                                    setSortDirection={setSortDirection}
                                                    categoriesSortBy={CATEGORIES_SORT_BY[dbType]}
                                                />
                                            </Box>
                                        </Box>
                                    </TapTooltip>
                                );
                            })()}
                        </Box>
                    }

                    {items.length > 0 && renderedItemGrid}

                    {items.length === 0 && isLoadedItems && !isLoadFailed && page > 0 &&
                        <Typography variant="body1" color="text.secondary" textAlign="center" sx={{ py: 4 }}>
                            No items to display
                        </Typography>
                    }

                    <ItemSaveDialog
                        isOpenDialogAdd={isOpenDialogAdd}
                        isOpenDialogEdit={isOpenDialogEdit}
                        isDeleteItem={isDeleteItem}
                        handleCloseDialog={handleCloseDialog}
                        selectedItem={selectedItem}
                        isSavedList={isSavedList}
                        setItems={setItems}
                        sortItems={(items) => sortItems(items, nameSortBy, sortDirection)}
                    />

                    {/* End of the list: coming close to it loads more. Its height doesn't change, so nothing jumps. */}
                    {(hasMore || !isLoadedItems || isLoadFailed) &&
                        <Box ref={endRef} sx={{ height: 40, mb: { xs: 2, sm: 1 }, display: "flex", justifyContent: "center", alignItems: "center" }}>
                            {isLoadFailed
                                ? <MainButton onClick={loadMore}>Try again</MainButton>
                                : !isLoadedItems && <CircularProgress sx={{ color: "text.main" }} />}
                        </Box>
                    }
                </>
            }

        </Box >
    )
}

export default GeneralItemList