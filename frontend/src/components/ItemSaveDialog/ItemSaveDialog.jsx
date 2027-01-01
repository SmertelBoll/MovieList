import { Box, Dialog, DialogContent, DialogActions, useTheme, useMediaQuery, Typography } from '@mui/material';
import RatingInput from '../RatingInput';
import { useState, useEffect, useRef } from 'react';
import MainButton from '../Buttons/MainButton';
import instance from '../../axios';
import { alertError, alertConfirm, alertInfo, alertSuccess } from '../../alerts';
import useTextPrompt from '../_customMUI/useTextPrompt';
import SecondaryButton from '../Buttons/SecondaryButton';
import { StatusDot, buildStatusMenuItems } from '../StatusMenu';
import DropdownMenu from '../_customMUI/DropdownMenu';
import { parseDateOnly, toDateOnlyISO } from '../../utils/dates';
import { getTags } from '../../utils/tags';
import { STATUSES, getStatusLabel, getMainStatus, getStatusMismatchText } from '../../utils/status';
import { useDispatch, useSelector } from 'react-redux';
import { selectSavedCopies } from '../../redux/slices/SavedSlice';
import useStatusOrder from '../../hooks/useStatusOrder';
import useWatchedPrompt from '../../hooks/useWatchedPrompt';
import { setUserTypeCustom } from '../../redux/slices/AuthSlice';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import DateField from '../DateField'
import useInputBox from '../_customMUI/useInputBox'

const DEFAULT_RATE = null;
const DEFAULT_TEXT = "";
const DEFAULT_TYPE_CUSTOM = [];

function ItemSaveDialog({
    isOpenDialogAdd,
    isOpenDialogEdit = false,
    isDeleteItem = false,
    handleCloseDialog,
    selectedItem,
    // The page shows the saved entries themselves (My list): keep its items up to date
    isSavedList = false,
    setItems = () => { },
    sortItems = () => { },
    onAfterDelete = () => { },
    onSaved = null,
}) {
    const theme = useTheme();
    const [promptText, textPromptDialog] = useTextPrompt()
    const { language } = useSelector((state) => state.config)
    const isFullScreen = useMediaQuery(theme.breakpoints.down('sm'));
    const isStacked = useMediaQuery(theme.breakpoints.down('md'));
    const dispatch = useDispatch();
    const userTypes = useSelector((state) => state.auth.data?.typeCustom || []);
    const InputBox = useInputBox({ dense: true })

    // Submit label is remembered: during the close animation both flags are already false and a fallback would flash.
    const submitLabelRef = useRef('Add');
    if (isOpenDialogAdd) submitLabelRef.current = 'Add';
    else if (isOpenDialogEdit) submitLabelRef.current = 'Update';

    const statusOrder = useStatusOrder();
    const [askWatched, watchedDialog] = useWatchedPrompt();
    const mediaType = selectedItem?.media_type;
    const tmdbId = selectedItem?.tmdbId ?? selectedItem?.id;
    const itemTitle = selectedItem?.title || selectedItem?.name || selectedItem?.tmdbTitle || '';
    const copies = useSelector(selectSavedCopies(mediaType, tmdbId));
    const savedStatus = (isOpenDialogEdit && copies.find((c) => c.mongoId === selectedItem?._id)?.status)
        || getMainStatus(copies) || selectedItem?.status || null;

    const [status, setStatus] = useState(STATUSES.PLANNED);
    const [isSaving, setIsSaving] = useState(false);
    const [rating, setRating] = useState(DEFAULT_RATE);
    const [selectedDate, setSelectedDate] = useState(() => new Date());
    const [text, setText] = useState(DEFAULT_TEXT);
    const [typeCustom, setTypeCustom] = useState(DEFAULT_TYPE_CUSTOM);

    // -- USE EFFECTS -- //
    useEffect(() => {
        if (!isOpenDialogAdd) return;

        // "Add again" starts from the current status
        setStatus(savedStatus || STATUSES.PLANNED);
        setRating(DEFAULT_RATE);
        setSelectedDate(new Date());
        setText(DEFAULT_TEXT);
        setTypeCustom(DEFAULT_TYPE_CUSTOM);
    }, [isOpenDialogAdd]);

    useEffect(() => {
        if (!selectedItem || !isOpenDialogEdit) return;

        setStatus(savedStatus || STATUSES.PLANNED);
        setRating(selectedItem.rating);
        // Calendar day, not a moment (see utils/dates.js). null = no date; never substitute today, or a removed date
        // couldn't be saved.
        setSelectedDate(parseDateOnly(selectedItem.dateAdded));
        setText(selectedItem.comment ?? "");
        setTypeCustom(getTags(selectedItem.customType));
    }, [isOpenDialogEdit]);

    useEffect(() => {
        if (!isDeleteItem || !selectedItem) return;

        handleDeleteItem(selectedItem);
    }, [isDeleteItem]);

    // -- HELP FUNCTIONS -- //
    const handleDateChange = (newDate) => {
        setSelectedDate(newDate);
    };

    const handleSelectStatus = (next) => {
        // The date of a planned movie is the day it was planned; watching it makes it today
        if (isOpenDialogEdit && mediaType === 'movie' && savedStatus === STATUSES.PLANNED && next === STATUSES.WATCHED) {
            setSelectedDate(new Date());
        }
        setStatus(next);
    };

    const handleSelectType = (type) => {
        setTypeCustom((prev) => (prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]));
    };

    const handleAddType = async () => {
        const newType = await promptText({
            title: 'New tag',
            label: 'Tag name',
            placeholder: 'e.g. Anime, Documentary...',
            confirmLabel: 'Add',
        });
        if (!newType) return;

        if (userTypes.includes(newType)) {
            setTypeCustom((prev) => (prev.includes(newType) ? prev : [...prev, newType]));
            return;
        }

        const newList = [...userTypes, newType];
        try {
            await instance.patch('/auth/settings', { typeCustom: newList });
            dispatch(setUserTypeCustom(newList));
            setTypeCustom((prev) => [...prev, newType]);
        } catch (err) {
            console.warn(err);
            alertError(err);
        }
    };

    // -- API -- //
    const addItem = (item) => {
        setItems(prev => sortItems([...prev, item]));
    }
    const updateItem = (item) => {
        setItems(prev => sortItems(prev.map(el => el._id === item._id ? item : el)));
    }
    const removeItem = (item) => {
        setItems(prev => prev.filter(el => el._id !== item._id));
    }
    const handleSubmit = async () => {
        if (isSaving) return;
        const isAdd = isOpenDialogAdd;
        const fields = {
            dateAdded: toDateOnlyISO(selectedDate),
            rating,
            comment: text,
            customType: typeCustom,
        };

        setIsSaving(true);
        try {
            let plan = null;
            if (mediaType === 'tv' && status === STATUSES.WATCHED && (isAdd || savedStatus !== STATUSES.WATCHED)) {
                plan = await askWatched({
                    tmdbId,
                    title: itemTitle,
                    mongoId: isAdd ? null : selectedItem._id,
                    mongoIds: copies.map((c) => c.mongoId),
                    defaultDate: selectedDate,
                });
                if (!plan) return;
            }

            // With a plan the status comes from the episodes marked right after
            const res = isAdd
                ? await instance.post(`/${mediaType}`, {
                    ...fields,
                    status: plan ? STATUSES.PLANNED : status,
                    tmdbId,
                    tmdbTitle: itemTitle,
                    language,
                })
                : await instance.patch(`/${mediaType}/${selectedItem._id}`, plan ? fields : { ...fields, status });
            let saved = res.data.results;
            if (plan) {
                saved = (await instance.patch(`/tv/${saved._id}/watched`, plan)).data.results;
            }

            const item = { ...selectedItem, ...saved };
            if (isSavedList) {
                if (isAdd) addItem(item);
                else updateItem(item);
            }
            onSaved?.(item);
            handleCloseDialog();
            if (saved.status !== status) alertInfo(...getStatusMismatchText(saved.status));
            else alertSuccess(`${mediaType} successfully ${isAdd ? 'added' : 'updated'}`);
        } catch (err) {
            console.warn(err);
            alertError(err);
        } finally {
            setIsSaving(false);
        }
    };
    const handleDeleteItem = (item) => {
        const message = copies.length > 1
            ? `Delete this entry of "${itemTitle}"? The other one stays.`
            : `Are you sure you want to delete "${itemTitle}" from your list?`;
        alertConfirm(message, () => {
            instance
                .delete(`/${item.media_type}`, { data: { mongoId: item._id } })
                .then(() => {
                    alertSuccess(`${item.media_type} successfully deleted`);
                    removeItem(item);
                    onAfterDelete();
                    handleCloseDialog();
                })
                .catch((err) => {
                    console.warn(err);
                    alertError(err);
                });
        }, () => {
            // Reset the delete flag, or the next delete wouldn't ask
            if (isDeleteItem) handleCloseDialog();
        });
    };

    return (
        <>
        <Dialog
            open={isOpenDialogAdd || isOpenDialogEdit}
            onClose={handleCloseDialog}
            fullWidth
            maxWidth="md"
            fullScreen={isFullScreen}
            disableEnforceFocus
        >
            <DialogContent
                sx={{
                    display: 'flex',
                    flexDirection: { xs: 'column', md: 'row' },
                    gap: { xs: 2, md: 3 },
                    // Fullscreen: the window dictates the height; otherwise a fixed 450px
                    minHeight: { xs: 'auto', md: 450 },
                    maxHeight: { xs: 'none', md: 450 },
                    overflowY: { xs: 'auto', md: 'visible' },
                    overflowX: 'visible',
                    backgroundColor: theme.palette.bg.second,
                    p: 2
                }}
            >
                {/* LEFT: statuses on wide screens; a dropdown on narrow ones. */}
                {!isStacked && (
                <Box sx={{
                    flex: { xs: '0 0 auto', md: 1 },
                    minWidth: 0,
                    borderRight: { xs: 'none', md: '1px solid' },
                    borderBottom: { xs: '1px solid', md: 'none' },
                    borderColor: 'divider',
                    pb: { xs: 2, md: 0 }
                }}>
                    <Box role="radiogroup" aria-label="Status" sx={{ display: 'flex', flexDirection: 'column', gap: 1, pr: 2 }}>
                        {statusOrder.map((value) => (
                            <SecondaryButton
                                key={value}
                                role="radio"
                                aria-checked={status === value}
                                fullWidth
                                active={status === value}
                                startIcon={<StatusDot status={value} size={12} />}
                                onClick={() => handleSelectStatus(value)}
                                sx={{ justifyContent: 'flex-start', py: 1 }}
                            >
                                {getStatusLabel(value)}
                            </SecondaryButton>
                        ))}
                    </Box>
                </Box>

                )}

                {/* RIGHT: Description */}
                <Box sx={{ flex: { xs: '1 1 auto', md: 2 }, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {/* flex: 1 pins the buttons to the bottom only with the fixed 450px height; fullscreen it left a huge gap. */}
                    <Box sx={{ flex: { xs: '0 0 auto', md: 1 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <Typography variant="p" sx={{ textAlign: 'left' }}>
                            {itemTitle}
                        </Typography>
                        {isStacked && (
                            <DropdownMenu
                                width={280}
                                items={buildStatusMenuItems({ order: statusOrder, status, onChange: handleSelectStatus })}
                                anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                                transformOrigin={{ vertical: 'top', horizontal: 'left' }}
                                renderTrigger={({ onClick }) => (
                                    <Box
                                        onClick={onClick}
                                        sx={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 1,
                                            width: '100%',
                                            minHeight: 40,
                                            boxSizing: 'border-box',
                                            px: 1,
                                            borderRadius: '4px',
                                            cursor: 'pointer',
                                            border: '1px solid',
                                            borderColor: 'text.main',
                                            color: 'text.main',
                                        }}
                                    >
                                        <StatusDot status={status} size={12} />
                                        <Typography variant="body2" noWrap sx={{ flexGrow: 1, minWidth: 0 }}>
                                            {getStatusLabel(status)}
                                        </Typography>
                                        <ArrowDropDownIcon fontSize="small" sx={{ color: 'text.main' }} />
                                    </Box>
                                )}
                            />
                        )}
                        <Box sx={{
                            display: 'flex',
                            flexDirection: { xs: 'column', sm: 'row' },
                            alignItems: 'stretch',
                            gap: 2,
                            width: '100%'
                        }}>
                            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center' }}>
                                <DateField value={selectedDate} onChange={handleDateChange} dense />
                            </Box>

                            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', '& > div': { width: '100%', display: 'flex' } }}>
                            <DropdownMenu
                                width={200}
                                items={[
                                    ...userTypes.map((type) => ({
                                        key: type,
                                        label: type,
                                        selected: typeCustom.includes(type),
                                        icon: typeCustom.includes(type) ? <CheckIcon fontSize="small" /> : null,
                                        closeOnClick: false,
                                        onClick: () => handleSelectType(type),
                                    })),
                                    ...(userTypes.length > 0 ? [{ key: '__divider__', divider: true }] : []),
                                    {
                                        key: '__add__',
                                        label: 'Add tag',
                                        icon: <AddIcon fontSize="small" />,
                                        onClick: handleAddType,
                                    },
                                ]}
                                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                                renderTrigger={({ onClick }) => (
                                    <Box
                                        onClick={onClick}
                                        sx={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 0.5,
                                            width: '100%',
                                            minHeight: 40,
                                            boxSizing: 'border-box',
                                            px: 1,
                                            borderRadius: '4px',
                                            cursor: 'pointer',
                                            border: '1px solid',
                                            borderColor: 'text.main',
                                            color: typeCustom.length ? 'text.main' : 'text.secondary',
                                            transition: 'border-color 0.15s',
                                            '@media (hover: hover) and (pointer: fine)': { '&:hover': { borderColor: 'text.main' } },
                                        }}
                                    >
                                        <Typography variant="body2" noWrap>
                                            {typeCustom.length ? typeCustom.join(', ') : 'Tags'}
                                        </Typography>
                                        <ArrowDropDownIcon fontSize="small" sx={{ color: 'text.main' }} />
                                    </Box>
                                )}
                            />
                            </Box>
                        </Box>
                        <RatingInput value={rating} onChange={setRating} />
                        <InputBox
                            label="Enter text..."
                            fullWidth
                            multiline
                            rows={isStacked ? 4 : 6}
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                        />
                    </Box>


                </Box>

            </DialogContent>

            {/* Buttons sit outside the scrolling content so they stay pinned to the bottom (fullscreen on phones, long form). */}
            <DialogActions
                sx={{
                    flexShrink: 0,
                    gap: 1,
                    px: 2,
                    pt: 1.5,
                    pb: 2,
                    backgroundColor: theme.palette.bg.second,
                    borderTop: { xs: '1px solid', md: 'none' },
                    borderColor: 'divider',
                }}
            >
                {isOpenDialogEdit && (
                    <MainButton
                        onClick={() => handleDeleteItem(selectedItem)}
                        sx={{
                            flex: { xs: 1, sm: '0 0 auto' },
                            m: 0,
                            mr: { sm: 'auto' },
                            backgroundColor: 'danger.main',
                            color: 'danger.contrastText',
                            '@media (hover: hover) and (pointer: fine)': { ':hover': { backgroundColor: 'danger.dark', color: 'danger.contrastText' } },
                        }}
                    >
                        Delete
                    </MainButton>
                )}
                <MainButton onClick={handleCloseDialog} sx={{ flex: { xs: 1, sm: '0 0 auto' }, m: 0 }}>
                    Cancel
                </MainButton>
                <MainButton onClick={handleSubmit} disabled={isSaving} sx={{ flex: { xs: 1, sm: '0 0 auto' }, m: 0 }}>
                    {submitLabelRef.current}
                </MainButton>
            </DialogActions>
        </Dialog >

        {textPromptDialog}
        {watchedDialog}
        </>
    );
}

export default ItemSaveDialog; 