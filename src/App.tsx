import { useState, useEffect, useMemo, useRef } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  Play,
  Plus,
  Search,
  Sparkles,
  Heart,
  ListMusic,
  Disc3,
  Compass,
  Library,
  Award,
  X,
  Loader2,
  LogIn,
  User,
  RefreshCw,
} from "lucide-react";
import {
  ActiveTab,
  ListeningStats,
  MoodCategory,
  MoodPlaylistSuggestion,
  Playlist,
  SeasonKey,
  Track,
  TrackMood,
  UserProfile,
} from "./types";
import {
  INITIAL_PLAYLISTS,
  INITIAL_TRACKS,
  MOOD_OPTIONS,
  formatDuration,
} from "./data/catalog";
import { audioEngine } from "./utils/audioEngine";
import {
  SEASON_THEMES,
  detectCurrentSeason,
  formatTurkishDate,
  getTurkishDateParts,
} from "./utils/seasons";
import { CoverArt } from "./components/CoverArt";
import { TrackRow } from "./components/TrackRow";
import { PlaylistStudio } from "./components/PlaylistStudio";
import { PlayerBar } from "./components/PlayerBar";
import { AiAssistantPanel } from "./components/AiAssistantPanel";
import { ArtistView } from "./components/ArtistView";
import { LyricsDrawer } from "./components/LyricsDrawer";
import { ProfileView } from "./components/ProfileView";
import { AuthModal } from "./components/AuthModal";
import {
  AddCustomTrackModal,
  MoodGeneratorModal,
  NewPlaylistModal,
  TrackInspectorModal,
} from "./components/TrackModals";
import {
  auth,
  loadOrCreateGoogleProfile,
  sanitizeLibraryStateForFirestore,
  signInWithGoogle,
  signOutGoogle,
  syncFirestoreLibraryState,
  updateFirestoreUserProfile,
} from "./firebase";
import {
  apiUrl,
  fetchMusicSearchWithFallback,
  fetchNewReleasesWithFallback,
} from "./utils/api";

const LS_PLAYLISTS = "sonikstudyo_playlists_v3";
const LS_CUSTOM_TRACKS = "sonikstudyo_custom_tracks_v3";
const LS_LIKED_IDS = "sonikstudyo_liked_ids_v3";
const LS_STATS = "sonikstudyo_stats_v1";

const DEFAULT_STATS: ListeningStats = {
  totalSeconds: 0,
  trackSeconds: {},
  artistSeconds: {},
  moodSeconds: {},
  playedTrackIds: [],
  lyricsOpenedCount: 0,
  aiAskedCount: 0,
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Depolama kotası veya gizli sekme kısıtlamasını yoksay
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("discover");
  const [previousTab, setPreviousTab] = useState<ActiveTab>("discover");
  const [selectedArtist, setSelectedArtist] = useState<string | null>(null);
  const [season, setSeason] = useState<SeasonKey>(() => detectCurrentSeason());

  const [customTracks, setCustomTracks] = useState<Track[]>(() =>
    loadJson<Track[]>(LS_CUSTOM_TRACKS, [])
  );
  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    loadJson<Playlist[]>(LS_PLAYLISTS, INITIAL_PLAYLISTS)
  );
  const [likedIds, setLikedIds] = useState<string[]>(() =>
    loadJson<string[]>(LS_LIKED_IDS, ["yt-01", "yt-21", "yt-40"])
  );
  const [stats, setStats] = useState<ListeningStats>(() =>
    loadJson<ListeningStats>(LS_STATS, DEFAULT_STATS)
  );

  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    playlists[0]?.id ?? null
  );
  const [moodFilter, setMoodFilter] = useState<MoodCategory>("Tümü");
  const [searchQuery, setSearchQuery] = useState("");
  const [remoteSearchTracks, setRemoteSearchTracks] = useState<Track[]>([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [onlyLikedInCatalog, setOnlyLikedInCatalog] = useState(false);
  const [liveNewReleases, setLiveNewReleases] = useState<Track[]>([]);
  const [isRefreshingReleases, setIsRefreshingReleases] = useState(false);
  const [releasesUpdatedAt, setReleasesUpdatedAt] = useState<string | null>(null);
  const [releaseRegionFilter, setReleaseRegionFilter] = useState<"all" | "TR" | "Global">("all");
  const [showAllReleases, setShowAllReleases] = useState(false);

  const allTracks = useMemo(() => {
    const map = new Map<string, Track>();
    const seenTitleArtist = new Set<string>();
    const pushUnique = (t: Track) => {
      const key = `${t.title.toLowerCase()}::${t.artist.toLowerCase()}`;
      if (!map.has(t.id) && !seenTitleArtist.has(key)) {
        map.set(t.id, t);
        seenTitleArtist.add(key);
      }
    };
    for (const t of customTracks) pushUnique(t);
    for (const t of liveNewReleases) pushUnique(t);
    for (const t of INITIAL_TRACKS) pushUnique(t);
    return Array.from(map.values());
  }, [customTracks, liveNewReleases]);

  const playablePool = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of allTracks) map.set(t.id, t);
    for (const t of remoteSearchTracks) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    return Array.from(map.values());
  }, [allTracks, remoteSearchTracks]);

  const filteredNewReleases = useMemo(() => {
    if (releaseRegionFilter === "all") return liveNewReleases;
    return liveNewReleases.filter((t) => t.region === releaseRegionFilter);
  }, [liveNewReleases, releaseRegionFilter]);

  // Oynatıcı Durumu
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(
    INITIAL_TRACKS[0].id
  );
  const [queueIds, setQueueIds] = useState<string[]>(
    INITIAL_TRACKS.map((t) => t.id)
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [progressSec, setProgressSec] = useState(0);
  const [audioDurationSec, setAudioDurationSec] = useState(0);
  const [volume, setVolume] = useState(0.7);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);

  // Modallar, Sözler, Hesap & AI
  const [newPlaylistOpen, setNewPlaylistOpen] = useState(false);
  const [addTrackOpen, setAddTrackOpen] = useState(false);
  const [moodGenOpen, setMoodGenOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "register">("login");
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [inspectedTrack, setInspectedTrack] = useState<Track | null>(null);
  const [lyricsTrack, setLyricsTrack] = useState<Track | null>(null);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isHydratingFirestoreRef = useRef(false);
  const manualGoogleLoginRef = useRef(false);
  const lastSyncedCoreJsonRef = useRef("");
  const lastStatsSyncAtRef = useRef(0);
  const lastSyncedTotalSecondsRef = useRef(0);
  const latestLibraryRef = useRef({ playlists, likedIds, customTracks, stats });
  latestLibraryRef.current = { playlists, likedIds, customTracks, stats };

  const currentTrack = useMemo(
    () => playablePool.find((t) => t.id === currentTrackId) ?? null,
    [playablePool, currentTrackId]
  );

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === selectedPlaylistId) ?? null,
    [playlists, selectedPlaylistId]
  );

  const seasonTheme = SEASON_THEMES[season];
  const todayFormatted = useMemo(() => formatTurkishDate(), []);
  const dateParts = useMemo(() => getTurkishDateParts(), []);

  // LocalStorage senkronizasyonu
  useEffect(() => {
    saveJson(LS_PLAYLISTS, playlists);
  }, [playlists]);

  useEffect(() => {
    saveJson(LS_CUSTOM_TRACKS, customTracks);
  }, [customTracks]);

  useEffect(() => {
    saveJson(LS_LIKED_IDS, likedIds);
  }, [likedIds]);

  useEffect(() => {
    saveJson(LS_STATS, stats);
  }, [stats]);

  // Giriş yapmış kullanıcı verilerini sunucu ile senkronize et (yerel hesap)
  useEffect(() => {
    if (!authToken || !currentUser || currentUser.authProvider === "google") return;
    const timer = window.setTimeout(() => {
      void fetch(apiUrl("/api/profile/state"), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          playlists,
          likedIds,
          customTracks,
          stats,
        }),
      }).catch(() => undefined);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [authToken, currentUser?.id, currentUser?.authProvider, playlists, likedIds, customTracks, stats]);

  const buildCoreSyncKey = (lib: {
    playlists: Playlist[];
    likedIds: string[];
    customTracks: Track[];
    stats: ListeningStats;
  }) => {
    const clean = sanitizeLibraryStateForFirestore(lib);
    return JSON.stringify({
      playlists: clean.playlists,
      likedIds: clean.likedIds,
      customTracks: clean.customTracks,
      playedTrackIds: lib.stats.playedTrackIds,
      lyricsOpenedCount: lib.stats.lyricsOpenedCount,
      aiAskedCount: lib.stats.aiAskedCount,
    });
  };

  const applyCloudLibraryState = (
    state: {
      playlists?: unknown[];
      likedIds?: string[];
      customTracks?: unknown[];
      stats?: unknown;
    } | null
  ) => {
    const current = latestLibraryRef.current;
    if (!state) {
      lastSyncedCoreJsonRef.current = buildCoreSyncKey(current);
      lastStatsSyncAtRef.current = Date.now();
      lastSyncedTotalSecondsRef.current = current.stats.totalSeconds;
      return;
    }

    const nextPlaylists =
      Array.isArray(state.playlists) && state.playlists.length > 0
        ? (state.playlists as Playlist[])
        : current.playlists;
    const nextLikedIds = Array.isArray(state.likedIds)
      ? state.likedIds
      : current.likedIds;
    const nextCustomTracks = Array.isArray(state.customTracks)
      ? (state.customTracks as Track[])
      : current.customTracks;
    const nextStats =
      state.stats && typeof state.stats === "object"
        ? { ...DEFAULT_STATS, ...(state.stats as Partial<ListeningStats>) }
        : current.stats;

    if (Array.isArray(state.playlists) && state.playlists.length > 0) {
      setPlaylists(nextPlaylists);
    }
    if (Array.isArray(state.likedIds)) {
      setLikedIds(nextLikedIds);
    }
    if (Array.isArray(state.customTracks)) {
      setCustomTracks(nextCustomTracks);
    }
    if (state.stats && typeof state.stats === "object") {
      setStats(nextStats);
    }

    lastSyncedCoreJsonRef.current = buildCoreSyncKey({
      playlists: nextPlaylists,
      likedIds: nextLikedIds,
      customTracks: nextCustomTracks,
      stats: nextStats,
    });
    lastStatsSyncAtRef.current = Date.now();
    lastSyncedTotalSecondsRef.current = nextStats.totalSeconds;
  };

  // Firebase Google oturum durumunu dinle
  useEffect(() => {
    let unsubscribe = () => {};
    try {
      unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
        setFirebaseAuthReady(true);
        if (!fbUser) {
          setCurrentUser((prev) => (prev?.authProvider === "google" ? null : prev));
          return;
        }
        if (manualGoogleLoginRef.current) return;

        isHydratingFirestoreRef.current = true;
        try {
          const res = await loadOrCreateGoogleProfile(fbUser, latestLibraryRef.current);
          setAuthToken(null);
          setCurrentUser(res.user);
          applyCloudLibraryState(!res.isNewUser ? res.state : null);
        } catch (err) {
          console.error("Google oturumu yüklenemedi:", err);
        } finally {
          isHydratingFirestoreRef.current = false;
        }
      });
    } catch {
      setFirebaseAuthReady(true);
    }
    return () => unsubscribe();
  }, []);

  // Google kullanıcısının çalma listelerini, beğenilerini ve etkileşimlerini Firestore ile senkronize et (2s debounce)
  useEffect(() => {
    if (
      !firebaseAuthReady ||
      !currentUser ||
      currentUser.authProvider !== "google" ||
      isHydratingFirestoreRef.current
    ) {
      return;
    }

    const coreKey = buildCoreSyncKey({
      playlists,
      likedIds,
      customTracks,
      stats,
    });
    if (coreKey === lastSyncedCoreJsonRef.current) return;

    const timer = window.setTimeout(() => {
      if (isHydratingFirestoreRef.current) return;
      const snapshot = latestLibraryRef.current;
      const latestCoreKey = buildCoreSyncKey(snapshot);
      if (latestCoreKey === lastSyncedCoreJsonRef.current) return;

      void syncFirestoreLibraryState(currentUser.id, snapshot)
        .then(() => {
          lastSyncedCoreJsonRef.current = latestCoreKey;
          lastStatsSyncAtRef.current = Date.now();
          lastSyncedTotalSecondsRef.current = snapshot.stats.totalSeconds;
        })
        .catch(() => undefined);
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [
    firebaseAuthReady,
    currentUser?.id,
    currentUser?.authProvider,
    playlists,
    likedIds,
    customTracks,
    stats.playedTrackIds,
    stats.lyricsOpenedCount,
    stats.aiAskedCount,
  ]);

  // Dinleme süresi istatistiğini oynatma sırasında en fazla 30 saniyede bir Firestore'a kaydet (kota dostu)
  useEffect(() => {
    if (
      !firebaseAuthReady ||
      !currentUser ||
      currentUser.authProvider !== "google" ||
      isHydratingFirestoreRef.current
    ) {
      return;
    }

    if (isPlaying) {
      const interval = window.setInterval(() => {
        if (isHydratingFirestoreRef.current) return;
        const snapshot = latestLibraryRef.current;
        if (snapshot.stats.totalSeconds === lastSyncedTotalSecondsRef.current) return;
        void syncFirestoreLibraryState(currentUser.id, snapshot)
          .then(() => {
            lastStatsSyncAtRef.current = Date.now();
            lastSyncedTotalSecondsRef.current = snapshot.stats.totalSeconds;
          })
          .catch(() => undefined);
      }, 30000);
      return () => window.clearInterval(interval);
    }

    const now = Date.now();
    const snapshot = latestLibraryRef.current;
    if (
      snapshot.stats.totalSeconds > lastSyncedTotalSecondsRef.current &&
      now - lastStatsSyncAtRef.current >= 10000
    ) {
      void syncFirestoreLibraryState(currentUser.id, snapshot)
        .then(() => {
          lastStatsSyncAtRef.current = Date.now();
          lastSyncedTotalSecondsRef.current = snapshot.stats.totalSeconds;
        })
        .catch(() => undefined);
    }
  }, [firebaseAuthReady, currentUser?.id, currentUser?.authProvider, isPlaying]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  const openAuth = (mode: "login" | "register" = "login") => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = (payload: {
    token: string;
    user: UserProfile;
    state: {
      playlists?: unknown[];
      likedIds?: string[];
      customTracks?: unknown[];
      stats?: unknown;
    } | null;
    isNewUser: boolean;
  }) => {
    if (currentUser?.authProvider === "google") {
      void signOutGoogle().catch(() => undefined);
    }
    setAuthToken(payload.token);
    setCurrentUser({ ...payload.user, authProvider: "local" });

    if (!payload.isNewUser && payload.state) {
      if (Array.isArray(payload.state.playlists) && payload.state.playlists.length > 0) {
        setPlaylists(payload.state.playlists as Playlist[]);
      }
      if (Array.isArray(payload.state.likedIds)) {
        setLikedIds(payload.state.likedIds);
      }
      if (Array.isArray(payload.state.customTracks)) {
        setCustomTracks(payload.state.customTracks as Track[]);
      }
      if (payload.state.stats && typeof payload.state.stats === "object") {
        setStats({
          ...DEFAULT_STATS,
          ...(payload.state.stats as Partial<ListeningStats>),
        });
      }
    }

    showToast(
      payload.isNewUser
        ? `Hoş geldin ${payload.user.displayName}, profilin oluşturuldu!`
        : `Tekrar hoş geldin, ${payload.user.displayName}!`
    );
  };

  const handleGoogleSignIn = async () => {
    manualGoogleLoginRef.current = true;
    isHydratingFirestoreRef.current = true;
    try {
      const fbUser = await signInWithGoogle();
      const res = await loadOrCreateGoogleProfile(fbUser, latestLibraryRef.current);
      setAuthToken(null);
      setCurrentUser(res.user);
      applyCloudLibraryState(!res.isNewUser ? res.state : null);
      showToast(
        res.isNewUser
          ? `Hoş geldin ${res.user.displayName}, Google profilin oluşturuldu!`
          : `Google ile hoş geldin, ${res.user.displayName}!`
      );
    } finally {
      manualGoogleLoginRef.current = false;
      isHydratingFirestoreRef.current = false;
    }
  };

  const handleLogout = async () => {
    if (currentUser?.authProvider === "google") {
      try {
        await signOutGoogle();
      } catch {
        // yoksay
      }
    }
    setAuthToken(null);
    setCurrentUser(null);
    lastSyncedCoreJsonRef.current = "";
    showToast("Hesaptan çıkış yapıldı.");
  };

  const handleUpdateProfile = async (updates: {
    displayName: string;
    bio: string;
    favoriteMood: TrackMood;
  }) => {
    if (currentUser?.authProvider === "google") {
      try {
        await updateFirestoreUserProfile(currentUser.id, updates);
        setCurrentUser((prev) =>
          prev
            ? {
                ...prev,
                displayName: updates.displayName.trim() || prev.displayName,
                bio: updates.bio.trim(),
                favoriteMood: updates.favoriteMood,
              }
            : prev
        );
        showToast("Profil bilgilerin güncellendi.");
        return;
      } catch {
        showToast("Profil güncellenemedi.");
        throw new Error("Profil güncellenemedi.");
      }
    }

    if (!authToken) return;
    const res = await fetch(apiUrl("/api/profile"), {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error || "Profil güncellenemedi.");
      throw new Error(data?.error || "Profil güncellenemedi.");
    }
    setCurrentUser({ ...data.user, authProvider: "local" });
    showToast("Profil bilgilerin güncellendi.");
  };

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3000);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  // Gerçek dinleme süresi & istatistik takibi
  useEffect(() => {
    if (!isPlaying || !currentTrack) return;

    const timer = window.setInterval(() => {
      setStats((prev) => {
        const playedSet = prev.playedTrackIds.includes(currentTrack.id)
          ? prev.playedTrackIds
          : [...prev.playedTrackIds, currentTrack.id];
        return {
          ...prev,
          totalSeconds: prev.totalSeconds + 1,
          trackSeconds: {
            ...prev.trackSeconds,
            [currentTrack.id]: (prev.trackSeconds[currentTrack.id] ?? 0) + 1,
          },
          artistSeconds: {
            ...prev.artistSeconds,
            [currentTrack.artist]:
              (prev.artistSeconds[currentTrack.artist] ?? 0) + 1,
          },
          moodSeconds: {
            ...prev.moodSeconds,
            [currentTrack.mood]: (prev.moodSeconds[currentTrack.mood] ?? 0) + 1,
          },
          playedTrackIds: playedSet,
        };
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isPlaying, currentTrack?.id]);

  // Yeni Çıkan Şarkıları Otomatik Yükleme ve Periyodik Güncelleme
  const loadNewReleases = async (forceRefresh = false) => {
    setIsRefreshingReleases(true);
    try {
      const data = await fetchNewReleasesWithFallback(forceRefresh);
      if (Array.isArray(data.tracks) && data.tracks.length > 0) {
        setLiveNewReleases(data.tracks);
        if (data.updatedAt) {
          setReleasesUpdatedAt(
            new Date(data.updatedAt).toLocaleTimeString("tr-TR", {
              hour: "2-digit",
              minute: "2-digit",
            })
          );
        }
      }
    } catch {
      // sessizce yoksay, otomatik yeniden dene
    } finally {
      setIsRefreshingReleases(false);
    }
  };

  useEffect(() => {
    void loadNewReleases(false);
    const intervalId = window.setInterval(() => {
      void loadNewReleases(true);
    }, 10 * 60 * 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  // Canlı Çevrimiçi Şarkı Arama
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setRemoteSearchTracks([]);
      setIsSearchingRemote(false);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearchingRemote(true);
      setSearchError(null);
      try {
        const tracks = await fetchMusicSearchWithFallback(q, controller.signal);
        setRemoteSearchTracks(tracks);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setSearchError(
          err instanceof Error ? err.message : "Çevrimiçi arama yapılamadı."
        );
      } finally {
        setIsSearchingRemote(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  // Ses Motoru Yönetimi
  useEffect(() => {
    audioEngine.setVolume(volume, muted);
  }, [volume, muted]);

  const handleNextTrack = () => {
    if (queueIds.length === 0) return;
    if (shuffle && queueIds.length > 1) {
      const candidates = queueIds.filter((id) => id !== currentTrackId);
      const nextId =
        candidates[Math.floor(Math.random() * candidates.length)] ?? queueIds[0];
      setCurrentTrackId(nextId);
      setProgressSec(0);
      setAudioDurationSec(0);
      setIsPlaying(true);
      return;
    }
    const idx = queueIds.indexOf(currentTrackId ?? "");
    const nextIdx = idx === -1 ? 0 : (idx + 1) % queueIds.length;
    setCurrentTrackId(queueIds[nextIdx]);
    setProgressSec(0);
    setAudioDurationSec(0);
    setIsPlaying(true);
  };

  useEffect(() => {
    audioEngine.setCallbacks({
      onTimeUpdate: (curr, dur) => {
        setProgressSec(curr);
        if (dur > 0) setAudioDurationSec(dur);
      },
      onLoadingChange: (loading) => {
        setIsAudioLoading(loading);
      },
      onEnded: () => {
        if (repeat && currentTrack) {
          audioEngine.seek(0);
          audioEngine.play(currentTrack);
        } else {
          handleNextTrack();
        }
      },
      onError: (msg) => {
        setIsPlaying(false);
        setIsAudioLoading(false);
        showToast(msg);
      },
    });
  }, [repeat, currentTrack?.id, queueIds, shuffle]);

  useEffect(() => {
    if (isPlaying && currentTrack) {
      audioEngine.play(currentTrack);
    } else {
      audioEngine.pause();
    }
  }, [isPlaying, currentTrack?.id]);

  const ensureTrackStored = (track: Track) => {
    if (!allTracks.some((t) => t.id === track.id)) {
      setCustomTracks((prev) => {
        if (prev.some((t) => t.id === track.id)) return prev;
        return [track, ...prev];
      });
    }
  };

  const mergeDiscoveredTracks = (tracks: Track[]) => {
    setCustomTracks((prev) => {
      const existingIds = new Set([
        ...INITIAL_TRACKS.map((t) => t.id),
        ...prev.map((t) => t.id),
      ]);
      const fresh = tracks.filter((t) => !existingIds.has(t.id));
      if (fresh.length === 0) return prev;
      return [...fresh, ...prev];
    });
  };

  const playTrack = async (track: Track, customQueue?: string[]) => {
    let targetTrack = track;

    if (!targetTrack.audioUrl) {
      try {
        const candidates = await fetchMusicSearchWithFallback(
          `${targetTrack.artist} ${targetTrack.title}`
        );
        const norm = (s: string) =>
          s
            .toLowerCase()
            .replace(/ğ/g, "g")
            .replace(/ü/g, "u")
            .replace(/ş/g, "s")
            .replace(/ı/g, "i")
            .replace(/ö/g, "o")
            .replace(/ç/g, "c")
            .replace(/[^a-z0-9\s]/g, " ");
        const wantTitle = norm(targetTrack.title);
        const wantWords = wantTitle.split(/\s+/).filter((w) => w.length >= 2);
        const wantArtistFirst = norm(targetTrack.artist).split(/\s+/)[0] || "";
        const hit = candidates.find((c) => {
          const ct = norm(c.title);
          const ca = norm(c.artist);
          const titleOk =
            wantWords.length === 0 || wantWords.some((w) => ct.includes(w));
          const artistOk = !wantArtistFirst || ca.includes(wantArtistFirst);
          return titleOk && artistOk;
        });
        if (hit?.audioUrl) {
          targetTrack = {
            ...targetTrack,
            audioUrl: hit.audioUrl,
            coverUrl: targetTrack.coverUrl || hit.coverUrl,
          };
          setCustomTracks((prev) =>
            prev.map((t) => (t.id === targetTrack.id ? targetTrack : t))
          );
        }
      } catch {
        // devam et
      }
    }

    ensureTrackStored(targetTrack);
    if (customQueue && customQueue.length > 0) {
      setQueueIds(customQueue);
    }
    if (currentTrackId === targetTrack.id) {
      setIsPlaying((prev) => !prev);
    } else {
      setCurrentTrackId(targetTrack.id);
      setProgressSec(0);
      setAudioDurationSec(0);
      setIsPlaying(true);
    }
  };

  const handleTogglePlay = () => {
    if (!currentTrack) return;
    setIsPlaying((prev) => !prev);
  };

  const handlePrevTrack = () => {
    if (queueIds.length === 0) return;
    if (progressSec > 4) {
      audioEngine.seek(0);
      setProgressSec(0);
      return;
    }
    const idx = queueIds.indexOf(currentTrackId ?? "");
    const prevIdx =
      idx <= 0 ? queueIds.length - 1 : (idx - 1) % queueIds.length;
    setCurrentTrackId(queueIds[prevIdx]);
    setProgressSec(0);
    setAudioDurationSec(0);
    setIsPlaying(true);
  };

  const toggleLike = (trackId: string) => {
    const found = playablePool.find((t) => t.id === trackId);
    if (found) ensureTrackStored(found);
    setLikedIds((prev) =>
      prev.includes(trackId)
        ? prev.filter((id) => id !== trackId)
        : [...prev, trackId]
    );
  };

  const handleOpenLyrics = (track: Track) => {
    setLyricsTrack(track);
    setLyricsOpen(true);
    setStats((prev) => ({
      ...prev,
      lyricsOpenedCount: prev.lyricsOpenedCount + 1,
    }));
  };

  const handleSelectArtist = (artistName: string) => {
    if (activeTab !== "artist") {
      setPreviousTab(activeTab);
    }
    setSelectedArtist(artistName);
    setSearchQuery("");
    setActiveTab("artist");
  };

  // Çalma Listesi CRUD İşlemleri
  const handleCreatePlaylist = (
    name: string,
    description: string,
    mood: TrackMood
  ) => {
    const newPl: Playlist = {
      id: `pl-${Date.now()}`,
      name,
      description,
      mood,
      trackIds: [],
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setPlaylists((prev) => [newPl, ...prev]);
    setSelectedPlaylistId(newPl.id);
    setActiveTab("playlists");
    showToast(`"${name}" çalma listesi oluşturuldu.`);
  };

  const handleDeletePlaylist = (id: string) => {
    setPlaylists((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (selectedPlaylistId === id) {
        setSelectedPlaylistId(next[0]?.id ?? null);
      }
      return next;
    });
    showToast("Çalma listesi silindi.");
  };

  const handleUpdatePlaylist = (
    id: string,
    name: string,
    description: string
  ) => {
    setPlaylists((prev) =>
      prev.map((p) => (p.id === id ? { ...p, name, description } : p))
    );
    showToast("Çalma listesi güncellendi.");
  };

  const handleAddTrackToPlaylist = (playlistId: string, trackId: string) => {
    const found = playablePool.find((t) => t.id === trackId);
    if (found) ensureTrackStored(found);

    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        if (pl.trackIds.includes(trackId)) return pl;
        return { ...pl, trackIds: [...pl.trackIds, trackId] };
      })
    );
    const targetPl = playlists.find((p) => p.id === playlistId);
    if (targetPl) {
      showToast(`Parça "${targetPl.name}" listesine eklendi.`);
    }
  };

  const handleRemoveTrackFromPlaylist = (
    playlistId: string,
    trackId: string
  ) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? { ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) }
          : pl
      )
    );
  };

  const handleMoveTrackInPlaylist = (
    playlistId: string,
    index: number,
    direction: "up" | "down"
  ) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const target = direction === "up" ? index - 1 : index + 1;
        if (target < 0 || target >= pl.trackIds.length) return pl;
        const nextIds = [...pl.trackIds];
        [nextIds[index], nextIds[target]] = [nextIds[target], nextIds[index]];
        return { ...pl, trackIds: nextIds };
      })
    );
  };

  const handlePlayPlaylist = (playlist: Playlist) => {
    if (playlist.trackIds.length === 0) return;
    const first = playablePool.find((t) => t.id === playlist.trackIds[0]);
    if (!first) return;
    setQueueIds(playlist.trackIds);
    setCurrentTrackId(first.id);
    setProgressSec(0);
    setAudioDurationSec(0);
    setIsPlaying(true);
  };

  const handleAddCustomTrack = async (track: Track) => {
    let enriched = track;
    try {
      const tracks = await fetchMusicSearchWithFallback(
        `${track.title} ${track.artist}`
      );
      const hit = tracks[0] ?? null;
      if (hit) {
        enriched = {
          ...track,
          audioUrl: hit.audioUrl || track.audioUrl,
          coverUrl: hit.coverUrl || track.coverUrl,
        };
      }
    } catch {
      // devam et
    }
    setCustomTracks((prev) => [enriched, ...prev]);
    showToast(`"${enriched.title}" kataloğa eklendi.`);
  };

  const handleSaveMoodPlaylist = (suggestion: MoodPlaylistSuggestion) => {
    const validIds = suggestion.selectedTrackIds.filter((id) =>
      allTracks.some((t) => t.id === id)
    );
    const finalIds =
      validIds.length > 0
        ? validIds
        : allTracks.slice(0, 5).map((t) => t.id);

    const allowedMoods: TrackMood[] = [
      "Odaklanma",
      "Melankolik",
      "Gece Sürüşü",
      "Enerjik",
      "Sakin",
    ];
    const matchedMood =
      allowedMoods.find(
        (m) => m.toLowerCase() === suggestion.suggestedMoodTag.toLowerCase()
      ) ?? "Odaklanma";

    const firstCover = allTracks.find((t) => t.id === finalIds[0])?.coverUrl;

    const newPl: Playlist = {
      id: `pl-ai-${Date.now()}`,
      name: suggestion.playlistTitle || "Ruh Hali Akışı",
      description: suggestion.playlistDescription,
      mood: matchedMood,
      trackIds: finalIds,
      createdAt: new Date().toISOString().slice(0, 10),
      coverUrl: firstCover,
    };

    setPlaylists((prev) => [newPl, ...prev]);
    setSelectedPlaylistId(newPl.id);
    setActiveTab("playlists");
    handlePlayPlaylist(newPl);
    showToast(`"${newPl.name}" listesi kaydedildi ve çalınıyor.`);
  };

  const handleAskAssistant = (prompt: string) => {
    setPendingAiPrompt(prompt);
    if (window.innerWidth < 1280) {
      setActiveTab("assistant");
    }
  };

  const combinedSearchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const localMatches = allTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        t.mood.toLowerCase().includes(q)
    );

    const seenKeys = new Set(
      localMatches.map(
        (t) => `${t.title.toLowerCase()}|${t.artist.toLowerCase()}`
      )
    );
    const merged = [...localMatches];

    for (const remote of remoteSearchTracks) {
      const key = `${remote.title.toLowerCase()}|${remote.artist.toLowerCase()}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        merged.push(remote);
      }
    }
    return merged;
  }, [searchQuery, allTracks, remoteSearchTracks]);

  const discoverTracks = useMemo(() => {
    if (moodFilter === "Tümü") return allTracks;
    return allTracks.filter((t) => t.mood === moodFilter);
  }, [allTracks, moodFilter]);

  const catalogTracks = useMemo(() => {
    const base = searchQuery.trim() ? combinedSearchResults : allTracks;
    return base.filter((t) => {
      if (onlyLikedInCatalog && !likedIds.includes(t.id)) return false;
      if (moodFilter !== "Tümü" && t.mood !== moodFilter) return false;
      return true;
    });
  }, [
    searchQuery,
    combinedSearchResults,
    allTracks,
    moodFilter,
    onlyLikedInCatalog,
    likedIds,
  ]);

  const featuredMixes = playlists.slice(0, 3);
  const trackMap = new Map(playablePool.map((t) => [t.id, t]));
  const isSearchActive = searchQuery.trim().length > 0;

  return (
    <div className="studio-canvas h-screen w-full flex flex-col overflow-hidden text-[#F2EFEB]">
      {/* 3 Bölgeli Üst Gezinti Çubuğu */}
      <header className="h-16 shrink-0 border-b border-white/[0.08] bg-[#040405]/90 backdrop-blur-md px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-3 sm:gap-5 lg:gap-8 z-30">
        {/* Bölge 1: Marka Adı */}
        <button
          type="button"
          onClick={() => {
            setActiveTab("discover");
            setSearchQuery("");
          }}
          className="text-base sm:text-lg font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none"
        >
          SonikStüdyo
        </button>

        {/* Bölge 2: Tek Satır Gezinti Bağlantıları */}
        <nav className="flex-1 min-w-0 h-full flex items-center justify-start sm:justify-center gap-3 sm:gap-5 md:gap-7 overflow-x-auto no-scrollbar px-1">
          {[
            { id: "discover" as ActiveTab, label: "Keşfet" },
            { id: "playlists" as ActiveTab, label: "Listelerim" },
            { id: "catalog" as ActiveTab, label: "Katalog" },
            { id: "profile" as ActiveTab, label: "Profilim" },
            { id: "assistant" as ActiveTab, label: "AI" },
          ].map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative h-full flex items-center px-0.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "text-white"
                    : "text-[#8E929C] hover:text-[#E5E7EB]"
                } ${item.id === "assistant" ? "xl:hidden" : ""}`}
              >
                {item.label}
                {active && (
                  <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#9E7358]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Bölge 3: Tek Ana Eylem Düğmesi */}
        <div className="shrink-0">
          {currentUser ? (
            <button
              type="button"
              onClick={() => setActiveTab("profile")}
              className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-xs font-semibold hover:bg-[#664330] transition-colors whitespace-nowrap shrink-0 max-w-[140px] sm:max-w-[170px]"
            >
              {currentUser.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 rounded-full object-cover shrink-0"
                />
              ) : (
                <User className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">{currentUser.displayName}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuth("login")}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-xs font-semibold hover:bg-[#664330] transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Giriş Yap</span>
            </button>
          )}
        </div>
      </header>

      {/* Ana Çalışma Alanı */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Sol Kenar Çubuğu */}
        <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-white/[0.07] bg-[#050506]/90">
          <div className="p-4 space-y-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab("discover");
                setOnlyLikedInCatalog(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === "discover"
                  ? "bg-white/[0.07] text-white"
                  : "text-[#8E929C] hover:text-white hover:bg-white/[0.03]"
              }`}
            >
              <Compass className="w-4 h-4 text-[#9E7358]" />
              <span>Keşfet</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("playlists")}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === "playlists"
                  ? "bg-white/[0.07] text-white"
                  : "text-[#8E929C] hover:text-white hover:bg-white/[0.03]"
              }`}
            >
              <ListMusic className="w-4 h-4 text-[#9E7358]" />
              <span>Çalma Listelerim</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOnlyLikedInCatalog(false);
                setActiveTab("catalog");
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === "catalog" && !onlyLikedInCatalog
                  ? "bg-white/[0.07] text-white"
                  : "text-[#8E929C] hover:text-white hover:bg-white/[0.03]"
              }`}
            >
              <Library className="w-4 h-4 text-[#9E7358]" />
              <span>Tüm Katalog</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOnlyLikedInCatalog(true);
                setActiveTab("catalog");
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === "catalog" && onlyLikedInCatalog
                  ? "bg-white/[0.07] text-white"
                  : "text-[#8E929C] hover:text-white hover:bg-white/[0.03]"
              }`}
            >
              <Heart className="w-4 h-4 text-[#9E7358]" />
              <span>Beğenilenler</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("profile")}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === "profile"
                  ? "bg-white/[0.07] text-white"
                  : "text-[#8E929C] hover:text-white hover:bg-white/[0.03]"
              }`}
            >
              <Award className="w-4 h-4 text-[#9E7358]" />
              <span>Profilim ve Armalar</span>
            </button>
          </div>

          <div className="px-4 pt-3 pb-2 border-t border-white/[0.06] flex items-center justify-between">
            <span className="text-xs font-medium text-[#7D828D]">
              Listelerim
            </span>
            <button
              type="button"
              onClick={() => setNewPlaylistOpen(true)}
              aria-label="Yeni çalma listesi"
              className="text-[#8E929C] hover:text-white p-1"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto studio-scroll px-3 space-y-0.5 pb-4">
            {playlists.map((pl) => {
              const selected =
                activeTab === "playlists" && selectedPlaylistId === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlaylistId(pl.id);
                    setActiveTab("playlists");
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-colors ${
                    selected
                      ? "bg-white/[0.07] text-white"
                      : "text-[#A1A6B3] hover:text-white hover:bg-white/[0.03]"
                  }`}
                >
                  <span className="text-xs font-medium truncate">
                    {pl.name}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[#6E737E] shrink-0">
                    {pl.trackIds.length}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="p-3 border-t border-white/[0.06] space-y-2">
            <button
              type="button"
              onClick={() => setAddTrackOpen(true)}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-white/[0.03] text-xs font-medium text-[#D5D8E0] hover:bg-white/[0.07] transition-colors"
            >
              <Disc3 className="w-3.5 h-3.5 text-[#9E7358]" />
              <span>Kataloğa Şarkı Ekle</span>
            </button>
            <button
              type="button"
              onClick={() =>
                currentUser ? setActiveTab("profile") : openAuth("register")
              }
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#140F0C] border border-[#7A523B]/40 text-xs font-medium text-[#E5D5C8] hover:bg-[#211712] transition-colors truncate"
            >
              <User className="w-3.5 h-3.5 text-[#B5896D] shrink-0" />
              <span className="truncate">
                {currentUser ? currentUser.displayName : "Profil Oluştur"}
              </span>
            </button>
          </div>
        </aside>

        {/* Merkez İçerik Alanı */}
        <main className="flex-1 min-w-0 overflow-y-auto studio-scroll">
          {activeTab === "assistant" ? (
            <div className="h-full xl:hidden">
              <AiAssistantPanel
                userName={currentUser?.displayName ?? null}
                currentTrack={currentTrack}
                activePlaylistName={activePlaylist?.name ?? null}
                catalogTracks={allTracks}
                pendingPrompt={pendingAiPrompt}
                onClearPendingPrompt={() => setPendingAiPrompt(null)}
                onOpenMoodGenerator={() => setMoodGenOpen(true)}
                onAiAsked={() =>
                  setStats((prev) => ({
                    ...prev,
                    aiAskedCount: prev.aiAskedCount + 1,
                  }))
                }
              />
            </div>
          ) : (
            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-7">
              {/* Belirgin Şarkı Arama Çubuğu */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#8E929C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (activeTab === "artist" || activeTab === "profile") {
                        setActiveTab("discover");
                      }
                    }}
                    placeholder="Şarkı, sanatçı, albüm veya tür ara (ör. Duman, Tarkan, The Weeknd, Ezhel)..."
                    aria-label="Şarkı veya sanatçı ara"
                    className="w-full pl-10 pr-20 py-2.5 rounded-xl bg-[#070709] border border-white/12 text-sm text-white placeholder:text-[#6E737E] focus:outline-none focus:border-[#7A523B] transition-colors"
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                    {isSearchingRemote && (
                      <Loader2 className="w-4 h-4 text-[#9E7358] animate-spin" />
                    )}
                    {isSearchActive && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="Aramayı temizle"
                        className="p-1 rounded-md text-[#8E929C] hover:text-white"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setAddTrackOpen(true)}
                  className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-white/12 bg-white/[0.04] text-xs font-medium text-[#E5E7EB] hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-[#9E7358]" />
                  <span>Şarkı Ekle</span>
                </button>
              </div>

              {/* KEŞFET GÖRÜNÜMÜ */}
              {activeTab === "discover" && (
                <>
                  {isSearchActive ? (
                    <section className="space-y-4">
                      <div className="flex items-center justify-between gap-4">
                        <h2 className="text-lg font-semibold text-white">
                          "{searchQuery.trim()}" için Arama Sonuçları (
                          {combinedSearchResults.length})
                        </h2>
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          className="text-xs font-medium text-[#8E929C] hover:text-white"
                        >
                          Keşfet'e Dön
                        </button>
                      </div>

                      {searchError && (
                        <div className="text-xs text-[#F87171] px-1">
                          {searchError}
                        </div>
                      )}

                      {combinedSearchResults.length === 0 &&
                      !isSearchingRemote ? (
                        <div className="rounded-xl border border-white/[0.08] bg-[#08080A] p-10 text-center">
                          <p className="text-sm text-[#8E929C] mb-3">
                            Eşleşen şarkı bulunamadı. Farklı bir sanatçı veya
                            parça adı deneyebilirsin.
                          </p>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-2 divide-y divide-white/[0.04]">
                          {combinedSearchResults.map((track, idx) => (
                            <TrackRow
                              key={track.id}
                              index={idx}
                              track={track}
                              isCurrent={currentTrackId === track.id}
                              isPlaying={isPlaying}
                              isLiked={likedIds.includes(track.id)}
                              playlists={playlists}
                              onPlay={(t) =>
                                void playTrack(
                                  t,
                                  combinedSearchResults.map((item) => item.id)
                                )
                              }
                              onToggleLike={toggleLike}
                              onAddToPlaylist={handleAddTrackToPlaylist}
                              onInspect={setInspectedTrack}
                              onOpenLyrics={handleOpenLyrics}
                              onSelectArtist={handleSelectArtist}
                            />
                          ))}
                        </div>
                      )}
                    </section>
                  ) : (
                    <>
                      {/* Mevsimsel Split Stüdyo Hero Alanı */}
                      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch rounded-xl border border-white/[0.08] bg-[#08080A]/90 overflow-hidden">
                        <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                              <p className="text-xs font-medium text-[#9E7358]">
                                {seasonTheme.label} Seansı · {todayFormatted}
                              </p>

                              <div className="flex items-center gap-1">
                                {(Object.keys(SEASON_THEMES) as SeasonKey[]).map(
                                  (sk) => (
                                    <button
                                      key={sk}
                                      type="button"
                                      onClick={() => setSeason(sk)}
                                      className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                                        season === sk
                                          ? "bg-[#3A271D] text-white"
                                          : "text-[#7D828D] hover:text-white"
                                      }`}
                                    >
                                      {SEASON_THEMES[sk].label}
                                    </button>
                                  )
                                )}
                              </div>
                            </div>

                            <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight leading-[1.15] [text-wrap:balance]">
                              {seasonTheme.title}
                            </h1>
                            <p className="text-sm text-[#A1A6B3] mt-3 leading-relaxed max-w-md">
                              {seasonTheme.subtitle}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setMoodGenOpen(true)}
                              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-sm font-semibold hover:bg-[#664330] transition-colors whitespace-nowrap"
                            >
                              <Sparkles className="w-4 h-4" />
                              <span>Ruh Haline Göre Liste Kur</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const seasonalTracks = allTracks.filter(
                                  (t) => t.mood === seasonTheme.recommendedMood
                                );
                                const pool =
                                  seasonalTracks.length > 0
                                    ? seasonalTracks
                                    : allTracks;
                                if (pool[0]) {
                                  void playTrack(
                                    pool[0],
                                    pool.map((t) => t.id)
                                  );
                                }
                              }}
                              className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/15 bg-white/[0.04] text-sm font-medium text-white hover:bg-white/[0.08] transition-colors whitespace-nowrap"
                            >
                              <Play className="w-4 h-4 fill-current" />
                              <span>{seasonTheme.label} Akışını Çal</span>
                            </button>
                          </div>
                        </div>

                        <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-full bg-[#040405] overflow-hidden">
                          <img
                            src={seasonTheme.heroImage}
                            alt={`${seasonTheme.label} - ${seasonTheme.sceneTag}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/20 lg:bg-gradient-to-r lg:from-[#08080A] lg:via-[#08080A]/25 lg:to-black/25" />

                          {/* Fotoğraf Üzerinde Tarih ve Mevsim Atmosferi */}
                          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex items-end justify-between gap-4 bg-gradient-to-t from-black/90 via-black/55 to-transparent">
                            <div>
                              <div className="text-xs font-medium text-[#B5896D] mb-0.5">
                                {seasonTheme.label} · {seasonTheme.sceneTag}
                              </div>
                              <div className="flex items-baseline gap-2.5">
                                <span className="text-3xl sm:text-4xl font-display font-bold font-mono-tabular text-white leading-none">
                                  {dateParts.day}
                                </span>
                                <div className="leading-tight">
                                  <div className="text-sm sm:text-base font-semibold text-white">
                                    {dateParts.monthYear}
                                  </div>
                                  <div className="text-xs text-[#C8C3BE]">
                                    {dateParts.weekday}
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="text-right text-[11px] font-mono-tabular text-[#D4C7BC]">
                              {todayFormatted}
                            </div>
                          </div>
                        </div>
                      </section>

                      {/* Öne Çıkan Çalma Listeleri */}
                      <section className="space-y-4">
                        <div className="flex items-center justify-between gap-4">
                          <h2 className="text-lg font-semibold text-white">
                            Kürasyon ve Listelerin
                          </h2>
                          <button
                            type="button"
                            onClick={() => setActiveTab("playlists")}
                            className="text-xs font-medium text-[#A1A6B3] hover:text-white transition-colors"
                          >
                            Tümünü Yönet
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          {featuredMixes.map((pl) => {
                            const plDuration = pl.trackIds.reduce(
                              (sum, id) =>
                                sum + (trackMap.get(id)?.durationSec ?? 0),
                              0
                            );
                            return (
                              <div
                                key={pl.id}
                                className="group rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-4 hover:border-[#7A523B]/60 transition-colors flex flex-col justify-between gap-4"
                              >
                                <div className="flex items-start gap-3.5">
                                  <CoverArt
                                    src={
                                      pl.coverUrl ??
                                      trackMap.get(pl.trackIds[0])?.coverUrl
                                    }
                                    title={pl.name}
                                    sizeClass="w-16 h-16"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="text-[11px] text-[#8E929C]">
                                      {pl.mood}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedPlaylistId(pl.id);
                                        setActiveTab("playlists");
                                      }}
                                      className="text-base font-semibold text-white hover:text-[#B5896D] transition-colors truncate block w-full text-left"
                                    >
                                      {pl.name}
                                    </button>
                                    <p className="text-xs text-[#8E929C] line-clamp-2 mt-1">
                                      {pl.description}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                                  <span className="text-xs font-mono-tabular text-[#7D828D]">
                                    {pl.trackIds.length} parça ·{" "}
                                    {formatDuration(plDuration)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handlePlayPlaylist(pl)}
                                    disabled={pl.trackIds.length === 0}
                                    aria-label={`${pl.name} listesini çal`}
                                    className="w-8 h-8 rounded-full bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] flex items-center justify-center hover:bg-[#664330] transition-colors disabled:opacity-35"
                                  >
                                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>

                      {/* Otomatik Güncellenen Yeni Çıkan Müzikler */}
                      <section className="space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <h2 className="text-lg font-semibold text-white">
                              Yeni Çıkanlar ve Güncel Hit'ler
                            </h2>
                            <p className="text-xs text-[#8E929C] mt-0.5">
                              Otomatik güncellenen Türkiye ve dünya listeleri
                              {releasesUpdatedAt
                                ? ` · Son güncelleme ${releasesUpdatedAt}`
                                : ""}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070709] border border-white/[0.07]">
                              {(
                                [
                                  { key: "all", label: "Tümü" },
                                  { key: "TR", label: "Türkiye" },
                                  { key: "Global", label: "Global" },
                                ] as const
                              ).map((tab) => (
                                <button
                                  key={tab.key}
                                  type="button"
                                  onClick={() => setReleaseRegionFilter(tab.key)}
                                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                    releaseRegionFilter === tab.key
                                      ? "bg-[#3A271D] text-white"
                                      : "text-[#8E929C] hover:text-white"
                                  }`}
                                >
                                  {tab.label}
                                </button>
                              ))}
                            </div>

                            {filteredNewReleases.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  void playTrack(
                                    filteredNewReleases[0],
                                    filteredNewReleases.map((t) => t.id)
                                  )
                                }
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] text-xs font-medium hover:bg-[#664330] transition-colors whitespace-nowrap shrink-0"
                              >
                                <Play className="w-3 h-3 fill-current" />
                                <span>Tümünü Çal</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => void loadNewReleases(true)}
                              disabled={isRefreshingReleases}
                              aria-label="Yeni müzikleri güncelle"
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-[#D5D8E0] hover:bg-white/[0.08] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 text-[#9E7358] ${
                                  isRefreshingReleases ? "animate-spin" : ""
                                }`}
                              />
                              <span>Yenile</span>
                            </button>
                          </div>
                        </div>

                        {isRefreshingReleases && filteredNewReleases.length === 0 ? (
                          <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-8 flex items-center justify-center gap-2 text-xs text-[#8E929C]">
                            <Loader2 className="w-4 h-4 animate-spin text-[#9E7358]" />
                            <span>Yeni çıkan müzikler yükleniyor...</span>
                          </div>
                        ) : filteredNewReleases.length === 0 ? (
                          <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-6 text-center text-xs text-[#8E929C]">
                            Güncel listeler şu an alınamadı. Yenile düğmesine basarak tekrar deneyebilirsin.
                          </div>
                        ) : (
                          <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-2 divide-y divide-white/[0.04]">
                            {(showAllReleases
                              ? filteredNewReleases
                              : filteredNewReleases.slice(0, 8)
                            ).map((track, idx) => (
                              <TrackRow
                                key={track.id}
                                index={idx}
                                track={track}
                                isCurrent={currentTrackId === track.id}
                                isPlaying={isPlaying}
                                isLiked={likedIds.includes(track.id)}
                                playlists={playlists}
                                onPlay={(t) =>
                                  void playTrack(
                                    t,
                                    filteredNewReleases.map((item) => item.id)
                                  )
                                }
                                onToggleLike={toggleLike}
                                onAddToPlaylist={handleAddTrackToPlaylist}
                                onInspect={setInspectedTrack}
                                onOpenLyrics={handleOpenLyrics}
                                onSelectArtist={handleSelectArtist}
                              />
                            ))}
                            {filteredNewReleases.length > 8 && (
                              <div className="pt-2 pb-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => setShowAllReleases((v) => !v)}
                                  className="text-xs font-medium text-[#B5896D] hover:text-white transition-colors py-1 px-3"
                                >
                                  {showAllReleases
                                    ? "Daha Az Göster"
                                    : `Tümünü Göster (${filteredNewReleases.length})`}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </section>

                      {/* Ruh Hali Filtresi ve Geniş Şarkı Listesi */}
                      <section className="space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <h2 className="text-lg font-semibold text-white">
                            Popüler Parçalar ({discoverTracks.length})
                          </h2>

                          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070709] border border-white/[0.07] overflow-x-auto studio-scroll">
                            {MOOD_OPTIONS.map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setMoodFilter(m)}
                                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                  moodFilter === m
                                    ? "bg-[#3A271D] text-white"
                                    : "text-[#8E929C] hover:text-white"
                                }`}
                              >
                                {m}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-2 divide-y divide-white/[0.04]">
                          {discoverTracks.map((track, idx) => (
                            <TrackRow
                              key={track.id}
                              index={idx}
                              track={track}
                              isCurrent={currentTrackId === track.id}
                              isPlaying={isPlaying}
                              isLiked={likedIds.includes(track.id)}
                              playlists={playlists}
                              onPlay={(t) =>
                                void playTrack(
                                  t,
                                  discoverTracks.map((item) => item.id)
                                )
                              }
                              onToggleLike={toggleLike}
                              onAddToPlaylist={handleAddTrackToPlaylist}
                              onInspect={setInspectedTrack}
                              onOpenLyrics={handleOpenLyrics}
                              onSelectArtist={handleSelectArtist}
                            />
                          ))}
                        </div>
                      </section>
                    </>
                  )}
                </>
              )}

              {/* ÇALMA LİSTELERİM GÖRÜNÜMÜ */}
              {activeTab === "playlists" && (
                <PlaylistStudio
                  playlists={playlists}
                  selectedPlaylistId={selectedPlaylistId}
                  tracks={playablePool}
                  currentTrackId={currentTrackId}
                  isPlaying={isPlaying}
                  likedIds={likedIds}
                  onSelectPlaylist={setSelectedPlaylistId}
                  onOpenNewPlaylist={() => setNewPlaylistOpen(true)}
                  onOpenMoodGenerator={() => setMoodGenOpen(true)}
                  onDeletePlaylist={handleDeletePlaylist}
                  onUpdatePlaylist={handleUpdatePlaylist}
                  onPlayPlaylist={handlePlayPlaylist}
                  onPlayTrack={(t, q) => void playTrack(t, q)}
                  onToggleLike={toggleLike}
                  onAddTrackToPlaylist={handleAddTrackToPlaylist}
                  onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
                  onMoveTrackInPlaylist={handleMoveTrackInPlaylist}
                  onInspectTrack={setInspectedTrack}
                  onOpenLyrics={handleOpenLyrics}
                  onSelectArtist={handleSelectArtist}
                />
              )}

              {/* KATALOG GÖRÜNÜMÜ */}
              {activeTab === "catalog" && (
                <section className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
                    <div>
                      <h1 className="text-2xl font-bold text-white">
                        {onlyLikedInCatalog
                          ? "Beğenilen Parçalar"
                          : "Müzik Kataloğu"}
                      </h1>
                      <p className="text-sm text-[#8E929C] mt-1">
                        YouTube Music seçkisi ve canlı aramadan gelen tüm
                        parçaları buradan inceleyip listelerine ekleyebilirsin.
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setOnlyLikedInCatalog((prev) => !prev)}
                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                          onlyLikedInCatalog
                            ? "border-[#7A523B] bg-[#523526]/40 text-[#F7F1EB]"
                            : "border-white/12 bg-white/[0.04] text-[#D5D8E0] hover:bg-white/[0.08]"
                        }`}
                      >
                        <Heart className="w-3.5 h-3.5" />
                        <span>Beğenilenler</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070709] border border-white/[0.07] overflow-x-auto studio-scroll">
                    {MOOD_OPTIONS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMoodFilter(m)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          moodFilter === m
                            ? "bg-[#3A271D] text-white"
                            : "text-[#8E929C] hover:text-white"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  {catalogTracks.length === 0 ? (
                    <div className="rounded-xl border border-white/[0.08] bg-[#08080A] p-10 text-center">
                      <p className="text-sm text-[#8E929C] mb-4">
                        Arama kriterlerinize uygun parça bulunamadı.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setMoodFilter("Tümü");
                          setOnlyLikedInCatalog(false);
                        }}
                        className="px-4 py-2 rounded-lg bg-white/[0.06] text-xs font-medium text-white hover:bg-white/[0.1]"
                      >
                        Filtreleri Temizle
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-white/[0.08] bg-[#08080A]/90 p-2 divide-y divide-white/[0.04]">
                      {catalogTracks.map((track, idx) => (
                        <TrackRow
                          key={track.id}
                          index={idx}
                          track={track}
                          isCurrent={currentTrackId === track.id}
                          isPlaying={isPlaying}
                          isLiked={likedIds.includes(track.id)}
                          playlists={playlists}
                          onPlay={(t) =>
                            void playTrack(
                              t,
                              catalogTracks.map((item) => item.id)
                            )
                          }
                          onToggleLike={toggleLike}
                          onAddToPlaylist={handleAddTrackToPlaylist}
                          onInspect={setInspectedTrack}
                          onOpenLyrics={handleOpenLyrics}
                          onSelectArtist={handleSelectArtist}
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* SANATÇI / GRUP GÖRÜNÜMÜ */}
              {activeTab === "artist" && selectedArtist && (
                <ArtistView
                  artistName={selectedArtist}
                  localTracks={playablePool}
                  currentTrackId={currentTrackId}
                  isPlaying={isPlaying}
                  likedIds={likedIds}
                  playlists={playlists}
                  onBack={() => setActiveTab(previousTab)}
                  onPlayTrack={(t, q) => void playTrack(t, q)}
                  onToggleLike={toggleLike}
                  onAddToPlaylist={handleAddTrackToPlaylist}
                  onInspectTrack={setInspectedTrack}
                  onOpenLyrics={handleOpenLyrics}
                  onAskAiAboutArtist={(name) =>
                    handleAskAssistant(
                      `${name} grubunun/sanatçısının müzik tarzını, öne çıkan albümlerini, gitar/prodüksiyon dokusunu ve en sevilen şarkılarını samimi bir şekilde anlatır mısın?`
                    )
                  }
                  onMergeDiscoveredTracks={mergeDiscoveredTracks}
                />
              )}

              {/* PROFİLİM VE ARMALAR GÖRÜNÜMÜ */}
              {activeTab === "profile" && (
                <ProfileView
                  user={currentUser}
                  stats={stats}
                  playlists={playlists}
                  tracks={playablePool}
                  onPlayTrack={(t) => void playTrack(t)}
                  onSelectArtist={handleSelectArtist}
                  onOpenAuth={openAuth}
                  onGoogleSignIn={handleGoogleSignIn}
                  onLogout={() => void handleLogout()}
                  onUpdateProfile={handleUpdateProfile}
                />
              )}
            </div>
          )}
        </main>

        {/* Sağ Sabit AI Paneli (Masaüstü Geniş Ekranlar) */}
        <div className="hidden xl:block w-[390px] shrink-0 h-full">
          <AiAssistantPanel
            userName={currentUser?.displayName ?? null}
            currentTrack={currentTrack}
            activePlaylistName={activePlaylist?.name ?? null}
            catalogTracks={allTracks}
            pendingPrompt={pendingAiPrompt}
            onClearPendingPrompt={() => setPendingAiPrompt(null)}
            onOpenMoodGenerator={() => setMoodGenOpen(true)}
            onAiAsked={() =>
              setStats((prev) => ({
                ...prev,
                aiAskedCount: prev.aiAskedCount + 1,
              }))
            }
          />
        </div>
      </div>

      {/* Bildirim Şeridi */}
      {toastMessage && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#120F0E] border border-[#7A523B]/60 text-xs font-medium text-[#F5EDE6] shadow-2xl">
          {toastMessage}
        </div>
      )}

      {/* Alt Kalıcı Oynatıcı Çubuğu */}
      <PlayerBar
        track={currentTrack}
        isPlaying={isPlaying}
        isLoadingAudio={isAudioLoading}
        progressSec={progressSec}
        audioDurationSec={audioDurationSec}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeat={repeat}
        onTogglePlay={handleTogglePlay}
        onNext={handleNextTrack}
        onPrev={handlePrevTrack}
        onSeek={(sec) => {
          audioEngine.seek(sec);
          setProgressSec(sec);
        }}
        onVolumeChange={(vol) => {
          setVolume(vol);
          if (vol > 0 && muted) setMuted(false);
        }}
        onToggleMute={() => setMuted((prev) => !prev)}
        onToggleShuffle={() => setShuffle((prev) => !prev)}
        onToggleRepeat={() => setRepeat((prev) => !prev)}
        onOpenLyrics={handleOpenLyrics}
        onSelectArtist={handleSelectArtist}
        onAskAboutTrack={(track) =>
          handleAskAssistant(
            `"${track.title}" (${track.artist}, ${track.genre}, ${track.bpm} BPM, ${track.musicalKey}) parçasının müzikal karakteri, üretim tekniği ve hangi ruh haline hitap ettiği hakkında sohbet edelim mi?`
          )
        }
      />

      {/* Şarkı Sözleri Çekmecesi */}
      <LyricsDrawer
        track={lyricsTrack}
        open={lyricsOpen}
        onClose={() => setLyricsOpen(false)}
        onSelectArtist={handleSelectArtist}
        onAskAiLyrics={(track, lyrics) => {
          const snippet = lyrics ? lyrics.slice(0, 500) : "";
          handleAskAssistant(
            snippet
              ? `"${track.title}" (${track.artist}) şarkısının sözlerindeki duyguyu, alt metni ve hikayeyi benimle samimi bir şekilde yorumlar mısın?\n\nSözlerden bir bölüm:\n${snippet}`
              : `"${track.title}" (${track.artist}) parçasının sözleri, hikayesi ve müzikal havası hakkında neler söyleyebilirsin?`
          );
        }}
      />

      {/* Modallar */}
      <NewPlaylistModal
        open={newPlaylistOpen}
        onClose={() => setNewPlaylistOpen(false)}
        onCreate={handleCreatePlaylist}
      />

      <AddCustomTrackModal
        open={addTrackOpen}
        onClose={() => setAddTrackOpen(false)}
        onAddTrack={(t) => void handleAddCustomTrack(t)}
      />

      <TrackInspectorModal
        track={inspectedTrack}
        onClose={() => setInspectedTrack(null)}
        onAskAssistant={handleAskAssistant}
      />

      <MoodGeneratorModal
        open={moodGenOpen}
        tracks={allTracks}
        onClose={() => setMoodGenOpen(false)}
        onSaveGeneratedPlaylist={handleSaveMoodPlaylist}
      />

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        currentLocalState={{ playlists, likedIds, customTracks, stats }}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        onGoogleSignIn={handleGoogleSignIn}
      />
    </div>
  );
}
