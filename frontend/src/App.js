import React, { useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes } from "react-router-dom";
import Header from './components/Header/Header'
import Footer from './components/Footer'
import ScrollToTopButton from './components/Buttons/ScrollToTopButton'
import { ThemeProvider } from "@mui/material";
import { getTheme } from "./theme/theme";

import HomePage from "./pages/Home/HomePage";
import RegistrationForm from "./pages/Auth/RegistrationForm";
import LoginForm from "./pages/Auth/LoginForm";
import NotFound from "./pages/NotFound";
import MoviePage from "./pages/Movie/MoviePage";
import TVPage from "./pages/TV/TVPage";
import ActorPage from "./pages/Info/ActorPage";
import CrewPage from "./pages/Info/CrewPage";
import CompanyPage from "./pages/Info/CompanyPage";
import GenrePage from "./pages/Info/GenrePage";
import ListPage from "./pages/List/ListPage";
import ProfilePage from "./pages/Profile/ProfilePage";
import UpdatesPage from "./pages/Updates/UpdatesPage";
import StatsPage from "./pages/Stats/StatsPage";
import { useSelector, useDispatch } from "react-redux";
import { fetchAuthMe } from "./redux/slices/AuthSlice";
import { fetchSaved, clearSaved, hydrateSaved } from "./redux/slices/SavedSlice";
import { SAVED_CHANGED_EVENT } from "./axios";
import { setMode, setLanguage, setDateFormat } from "./redux/slices/ConfigSlice";
import { isDateFormat } from "./utils/dateFormats";
import ContainerCustom from './components/_customMUI/ContainerCustom';
import CenteredState from './components/CenteredState'
import SyncStatus from './components/SyncStatus'
import { kvGet, kvSet } from './utils/idb'
import { setSyncUser } from './utils/sync'
import { syncAired } from './utils/airedSync'
import { getTmdbLanguage } from './utils/languages'
import useScrollRestoration from './hooks/useScrollRestoration'

function App() {
  const dispatch = useDispatch();
  useScrollRestoration();

  useEffect(() => {
    dispatch(fetchAuthMe())
  }, [dispatch]);

  const authData = useSelector((state) => state.auth.data);
  const isChecking = useSelector((state) => state.auth.isChecking);

  // Sync theme and language from the profile once per user (the server is the source of truth after login),
  // not on every authData change: any profile update would otherwise reset them to stale values.
  const syncedUserId = useRef(null);
  useEffect(() => {
    if (!authData) { syncedUserId.current = null; return; }
    if (syncedUserId.current === authData._id) return;
    syncedUserId.current = authData._id;
    if (authData.themeMode) dispatch(setMode(authData.themeMode));
    if (authData.language) dispatch(setLanguage(authData.language));
  }, [authData, dispatch]);

  const language = useSelector((state) => state.config.language);
  const languageRef = useRef(language);
  languageRef.current = language;

  // Saved-items index: status of each movie/tv. Loaded after login, refreshed on every item change
  // (axios fires an event).
  const isAuth = Boolean(authData);
  const userId = authData?._id;

  // Unsent changes go out under the logged-in account only
  useEffect(() => {
    setSyncUser(userId);
  }, [userId]);

  useEffect(() => {
    if (!isAuth) {
      dispatch(clearSaved());
      return;
    }

    let cancelled = false;
    let retryTimer = null;
    let airedTimer = null;
    const key = `saved:${userId}`;

    // The index is also kept on disk: the last known one shows while the server wakes up. If the server doesn't
    // answer, retry a few times (about a minute covers a cold start).
    kvGet(key).then((saved) => {
      if (!cancelled && saved) dispatch(hydrateSaved(saved));
    });
    const load = (attempt = 0) => {
      dispatch(fetchSaved())
        .unwrap()
        .then((fresh) => {
          kvSet(key, fresh);
          // Later, so it doesn't compete with the page's own requests
          clearTimeout(airedTimer);
          if (!cancelled) airedTimer = setTimeout(() => syncAired(userId, fresh, getTmdbLanguage(languageRef.current)), 5000);
        })
        .catch(() => {
          if (!cancelled && attempt < 8) retryTimer = setTimeout(() => load(attempt + 1), 8000);
        });
    };
    load();

    // Batch several requests in a row (e.g. move + update) into one refresh.
    let timer = null;
    const onChanged = () => {
      clearTimeout(timer);
      timer = setTimeout(() => load(), 300);
    };
    window.addEventListener(SAVED_CHANGED_EVENT, onChanged);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(retryTimer);
      clearTimeout(airedTimer);
      window.removeEventListener(SAVED_CHANGED_EVENT, onChanged);
    };
  }, [isAuth, userId, dispatch]);

  const { mode, dateFormat } = useSelector((state) => state.config);

  // Date format: the server wins after login; if it differs (another device), apply it and remount pages.
  // A change from the profile doesn't reach here: authData is updated together with the store.
  const [remountKey, setRemountKey] = useState(0);
  useEffect(() => {
    const serverFormat = authData?.dateFormat;
    if (!isDateFormat(serverFormat) || serverFormat === dateFormat) return;
    dispatch(setDateFormat(serverFormat));
    setRemountKey((key) => key + 1);
  }, [authData?.dateFormat]); // eslint-disable-line react-hooks/exhaustive-deps

  const theme = React.useMemo(() => getTheme(mode), [mode]);

  // Phone system bars match the header and the bottom nav
  const barColor = theme.palette.bg.second;
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', barColor);
    // The bottom bar of the installed app takes its color from the manifest only
    document.querySelector('link[rel="manifest"]')
      ?.setAttribute('href', `${process.env.PUBLIC_URL}/${mode === 'dark' ? 'manifest-dark' : 'manifest'}.json`);
  }, [barColor, mode]);

  return (
    <ThemeProvider theme={theme}>
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <Header
          mode={mode}
        />
        {/* Offset = real height of the fixed header (published by Header); 80px is a fallback until measured. */}
        <main style={{ flex: "1 1 auto", backgroundColor: theme.palette.bg.main, paddingTop: "var(--header-height, 80px)" }}>
          <ContainerCustom paddingY bgcolor="bg.main">
            {isChecking ? (
              // Wait for the auth check so pages don't flash "log in" on reload.
              <CenteredState minHeight={300} loading />
            ) : (
            <Routes key={remountKey}>
              <Route path="/" element={<HomePage />} />
              <Route path="/movie/:id" element={<MoviePage />} />
              <Route path="/user/movie/:id" element={<MoviePage isSaved />} />
              <Route path="/tv/:id" element={<TVPage />} />
              <Route path="/user/tv/:id" element={<TVPage isSaved />} />
              <Route path="/actor/:id" element={<ActorPage />} />
              <Route path="/crew/:id" element={<CrewPage />} />
              <Route path="/company/:id" element={<CompanyPage />} />
              <Route path="/genre/:id" element={<GenrePage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/updates" element={<UpdatesPage />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="/list" element={<ListPage />} />
              <Route path="/folders/*" element={<Navigate to="/list" replace />} />
              <Route path="/register" element={<RegistrationForm />} />
              <Route path="/login" element={<LoginForm />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            )}
          </ContainerCustom>
        </main>
        <Footer />
        <ScrollToTopButton />
        <SyncStatus />
      </div>
    </ThemeProvider >
  )
}

export default App