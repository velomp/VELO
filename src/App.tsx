import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Hls from 'hls.js';
import {
  Compass,
  Search,
  Heart,
  HardDrive,
  ListMusic,
  SlidersHorizontal,
  Plus,
  Link2,
  Play,
  Shuffle,
  ChevronLeft,
  Trash2,
  Disc3,
  UserRound,
  AlertCircle,
  Loader2,
  Check,
  Pencil,
  Menu,
  X,
  AudioLines,
} from 'lucide-react';
import type {
  Album,
  AppView,
  Artist,
  AudioSettings,
  CustomThemePreset,
  Playlist,
  RepeatMode,
  ThemeSettings,
  Track,
} from './types/music';
import {
  applyThemeToDocument,
  type CoverPalette,
  DEFAULT_COVER_ART,
  DEFAULT_THEME_SETTINGS,
  extractCoverPaletteFromImage,
} from './lib/theme';
import {
  hasStorageReadFailure,
  hasStoredKey,
  loadCustomLyricsMap,
  loadCustomPresets,
  loadListeningHistory,
  loadPlaybackState,
  loadPlaylists,
  loadSavedAlbums,
  loadAudioSettings,
  loadSavedArtists,
  loadSavedSongs,
  loadThemeSettings,
  loadVolume,
  MAX_CUSTOM_PRESETS,
  parseLocalFileName,
  saveAudioSettings,
  saveCustomLyricsMap,
  saveCustomPresets,
  saveListeningHistory,
  savePlaybackState,
  savePlaylists,
  saveSavedAlbums,
  saveSavedArtists,
  saveSavedSongs,
  saveThemeSettings,
  saveVolume,
  STORAGE_KEYS,
  type ListeningEntry,
} from './lib/storage';
import {
  clearAudioCache,
  clearCustomBackground,
  deleteLocalTrack,
  getAudioCacheStats,
  getCachedAudioBlobForTrack,
  getCustomBackground,
  getLocalAudioBlob,
  getMirroredValue,
  listCachedAudioIds,
  listLocalTracks,
  saveCachedAudioBlob,
  saveCustomBackground,
  saveLocalAudioFile,
  saveMirroredValue,
  type AudioCacheStats,
} from './lib/localDb';
import { serializeCacheBackup, type VeloCacheBackup } from './lib/backup';
import { audioEngine, DEFAULT_AUDIO_SETTINGS } from './lib/audioEngine';
import { buildDailyMixes, type DailyMix } from './lib/mixes';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { GlassDisplacementFilters } from './components/GlassDisplacementFilters';
import { Artwork } from './components/Artwork';
import { TrackRow } from './components/TrackRow';
import { PlayerBar } from './components/PlayerBar';
import { QueueDrawer } from './components/QueueDrawer';
import { LyricsView } from './components/LyricsView';
import { VisualizerView } from './components/VisualizerView';
import { AudioStudioView } from './components/AudioStudioView';
import { CustomizeView } from './components/CustomizeView';
import { LocalFilesView } from './components/LocalFilesView';
import { ImportYouTubeModal } from './components/ImportYouTubeModal';
import { CreatePlaylistModal } from './components/CreatePlaylistModal';
import { AddToPlaylistModal } from './components/AddToPlaylistModal';
import { YouTubePlayerBridge } from './components/YouTubePlayerBridge';
import { VeloLogo } from './components/VeloLogo';
import { MixArtwork } from './components/MixCard';
import {
  HomeArtistCard,
  HomeSongCard,
  type ListenedArtistSummary,
} from './components/HomeCards';
import { areSameTrack, dedupeTrackList, pickPreferredTrack, splitArtistNames } from './lib/artists';
import { LanguageProvider, getTranslations } from './lib/i18n';

function deduplicateListeningHistory(entries: ListeningEntry[]): ListeningEntry[] {
  const sorted = [...entries].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
  const deduped: ListeningEntry[] = [];
  for (const entry of sorted) {
    if (!entry?.track?.id) continue;
    const matchIdx = deduped.findIndex((existing) => areSameTrack(existing.track, entry.track));
    if (matchIdx >= 0) {
      const current = deduped[matchIdx];
      deduped[matchIdx] = {
        track: pickPreferredTrack(current.track, entry.track),
        playCount: (current.playCount || 1) + (entry.playCount || 1),
        lastPlayedAt: Math.max(current.lastPlayedAt || 0, entry.lastPlayedAt || 0),
      };
    } else {
      deduped.push(entry);
    }
  }
  return deduped;
}

const NAV_ITEMS: Array<{
  id: 'discover' | 'search' | 'library' | 'local' | 'playlists' | 'audio' | 'customize';
  icon: typeof Compass;
}> = [
  { id: 'discover', icon: Compass },
  { id: 'search', icon: Search },
  { id: 'library', icon: Heart },
  { id: 'local', icon: HardDrive },
  { id: 'playlists', icon: ListMusic },
  { id: 'audio', icon: AudioLines },
  { id: 'customize', icon: SlidersHorizontal },
];

export default function App() {
  // Persisted state
  const [settings, setSettings] = useState<ThemeSettings>(() => loadThemeSettings());
  const [customPresets, setCustomPresets] = useState<CustomThemePreset[]>(() => loadCustomPresets());
  const t = useMemo(() => getTranslations(settings.language), [settings.language]);
  const tRef = useRef(t);
  tRef.current = t;
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => loadAudioSettings());
  const storageHydratedRef = useRef(false);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [savedSongs, setSavedSongs] = useState<Track[]>(() => loadSavedSongs());
  const [savedAlbums, setSavedAlbums] = useState<Album[]>(() => loadSavedAlbums());
  const [savedArtists, setSavedArtists] = useState<Artist[]>(() => loadSavedArtists());
  const [playlists, setPlaylists] = useState<Playlist[]>(() => loadPlaylists());
  const [listeningHistory, setListeningHistory] = useState<ListeningEntry[]>(() =>
    deduplicateListeningHistory(loadListeningHistory())
  );
  const [artistPhotos, setArtistPhotos] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('vespera_artist_photos_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
    } catch {
      return {};
    }
  });
  const artistPhotoRequestedRef = useRef<Set<string>>(new Set());
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [customLyricsMap, setCustomLyricsMap] = useState<Record<string, string>>(() =>
    loadCustomLyricsMap()
  );

  // Navigation
  const [view, setView] = useState<AppView>('discover');
  const [historyStack, setHistoryStack] = useState<AppView[]>([]);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [libraryTab, setLibraryTab] = useState<'songs' | 'albums' | 'artists' | 'playlists'>('songs');
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [selectedArtistId, setSelectedArtistId] = useState<string | null>(null);

  // Modals & toast
  const [showImportYtModal, setShowImportYtModal] = useState(false);
  const [showCreatePlModal, setShowCreatePlModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [editingPlaylistName, setEditingPlaylistName] = useState(false);
  const [playlistNameDraft, setPlaylistNameDraft] = useState('');

  // Catalog state
  const [trendingAudius, setTrendingAudius] = useState<Track[]>([]);
  const [featuredSongs, setFeaturedSongs] = useState<Track[]>([]);
  const [featuredAlbums, setFeaturedAlbums] = useState<Album[]>([]);
  const [loadingTrending, setLoadingTrending] = useState(true);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchTab, setSearchTab] = useState<
    'all' | 'spotify' | 'ytmusic' | 'youtube' | 'audius' | 'itunes' | 'albums' | 'artists'
  >('all');
  const [searchResults, setSearchResults] = useState<{
    tracks: Track[];
    spotifyTracks: Track[];
    audiusTracks: Track[];
    youtubeTracks: Track[];
    ytmusicTracks: Track[];
    albums: Album[];
    artists: Artist[];
  }>({
    tracks: [],
    spotifyTracks: [],
    audiusTracks: [],
    youtubeTracks: [],
    ytmusicTracks: [],
    albums: [],
    artists: [],
  });
  const [searching, setSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Detail views state
  const [albumDetail, setAlbumDetail] = useState<{ album: Album | null; tracks: Track[] } | null>(null);
  const [loadingAlbum, setLoadingAlbum] = useState(false);
  const [artistDetail, setArtistDetail] = useState<{
    artist: Artist | null;
    tracks: Track[];
    albums: Album[];
  } | null>(null);
  const [loadingArtist, setLoadingArtist] = useState(false);

  // Local import state
  const [importingLocal, setImportingLocal] = useState(false);

  // Player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const localObjectUrlRef = useRef<string | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const resolvedTrackCacheRef = useRef<
    Map<
      string,
      | { source: 'soundcloud' | 'audius'; soundcloudId?: string; streamUrl: string; duration: number }
      | { source: 'youtube'; youtubeId: string; duration: number }
    >
  >(new Map());
  const audioSettingsRef = useRef<AudioSettings>(audioSettings);
  audioSettingsRef.current = audioSettings;
  const localYouTubeAudioRef = useRef(false);
  const [canInstallYtDlp, setCanInstallYtDlp] = useState(false);
  const [installingYtDlp, setInstallingYtDlp] = useState(false);
  const [isAudioBuffering, setIsAudioBuffering] = useState(false);
  const isAudioBufferingRef = useRef(false);
  isAudioBufferingRef.current = isAudioBuffering;
  const capabilitiesPromiseRef = useRef<Promise<void> | null>(null);
  const ytAudioFailedIdsRef = useRef<Set<string>>(new Set());
  const ytAudioAltAttemptedTrackRef = useRef<string | null>(null);
  const ytEmbedFailedIdsRef = useRef<Set<string>>(new Set());
  const ytAltInFlightRef = useRef<Set<string>>(new Set());
  const wantPlayRef = useRef(false);
  const audioLoadingRef = useRef(false);
  const stallRetryRef = useRef<{ trackId: string; count: number }>({ trackId: '', count: 0 });
  const deferredCacheTimerRef = useRef<number | null>(null);
  const cachingInFlightRef = useRef<Set<string>>(new Set());
  const cachedObjectUrlRef = useRef<string | null>(null);
  const playRequestIdRef = useRef(0);
  const initialPlaybackRef = useRef(loadPlaybackState());
  const pendingResumeRef = useRef<{ trackId: string; time: number } | null>(
    initialPlaybackRef.current && initialPlaybackRef.current.currentTime > 0
      ? {
          trackId: initialPlaybackRef.current.track.id,
          time: initialPlaybackRef.current.currentTime,
        }
      : null
  );
  const pendingAudioSeekRef = useRef<number | null>(null);
  const lastManualSeekRef = useRef<{ time: number; at: number } | null>(null);
  const lastSavedPlaybackAtRef = useRef(0);
  const [cacheStats, setCacheStats] = useState<AudioCacheStats>({ count: 0, bytes: 0 });
  const [queue, setQueue] = useState<Track[]>(() => initialPlaybackRef.current?.queue || []);
  const radioModeRef = useRef(Boolean(initialPlaybackRef.current?.radioMode));
  const radioSeqRef = useRef(0);
  const pendingRadioPromiseRef = useRef<Promise<Track[]> | null>(null);
  const radioSeenIdsRef = useRef<Set<string>>(new Set());
  const radioSeenKeysRef = useRef<Set<string>>(new Set());
  const [currentTrack, setCurrentTrack] = useState<Track | null>(
    () => initialPlaybackRef.current?.track || null
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState<number>(
    () => initialPlaybackRef.current?.currentTime || 0
  );
  const [duration, setDuration] = useState<number>(
    () => initialPlaybackRef.current?.duration || 0
  );
  const [volume, setVolume] = useState<number>(() => loadVolume());
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [ytSeekRequest, setYtSeekRequest] = useState<{ time: number; seq: number } | null>(null);
  const [audioPopoverOpen, setAudioPopoverOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [playlistModalTrack, setPlaylistModalTrack] = useState<Track | null>(null);
  const [coverPalette, setCoverPalette] = useState<CoverPalette | null>(null);
  const [lyricsCoverOnly, setLyricsCoverOnly] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  const navigateTo = useCallback(
    (next: AppView) => {
      setHistoryStack((prev) => (next !== view ? [...prev.slice(-10), view] : prev));
      setView(next);
      setMobileNavOpen(false);
    },
    [view]
  );

  const goBack = useCallback(() => {
    setHistoryStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      setView(target);
      return prev.slice(0, -1);
    });
  }, []);

  // Coalesce high-frequency updates (e.g., native color picker / slider drags) to one frame
  const pendingSettingsPatchRef = useRef<Partial<ThemeSettings>>({});
  const settingsRafRef = useRef<number | null>(null);

  const updateSettings = useCallback((patch: Partial<ThemeSettings>) => {
    Object.assign(pendingSettingsPatchRef.current, patch);
    if (settingsRafRef.current !== null) return;
    settingsRafRef.current = window.requestAnimationFrame(() => {
      settingsRafRef.current = null;
      const merged = pendingSettingsPatchRef.current;
      pendingSettingsPatchRef.current = {};
      setSettings((prev) => {
        let changed = false;
        for (const key of Object.keys(merged) as Array<keyof ThemeSettings>) {
          if (merged[key] !== prev[key]) {
            changed = true;
            break;
          }
        }
        return changed ? { ...prev, ...merged } : prev;
      });
    });
  }, []);

  useEffect(() => {
    return () => {
      if (settingsRafRef.current !== null) {
        window.cancelAnimationFrame(settingsRafRef.current);
      }
    };
  }, []);

  // Apply theme CSS variables immediately and debounce persistence (mirrored to IndexedDB)
  useEffect(() => {
    applyThemeToDocument(settings, coverPalette?.primary || null);
    const id = window.setTimeout(() => {
      saveThemeSettings(settings);
      if (storageHydratedRef.current && !hasStorageReadFailure(STORAGE_KEYS.theme)) {
        void saveMirroredValue('theme_settings', settings);
      }
    }, 120);
    return () => window.clearTimeout(id);
  }, [settings, coverPalette?.primary]);

  useEffect(() => {
    const hasItems = customPresets.length > 0;
    saveCustomPresets(customPresets, storageHydratedRef.current && hasItems);
    if (
      storageHydratedRef.current &&
      (hasItems || !hasStorageReadFailure(STORAGE_KEYS.customPresets))
    ) {
      void saveMirroredValue('custom_presets', customPresets);
    }
  }, [customPresets]);

  useEffect(() => {
    saveAudioSettings(audioSettings);
    if (storageHydratedRef.current && !hasStorageReadFailure(STORAGE_KEYS.audio)) {
      void saveMirroredValue('audio_settings', audioSettings);
    }
    audioEngine.applyAudioSettings(audioSettings, audioRef.current);
  }, [audioSettings, currentTrack?.id, currentTrack?.streamUrl]);

  useEffect(() => {
    const hasItems = savedSongs.length > 0;
    saveSavedSongs(savedSongs, storageHydratedRef.current && hasItems);
    if (
      storageHydratedRef.current &&
      (hasItems || !hasStorageReadFailure(STORAGE_KEYS.savedSongs))
    ) {
      void saveMirroredValue('saved_songs', savedSongs);
    }
  }, [savedSongs]);

  useEffect(() => {
    const hasItems = savedAlbums.length > 0;
    saveSavedAlbums(savedAlbums, storageHydratedRef.current && hasItems);
    if (
      storageHydratedRef.current &&
      (hasItems || !hasStorageReadFailure(STORAGE_KEYS.savedAlbums))
    ) {
      void saveMirroredValue('saved_albums', savedAlbums);
    }
  }, [savedAlbums]);

  useEffect(() => {
    const hasItems = savedArtists.length > 0;
    saveSavedArtists(savedArtists, storageHydratedRef.current && hasItems);
    if (
      storageHydratedRef.current &&
      (hasItems || !hasStorageReadFailure(STORAGE_KEYS.savedArtists))
    ) {
      void saveMirroredValue('saved_artists', savedArtists);
    }
  }, [savedArtists]);

  useEffect(() => {
    const hasItems = playlists.length > 0;
    savePlaylists(playlists, storageHydratedRef.current && hasItems);
    if (
      storageHydratedRef.current &&
      (hasItems || !hasStorageReadFailure(STORAGE_KEYS.playlists))
    ) {
      void saveMirroredValue('playlists', playlists);
    }
  }, [playlists]);

  useEffect(() => {
    const hasItems = listeningHistory.length > 0;
    saveListeningHistory(listeningHistory, storageHydratedRef.current && hasItems);
    if (
      storageHydratedRef.current &&
      (hasItems || !hasStorageReadFailure(STORAGE_KEYS.history))
    ) {
      void saveMirroredValue('history', listeningHistory);
    }
  }, [listeningHistory]);

  useEffect(() => {
    saveVolume(volume);
  }, [volume]);

  useEffect(() => {
    const hasItems = Object.keys(customLyricsMap).length > 0;
    saveCustomLyricsMap(customLyricsMap, storageHydratedRef.current && hasItems);
    if (
      storageHydratedRef.current &&
      (hasItems || !hasStorageReadFailure(STORAGE_KEYS.customLyrics))
    ) {
      void saveMirroredValue('custom_lyrics', customLyricsMap);
    }
  }, [customLyricsMap]);

  // Load IndexedDB assets (local audio files, custom background) & recover mirrored state if localStorage was wiped/corrupted
  useEffect(() => {
    listLocalTracks().then(setLocalTracks).catch(() => {});
    getCustomBackground().then((bg) => {
      if (bg) setCustomBgUrl(bg);
    });

    let cancelled = false;
    (async () => {
      try {
        const [
          mTheme,
          mPresets,
          mAudio,
          mSongs,
          mAlbums,
          mArtists,
          mPlaylists,
          mHistory,
          mLyrics,
        ] = await Promise.all([
          getMirroredValue<ThemeSettings>('theme_settings'),
          getMirroredValue<CustomThemePreset[]>('custom_presets'),
          getMirroredValue<AudioSettings>('audio_settings'),
          getMirroredValue<Track[]>('saved_songs'),
          getMirroredValue<Album[]>('saved_albums'),
          getMirroredValue<Artist[]>('saved_artists'),
          getMirroredValue<Playlist[]>('playlists'),
          getMirroredValue<ListeningEntry[]>('history'),
          getMirroredValue<Record<string, string>>('custom_lyrics'),
        ]);
        if (cancelled) return;

        let recoveredCount = 0;

        if ((!hasStoredKey(STORAGE_KEYS.theme) || hasStorageReadFailure(STORAGE_KEYS.theme)) && mTheme && typeof mTheme === 'object') {
          const merged = { ...DEFAULT_THEME_SETTINGS, ...mTheme };
          saveThemeSettings(merged, true);
          setSettings(merged);
          recoveredCount += 1;
        } else if (!hasStorageReadFailure(STORAGE_KEYS.theme)) {
          void saveMirroredValue('theme_settings', settings);
        }

        if ((!hasStoredKey(STORAGE_KEYS.audio) || hasStorageReadFailure(STORAGE_KEYS.audio)) && mAudio && typeof mAudio === 'object') {
          const mergedAudio = { ...DEFAULT_AUDIO_SETTINGS, ...mAudio };
          saveAudioSettings(mergedAudio, true);
          setAudioSettings(mergedAudio);
          recoveredCount += 1;
        } else if (!hasStorageReadFailure(STORAGE_KEYS.audio)) {
          void saveMirroredValue('audio_settings', audioSettings);
        }

        if ((customPresets.length === 0 || hasStorageReadFailure(STORAGE_KEYS.customPresets)) && Array.isArray(mPresets) && mPresets.length > 0) {
          saveCustomPresets(mPresets, true);
          setCustomPresets(mPresets.slice(0, MAX_CUSTOM_PRESETS));
          recoveredCount += mPresets.length;
        } else if (customPresets.length > 0) {
          void saveMirroredValue('custom_presets', customPresets);
        }

        if ((savedSongs.length === 0 || hasStorageReadFailure(STORAGE_KEYS.savedSongs)) && Array.isArray(mSongs) && mSongs.length > 0) {
          saveSavedSongs(mSongs, true);
          setSavedSongs(mSongs);
          recoveredCount += mSongs.length;
        } else if (savedSongs.length > 0) {
          void saveMirroredValue('saved_songs', savedSongs);
        }

        if ((savedAlbums.length === 0 || hasStorageReadFailure(STORAGE_KEYS.savedAlbums)) && Array.isArray(mAlbums) && mAlbums.length > 0) {
          saveSavedAlbums(mAlbums, true);
          setSavedAlbums(mAlbums);
          recoveredCount += mAlbums.length;
        } else if (savedAlbums.length > 0) {
          void saveMirroredValue('saved_albums', savedAlbums);
        }

        if ((savedArtists.length === 0 || hasStorageReadFailure(STORAGE_KEYS.savedArtists)) && Array.isArray(mArtists) && mArtists.length > 0) {
          saveSavedArtists(mArtists, true);
          setSavedArtists(mArtists);
          recoveredCount += mArtists.length;
        } else if (savedArtists.length > 0) {
          void saveMirroredValue('saved_artists', savedArtists);
        }

        if ((playlists.length === 0 || hasStorageReadFailure(STORAGE_KEYS.playlists)) && Array.isArray(mPlaylists) && mPlaylists.length > 0) {
          savePlaylists(mPlaylists, true);
          setPlaylists(mPlaylists);
          recoveredCount += mPlaylists.length;
        } else if (playlists.length > 0) {
          void saveMirroredValue('playlists', playlists);
        }

        if ((listeningHistory.length === 0 || hasStorageReadFailure(STORAGE_KEYS.history)) && Array.isArray(mHistory) && mHistory.length > 0) {
          saveListeningHistory(mHistory, true);
          setListeningHistory(mHistory);
          recoveredCount += mHistory.length;
        } else if (listeningHistory.length > 0) {
          void saveMirroredValue('history', listeningHistory);
        }

        const localLyricsCount = Object.keys(customLyricsMap).length;
        const mirrorLyricsCount = mLyrics && typeof mLyrics === 'object' ? Object.keys(mLyrics).length : 0;
        if ((localLyricsCount === 0 || hasStorageReadFailure(STORAGE_KEYS.customLyrics)) && mLyrics && mirrorLyricsCount > 0) {
          saveCustomLyricsMap(mLyrics, true);
          setCustomLyricsMap(mLyrics);
          recoveredCount += mirrorLyricsCount;
        } else if (localLyricsCount > 0) {
          void saveMirroredValue('custom_lyrics', customLyricsMap);
        }

        if (recoveredCount > 0) {
          showToast(tRef.current.toasts.backupImported(recoveredCount));
        }
      } finally {
        if (!cancelled) {
          storageHydratedRef.current = true;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // Run once on mount for startup hydration/recovery
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Skip blocking /api/catalog/trending fetch on initial boot (Home shows recent songs & artists immediately)
  useEffect(() => {
    setLoadingTrending(false);
  }, []);

  // Extract two-tone dominant palette from current track cover (with CORS proxy fallback)
  useEffect(() => {
    if (!currentTrack?.artwork) {
      setCoverPalette(null);
      return;
    }
    let active = true;
    extractCoverPaletteFromImage(currentTrack.artwork).then((pal) => {
      if (active) setCoverPalette(pal);
    });
    return () => {
      active = false;
    };
  }, [currentTrack?.artwork]);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | null = null;
    const fetchCapabilities = (attempt: number) => {
      const p = fetch('/api/capabilities')
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            data: {
              localYouTubeAudio?: boolean;
              canInstallYtDlp?: boolean;
              pending?: boolean;
            } | null
          ) => {
            if (cancelled) return;
            if (data && typeof data.localYouTubeAudio === 'boolean') {
              localYouTubeAudioRef.current = data.localYouTubeAudio;
            }
            if (data && typeof data.canInstallYtDlp === 'boolean') {
              setCanInstallYtDlp(data.canInstallYtDlp);
            }
            if ((!data?.localYouTubeAudio || data?.pending) && attempt < 3) {
              retryTimer = window.setTimeout(() => fetchCapabilities(attempt + 1), 2500);
            }
          }
        )
        .catch(() => {
          if (!cancelled && attempt < 3) {
            retryTimer = window.setTimeout(() => fetchCapabilities(attempt + 1), 2500);
          }
        });
      if (attempt === 0) {
        capabilitiesPromiseRef.current = p;
      }
    };
    fetchCapabilities(0);
    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, []);

  // Gently pre-resolve the next unresolved track in the queue so skipping / auto-advance starts instantly
  useEffect(() => {
    if (!currentTrack || !isPlaying || queue.length < 2) return;
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    if (idx < 0 || idx + 1 >= queue.length) return;
    const nextTrack = queue[idx + 1];
    if (
      !nextTrack ||
      (nextTrack.source !== 'itunes' && nextTrack.source !== 'spotify') ||
      nextTrack.youtubeId ||
      nextTrack.soundcloudId ||
      resolvedTrackCacheRef.current.has(nextTrack.id)
    ) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          title: nextTrack.title,
          artist: nextTrack.artist,
          duration: String(nextTrack.duration || 0),
        });
        const res = await fetch(`/api/resolve-full-track?${params.toString()}`);
        if (cancelled || !res.ok) return;
        const match = (await res.json()) as {
          source?: string;
          soundcloudId?: string;
          streamUrl?: string;
          youtubeId?: string;
          duration?: number;
        };
        if (cancelled) return;
        if (
          (match.source === 'soundcloud' || match.source === 'audius') &&
          match.streamUrl
        ) {
          resolvedTrackCacheRef.current.set(nextTrack.id, {
            source: match.source,
            soundcloudId: match.soundcloudId,
            streamUrl: match.streamUrl,
            duration: match.duration || nextTrack.duration,
          });
        } else if (match.youtubeId) {
          resolvedTrackCacheRef.current.set(nextTrack.id, {
            source: 'youtube',
            youtubeId: match.youtubeId,
            duration: match.duration || nextTrack.duration,
          });
        }
      } catch {
        // ignore background prefetch errors
      }
    }, 1800);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [currentTrack?.id, isPlaying, queue]);

  // Load initial audio cache stats
  const refreshCacheStats = useCallback(async () => {
    const stats = await getAudioCacheStats();
    setCacheStats(stats);
  }, []);

  useEffect(() => {
    refreshCacheStats();
  }, [refreshCacheStats]);

  // Persist last playing song, queue, and exact second across restarts
  const playbackSnapshotRef = useRef({ currentTrack, queue, currentTime, duration });
  playbackSnapshotRef.current = { currentTrack, queue, currentTime, duration };

  const flushPlaybackState = useCallback(() => {
    const snap = playbackSnapshotRef.current;
    if (!snap.currentTrack) return;
    savePlaybackState({
      track: snap.currentTrack,
      queue: snap.queue,
      currentTime: snap.currentTime,
      duration: snap.duration,
      radioMode: radioModeRef.current,
      savedAt: Date.now(),
    });
    lastSavedPlaybackAtRef.current = Date.now();
  }, []);

  useEffect(() => {
    if (!currentTrack) return;
    flushPlaybackState();
  }, [currentTrack?.id, isPlaying, queue, flushPlaybackState]);

  useEffect(() => {
    if (!currentTrack) return;
    const now = Date.now();
    if (now - lastSavedPlaybackAtRef.current >= 2000) {
      flushPlaybackState();
    }
  }, [currentTime, currentTrack, flushPlaybackState]);

  useEffect(() => {
    const onHide = () => flushPlaybackState();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPlaybackState();
    };
    window.addEventListener('pagehide', onHide);
    window.addEventListener('beforeunload', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('beforeunload', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flushPlaybackState]);

  // Background-cache playable direct audio tracks AFTER playback is flowing so initial load never double-downloads
  const cacheTrackAudioInBackground = useCallback(
    (track: Track, url: string) => {
      if (
        !track?.id ||
        track.source === 'local' ||
        track.previewFallback ||
        !track.isFullStream ||
        !url ||
        url.startsWith('blob:') ||
        url.startsWith('data:') ||
        url.startsWith('/api/soundcloud/hls/') ||
        cachingInFlightRef.current.has(track.id)
      ) {
        return;
      }
      cachingInFlightRef.current.add(track.id);
      fetch(url)
        .then(async (res) => {
          if (!res.ok) return;
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html') || ct.includes('application/json') || ct.includes('mpegurl')) {
            return;
          }
          const blob = await res.blob();
          if (!blob || blob.size < 8192) return;
          const saved = await saveCachedAudioBlob(track, blob);
          if (saved) refreshCacheStats();
        })
        .catch(() => {})
        .finally(() => {
          cachingInFlightRef.current.delete(track.id);
        });
    },
    [refreshCacheStats]
  );

  const scheduleDeferredAudioCache = useCallback(
    (track: Track, url: string, reqId: number) => {
      if (deferredCacheTimerRef.current !== null) {
        window.clearTimeout(deferredCacheTimerRef.current);
        deferredCacheTimerRef.current = null;
      }
      if (!url || url.startsWith('blob:') || url.startsWith('data:') || url.startsWith('/api/soundcloud/hls/')) {
        return;
      }
      let deferrals = 0;
      const attemptCache = () => {
        deferredCacheTimerRef.current = null;
        if (reqId !== playRequestIdRef.current) return;
        const audio = audioRef.current;
        const stillDownloading =
          audioLoadingRef.current ||
          isAudioBufferingRef.current ||
          (audio && !audio.paused && audio.readyState < 3);
        if (stillDownloading && deferrals < 5) {
          deferrals += 1;
          deferredCacheTimerRef.current = window.setTimeout(attemptCache, 4000);
          return;
        }
        cacheTrackAudioInBackground(track, url);
      };
      // Wait until initial playback buffer is well established so caching never competes with live streaming
      deferredCacheTimerRef.current = window.setTimeout(attemptCache, 8000);
    },
    [cacheTrackAudioInBackground]
  );

  const handleClearAudioCache = useCallback(async () => {
    try {
      await clearAudioCache();
      setCacheStats({ count: 0, bytes: 0 });
      showToast(tRef.current.toasts.cacheCleared);
    } catch {
      showToast(tRef.current.toasts.cacheClearFailed);
    }
  }, [showToast]);

  const handleGenerateCacheBackup = useCallback(async () => {
    const cachedTrackIds = await listCachedAudioIds();
    const text = await serializeCacheBackup({
      savedSongs,
      savedAlbums,
      savedArtists,
      playlists,
      listeningHistory,
      customLyricsMap,
      cachedTrackIds,
      customPresets,
    });
    return {
      text,
      summary: {
        songs: savedSongs.length,
        playlists: playlists.length,
        history: listeningHistory.length,
        lyrics: Object.keys(customLyricsMap).length,
        presets: customPresets.length,
      },
    };
  }, [savedSongs, savedAlbums, savedArtists, playlists, listeningHistory, customLyricsMap, customPresets]);

  const handleImportCacheBackup = useCallback(
    (backup: VeloCacheBackup): number => {
      let restored = 0;

      const existingSongIds = new Set(savedSongs.map((s) => s.id));
      const newSongs = backup.savedSongs.filter((s) => !existingSongIds.has(s.id));
      if (newSongs.length > 0) {
        restored += newSongs.length;
        setSavedSongs((prev) => {
          const seen = new Set(prev.map((s) => s.id));
          return [...prev, ...newSongs.filter((s) => !seen.has(s.id))];
        });
      }

      const existingAlbumIds = new Set(savedAlbums.map((a) => a.id));
      const newAlbums = backup.savedAlbums.filter((a) => !existingAlbumIds.has(a.id));
      if (newAlbums.length > 0) {
        restored += newAlbums.length;
        setSavedAlbums((prev) => {
          const seen = new Set(prev.map((a) => a.id));
          return [...prev, ...newAlbums.filter((a) => !seen.has(a.id))];
        });
      }

      const existingArtistIds = new Set(savedArtists.map((a) => a.id));
      const newArtists = backup.savedArtists.filter((a) => !existingArtistIds.has(a.id));
      if (newArtists.length > 0) {
        restored += newArtists.length;
        setSavedArtists((prev) => {
          const seen = new Set(prev.map((a) => a.id));
          return [...prev, ...newArtists.filter((a) => !seen.has(a.id))];
        });
      }

      if (backup.playlists.length > 0) {
        const existingById = new Map(playlists.map((p) => [p.id, p]));
        let playlistAdditions = 0;
        for (const p of backup.playlists) {
          const existing = existingById.get(p.id);
          if (!existing) {
            playlistAdditions += 1;
          } else {
            const trackIds = new Set(existing.tracks.map((t) => t.id));
            if (p.tracks.some((t) => !trackIds.has(t.id))) {
              playlistAdditions += 1;
            }
          }
        }
        if (playlistAdditions > 0) {
          restored += playlistAdditions;
          setPlaylists((prev) => {
            const map = new Map(prev.map((p) => [p.id, p]));
            for (const incoming of backup.playlists) {
              const cur = map.get(incoming.id);
              if (!cur) {
                map.set(incoming.id, incoming);
              } else {
                const seenTracks = new Set(cur.tracks.map((t) => t.id));
                const mergedTracks = [
                  ...cur.tracks,
                  ...incoming.tracks.filter((t) => !seenTracks.has(t.id)),
                ];
                if (mergedTracks.length !== cur.tracks.length) {
                  map.set(incoming.id, {
                    ...cur,
                    tracks: mergedTracks,
                    updatedAt: Math.max(cur.updatedAt, incoming.updatedAt),
                  });
                }
              }
            }
            return [...map.values()];
          });
        }
      }

      if (backup.listeningHistory.length > 0) {
        const existingHistoryIds = new Set(listeningHistory.map((h) => h.track.id));
        const newHistoryCount = backup.listeningHistory.filter(
          (h) => !existingHistoryIds.has(h.track.id)
        ).length;
        if (newHistoryCount > 0) {
          restored += newHistoryCount;
        }
        setListeningHistory((prev) => {
          const map = new Map(prev.map((entry) => [entry.track.id, entry]));
          for (const incoming of backup.listeningHistory) {
            const cur = map.get(incoming.track.id);
            if (!cur) {
              map.set(incoming.track.id, incoming);
            } else {
              map.set(incoming.track.id, {
                track: cur.track,
                playCount: Math.max(cur.playCount, incoming.playCount),
                lastPlayedAt: Math.max(cur.lastPlayedAt, incoming.lastPlayedAt),
              });
            }
          }
          return [...map.values()].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt).slice(0, 180);
        });
      }

      const incomingLyricsKeys = Object.keys(backup.customLyricsMap);
      if (incomingLyricsKeys.length > 0) {
        const newLyricsCount = incomingLyricsKeys.filter((k) => !customLyricsMap[k]).length;
        if (newLyricsCount > 0) {
          restored += newLyricsCount;
          setCustomLyricsMap((prev) => ({
            ...backup.customLyricsMap,
            ...prev,
          }));
        }
      }

      if (Array.isArray(backup.customPresets) && backup.customPresets.length > 0) {
        const existingPresetIds = new Set(customPresets.map((p) => p.id));
        const newPresets = backup.customPresets.filter((p) => !existingPresetIds.has(p.id));
        if (newPresets.length > 0) {
          restored += newPresets.length;
          setCustomPresets((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...newPresets.filter((p) => !seen.has(p.id))].slice(
              0,
              MAX_CUSTOM_PRESETS
            );
          });
        }
      }

      showToast(tRef.current.toasts.backupImported(restored));
      return restored;
    },
    [
      savedSongs,
      savedAlbums,
      savedArtists,
      playlists,
      listeningHistory,
      customLyricsMap,
      customPresets,
      showToast,
    ]
  );

  const isYouTubeBacked = useCallback(
    (track: Track | null | undefined): boolean =>
      Boolean(track?.youtubeId) &&
      !track?.streamUrl?.startsWith('/api/youtube/audio/') &&
      !track?.streamUrl?.startsWith('blob:'),
    []
  );

  const destroyHls = useCallback(() => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      destroyHls();
      if (cachedObjectUrlRef.current) {
        URL.revokeObjectURL(cachedObjectUrlRef.current);
        cachedObjectUrlRef.current = null;
      }
    };
  }, [destroyHls]);

  const markRadioSeen = useCallback((t: Track) => {
    if (t.id) radioSeenIdsRef.current.add(t.id);
    if (t.youtubeId) radioSeenIdsRef.current.add(t.youtubeId);
    radioSeenKeysRef.current.add(
      `${(t.artist || '').toLowerCase().trim()}|${(t.title || '').toLowerCase().trim()}`
    );
  }, []);

  const fetchAndAppendSimilarTracks = useCallback(
    async (seedTrack: Track): Promise<Track[]> => {
      const seq = ++radioSeqRef.current;
      markRadioSeen(seedTrack);

      const promise = (async (): Promise<Track[]> => {
        try {
          const res = await fetch('/api/catalog/similar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: seedTrack.title,
              artist: seedTrack.artist,
              album: seedTrack.album,
              genre: seedTrack.genre,
              youtubeId: seedTrack.youtubeId,
              source: seedTrack.source,
              excludeIds: [...radioSeenIdsRef.current],
              excludeKeys: [...radioSeenKeysRef.current],
              limit: 15,
            }),
          });
          if (!res.ok) return [];
          const data = (await res.json()) as { tracks?: Track[] };
          const fresh = Array.isArray(data.tracks) ? data.tracks : [];
          if (seq !== radioSeqRef.current || !radioModeRef.current || fresh.length === 0) {
            return [];
          }
          for (const item of fresh) {
            markRadioSeen(item);
          }
          setQueue((prev) => {
            const existingIds = new Set(prev.map((q) => q.id));
            const additions = fresh.filter(
              (cand) => !existingIds.has(cand.id) && !prev.some((q) => areSameTrack(q, cand))
            );
            return additions.length > 0 ? [...prev, ...additions] : prev;
          });
          return fresh;
        } catch {
          return [];
        } finally {
          if (seq === radioSeqRef.current) {
            pendingRadioPromiseRef.current = null;
          }
        }
      })();

      pendingRadioPromiseRef.current = promise;
      return promise;
    },
    [markRadioSeen]
  );

  // Playback helpers
  const playTrack = useCallback(async (
    track: Track,
    newQueue?: Track[],
    toggleIfCurrent = true,
    initialSeekSec?: number,
    options?: { radioMode?: boolean }
  ) => {
    const isTogglingSame = Boolean(toggleIfCurrent && currentTrack && track.id === currentTrack.id);

    // Toggle pause/resume if clicking the already-loaded track row (unless resuming from saved timestamp)
    if (isTogglingSame && currentTrack) {
      if (options?.radioMode) {
        radioModeRef.current = true;
        markRadioSeen(currentTrack);
        const curIdx = queue.findIndex((q) => q.id === currentTrack.id);
        const hasUpcoming =
          curIdx >= 0 ? curIdx < queue.length - 1 : queue.some((q) => q.id !== currentTrack.id);
        if (!hasUpcoming && !pendingRadioPromiseRef.current) {
          void fetchAndAppendSimilarTracks(currentTrack);
        }
      }
      if (pendingResumeRef.current?.trackId === track.id) {
        const resumeAt = pendingResumeRef.current.time;
        pendingResumeRef.current = null;
        await playTrack(currentTrack, undefined, false, resumeAt, options);
        return;
      }
      if (isYouTubeBacked(currentTrack)) {
        wantPlayRef.current = !isPlaying;
        setIsPlaying((p) => !p);
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;
      audioEngine.ensureConnected(audio);
      await audioEngine.resume();
      if (isPlaying) {
        wantPlayRef.current = false;
        audioLoadingRef.current = false;
        audio.pause();
        setIsPlaying(false);
      } else {
        wantPlayRef.current = true;
        setIsPlaying(true);
        try {
          await audio.play();
          audioEngine.applyAudioSettings(audioSettingsRef.current, audio);
        } catch (err) {
          const name = err instanceof DOMException ? err.name : '';
          if (name === 'NotAllowedError') {
            wantPlayRef.current = false;
            setIsPlaying(false);
          }
        }
      }
      return;
    }

    if (options?.radioMode) {
      radioModeRef.current = true;
      if (newQueue && newQueue.length > 0) {
        radioSeenIdsRef.current = new Set();
        radioSeenKeysRef.current = new Set();
        radioSeqRef.current += 1;
        pendingRadioPromiseRef.current = null;
      }
      markRadioSeen(track);
    } else if (newQueue && newQueue.length > 0) {
      radioModeRef.current = false;
      radioSeqRef.current += 1;
      pendingRadioPromiseRef.current = null;
    }

    if (newQueue && newQueue.length > 0) {
      setQueue(newQueue);
    } else {
      setQueue((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
    }

    if (options?.radioMode && radioModeRef.current) {
      const startIdx =
        newQueue && newQueue.length > 0
          ? newQueue.findIndex((q) => q.id === track.id)
          : queue.findIndex((q) => q.id === track.id);
      const hasUpcoming =
        newQueue && newQueue.length > 0
          ? startIdx >= 0
            ? startIdx < newQueue.length - 1
            : newQueue.length > 1
          : queue.some((q, idx) => q.id !== track.id && (startIdx < 0 || idx > startIdx));
      if (!hasUpcoming && !pendingRadioPromiseRef.current) {
        void fetchAndAppendSimilarTracks(track);
      }
    }

    pendingResumeRef.current = null;
    const reqId = ++playRequestIdRef.current;
    stallRetryRef.current = { trackId: track.id, count: 0 };
    wantPlayRef.current = true;
    audioLoadingRef.current = true;
    setIsAudioBuffering(true);
    if (deferredCacheTimerRef.current !== null) {
      window.clearTimeout(deferredCacheTimerRef.current);
      deferredCacheTimerRef.current = null;
    }
    destroyHls();

    const audio = audioRef.current;
    if (audio) {
      audio.pause();
    }

    if (cachedObjectUrlRef.current) {
      URL.revokeObjectURL(cachedObjectUrlRef.current);
      cachedObjectUrlRef.current = null;
    }

    const startSeek =
      typeof initialSeekSec === 'number' && Number.isFinite(initialSeekSec) && initialSeekSec > 0
        ? initialSeekSec
        : 0;
    pendingAudioSeekRef.current = startSeek > 0 ? startSeek : null;

    // Heal any previously hijacked track saved in listeningHistory/playbackState where a
    // ytmusic/youtube/itunes track had its stream overwritten with an unverified SoundCloud HLS URL
    let baseTrack: Track = track;
    if (
      (track.source === 'ytmusic' || track.source === 'youtube') &&
      track.streamUrl?.startsWith('/api/soundcloud/hls/')
    ) {
      const recoveredYtId =
        track.youtubeId ||
        track.id.replace(/^(?:ytmusic|youtube):/, '');
      baseTrack = {
        ...track,
        youtubeId: /^[A-Za-z0-9_-]{11}$/.test(recoveredYtId) ? recoveredYtId : track.youtubeId,
        soundcloudId: undefined,
        streamUrl: undefined,
      };
    } else if (
      (track.source === 'itunes' || track.source === 'spotify') &&
      track.streamUrl?.startsWith('/api/soundcloud/hls/')
    ) {
      baseTrack = {
        ...track,
        soundcloudId: undefined,
        streamUrl: undefined,
      };
    }

    // 1. Check persistent browser audio cache first (instant replay + full DSP + smooth pitch shift across platforms)
    let effectiveTrack: Track = baseTrack;
    let playedFromCache = false;
    if (baseTrack.source !== 'local') {
      const cachedBlob = await getCachedAudioBlobForTrack(baseTrack, areSameTrack);
      if (reqId !== playRequestIdRef.current) return;
      if (cachedBlob) {
        const blobUrl = URL.createObjectURL(cachedBlob);
        cachedObjectUrlRef.current = blobUrl;
        effectiveTrack = {
          ...baseTrack,
          streamUrl: blobUrl,
          isFullStream: true,
          previewFallback: false,
        };
        playedFromCache = true;
      }
    }

    // 2. Wait for /api/capabilities if local audio readiness isn't known yet
    if (!playedFromCache && !localYouTubeAudioRef.current && capabilitiesPromiseRef.current) {
      await Promise.race([
        capabilitiesPromiseRef.current,
        new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
      ]);
      if (reqId !== playRequestIdRef.current) return;
    }

    // Auto-resolve Spotify and iTunes/catalog tracks to direct audio / YouTube Music full tracks
    if (
      !playedFromCache &&
      (baseTrack.source === 'itunes' || baseTrack.source === 'spotify') &&
      !baseTrack.youtubeId &&
      !baseTrack.soundcloudId
    ) {
      const cached = resolvedTrackCacheRef.current.get(baseTrack.id);
      if (cached) {
        if (cached.source === 'youtube') {
          effectiveTrack = {
            ...baseTrack,
            youtubeId: cached.youtubeId,
            duration: cached.duration || baseTrack.duration,
            isFullStream: true,
            previewFallback: false,
          };
        } else {
          effectiveTrack = {
            ...baseTrack,
            soundcloudId: cached.soundcloudId,
            streamUrl: cached.streamUrl,
            youtubeId: undefined,
            duration: cached.duration || baseTrack.duration,
            isFullStream: true,
            previewFallback: false,
          };
        }
      } else {
        // Show the track immediately while matching full audio
        setCurrentTrack({ ...baseTrack, previewFallback: false });
        setCurrentTime(startSeek);
        setDuration(baseTrack.duration || 0);
        if (audio) {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        }
        try {
          const params = new URLSearchParams({
            title: baseTrack.title,
            artist: baseTrack.artist,
            duration: String(baseTrack.duration || 0),
          });
          const res = await fetch(`/api/resolve-full-track?${params.toString()}`);
          if (reqId !== playRequestIdRef.current) return;
          if (res.ok) {
            const match = (await res.json()) as {
              source?: string;
              soundcloudId?: string;
              streamUrl?: string;
              youtubeId?: string;
              duration?: number;
            };
            if (
              (match.source === 'soundcloud' || match.source === 'audius') &&
              match.streamUrl
            ) {
              resolvedTrackCacheRef.current.set(baseTrack.id, {
                source: match.source,
                soundcloudId: match.soundcloudId,
                streamUrl: match.streamUrl,
                duration: match.duration || baseTrack.duration,
              });
              effectiveTrack = {
                ...baseTrack,
                soundcloudId: match.soundcloudId,
                streamUrl: match.streamUrl,
                youtubeId: undefined,
                duration: match.duration || baseTrack.duration,
                isFullStream: true,
                previewFallback: false,
              };
            } else if (match.youtubeId) {
              resolvedTrackCacheRef.current.set(baseTrack.id, {
                source: 'youtube',
                youtubeId: match.youtubeId,
                duration: match.duration || baseTrack.duration,
              });
              effectiveTrack = {
                ...baseTrack,
                youtubeId: match.youtubeId,
                duration: match.duration || baseTrack.duration,
                isFullStream: true,
                previewFallback: false,
              };
            } else {
              effectiveTrack = { ...baseTrack, previewFallback: true };
            }
          } else {
            effectiveTrack = { ...baseTrack, previewFallback: true };
          }
        } catch {
          if (reqId !== playRequestIdRef.current) return;
          effectiveTrack = { ...baseTrack, previewFallback: true };
        }
      }
    } else if (!playedFromCache && (baseTrack.source === 'ytmusic' || baseTrack.source === 'youtube') && baseTrack.youtubeId) {
      if (
        localYouTubeAudioRef.current &&
        !ytAudioFailedIdsRef.current.has(baseTrack.youtubeId)
      ) {
        // Local PC with yt-dlp detected: stream YouTube audio directly through Web Audio DSP!
        effectiveTrack = {
          ...baseTrack,
          streamUrl: `/api/youtube/audio/${encodeURIComponent(baseTrack.youtubeId)}`,
          isFullStream: true,
        };
      } else {
        const directCacheKey = `direct:${baseTrack.id}`;
        const cached = resolvedTrackCacheRef.current.get(directCacheKey);
        if (cached && (cached.source === 'soundcloud' || cached.source === 'audius')) {
          effectiveTrack = {
            ...baseTrack,
            soundcloudId: cached.soundcloudId,
            streamUrl: cached.streamUrl,
            youtubeId: undefined,
            duration: cached.duration || baseTrack.duration,
            isFullStream: true,
          };
        } else if (!cached) {
          // Attempt strict official direct-audio match (SoundCloud / Audius) so EQ & smooth varispeed work
          try {
            const params = new URLSearchParams({
              title: baseTrack.title,
              artist: baseTrack.artist,
              duration: String(baseTrack.duration || 0),
            });
            const res = await fetch(`/api/resolve-direct-audio?${params.toString()}`);
            if (reqId !== playRequestIdRef.current) return;
            if (res.ok) {
              const match = (await res.json()) as {
                found?: boolean;
                source?: 'soundcloud' | 'audius';
                soundcloudId?: string;
                streamUrl?: string;
                duration?: number;
              };
              if (match.found && match.streamUrl) {
                const directSource = match.source === 'audius' ? 'audius' : 'soundcloud';
                resolvedTrackCacheRef.current.set(directCacheKey, {
                  source: directSource,
                  soundcloudId: match.soundcloudId,
                  streamUrl: match.streamUrl,
                  duration: match.duration || baseTrack.duration,
                });
                effectiveTrack = {
                  ...baseTrack,
                  soundcloudId: match.soundcloudId,
                  streamUrl: match.streamUrl,
                  youtubeId: undefined,
                  duration: match.duration || baseTrack.duration,
                  isFullStream: true,
                };
              } else {
                resolvedTrackCacheRef.current.set(directCacheKey, {
                  source: 'youtube',
                  youtubeId: baseTrack.youtubeId,
                  duration: baseTrack.duration,
                });
              }
            }
          } catch {
            if (reqId !== playRequestIdRef.current) return;
          }
        }
      }
    }

    if (reqId !== playRequestIdRef.current) return;

    if (
      !playedFromCache &&
      effectiveTrack.youtubeId &&
      !effectiveTrack.streamUrl &&
      localYouTubeAudioRef.current &&
      !ytAudioFailedIdsRef.current.has(effectiveTrack.youtubeId)
    ) {
      effectiveTrack = {
        ...effectiveTrack,
        streamUrl: `/api/youtube/audio/${encodeURIComponent(effectiveTrack.youtubeId)}`,
        isFullStream: true,
      };
    }

    // If this YouTube ID previously failed embed playback and local yt-dlp isn't available, swap to a clean alternative immediately
    if (
      !playedFromCache &&
      effectiveTrack.youtubeId &&
      !effectiveTrack.streamUrl &&
      ytEmbedFailedIdsRef.current.has(effectiveTrack.youtubeId)
    ) {
      try {
        const exclude = [...ytEmbedFailedIdsRef.current].join(',');
        const params = new URLSearchParams({
          title: baseTrack.title,
          artist: baseTrack.artist,
          duration: String(baseTrack.duration || 0),
          exclude,
        });
        const altRes = await fetch(`/api/youtube/alternatives?${params.toString()}`);
        if (reqId !== playRequestIdRef.current) return;
        if (altRes.ok) {
          const altData = (await altRes.json()) as {
            best?: { youtubeId: string; duration?: number } | null;
          };
          if (altData.best?.youtubeId) {
            effectiveTrack = {
              ...effectiveTrack,
              youtubeId: altData.best.youtubeId,
              duration: altData.best.duration || effectiveTrack.duration,
            };
          }
        }
      } catch {
        if (reqId !== playRequestIdRef.current) return;
      }
    }

    setCurrentTrack(effectiveTrack);
    setCurrentTime(startSeek);
    setDuration(effectiveTrack.duration || 0);

    // Always persist the clean original track metadata (never overwrite ytmusic/youtube/itunes
    // with a resolved SoundCloud HLS override so future matcher fixes take effect immediately)
    const trackToLog =
      baseTrack.source === 'local'
        ? baseTrack
        : baseTrack.source === 'soundcloud' || baseTrack.source === 'audius'
          ? {
              ...baseTrack,
              streamUrl: baseTrack.streamUrl?.startsWith('blob:') ? undefined : baseTrack.streamUrl,
            }
          : {
              ...baseTrack,
              soundcloudId: undefined,
              streamUrl: undefined,
            };
    setListeningHistory((prev) => {
      const now = Date.now();
      let exactIdx = prev.findIndex((entry) => entry.track.id === trackToLog.id);
      if (exactIdx < 0) {
        exactIdx = prev.findIndex((entry) => areSameTrack(entry.track, trackToLog));
      }
      if (exactIdx >= 0) {
        const existing = prev[exactIdx];
        const mergedTrack = pickPreferredTrack(existing.track, trackToLog);
        const updatedEntry: ListeningEntry = {
          track: mergedTrack,
          playCount: (existing.playCount || 1) + 1,
          lastPlayedAt: now,
        };
        const rest = prev.filter(
          (entry, i) => i !== exactIdx && !areSameTrack(entry.track, trackToLog)
        );
        return [updatedEntry, ...rest];
      }
      return [{ track: trackToLog, playCount: 1, lastPlayedAt: now }, ...prev];
    });

    if (isYouTubeBacked(effectiveTrack)) {
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      if (startSeek > 0) {
        setYtSeekRequest({ time: startSeek, seq: Date.now() });
      }
      pendingAudioSeekRef.current = null;
      audioLoadingRef.current = false;
      setIsAudioBuffering(false);
      wantPlayRef.current = true;
      setIsPlaying(true);
      return;
    }

    if (!audio) return;
    audioEngine.ensureConnected(audio);
    await audioEngine.resume();

    if (localObjectUrlRef.current) {
      URL.revokeObjectURL(localObjectUrlRef.current);
      localObjectUrlRef.current = null;
    }

    if (effectiveTrack.source === 'local') {
      const blob = await getLocalAudioBlob(effectiveTrack.id);
      if (reqId !== playRequestIdRef.current) return;
      if (!blob) {
        showToast(tRef.current.toasts.localNotFound);
        audioLoadingRef.current = false;
        setIsAudioBuffering(false);
        wantPlayRef.current = false;
        setIsPlaying(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      localObjectUrlRef.current = url;
      audio.src = url;
    } else if (effectiveTrack.streamUrl?.startsWith('/api/soundcloud/hls/')) {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          maxBufferLength: 30,
        });
        hlsRef.current = hls;
        hls.loadSource(effectiveTrack.streamUrl);
        hls.attachMedia(audio);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (reqId !== playRequestIdRef.current) return;
          audio.volume = muted ? 0 : volume;
          if (startSeek > 0) {
            audio.currentTime = startSeek;
            pendingAudioSeekRef.current = null;
          }
          audioEngine.applyAudioSettings(audioSettingsRef.current, audio);
          if (wantPlayRef.current) {
            audio.play().then(
              () => {
                audioLoadingRef.current = false;
                setIsAudioBuffering(false);
                audioEngine.applyAudioSettings(audioSettingsRef.current, audio);
                setIsPlaying(true);
              },
              (err) => {
                const name = err instanceof DOMException ? err.name : '';
                if (name === 'NotAllowedError') {
                  audioLoadingRef.current = false;
                  setIsAudioBuffering(false);
                  wantPlayRef.current = false;
                  setIsPlaying(false);
                }
              }
            );
          }
        });
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (reqId !== playRequestIdRef.current) return;
          if (!data.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hls.startLoad();
            }
            return;
          }
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
            return;
          }
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            return;
          }
          destroyHls();
          audioLoadingRef.current = false;
          setIsAudioBuffering(false);
          wantPlayRef.current = false;
          showToast(tRef.current.toasts.scStreamFailed);
          setIsPlaying(false);
        });
        setIsPlaying(true);
        return;
      } else if (audio.canPlayType('application/vnd.apple.mpegurl')) {
        audio.src = effectiveTrack.streamUrl;
      } else {
        audioLoadingRef.current = false;
        setIsAudioBuffering(false);
        wantPlayRef.current = false;
        showToast(tRef.current.toasts.hlsUnsupported);
        setIsPlaying(false);
        return;
      }
    } else if (effectiveTrack.streamUrl) {
      if (effectiveTrack.previewFallback) {
        showToast(tRef.current.toasts.previewFallback);
      }
      audio.src = effectiveTrack.streamUrl;
      if (!playedFromCache) {
        scheduleDeferredAudioCache(effectiveTrack, effectiveTrack.streamUrl, reqId);
      }
    } else {
      audioLoadingRef.current = false;
      setIsAudioBuffering(false);
      wantPlayRef.current = false;
      showToast(tRef.current.toasts.noStream);
      setIsPlaying(false);
      return;
    }

    audio.volume = muted ? 0 : volume;
    audioEngine.applyAudioSettings(audioSettingsRef.current, audio);
    // Keep optimistic playing state while downloading so UI never gets stuck paused;
    // onCanPlay will automatically start/resume audio once enough data arrives.
    setIsPlaying(true);
    try {
      await audio.play();
      if (reqId !== playRequestIdRef.current) return;
      audioLoadingRef.current = false;
      setIsAudioBuffering(false);
      audioEngine.applyAudioSettings(audioSettingsRef.current, audio);
      setIsPlaying(true);
    } catch (err) {
      if (reqId !== playRequestIdRef.current) return;
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError') {
        audioLoadingRef.current = false;
        setIsAudioBuffering(false);
        wantPlayRef.current = false;
        setIsPlaying(false);
      }
    }
  }, [currentTrack, queue, isPlaying, muted, volume, showToast, destroyHls, isYouTubeBacked, scheduleDeferredAudioCache, markRadioSeen, fetchAndAppendSimilarTracks]);

  // Automatically recover if a live audio stream stalls mid-playback (e.g. upstream drop)
  useEffect(() => {
    if (!isAudioBuffering || !isPlaying || !currentTrack || isYouTubeBacked(currentTrack)) {
      return;
    }
    const streamUrl = currentTrack.streamUrl || '';
    if (!streamUrl || streamUrl.startsWith('blob:') || streamUrl.startsWith('data:')) {
      return;
    }
    const trackId = currentTrack.id;
    const ytId = currentTrack.youtubeId;
    const timer = window.setTimeout(() => {
      const audio = audioRef.current;
      if (!audio || !wantPlayRef.current || audio.paused) return;
      if (audio.readyState >= 3 && !audio.seeking) {
        audioLoadingRef.current = false;
        setIsAudioBuffering(false);
        return;
      }

      const prevCount = stallRetryRef.current.trackId === trackId ? stallRetryRef.current.count : 0;
      const resumeAt = Number.isFinite(audio.currentTime) && audio.currentTime > 0 ? audio.currentTime : 0;

      if (prevCount < 2 && !streamUrl.startsWith('/api/soundcloud/hls/')) {
        stallRetryRef.current = { trackId, count: prevCount + 1 };
        pendingAudioSeekRef.current = resumeAt > 0.5 ? resumeAt : null;
        audioLoadingRef.current = true;
        const cleanBase = streamUrl.replace(/([?&])_retry=\d+/, '').replace(/[?&]$/, '');
        const sep = cleanBase.includes('?') ? '&' : '?';
        audio.src = `${cleanBase}${sep}_retry=${prevCount + 1}`;
        audio.load();
        audio.play().catch(() => {});
        return;
      }

      if (ytId && streamUrl.startsWith('/api/youtube/audio/')) {
        ytAudioFailedIdsRef.current.add(ytId);
        pendingAudioSeekRef.current = null;
        if (resumeAt > 0.5) {
          setYtSeekRequest({ time: resumeAt, seq: Date.now() });
        }
        audioLoadingRef.current = false;
        setIsAudioBuffering(false);
        setCurrentTrack((prev) =>
          prev && prev.id === trackId ? { ...prev, streamUrl: undefined } : prev
        );
      }
    }, 6000);

    return () => window.clearTimeout(timer);
  }, [isAudioBuffering, isPlaying, currentTrack, isYouTubeBacked]);

  const togglePlay = useCallback(async () => {
    if (!currentTrack) return;
    if (radioModeRef.current) {
      const curIdx = queue.findIndex((q) => q.id === currentTrack.id);
      const hasUpcoming =
        curIdx >= 0 ? curIdx < queue.length - 1 : queue.some((q) => q.id !== currentTrack.id);
      if (!hasUpcoming && !pendingRadioPromiseRef.current) {
        void fetchAndAppendSimilarTracks(currentTrack);
      }
    }
    if (pendingResumeRef.current?.trackId === currentTrack.id) {
      const resumeAt = pendingResumeRef.current.time;
      pendingResumeRef.current = null;
      await playTrack(
        currentTrack,
        undefined,
        false,
        resumeAt,
        radioModeRef.current ? { radioMode: true } : undefined
      );
      return;
    }
    if (isYouTubeBacked(currentTrack)) {
      wantPlayRef.current = !isPlaying;
      setIsPlaying((p) => !p);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    audioEngine.ensureConnected(audio);
    await audioEngine.resume();
    if (isPlaying) {
      wantPlayRef.current = false;
      audioLoadingRef.current = false;
      audio.pause();
      setIsPlaying(false);
    } else {
      wantPlayRef.current = true;
      setIsPlaying(true);
      try {
        await audio.play();
        audioLoadingRef.current = false;
        audioEngine.applyAudioSettings(audioSettingsRef.current, audio);
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError') {
          wantPlayRef.current = false;
          setIsPlaying(false);
        }
      }
    }
  }, [currentTrack, queue, isPlaying, isYouTubeBacked, playTrack, fetchAndAppendSimilarTracks]);

  const playNext = useCallback(async () => {
    if (!currentTrack || queue.length === 0) return;
    if (repeat === 'one') {
      if (isYouTubeBacked(currentTrack)) {
        setYtSeekRequest({ time: 0, seq: Date.now() });
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }
      setCurrentTime(0);
      setIsPlaying(true);
      return;
    }

    if (shuffle && queue.length > 1) {
      const candidates = queue.filter((t) => t.id !== currentTrack.id);
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      if (next) {
        void playTrack(
          next,
          undefined,
          false,
          undefined,
          radioModeRef.current ? { radioMode: true } : undefined
        );
      }
      return;
    }

    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    if (idx === -1) {
      void playTrack(
        queue[0],
        undefined,
        false,
        undefined,
        radioModeRef.current ? { radioMode: true } : undefined
      );
      return;
    }
    if (idx + 1 < queue.length) {
      const nextTrack = queue[idx + 1];
      void playTrack(
        nextTrack,
        undefined,
        false,
        undefined,
        radioModeRef.current ? { radioMode: true } : undefined
      );
      if (
        radioModeRef.current &&
        repeat === 'off' &&
        queue.length - (idx + 1) <= 2 &&
        !pendingRadioPromiseRef.current
      ) {
        void fetchAndAppendSimilarTracks(nextTrack);
      }
    } else if (radioModeRef.current && repeat === 'off') {
      const batch = pendingRadioPromiseRef.current
        ? await pendingRadioPromiseRef.current
        : await fetchAndAppendSimilarTracks(currentTrack);
      const nextRadioTrack = batch.find(
        (t) => t.id !== currentTrack.id && !areSameTrack(t, currentTrack)
      );
      if (nextRadioTrack) {
        void playTrack(nextRadioTrack, undefined, false, undefined, { radioMode: true });
      } else {
        setIsPlaying(false);
      }
    } else if (repeat === 'all') {
      void playTrack(queue[0], undefined, false);
    } else {
      setIsPlaying(false);
    }
  }, [currentTrack, queue, repeat, shuffle, playTrack, isYouTubeBacked, fetchAndAppendSimilarTracks]);

  const playPrev = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;
    if (currentTime > 3) {
      if (isYouTubeBacked(currentTrack)) {
        setYtSeekRequest({ time: 0, seq: Date.now() });
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
      }
      setCurrentTime(0);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    playTrack(queue[prevIdx], undefined, false);
  }, [currentTrack, queue, currentTime, playTrack, isYouTubeBacked]);

  const handleSeek = useCallback(
    (time: number) => {
      const safeTime = Math.max(0, Number.isFinite(time) ? time : 0);
      lastManualSeekRef.current = { time: safeTime, at: Date.now() };
      setCurrentTime(safeTime);
      if (pendingResumeRef.current && currentTrack?.id === pendingResumeRef.current.trackId) {
        pendingResumeRef.current = { trackId: currentTrack.id, time: safeTime };
      } else if (isYouTubeBacked(currentTrack)) {
        setYtSeekRequest({ time: safeTime, seq: Date.now() });
      } else if (audioRef.current) {
        const audio = audioRef.current;
        if (audio.readyState >= 1) {
          const seekEnd =
            audio.seekable.length > 0
              ? audio.seekable.end(audio.seekable.length - 1)
              : Number.isFinite(audio.duration)
                ? audio.duration
                : 0;
          if (seekEnd > 0.25) {
            const clamped = Math.min(safeTime, Math.max(0, seekEnd - 0.1));
            pendingAudioSeekRef.current = null;
            audio.currentTime = clamped;
          } else {
            pendingAudioSeekRef.current = safeTime > 0 ? safeTime : null;
            if (Number.isFinite(audio.duration) && audio.duration > 0) {
              audio.currentTime = Math.min(safeTime, Math.max(0, audio.duration - 0.1));
            }
          }
        } else {
          pendingAudioSeekRef.current = safeTime > 0 ? safeTime : null;
        }
      }
      if (currentTrack) {
        savePlaybackState({
          track: currentTrack,
          queue,
          currentTime: safeTime,
          duration,
          savedAt: Date.now(),
        });
        lastSavedPlaybackAtRef.current = Date.now();
      }
    },
    [currentTrack, queue, duration, isYouTubeBacked]
  );

  // Sync volume to HTMLAudioElement
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted]);

  // Windows PC keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.code === 'Escape' || /^F([1-9]|1[0-2])$/.test(e.key)) {
        const active = document.activeElement as HTMLElement | null;
        if (active) {
          const tag = active.tagName;
          const isNonTextInput =
            tag === 'INPUT' &&
            ['range', 'checkbox', 'color', 'radio', 'button'].includes(
              (active as HTMLInputElement).type
            );
          if (tag === 'BUTTON' || tag === 'A' || isNonTextInput) {
            active.blur();
          }
        }
      }

      if (e.code === 'Escape' && queueOpen) {
        setQueueOpen(false);
        return;
      }

      if (e.code === 'Escape' && view === 'lyrics' && lyricsCoverOnly) {
        setLyricsCoverOnly(false);
        return;
      }

      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((v) => !v);
      } else if (e.key === 'ArrowRight' && e.shiftKey) {
        playNext();
      } else if (e.key === 'ArrowLeft' && e.shiftKey) {
        playPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, playNext, playPrev, view, lyricsCoverOnly, queueOpen]);

  // MediaSession integration for Windows media keys & Taskbar overlay
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      artwork: currentTrack.artwork
        ? [{ src: currentTrack.artwork, sizes: '512x512', type: 'image/jpeg' }]
        : [],
    });
    navigator.mediaSession.setActionHandler('play', () => togglePlay());
    navigator.mediaSession.setActionHandler('pause', () => togglePlay());
    navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
    navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
  }, [currentTrack, togglePlay, playPrev, playNext]);

  // Search execution across Spotify, YouTube Music, YouTube, Audius, and Catalog
  const runSearch = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults({
        tracks: [],
        spotifyTracks: [],
        audiusTracks: [],
        youtubeTracks: [],
        ytmusicTracks: [],
        albums: [],
        artists: [],
      });
      return;
    }
    setSearching(true);
    try {
      const encoded = encodeURIComponent(trimmed);
      const [catRes, spRes, ytmRes, ytRes] = await Promise.allSettled([
        fetch(`/api/catalog/search?q=${encoded}`),
        fetch(`/api/spotify/search?q=${encoded}`),
        fetch(`/api/ytmusic/search?q=${encoded}`),
        fetch(`/api/youtube/search?q=${encoded}`),
      ]);
      const catData =
        catRes.status === 'fulfilled' && catRes.value.ok
          ? ((await catRes.value.json()) as {
              tracks?: Track[];
              audiusTracks?: Track[];
              albums?: Album[];
              artists?: Artist[];
            })
          : {};
      const spData =
        spRes.status === 'fulfilled' && spRes.value.ok
          ? ((await spRes.value.json()) as {
              tracks?: Track[];
              albums?: Album[];
              artists?: Artist[];
            })
          : {};
      const ytmData =
        ytmRes.status === 'fulfilled' && ytmRes.value.ok
          ? ((await ytmRes.value.json()) as { tracks?: Track[] })
          : {};
      const ytData =
        ytRes.status === 'fulfilled' && ytRes.value.ok
          ? ((await ytRes.value.json()) as { tracks?: Track[] })
          : {};

      // Score and merge Spotify + Catalog albums/artists so exact matches appear first
      const qTokens = trimmed
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2);
      const scoreText = (primary: string, secondary = '') => {
        const hay = `${primary} ${secondary}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ');
        return qTokens.reduce((acc, tok) => (hay.includes(tok) ? acc + 1 : acc), 0);
      };

      const rawAlbums: Album[] = [...(spData.albums || []), ...(catData.albums || [])];
      const hasStrongAlbumHit = rawAlbums.some((a) => scoreText(a.title, a.artist) > 0);
      const mergedAlbums: Album[] = [];
      const seenAlbumKeys = new Set<string>();
      for (const alb of rawAlbums
        .filter((a) => !hasStrongAlbumHit || scoreText(a.title, a.artist) > 0)
        .sort((a, b) => {
          const sa = scoreText(a.title, a.artist) * 10 + (a.source === 'spotify' ? 2 : 0);
          const sb = scoreText(b.title, b.artist) * 10 + (b.source === 'spotify' ? 2 : 0);
          return sb - sa;
        })) {
        const key = `${alb.title.toLowerCase().trim()}::${alb.artist.split(',')[0].toLowerCase().trim()}`;
        if (seenAlbumKeys.has(key)) continue;
        seenAlbumKeys.add(key);
        mergedAlbums.push(alb);
      }

      const rawArtists: Artist[] = [...(spData.artists || []), ...(catData.artists || [])];
      const hasStrongArtistHit = rawArtists.some((a) => scoreText(a.name) > 0);
      const mergedArtists: Artist[] = [];
      const seenArtistNames = new Set<string>();
      for (const art of rawArtists
        .filter((a) => !hasStrongArtistHit || scoreText(a.name) > 0)
        .sort((a, b) => {
          const sa = scoreText(a.name) * 10 + (a.source === 'spotify' ? 2 : 0);
          const sb = scoreText(b.name) * 10 + (b.source === 'spotify' ? 2 : 0);
          return sb - sa;
        })) {
        const key = art.name.toLowerCase().trim();
        if (!key || seenArtistNames.has(key)) continue;
        seenArtistNames.add(key);
        mergedArtists.push(art);
      }

      setSearchResults({
        tracks: dedupeTrackList(catData.tracks || []),
        spotifyTracks: dedupeTrackList(spData.tracks || []),
        audiusTracks: dedupeTrackList(catData.audiusTracks || []),
        youtubeTracks: dedupeTrackList(ytData.tracks || []),
        ytmusicTracks: dedupeTrackList(ytmData.tracks || []),
        albums: mergedAlbums,
        artists: mergedArtists,
      });
    } catch {
      showToast(tRef.current.toasts.searchFailed);
    } finally {
      setSearching(false);
    }
  }, [showToast]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (view !== 'search') navigateTo('search');
    runSearch(searchQuery);
  };

  // Open Album Detail
  const openAlbum = useCallback(
    async (albumId: string) => {
      setSelectedAlbumId(albumId);
      navigateTo('album-detail');
      setLoadingAlbum(true);
      setAlbumDetail(null);
      try {
        const res = await fetch(`/api/catalog/album/${encodeURIComponent(albumId)}`);
        if (!res.ok) throw new Error('failed');
        const data = (await res.json()) as { album: Album | null; tracks: Track[] };
        setAlbumDetail(data);
      } catch {
        showToast(tRef.current.toasts.albumLoadFailed);
      } finally {
        setLoadingAlbum(false);
      }
    },
    [navigateTo, showToast]
  );

  // Open Artist Detail
  const openArtist = useCallback(
    async (artistId: string) => {
      setSelectedArtistId(artistId);
      navigateTo('artist-detail');
      setLoadingArtist(true);
      setArtistDetail(null);
      try {
        const res = await fetch(`/api/catalog/artist/${encodeURIComponent(artistId)}`);
        if (!res.ok) throw new Error('failed');
        const data = (await res.json()) as {
          artist: Artist | null;
          tracks: Track[];
          albums: Album[];
        };
        setArtistDetail(data);
      } catch {
        showToast(tRef.current.toasts.artistLoadFailed);
      } finally {
        setLoadingArtist(false);
      }
    },
    [navigateTo, showToast]
  );

  // Favourites toggles
  const savedSongIds = useMemo(() => new Set(savedSongs.map((s) => s.id)), [savedSongs]);
  const savedAlbumIds = useMemo(() => new Set(savedAlbums.map((a) => a.id)), [savedAlbums]);
  const savedArtistIds = useMemo(() => new Set(savedArtists.map((a) => a.id)), [savedArtists]);

  const toggleSaveSong = useCallback(
    (track: Track) => {
      setSavedSongs((prev) => {
        if (prev.some((s) => s.id === track.id)) {
          showToast(tRef.current.toasts.removedFromLib(track.title));
          return prev.filter((s) => s.id !== track.id);
        }
        showToast(tRef.current.toasts.savedToLib(track.title));
        return [{ ...track, addedAt: Date.now() }, ...prev];
      });
    },
    [showToast]
  );

  const toggleSaveAlbum = useCallback(
    (album: Album) => {
      setSavedAlbums((prev) => {
        if (prev.some((a) => a.id === album.id)) {
          showToast(tRef.current.toasts.removedAlbum(album.title));
          return prev.filter((a) => a.id !== album.id);
        }
        showToast(tRef.current.toasts.savedAlbum(album.title));
        return [{ ...album, savedAt: Date.now() }, ...prev];
      });
    },
    [showToast]
  );

  const toggleSaveArtist = useCallback(
    (artist: Artist) => {
      setSavedArtists((prev) => {
        if (prev.some((a) => a.id === artist.id)) {
          showToast(tRef.current.toasts.unfollowedArtist(artist.name));
          return prev.filter((a) => a.id !== artist.id);
        }
        showToast(tRef.current.toasts.savedArtist(artist.name));
        return [{ ...artist, savedAt: Date.now() }, ...prev];
      });
    },
    [showToast]
  );

  // Playlist operations
  const handleAddToPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (pl.tracks.some((t) => t.id === track.id)) {
            showToast(tRef.current.toasts.alreadyInPlaylist(pl.name));
            return pl;
          }
          showToast(tRef.current.toasts.addedToPlaylist(pl.name));
          return {
            ...pl,
            tracks: [...pl.tracks, track],
            artwork: pl.artwork || track.artwork,
            updatedAt: Date.now(),
          };
        })
      );
    },
    [showToast]
  );

  const handleRemoveFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? {
              ...pl,
              tracks: pl.tracks.filter((t) => t.id !== trackId),
              updatedAt: Date.now(),
            }
          : pl
      )
    );
  }, []);

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
      if (activePlaylistId === playlistId) {
        setActivePlaylistId(null);
        setView('playlists');
      }
      showToast(tRef.current.toasts.playlistDeleted);
    },
    [activePlaylistId, showToast]
  );

  // Local audio file import
  const handleImportLocalFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) =>
        /\.(mp3|flac|wav|m4a|ogg|aac|opus|webm|wma)$/i.test(f.name) || f.type.startsWith('audio/')
      );
      if (files.length === 0) {
        showToast(tRef.current.toasts.noAudioFiles);
        return;
      }
      setImportingLocal(true);
      let imported = 0;
      for (const file of files) {
        try {
          const parsed = parseLocalFileName(file.name);
          const durationSec = await new Promise<number>((resolve) => {
            const url = URL.createObjectURL(file);
            const probe = new Audio();
            probe.preload = 'metadata';
            probe.onloadedmetadata = () => {
              const d = Number.isFinite(probe.duration) ? Math.round(probe.duration) : 0;
              URL.revokeObjectURL(url);
              resolve(d);
            };
            probe.onerror = () => {
              URL.revokeObjectURL(url);
              resolve(0);
            };
            probe.src = url;
          });
          const track: Track = {
            id: `local:${file.name}:${file.size}:${file.lastModified}`,
            title: parsed.title,
            artist: parsed.artist,
            album: 'Local Files',
            artwork: '',
            duration: durationSec,
            source: 'local',
            isFullStream: true,
            addedAt: Date.now(),
            fileSize: file.size,
            fileType: file.type,
          };
          await saveLocalAudioFile(track, file);
          imported++;
        } catch {
          // skip unreadable file
        }
      }
      const updated = await listLocalTracks();
      setLocalTracks(updated);
      setImportingLocal(false);
      showToast(tRef.current.toasts.importedLocal(imported));
    },
    [showToast]
  );

  const handleDeleteLocalTrack = useCallback(
    async (trackId: string) => {
      await deleteLocalTrack(trackId);
      setLocalTracks((prev) => prev.filter((t) => t.id !== trackId));
      showToast(tRef.current.toasts.removedLocal);
    },
    [showToast]
  );

  // Custom background upload
  const handleUploadCustomBg = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) return;
        await saveCustomBackground(result);
        setCustomBgUrl(result);
        setSettings((prev) => ({ ...prev, backgroundMode: 'custom' }));
        showToast(tRef.current.toasts.customBgUpdated);
      };
      reader.readAsDataURL(file);
    },
    [showToast]
  );

  const handleClearCustomBg = useCallback(async () => {
    await clearCustomBackground();
    setCustomBgUrl(null);
    setSettings((prev) => ({ ...prev, backgroundMode: 'cover' }));
    showToast(tRef.current.toasts.customBgRemoved);
  }, [showToast]);

  const dailyMixes = useMemo<DailyMix[]>(
    () =>
      buildDailyMixes({
        history: listeningHistory,
        savedSongs,
        savedArtists,
        playlists,
        localTracks,
        fallbackTracks: [...trendingAudius, ...featuredSongs],
      }),
    [
      listeningHistory,
      savedSongs,
      savedArtists,
      playlists,
      localTracks,
      trendingAudius,
      featuredSongs,
    ]
  );

  // Deduplicate cross-platform tracks in Search "All Engines" (Spotify takes priority over YouTube Music / YouTube / Catalog)
  const allEnginesDisplay = useMemo(() => {
    const spotify = searchResults.spotifyTracks.slice(0, 6);
    const seen: Track[] = [...spotify];

    const ytmusic = dedupeTrackList(searchResults.ytmusicTracks, seen).slice(0, 6);
    seen.push(...ytmusic);

    const youtube = dedupeTrackList(searchResults.youtubeTracks, seen).slice(0, 6);
    seen.push(...youtube);

    const audius = dedupeTrackList(searchResults.audiusTracks, seen).slice(0, 6);
    seen.push(...audius);

    const catalog = dedupeTrackList(searchResults.tracks, seen);
    return { spotify, ytmusic, youtube, audius, catalog };
  }, [searchResults]);

  const recentSongs = useMemo<Track[]>(() => {
    const sorted = [...listeningHistory].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
    const seen = new Set<string>();
    const result: Track[] = [];
    for (const entry of sorted) {
      if (!entry.track?.id || seen.has(entry.track.id)) continue;
      if (result.some((existing) => areSameTrack(existing, entry.track))) continue;
      seen.add(entry.track.id);
      result.push(entry.track);
      if (result.length >= 12) break;
    }
    return result;
  }, [listeningHistory]);

  const listenedArtists = useMemo<ListenedArtistSummary[]>(() => {
    const savedById = new Map(savedArtists.map((a) => [a.id, a]));
    const savedByName = new Map(
      savedArtists.map((a) => [a.name.trim().toLowerCase(), a])
    );
    const map = new Map<string, ListenedArtistSummary>();
    const sorted = [...listeningHistory].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);

    for (const entry of sorted) {
      const artistNames = splitArtistNames(entry.track?.artist || '');
      if (artistNames.length === 0) continue;
      const isSolo = artistNames.length === 1;

      for (const rawName of artistNames) {
        const key = rawName.toLowerCase();
        const savedMatch =
          (isSolo && entry.track.artistId ? savedById.get(entry.track.artistId) : undefined) ||
          savedByName.get(key);

        const realPhoto = artistPhotos[key];
        const existing = map.get(key);
        if (existing) {
          existing.playCount += entry.playCount || 1;
          existing.lastPlayedAt = Math.max(existing.lastPlayedAt, entry.lastPlayedAt);
          if (!existing.tracks.some((tr) => tr.id === entry.track.id)) {
            existing.tracks.push(entry.track);
          }
          if (!existing.artistId) {
            existing.artistId = (isSolo ? entry.track.artistId : undefined) || savedMatch?.id;
          }
          if (!existing.artwork && realPhoto) {
            existing.artwork = realPhoto;
          }
        } else {
          map.set(key, {
            key,
            name: savedMatch?.name || rawName,
            artistId: (isSolo ? entry.track.artistId : undefined) || savedMatch?.id,
            artwork: realPhoto || undefined,
            tracks: [entry.track],
            playCount: entry.playCount || 1,
            lastPlayedAt: entry.lastPlayedAt,
          });
        }
      }
    }

    return [...map.values()]
      .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
      .slice(0, 12);
  }, [listeningHistory, savedArtists, artistPhotos]);

  // Batch-fetch real artist portrait photos for listened & saved artists
  useEffect(() => {
    const missingNames: string[] = [];
    const seen = new Set<string>();

    const enqueue = (name: string) => {
      const trimmed = name.trim();
      const key = trimmed.toLowerCase();
      if (!trimmed || seen.has(key)) return;
      if (artistPhotos[key] || artistPhotoRequestedRef.current.has(key)) return;
      seen.add(key);
      missingNames.push(trimmed);
    };

    for (const artist of listenedArtists) enqueue(artist.name);
    for (const artist of savedArtists) enqueue(artist.name);

    if (missingNames.length === 0) return;

    const batch = missingNames.slice(0, 24);
    for (const name of batch) {
      artistPhotoRequestedRef.current.add(name.toLowerCase());
    }

    let active = true;
    fetch('/api/catalog/artist-images', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names: batch }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { photos?: Record<string, string> } | null) => {
        if (!active || !data?.photos) return;
        setArtistPhotos((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const [key, url] of Object.entries(data.photos || {})) {
            if (url && next[key] !== url) {
              next[key] = url;
              changed = true;
            }
          }
          if (!changed) return prev;
          try {
            localStorage.setItem('vespera_artist_photos_v1', JSON.stringify(next));
          } catch {
            // ignore quota errors
          }
          return next;
        });
      })
      .catch(() => {
        // allow retry on next mount/update
        for (const name of batch) {
          artistPhotoRequestedRef.current.delete(name.toLowerCase());
        }
      });

    return () => {
      active = false;
    };
  }, [listenedArtists, savedArtists, artistPhotos]);

  const activePlaylist = useMemo<Playlist | DailyMix | null>(
    () =>
      playlists.find((p) => p.id === activePlaylistId) ||
      dailyMixes.find((m) => m.id === activePlaylistId) ||
      null,
    [playlists, dailyMixes, activePlaylistId]
  );

  const activeDailyMix =
    activePlaylist && 'isDailyMix' in activePlaylist ? activePlaylist : null;

  const isCurrentSynthetic = isYouTubeBacked(currentTrack);
  const currentTimeRef = useRef(0);
  currentTimeRef.current = currentTime;
  const uiShakeRef = useRef<HTMLDivElement | null>(null);

  const handleUpdateAudio = useCallback((patch: Partial<AudioSettings>) => {
    audioEngine.resume().catch(() => {});
    setAudioSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetAudio = useCallback(() => {
    setAudioSettings(DEFAULT_AUDIO_SETTINGS);
    showToast(tRef.current.toasts.audioReset);
  }, [showToast]);

  const handleSearchDirectAudio = useCallback(
    (query: string) => {
      setSearchQuery(query);
      setSearchTab('audius');
      navigateTo('search');
      runSearch(query);
    },
    [navigateTo, runSearch]
  );

  const handleInstallYtDlp = useCallback(async () => {
    if (installingYtDlp) return;
    setInstallingYtDlp(true);
    try {
      const res = await fetch('/api/youtube/install-helper', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Could not install yt-dlp helper');
        return;
      }
      localYouTubeAudioRef.current = true;
      setCanInstallYtDlp(false);
      ytAudioFailedIdsRef.current.clear();
      ytAudioAltAttemptedTrackRef.current = null;
      resolvedTrackCacheRef.current.clear();
      if (currentTrack) {
        const resumeSec = currentTime > 1 ? currentTime : 0;
        await playTrack(currentTrack, undefined, false, resumeSec);
      }
    } catch {
      showToast('Could not install yt-dlp helper');
    } finally {
      setInstallingYtDlp(false);
    }
  }, [installingYtDlp, currentTrack, currentTime, playTrack, showToast]);

  const navDrawerContent = (
    <>
      {/* Brand Wordmark */}
      <div className="flex items-center justify-between px-1">
        <button
          type="button"
          onClick={() => navigateTo('discover')}
          className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight whitespace-nowrap cursor-pointer"
        >
          <VeloLogo className="w-7 h-7 shrink-0" />
          <span>Velo</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className={`${
            settings.navigationStyle === 'menu' ? '' : 'lg:hidden'
          } w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer`}
          aria-label={t.nav.closeNav}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Nav Links */}
      <nav className="space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            view === item.id ||
            (item.id === 'playlists' && view === 'playlist-detail') ||
            (item.id === 'library' && (view === 'album-detail' || view === 'artist-detail'));
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
              style={
                active
                  ? {
                      backgroundColor: 'rgba(var(--accent-rgb), 0.18)',
                      color: 'var(--accent)',
                    }
                  : { color: 'var(--fg-secondary)' }
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{t.nav[item.id]}</span>
              {item.id === 'local' && localTracks.length > 0 && (
                <span className="ml-auto text-xs font-mono-num opacity-65">
                  {localTracks.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Playlists Quick Section */}
      <div className="flex-1 min-h-0 flex flex-col gap-2 pt-2 border-t border-white/10">
        <div className="flex items-center justify-between px-2">
          <span className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
            {t.nav.playlists}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowCreatePlModal(true)}
              className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 cursor-pointer"
              title={t.nav.createPlaylist}
              aria-label={t.nav.createPlaylist}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto glass-scroll space-y-0.5 pr-1">
          {playlists.length === 0 ? (
            <div className="px-2 py-2 text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
              {t.nav.emptyPlaylistsHint}
            </div>
          ) : (
            playlists.map((pl) => {
              const active = view === 'playlist-detail' && activePlaylistId === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    setActivePlaylistId(pl.id);
                    navigateTo('playlist-detail');
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium truncate transition-colors glass-row cursor-pointer"
                  style={active ? { color: 'var(--accent)' } : { color: 'var(--fg-secondary)' }}
                >
                  {pl.name}
                </button>
              );
            })
          )}
        </div>
      </div>
    </>
  );

  return (
    <LanguageProvider lang={settings.language || 'en'}>
    <div className="relative h-screen w-screen flex flex-col overflow-hidden">
      {/* Dynamic Liquid Glass Ambient Backdrop */}
      <AmbientBackdrop
        settings={settings}
        currentCover={currentTrack?.artwork}
        customBgUrl={customBgUrl}
        coverAverageColor={coverPalette?.primary || null}
        isPlaying={isPlaying}
        isSynthetic={isCurrentSynthetic}
        currentTimeRef={currentTimeRef}
        uiShakeRef={uiShakeRef}
      />
      <GlassDisplacementFilters
        refraction={settings.glassRefraction ?? 36}
        panelRadius={settings.panelRadius}
      />

      {/* Native Audio Engine (Audius, SoundCloud HLS, Local Files, fallback previews) */}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        preload="auto"
        onTimeUpdate={(e) => {
          if (!isYouTubeBacked(currentTrack)) {
            if (e.currentTarget.seeking) return;
            const reported = e.currentTarget.currentTime;
            const recentSeek = lastManualSeekRef.current;
            if (
              recentSeek &&
              Date.now() - recentSeek.at < 550 &&
              Math.abs(reported - recentSeek.time) > 1.5
            ) {
              return;
            }
            if (recentSeek && Math.abs(reported - recentSeek.time) <= 1.5) {
              lastManualSeekRef.current = null;
            }
            if (!e.currentTarget.paused && e.currentTarget.readyState >= 3 && isAudioBufferingRef.current) {
              audioLoadingRef.current = false;
              setIsAudioBuffering(false);
            }
            setCurrentTime(reported);
          }
        }}
        onSeeked={(e) => {
          lastManualSeekRef.current = null;
          if (!isYouTubeBacked(currentTrack)) {
            setCurrentTime(e.currentTarget.currentTime);
          }
        }}
        onLoadedMetadata={(e) => {
          audioEngine.applyAudioSettings(audioSettingsRef.current, e.currentTarget);
          if (!isYouTubeBacked(currentTrack) && Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
          if (pendingAudioSeekRef.current !== null && pendingAudioSeekRef.current > 0) {
            const maxT = Number.isFinite(e.currentTarget.duration)
              ? Math.max(0, e.currentTarget.duration - 0.5)
              : pendingAudioSeekRef.current;
            const target = Math.min(pendingAudioSeekRef.current, maxT);
            e.currentTarget.currentTime = target;
            setCurrentTime(target);
            pendingAudioSeekRef.current = null;
          }
        }}
        onWaiting={() => {
          if (!isYouTubeBacked(currentTrack)) {
            setIsAudioBuffering(true);
          }
        }}
        onStalled={() => {
          if (!isYouTubeBacked(currentTrack) && wantPlayRef.current) {
            const audio = audioRef.current;
            if (audio && audio.readyState < 3) {
              setIsAudioBuffering(true);
            }
          }
        }}
        onCanPlay={(e) => {
          audioEngine.applyAudioSettings(audioSettingsRef.current, e.currentTarget);
          if (!isYouTubeBacked(currentTrack)) {
            if (wantPlayRef.current && e.currentTarget.paused) {
              e.currentTarget
                .play()
                .then(() => {
                  audioLoadingRef.current = false;
                  setIsAudioBuffering(false);
                  setIsPlaying(true);
                })
                .catch(() => {});
            } else {
              audioLoadingRef.current = false;
              setIsAudioBuffering(false);
            }
          }
        }}
        onPlaying={(e) => {
          audioLoadingRef.current = false;
          setIsAudioBuffering(false);
          audioEngine.applyAudioSettings(audioSettingsRef.current, e.currentTarget);
          if (!isYouTubeBacked(currentTrack)) setIsPlaying(true);
        }}
        onEnded={() => {
          setIsAudioBuffering(false);
          if (!isYouTubeBacked(currentTrack)) playNext();
        }}
        onPlay={(e) => {
          audioEngine.applyAudioSettings(audioSettingsRef.current, e.currentTarget);
          if (!isYouTubeBacked(currentTrack)) setIsPlaying(true);
        }}
        onPause={(e) => {
          if (isYouTubeBacked(currentTrack)) return;
          // Ignore transient pause events while downloading/loading so playback auto-resumes when ready
          if (audioLoadingRef.current || e.currentTarget.readyState < 2) return;
          if (!e.currentTarget.ended) {
            wantPlayRef.current = false;
            setIsAudioBuffering(false);
            setIsPlaying(false);
            flushPlaybackState();
          }
        }}
        onError={() => {
          if (currentTrack?.youtubeId && currentTrack.streamUrl?.startsWith('/api/youtube/audio/')) {
            const failedYtId = currentTrack.youtubeId;
            const failedTrackId = currentTrack.id;
            ytAudioFailedIdsRef.current.add(failedYtId);

            // Try one clean alternative YouTube upload via direct audio before dropping to the locked iframe
            if (ytAudioAltAttemptedTrackRef.current !== failedTrackId) {
              ytAudioAltAttemptedTrackRef.current = failedTrackId;
              const exclude = [...ytAudioFailedIdsRef.current].join(',');
              const params = new URLSearchParams({
                title: currentTrack.title,
                artist: currentTrack.artist,
                duration: String(currentTrack.duration || 0),
                exclude,
              });
              fetch(`/api/youtube/alternatives?${params.toString()}`)
                .then((r) => (r.ok ? r.json() : null))
                .then((altData: { best?: { youtubeId: string; duration?: number } | null } | null) => {
                  const altId = altData?.best?.youtubeId;
                  if (altId && !ytAudioFailedIdsRef.current.has(altId)) {
                    audioLoadingRef.current = true;
                    setIsAudioBuffering(true);
                    wantPlayRef.current = true;
                    setCurrentTrack((prev) =>
                      prev && prev.id === failedTrackId
                        ? {
                            ...prev,
                            youtubeId: altId,
                            streamUrl: `/api/youtube/audio/${encodeURIComponent(altId)}`,
                            duration: altData?.best?.duration || prev.duration,
                            isFullStream: true,
                          }
                        : prev
                    );
                    setIsPlaying(true);
                    return;
                  }
                  audioLoadingRef.current = false;
                  setIsAudioBuffering(false);
                  wantPlayRef.current = true;
                  setCurrentTrack((prev) =>
                    prev && prev.id === failedTrackId ? { ...prev, streamUrl: undefined } : prev
                  );
                  setIsPlaying(true);
                })
                .catch(() => {
                  audioLoadingRef.current = false;
                  setIsAudioBuffering(false);
                  wantPlayRef.current = true;
                  setCurrentTrack((prev) =>
                    prev && prev.id === failedTrackId ? { ...prev, streamUrl: undefined } : prev
                  );
                  setIsPlaying(true);
                });
              return;
            }

            // Fall back seamlessly to YouTube IFrame if direct audio fails for all alternatives
            audioLoadingRef.current = false;
            setIsAudioBuffering(false);
            wantPlayRef.current = true;
            setCurrentTrack((prev) =>
              prev && prev.id === failedTrackId ? { ...prev, streamUrl: undefined } : prev
            );
            setIsPlaying(true);
          }
        }}
      />

      {/* YouTube IFrame Bridge for fallback playback when direct audio is unavailable */}
      <YouTubePlayerBridge
        videoId={isCurrentSynthetic ? currentTrack?.youtubeId || null : null}
        isPlaying={isCurrentSynthetic && isPlaying}
        volume={volume}
        muted={muted}
        playbackRate={audioSettings.playbackRate}
        seekRequest={ytSeekRequest}
        visible={false}
        onProgress={(t, d) => {
          setCurrentTime(t);
          if (d > 0) setDuration(d);
        }}
        onEnded={playNext}
        onStateChange={(playing) => {
          if (isYouTubeBacked(currentTrack)) setIsPlaying(playing);
        }}
        onError={() => {
          const failedId = currentTrack?.youtubeId;
          if (!currentTrack || !failedId) {
            showToast(tRef.current.toasts.embedBlocked);
            playNext();
            return;
          }
          ytEmbedFailedIdsRef.current.add(failedId);

          // If local yt-dlp is available and hasn't failed for this ID, bypass embed restriction directly
          if (localYouTubeAudioRef.current && !ytAudioFailedIdsRef.current.has(failedId)) {
            audioLoadingRef.current = true;
            wantPlayRef.current = true;
            setCurrentTrack((prev) =>
              prev && prev.id === currentTrack.id
                ? {
                    ...prev,
                    streamUrl: `/api/youtube/audio/${encodeURIComponent(failedId)}`,
                    isFullStream: true,
                  }
                : prev
            );
            setIsPlaying(true);
            return;
          }

          // Otherwise automatically swap to another clean verified YouTube upload of the SAME song
          const altKey = `${currentTrack.id}:${failedId}`;
          if (ytAltInFlightRef.current.has(altKey)) return;
          ytAltInFlightRef.current.add(altKey);
          const exclude = [...ytEmbedFailedIdsRef.current].join(',');
          const params = new URLSearchParams({
            title: currentTrack.title,
            artist: currentTrack.artist,
            duration: String(currentTrack.duration || 0),
            exclude,
          });
          const targetTrackId = currentTrack.id;
          fetch(`/api/youtube/alternatives?${params.toString()}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((data: { best?: { youtubeId: string; duration?: number } | null } | null) => {
              if (data?.best?.youtubeId) {
                const nextId = data.best.youtubeId;
                const nextDur = data.best.duration;
                wantPlayRef.current = true;
                setCurrentTrack((prev) =>
                  prev && prev.id === targetTrackId
                    ? {
                        ...prev,
                        youtubeId: nextId,
                        streamUrl: undefined,
                        duration: nextDur || prev.duration,
                      }
                    : prev
                );
                setIsPlaying(true);
                return;
              }
              showToast(tRef.current.toasts.embedBlocked);
              playNext();
            })
            .catch(() => {
              showToast(tRef.current.toasts.embedBlocked);
              playNext();
            })
            .finally(() => {
              ytAltInFlightRef.current.delete(altKey);
            });
        }}
      />

      {/* Whole-UI Shake Layer (excludes AmbientBackdrop so background and UI shake cleanly) */}
      <div
        ref={uiShakeRef}
        className="relative z-10 flex flex-col flex-1 min-h-0 w-full"
      >
      {/* Desktop Shell: Sidebar + Main Workspace */}
      <div
        className={`relative z-10 flex-1 min-h-0 flex gap-3 overflow-hidden ${
          view === 'lyrics' && settings.wholeScreenCover && lyricsCoverOnly && currentTrack
            ? 'p-0'
            : `p-3 ${view === 'lyrics' ? 'pb-3' : 'pb-2'}`
        }`}
      >
        {/* Smooth Slide-Out Three-Lines Navigation Drawer */}
        <AnimatePresence>
          {mobileNavOpen && (
            <>
              <motion.div
                key="nav-drawer-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
                className={`fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] ${
                  settings.navigationStyle === 'menu' || view === 'lyrics' ? '' : 'lg:hidden'
                }`}
                onClick={() => setMobileNavOpen(false)}
              />
              <motion.aside
                key="nav-drawer-panel"
                initial={{ x: -270, opacity: 0.85 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: -270, opacity: 0.85 }}
                transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.85 }}
                className={`fixed inset-y-3 left-3 z-50 flex shadow-2xl w-[236px] shrink-0 flex-col glass-panel p-4 gap-5 overflow-hidden ${
                  settings.navigationStyle === 'menu' || view === 'lyrics' ? '' : 'lg:hidden'
                }`}
              >
                {navDrawerContent}
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Static Desktop Sidebar (slides left off screen when entering Lyrics) */}
        <AnimatePresence initial={false}>
          {view !== 'lyrics' && settings.navigationStyle === 'sidebar' && (
            <motion.aside
              key="desktop-sidebar"
              initial={{ width: 0, x: -40, opacity: 0, marginRight: -12 }}
              animate={{ width: 236, x: 0, opacity: 1, marginRight: 0 }}
              exit={{ width: 0, x: -250, opacity: 0, marginRight: -12 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="hidden lg:flex shrink-0 flex-col overflow-hidden"
            >
              <div className="w-[236px] h-full flex flex-col glass-panel p-4 gap-5 overflow-hidden">
                {navDrawerContent}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Main Content Viewport */}
        <main
          className={`relative flex-1 min-w-0 flex flex-col overflow-hidden ${
            view === 'lyrics' && settings.wholeScreenCover && lyricsCoverOnly && currentTrack ? '' : 'glass-panel'
          }`}
        >
          {/* Top Bar */}
          {view !== 'lyrics' && (
          <header className="shrink-0 flex items-center justify-between gap-4 px-5 py-3.5">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className={`${
                  settings.navigationStyle === 'menu' ? 'flex' : 'flex lg:hidden'
                } w-8 h-8 rounded-lg items-center justify-center hover:bg-white/10 transition-colors cursor-pointer shrink-0`}
                style={{ color: 'var(--fg-secondary)' }}
                aria-label={t.nav.openMenu}
                title={t.nav.menu}
              >
                <Menu className="w-4 h-4" />
              </button>

              {historyStack.length > 0 && (
                <button
                  type="button"
                  onClick={goBack}
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  style={{ color: 'var(--fg-primary)' }}
                  aria-label={t.nav.goBack}
                  title={t.nav.goBack}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}

              <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-55 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.nav.searchPlaceholder}
                  className="w-full pl-9 pr-4 py-2 rounded-xl text-sm bg-black/15 dark:bg-black/25 border border-white/10 outline-none focus:border-[var(--accent)] transition-colors"
                />
              </form>
            </div>
          </header>
          )}

          {/* Scrollable Body */}
          <div
            className={`flex-1 min-h-0 ${
              view === 'lyrics' ? 'overflow-hidden p-0' : 'overflow-y-auto glass-scroll p-5 sm:p-6'
            }`}
          >
            {/* DISCOVER VIEW */}
            {view === 'discover' && (
              <div className="space-y-10 pb-8 pt-2">
                {recentSongs.length === 0 && listenedArtists.length === 0 ? (
                  <div className="glass-panel-subtle py-20 px-6 flex flex-col items-center text-center gap-3 rounded-2xl">
                    <Disc3 className="w-10 h-10 opacity-40" />
                    <h1 className="font-display text-xl font-semibold">
                      {t.discover.emptyTitle}
                    </h1>
                    <p className="text-sm max-w-md" style={{ color: 'var(--fg-muted)' }}>
                      {t.discover.emptyHint}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigateTo('search')}
                      className="mt-2 flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold accent-btn cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      {t.discover.startListening}
                    </button>
                  </div>
                ) : (
                  <>
                    {recentSongs.length > 0 && (
                      <section className="space-y-5">
                        <h1 className="font-your-mixes text-3xl sm:text-4xl font-bold tracking-wide">
                          {t.discover.recentSongsFirst}{' '}
                          <span style={{ color: 'var(--accent)' }}>
                            {t.discover.recentSongsAccent}
                          </span>
                        </h1>

                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 sm:gap-5">
                          {recentSongs.map((track) => (
                            <HomeSongCard
                              key={track.id}
                              track={track}
                              isCurrent={Boolean(
                                currentTrack &&
                                  (currentTrack.id === track.id || areSameTrack(currentTrack, track))
                              )}
                              isPlaying={isPlaying}
                              onPlay={() =>
                                playTrack(track, [track], true, undefined, { radioMode: true })
                              }
                              onOpenArtist={
                                track.artistId
                                  ? () => openArtist(track.artistId!)
                                  : undefined
                              }
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {listenedArtists.length > 0 && (
                      <section className="space-y-5">
                        <h2 className="font-your-mixes text-3xl sm:text-4xl font-bold tracking-wide">
                          {t.discover.yourArtistsFirst}{' '}
                          <span style={{ color: 'var(--accent)' }}>
                            {t.discover.yourArtistsAccent}
                          </span>
                        </h2>

                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 sm:gap-5">
                          {listenedArtists.map((artist) => {
                            const isArtistTrackCurrent = Boolean(
                              currentTrack &&
                                artist.tracks.some((tr) => tr.id === currentTrack.id)
                            );
                            const isCurrentArtistPlaying = Boolean(
                              isPlaying && isArtistTrackCurrent
                            );
                            return (
                              <HomeArtistCard
                                key={artist.key}
                                artist={artist}
                                isCurrentArtistPlaying={isCurrentArtistPlaying}
                                onOpen={() => {
                                  if (artist.artistId) {
                                    openArtist(artist.artistId);
                                  } else {
                                    setSearchQuery(artist.name);
                                    setSearchTab('all');
                                    navigateTo('search');
                                    runSearch(artist.name);
                                  }
                                }}
                                onPlay={() => {
                                  if (artist.tracks.length === 0) return;
                                  if (isArtistTrackCurrent) {
                                    togglePlay();
                                  } else {
                                    playTrack(
                                      artist.tracks[0],
                                      artist.tracks,
                                      true,
                                      undefined,
                                      { radioMode: true }
                                    );
                                  }
                                }}
                              />
                            );
                          })}
                        </div>
                      </section>
                    )}
                  </>
                )}
              </div>
            )}

            {/* SEARCH VIEW */}
            {view === 'search' && (
              <div className="space-y-6 pb-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display text-3xl font-semibold tracking-tight">
                      {searchQuery.trim() ? t.search.resultsFor(searchQuery.trim()) : t.search.title}
                    </h1>
                    <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                      {t.search.subtitle}
                    </p>
                  </div>
                </div>

                {/* Search Engine Tabs */}
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl glass-panel-subtle w-fit">
                  {(
                    [
                      ['all', t.search.tabs.all],
                      ['spotify', t.search.tabs.spotify],
                      ['ytmusic', t.search.tabs.ytmusic],
                      ['youtube', t.search.tabs.youtube],
                      ['audius', t.search.tabs.audius],
                      ['itunes', t.search.tabs.itunes],
                      ['albums', t.search.tabs.albums],
                      ['artists', t.search.tabs.artists],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSearchTab(id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                      style={
                        searchTab === id
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                          : { color: 'var(--fg-secondary)' }
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {searching ? (
                  <div className="py-16 flex items-center justify-center gap-3 text-sm" style={{ color: 'var(--fg-muted)' }}>
                    <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--accent)' }} />
                    {t.search.loading}
                  </div>
                ) : !searchQuery.trim() ? (
                  <div className="py-16 text-center space-y-2">
                    <Search className="w-8 h-8 mx-auto opacity-40" />
                    <p className="text-sm font-medium">{t.search.emptyTitle}</p>
                    <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                      {t.search.emptyHint}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-8">
                    {(searchTab === 'all' || searchTab === 'artists') &&
                      searchResults.artists.length > 0 && (
                        <section className="space-y-3">
                          <h2 className="font-display text-lg font-semibold">{t.search.artists}</h2>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                            {searchResults.artists.map((artist) => {
                              const saved = savedArtistIds.has(artist.id);
                              return (
                                <div
                                  key={artist.id}
                                  className="glass-panel-subtle p-4 rounded-2xl flex flex-col items-center text-center gap-2.5 hover:bg-white/10 transition-colors"
                                >
                                  <button
                                    type="button"
                                    onClick={() => openArtist(artist.id)}
                                    className="cursor-pointer"
                                  >
                                    <Artwork
                                      src={artist.artwork}
                                      alt={artist.name}
                                      kind="artist"
                                      className="w-20 h-20 shadow-lg"
                                      rounded="rounded-full"
                                    />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openArtist(artist.id)}
                                    className="text-sm font-semibold truncate w-full hover:underline cursor-pointer"
                                  >
                                    {artist.name}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleSaveArtist(artist)}
                                    className="flex items-center gap-1 text-xs cursor-pointer"
                                    style={saved ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
                                  >
                                    <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                                    {saved ? t.common.saved : t.search.saveArtist}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      )}

                    {(searchTab === 'all' || searchTab === 'spotify') &&
                      (searchTab === 'all' ? allEnginesDisplay.spotify : searchResults.spotifyTracks)
                        .length > 0 && (
                        <section className="space-y-3">
                          <h2 className="font-display text-lg font-semibold">Spotify</h2>
                          <div className="glass-panel-subtle p-2 space-y-0.5">
                            {(searchTab === 'all'
                              ? allEnginesDisplay.spotify
                              : searchResults.spotifyTracks.slice(0, 20)
                            ).map((track, idx) => (
                              <TrackRow
                                key={track.id}
                                track={track}
                                index={idx}
                                isCurrent={currentTrack?.id === track.id}
                                isPlaying={isPlaying}
                                isSaved={savedSongIds.has(track.id)}
                                playlists={playlists}
                                onPlay={() =>
                                  playTrack(track, [track], true, undefined, { radioMode: true })
                                }
                                onToggleSave={() => toggleSaveSong(track)}
                                onAddToPlaylist={() => setPlaylistModalTrack(track)}
                              />
                            ))}
                          </div>
                        </section>
                      )}

                    {(searchTab === 'all' || searchTab === 'ytmusic') &&
                      (searchTab === 'all' ? allEnginesDisplay.ytmusic : searchResults.ytmusicTracks)
                        .length > 0 && (
                        <section className="space-y-3">
                          <h2 className="font-display text-lg font-semibold">YouTube Music</h2>
                          <div className="glass-panel-subtle p-2 space-y-0.5">
                            {(searchTab === 'all'
                              ? allEnginesDisplay.ytmusic
                              : searchResults.ytmusicTracks.slice(0, 20)
                            ).map((track, idx) => (
                              <TrackRow
                                key={track.id}
                                track={track}
                                index={idx}
                                isCurrent={currentTrack?.id === track.id}
                                isPlaying={isPlaying}
                                isSaved={savedSongIds.has(track.id)}
                                playlists={playlists}
                                onPlay={() =>
                                  playTrack(track, [track], true, undefined, { radioMode: true })
                                }
                                onToggleSave={() => toggleSaveSong(track)}
                                onAddToPlaylist={() => setPlaylistModalTrack(track)}
                              />
                            ))}
                          </div>
                        </section>
                      )}

                    {(searchTab === 'all' || searchTab === 'youtube') &&
                      (searchTab === 'all' ? allEnginesDisplay.youtube : searchResults.youtubeTracks)
                        .length > 0 && (
                        <section className="space-y-3">
                          <h2 className="font-display text-lg font-semibold">YouTube</h2>
                          <div className="glass-panel-subtle p-2 space-y-0.5">
                            {(searchTab === 'all'
                              ? allEnginesDisplay.youtube
                              : searchResults.youtubeTracks.slice(0, 16)
                            ).map((track, idx) => (
                              <TrackRow
                                key={track.id}
                                track={track}
                                index={idx}
                                isCurrent={currentTrack?.id === track.id}
                                isPlaying={isPlaying}
                                isSaved={savedSongIds.has(track.id)}
                                playlists={playlists}
                                onPlay={() =>
                                  playTrack(track, [track], true, undefined, { radioMode: true })
                                }
                                onToggleSave={() => toggleSaveSong(track)}
                                onAddToPlaylist={() => setPlaylistModalTrack(track)}
                              />
                            ))}
                          </div>
                        </section>
                      )}

                    {(searchTab === 'all' || searchTab === 'audius') &&
                      (searchTab === 'all' ? allEnginesDisplay.audius : searchResults.audiusTracks)
                        .length > 0 && (
                        <section className="space-y-3">
                          <h2 className="font-display text-lg font-semibold">{t.search.fullStreams}</h2>
                          <div className="glass-panel-subtle p-2 space-y-0.5">
                            {(searchTab === 'all'
                              ? allEnginesDisplay.audius
                              : searchResults.audiusTracks.slice(0, 12)
                            ).map((track, idx) => (
                              <TrackRow
                                key={track.id}
                                track={track}
                                index={idx}
                                isCurrent={currentTrack?.id === track.id}
                                isPlaying={isPlaying}
                                isSaved={savedSongIds.has(track.id)}
                                playlists={playlists}
                                onPlay={() =>
                                  playTrack(track, [track], true, undefined, { radioMode: true })
                                }
                                onToggleSave={() => toggleSaveSong(track)}
                                onAddToPlaylist={() => setPlaylistModalTrack(track)}
                              />
                            ))}
                          </div>
                        </section>
                      )}

                    {(searchTab === 'all' || searchTab === 'itunes') &&
                      (searchTab === 'all' ? allEnginesDisplay.catalog : searchResults.tracks)
                        .length > 0 && (
                        <section className="space-y-3">
                          <h2 className="font-display text-lg font-semibold">{t.search.songs}</h2>
                          <div className="glass-panel-subtle p-2 space-y-0.5">
                            {(searchTab === 'all'
                              ? allEnginesDisplay.catalog
                              : searchResults.tracks
                            ).map((track, idx) => (
                              <TrackRow
                                key={track.id}
                                track={track}
                                index={idx}
                                isCurrent={currentTrack?.id === track.id}
                                isPlaying={isPlaying}
                                isSaved={savedSongIds.has(track.id)}
                                playlists={playlists}
                                onPlay={() =>
                                  playTrack(track, [track], true, undefined, { radioMode: true })
                                }
                                onToggleSave={() => toggleSaveSong(track)}
                                onAddToPlaylist={() => setPlaylistModalTrack(track)}
                                onOpenAlbum={track.albumId ? () => openAlbum(track.albumId!) : undefined}
                                onOpenArtist={track.artistId ? () => openArtist(track.artistId!) : undefined}
                              />
                            ))}
                          </div>
                        </section>
                      )}

                    {(searchTab === 'all' || searchTab === 'albums') &&
                      searchResults.albums.length > 0 && (
                        <section className="space-y-3">
                          <h2 className="font-display text-lg font-semibold">{t.search.albums}</h2>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                            {searchResults.albums.map((album) => {
                              const saved = savedAlbumIds.has(album.id);
                              return (
                                <div
                                  key={album.id}
                                  className="glass-panel-subtle p-3 rounded-2xl flex flex-col gap-2 hover:bg-white/10 transition-colors"
                                >
                                  <button
                                    type="button"
                                    onClick={() => openAlbum(album.id)}
                                    className="cursor-pointer"
                                  >
                                    <Artwork
                                      src={album.artwork}
                                      alt={album.title}
                                      kind="album"
                                      className="w-full aspect-square shadow-lg"
                                      rounded="rounded-xl"
                                    />
                                  </button>
                                  <div className="flex items-start justify-between gap-2 min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => openAlbum(album.id)}
                                      className="min-w-0 text-left cursor-pointer"
                                    >
                                      <div className="text-sm font-semibold truncate">{album.title}</div>
                                      <div className="text-xs truncate" style={{ color: 'var(--fg-muted)' }}>
                                        {album.artist}
                                      </div>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleSaveAlbum(album)}
                                      className="shrink-0 cursor-pointer"
                                      style={saved ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
                                      aria-label={t.search.saveAlbum}
                                    >
                                      <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      )}
                  </div>
                )}
              </div>
            )}

            {/* LIBRARY / FAVOURITES VIEW */}
            {view === 'library' && (
              <div className="space-y-6 pb-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h1 className="font-display text-3xl font-semibold tracking-tight">
                      {t.library.title}
                    </h1>
                    <div className="flex items-center gap-2 text-xs mt-1 font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                      <span>{t.common.songs(savedSongs.length)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{t.common.albums(savedAlbums.length)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{t.common.artists(savedArtists.length)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{t.common.playlists(playlists.length)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded-xl glass-panel-subtle">
                    {(
                      [
                        ['songs', t.library.tabs.songs],
                        ['albums', t.library.tabs.albums],
                        ['artists', t.library.tabs.artists],
                        ['playlists', t.library.tabs.playlists],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setLibraryTab(id)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                        style={
                          libraryTab === id
                            ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                            : { color: 'var(--fg-secondary)' }
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {libraryTab === 'songs' &&
                  (savedSongs.length === 0 ? (
                    <div className="glass-panel-subtle py-16 text-center space-y-2">
                      <Heart className="w-8 h-8 mx-auto opacity-35" />
                      <p className="text-sm font-medium">{t.library.noSongsTitle}</p>
                      <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                        {t.library.noSongsHint}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() =>
                          playTrack(savedSongs[0], savedSongs, true, undefined, { radioMode: true })
                        }
                        className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold accent-btn cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        {t.library.playFavourites}
                      </button>
                      <div className="glass-panel-subtle p-2 space-y-0.5">
                        {savedSongs.map((track, idx) => (
                          <TrackRow
                            key={track.id}
                            track={track}
                            index={idx}
                            isCurrent={currentTrack?.id === track.id}
                            isPlaying={isPlaying}
                            isSaved
                            playlists={playlists}
                            onPlay={() =>
                              playTrack(track, savedSongs, true, undefined, { radioMode: true })
                            }
                            onToggleSave={() => toggleSaveSong(track)}
                            onAddToPlaylist={() => setPlaylistModalTrack(track)}
                            onOpenAlbum={track.albumId ? () => openAlbum(track.albumId!) : undefined}
                            onOpenArtist={track.artistId ? () => openArtist(track.artistId!) : undefined}
                          />
                        ))}
                      </div>
                    </div>
                  ))}

                {libraryTab === 'albums' &&
                  (savedAlbums.length === 0 ? (
                    <div className="glass-panel-subtle py-16 text-center space-y-2">
                      <Disc3 className="w-8 h-8 mx-auto opacity-35" />
                      <p className="text-sm font-medium">{t.library.noAlbumsTitle}</p>
                      <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                        {t.library.noAlbumsHint}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                      {savedAlbums.map((album) => (
                        <div
                          key={album.id}
                          className="glass-panel-subtle p-3 rounded-2xl flex flex-col gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => openAlbum(album.id)}
                            className="cursor-pointer"
                          >
                            <Artwork
                              src={album.artwork}
                              alt={album.title}
                              kind="album"
                              className="w-full aspect-square shadow-lg"
                              rounded="rounded-xl"
                            />
                          </button>
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => openAlbum(album.id)}
                              className="min-w-0 text-left cursor-pointer"
                            >
                              <div className="text-sm font-semibold truncate">{album.title}</div>
                              <div className="text-xs truncate" style={{ color: 'var(--fg-muted)' }}>
                                {album.artist}
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleSaveAlbum(album)}
                              className="shrink-0 cursor-pointer"
                              style={{ color: 'var(--accent)' }}
                              aria-label={t.library.removeAlbum}
                            >
                              <Heart className="w-3.5 h-3.5 fill-current" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}

                {libraryTab === 'artists' &&
                  (savedArtists.length === 0 ? (
                    <div className="glass-panel-subtle py-16 text-center space-y-2">
                      <UserRound className="w-8 h-8 mx-auto opacity-35" />
                      <p className="text-sm font-medium">{t.library.noArtistsTitle}</p>
                      <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                        {t.library.noArtistsHint}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                      {savedArtists.map((artist) => (
                        <div
                          key={artist.id}
                          className="glass-panel-subtle p-4 rounded-2xl flex flex-col items-center text-center gap-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => openArtist(artist.id)}
                            className="cursor-pointer"
                          >
                            <Artwork
                              src={artistPhotos[artist.name.trim().toLowerCase()] || artist.artwork}
                              alt={artist.name}
                              kind="artist"
                              className="w-20 h-20 shadow-lg"
                              rounded="rounded-full"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => openArtist(artist.id)}
                            className="text-sm font-semibold truncate w-full cursor-pointer hover:underline"
                          >
                            {artist.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSaveArtist(artist)}
                            className="text-xs flex items-center gap-1 cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                          >
                            <Heart className="w-3.5 h-3.5 fill-current" />
                            {t.common.saved}
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}

                {libraryTab === 'playlists' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCreatePlModal(true)}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold accent-btn cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t.library.newPlaylist}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowImportYtModal(true)}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        {t.library.importYt}
                      </button>
                    </div>
                    {playlists.length === 0 ? (
                      <div className="glass-panel-subtle py-12 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
                        {t.library.noPlaylists}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
                        {playlists.map((pl) => (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={() => {
                              setActivePlaylistId(pl.id);
                              navigateTo('playlist-detail');
                            }}
                            className="glass-panel-subtle p-3 rounded-2xl text-left flex flex-col gap-2.5 hover:bg-white/10 transition-colors cursor-pointer"
                          >
                            <div
                              className="w-full aspect-square rounded-xl overflow-hidden flex items-center justify-center"
                              style={{
                                background: pl.accentColor
                                  ? `linear-gradient(135deg, ${pl.accentColor}88, rgba(15,23,42,0.75))`
                                  : undefined,
                              }}
                            >
                              {pl.artwork || pl.tracks[0]?.artwork ? (
                                <Artwork
                                  src={pl.artwork || pl.tracks[0]?.artwork}
                                  alt={pl.name}
                                  className="w-full h-full"
                                  rounded="rounded-xl"
                                />
                              ) : (
                                <ListMusic className="w-10 h-10 opacity-70" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold truncate">{pl.name}</div>
                              <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                                {t.common.tracks(pl.tracks.length)}
                                {pl.isYouTubeImport ? ' · YouTube' : ''}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* PLAYLISTS VIEW */}
            {view === 'playlists' && (
              <div className="space-y-6 pb-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h1 className="font-display text-3xl font-semibold tracking-tight">{t.playlists.title}</h1>
                    <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                      {t.playlists.subtitle}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowImportYtModal(true)}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold accent-btn cursor-pointer whitespace-nowrap"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      {t.playlists.importYt}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCreatePlModal(true)}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t.playlists.newPlaylist}
                    </button>
                  </div>
                </div>

                {playlists.length === 0 ? (
                  <div className="glass-panel-subtle py-16 px-6 flex flex-col items-center text-center gap-3">
                    <ListMusic className="w-10 h-10 opacity-40" />
                    <h2 className="font-display text-lg font-semibold">{t.playlists.emptyTitle}</h2>
                    <p className="text-sm max-w-md" style={{ color: 'var(--fg-muted)' }}>
                      {t.playlists.emptyHint}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
                    {playlists.map((pl) => (
                      <div
                        key={pl.id}
                        className="group glass-panel-subtle p-3 rounded-2xl flex flex-col gap-2.5 hover:bg-white/10 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActivePlaylistId(pl.id);
                            navigateTo('playlist-detail');
                          }}
                          className="w-full cursor-pointer"
                        >
                          <div
                            className="w-full aspect-square rounded-xl overflow-hidden flex items-center justify-center shadow-lg"
                            style={{
                              background: pl.accentColor
                                ? `linear-gradient(135deg, ${pl.accentColor}99, rgba(15,23,42,0.8))`
                                : 'linear-gradient(135deg, rgba(var(--accent-rgb), 0.3), rgba(15,23,42,0.7))',
                            }}
                          >
                            {pl.artwork || pl.tracks[0]?.artwork ? (
                              <Artwork
                                src={pl.artwork || pl.tracks[0]?.artwork}
                                alt={pl.name}
                                className="w-full h-full"
                                rounded="rounded-xl"
                              />
                            ) : (
                              <ListMusic className="w-10 h-10 opacity-75" />
                            )}
                          </div>
                        </button>
                        <div className="flex items-start justify-between gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActivePlaylistId(pl.id);
                              navigateTo('playlist-detail');
                            }}
                            className="min-w-0 text-left cursor-pointer"
                          >
                            <div className="text-sm font-semibold truncate">{pl.name}</div>
                            <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                              {t.common.tracks(pl.tracks.length)}
                              {pl.isYouTubeImport ? ' · YouTube' : ''}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePlaylist(pl.id)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center opacity-0 group-hover:opacity-70 hover:!opacity-100 hover:bg-red-500/15 hover:text-red-400 cursor-pointer shrink-0"
                            aria-label={t.playlists.deleteLabel(pl.name)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* PLAYLIST DETAIL */}
            {view === 'playlist-detail' && activePlaylist && (
              <div className="space-y-6 pb-8">
                <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
                  <div
                    className="w-40 h-40 rounded-2xl overflow-hidden shadow-2xl shrink-0 flex items-center justify-center"
                    style={{
                      background: activePlaylist.accentColor
                        ? `linear-gradient(135deg, ${activePlaylist.accentColor}aa, rgba(15,23,42,0.8))`
                        : 'linear-gradient(135deg, rgba(var(--accent-rgb),0.35), rgba(15,23,42,0.75))',
                    }}
                  >
                    {activeDailyMix ? (
                      <MixArtwork
                        artworkUrl={activeDailyMix.leadArtwork}
                        palette={activeDailyMix.palette}
                        index={activeDailyMix.index}
                        className="w-full h-full"
                        size="hero"
                      />
                    ) : activePlaylist.artwork || activePlaylist.tracks[0]?.artwork ? (
                      <Artwork
                        src={activePlaylist.artwork || activePlaylist.tracks[0]?.artwork}
                        alt={activePlaylist.name}
                        className="w-full h-full"
                        rounded="rounded-2xl"
                      />
                    ) : (
                      <ListMusic className="w-12 h-12 opacity-75" />
                    )}
                  </div>
                  <div className="space-y-2.5 flex-1 min-w-0">
                    <div className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                      {activeDailyMix
                        ? t.playlists.badgeMix
                        : activePlaylist.isYouTubeImport
                          ? t.playlists.badgeYt
                          : t.playlists.badgeCustom}
                    </div>
                    {!activeDailyMix && editingPlaylistName ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const trimmed = playlistNameDraft.trim();
                          if (trimmed) {
                            setPlaylists((prev) =>
                              prev.map((p) =>
                                p.id === activePlaylist.id ? { ...p, name: trimmed } : p
                              )
                            );
                          }
                          setEditingPlaylistName(false);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={playlistNameDraft}
                          onChange={(e) => setPlaylistNameDraft(e.target.value)}
                          className="font-display text-2xl sm:text-3xl font-semibold bg-black/20 px-3 py-1 rounded-xl border border-white/20 outline-none focus:border-[var(--accent)]"
                          autoFocus
                        />
                        <button
                          type="submit"
                          className="w-9 h-9 rounded-lg accent-btn flex items-center justify-center cursor-pointer"
                          aria-label={t.playlists.saveName}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-2">
                        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight truncate">
                          {activeDailyMix ? t.discover.mixName(activeDailyMix.index) : activePlaylist.name}
                        </h1>
                        {!activeDailyMix && (
                          <button
                            type="button"
                            onClick={() => {
                              setPlaylistNameDraft(activePlaylist.name);
                              setEditingPlaylistName(true);
                            }}
                            className="w-8 h-8 rounded-lg flex items-center justify-center opacity-55 hover:opacity-100 hover:bg-white/10 cursor-pointer shrink-0"
                            aria-label={t.playlists.rename}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                    <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                      {t.common.tracks(activePlaylist.tracks.length)}
                      {activePlaylist.description
                        ? ` · ${
                            activeDailyMix && activePlaylist.description === 'Mixed selection'
                              ? t.discover.mixedSelection
                              : activePlaylist.description
                          }`
                        : ''}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={activePlaylist.tracks.length === 0}
                        onClick={() =>
                          playTrack(activePlaylist.tracks[0], activePlaylist.tracks)
                        }
                        className="flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold accent-btn disabled:opacity-40 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        {t.common.playAll}
                      </button>
                      <button
                        type="button"
                        disabled={activePlaylist.tracks.length < 2}
                        onClick={() => {
                          setShuffle(true);
                          const rand =
                            activePlaylist.tracks[
                              Math.floor(Math.random() * activePlaylist.tracks.length)
                            ];
                          playTrack(rand, activePlaylist.tracks);
                        }}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium glass-panel-subtle hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        {t.common.shuffle}
                      </button>
                      {!activeDailyMix && (
                        <button
                          type="button"
                          onClick={() => handleDeletePlaylist(activePlaylist.id)}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-red-400 hover:bg-red-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {t.common.delete}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {activePlaylist.tracks.length === 0 ? (
                  <div className="glass-panel-subtle py-12 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
                    {activeDailyMix
                      ? t.playlists.emptyMixHint
                      : t.playlists.emptyPlaylistHint}
                  </div>
                ) : (
                  <div className="glass-panel-subtle p-2 space-y-0.5">
                    {activePlaylist.tracks.map((track, idx) => (
                      <TrackRow
                        key={`${track.id}-${idx}`}
                        track={track}
                        index={idx}
                        isCurrent={currentTrack?.id === track.id}
                        isPlaying={isPlaying}
                        isSaved={savedSongIds.has(track.id)}
                        playlists={playlists}
                        onPlay={() => playTrack(track, activePlaylist.tracks)}
                        onToggleSave={() => toggleSaveSong(track)}
                        onAddToPlaylist={() => setPlaylistModalTrack(track)}
                        onRemove={
                          activeDailyMix
                            ? undefined
                            : () => handleRemoveFromPlaylist(activePlaylist.id, track.id)
                        }
                        removeLabel={activeDailyMix ? undefined : t.playlists.removeFromPlaylist}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ALBUM DETAIL */}
            {view === 'album-detail' && (
              <div className="space-y-6 pb-8">
                {loadingAlbum ? (
                  <div className="py-20 flex items-center justify-center gap-3 text-sm" style={{ color: 'var(--fg-muted)' }}>
                    <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--accent)' }} />
                    {t.detail.loadingAlbum}
                  </div>
                ) : albumDetail?.album ? (
                  <>
                    <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
                      <Artwork
                        src={albumDetail.album.artwork}
                        alt={albumDetail.album.title}
                        kind="album"
                        className="w-44 h-44 shadow-2xl"
                        rounded="rounded-2xl"
                      />
                      <div className="space-y-2.5 min-w-0">
                        <div className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                          {t.detail.albumBadge}{albumDetail.album.year ? ` · ${albumDetail.album.year}` : ''}
                        </div>
                        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight">
                          {albumDetail.album.title}
                        </h1>
                        <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--fg-secondary)' }}>
                          {albumDetail.album.artistId ? (
                            <button
                              type="button"
                              onClick={() => openArtist(albumDetail.album!.artistId!)}
                              className="hover:underline cursor-pointer"
                            >
                              {albumDetail.album.artist}
                            </button>
                          ) : (
                            <span>{albumDetail.album.artist}</span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num text-xs" style={{ color: 'var(--fg-muted)' }}>
                            {t.common.tracks(albumDetail.tracks.length)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={albumDetail.tracks.length === 0}
                            onClick={() =>
                              playTrack(albumDetail.tracks[0], albumDetail.tracks, true, undefined, {
                                radioMode: true,
                              })
                            }
                            className="flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold accent-btn cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            {t.detail.playAlbum}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSaveAlbum(albumDetail.album!)}
                            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium glass-panel-subtle hover:bg-white/10 cursor-pointer"
                            style={
                              savedAlbumIds.has(albumDetail.album.id)
                                ? { color: 'var(--accent)' }
                                : undefined
                            }
                          >
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                savedAlbumIds.has(albumDetail.album.id) ? 'fill-current' : ''
                              }`}
                            />
                            {savedAlbumIds.has(albumDetail.album.id)
                              ? t.common.savedInLibrary
                              : t.detail.saveAlbum}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="glass-panel-subtle p-2 space-y-0.5">
                      {albumDetail.tracks.map((track, idx) => (
                        <TrackRow
                          key={track.id}
                          track={track}
                          index={idx}
                          isCurrent={currentTrack?.id === track.id}
                          isPlaying={isPlaying}
                          isSaved={savedSongIds.has(track.id)}
                          playlists={playlists}
                          onPlay={() =>
                            playTrack(track, albumDetail.tracks, true, undefined, {
                              radioMode: true,
                            })
                          }
                          onToggleSave={() => toggleSaveSong(track)}
                          onAddToPlaylist={() => setPlaylistModalTrack(track)}
                        />
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="py-12 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
                    {t.detail.albumError(selectedAlbumId)}
                  </div>
                )}
              </div>
            )}

            {/* ARTIST DETAIL */}
            {view === 'artist-detail' && (
              <div className="space-y-8 pb-8">
                {loadingArtist ? (
                  <div className="py-20 flex items-center justify-center gap-3 text-sm" style={{ color: 'var(--fg-muted)' }}>
                    <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--accent)' }} />
                    {t.detail.loadingArtist}
                  </div>
                ) : artistDetail?.artist ? (
                  <>
                    <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
                      <Artwork
                        src={artistDetail.artist.artwork}
                        alt={artistDetail.artist.name}
                        kind="artist"
                        className="w-40 h-40 shadow-2xl"
                        rounded="rounded-full"
                      />
                      <div className="space-y-2.5">
                        <div className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                          {t.detail.artistBadge}
                          {artistDetail.artist.genre ? ` · ${artistDetail.artist.genre}` : ''}
                        </div>
                        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight">
                          {artistDetail.artist.name}
                        </h1>
                        <div className="flex items-center gap-2 pt-1">
                          {artistDetail.tracks.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                playTrack(
                                  artistDetail.tracks[0],
                                  artistDetail.tracks,
                                  true,
                                  undefined,
                                  { radioMode: true }
                                )
                              }
                              className="flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold accent-btn cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              {t.detail.playTop}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleSaveArtist(artistDetail.artist!)}
                            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium glass-panel-subtle hover:bg-white/10 cursor-pointer"
                            style={
                              savedArtistIds.has(artistDetail.artist.id)
                                ? { color: 'var(--accent)' }
                                : undefined
                            }
                          >
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                savedArtistIds.has(artistDetail.artist.id) ? 'fill-current' : ''
                              }`}
                            />
                            {savedArtistIds.has(artistDetail.artist.id)
                              ? t.common.savedInLibrary
                              : t.detail.saveArtist}
                          </button>
                        </div>
                      </div>
                    </div>

                    {artistDetail.tracks.length > 0 && (
                      <section className="space-y-3">
                        <h2 className="font-display text-xl font-semibold">{t.detail.popularSongs}</h2>
                        <div className="glass-panel-subtle p-2 space-y-0.5">
                          {artistDetail.tracks.map((track, idx) => (
                            <TrackRow
                              key={track.id}
                              track={track}
                              index={idx}
                              isCurrent={currentTrack?.id === track.id}
                              isPlaying={isPlaying}
                              isSaved={savedSongIds.has(track.id)}
                              playlists={playlists}
                              onPlay={() =>
                                playTrack(track, artistDetail.tracks, true, undefined, {
                                  radioMode: true,
                                })
                              }
                              onToggleSave={() => toggleSaveSong(track)}
                              onAddToPlaylist={() => setPlaylistModalTrack(track)}
                              onOpenAlbum={track.albumId ? () => openAlbum(track.albumId!) : undefined}
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {artistDetail.albums.length > 0 && (
                      <section className="space-y-3">
                        <h2 className="font-display text-xl font-semibold">{t.detail.albums}</h2>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                          {artistDetail.albums.map((album) => (
                            <button
                              key={album.id}
                              type="button"
                              onClick={() => openAlbum(album.id)}
                              className="glass-panel-subtle p-3 rounded-2xl text-left flex flex-col gap-2 hover:bg-white/10 transition-colors cursor-pointer"
                            >
                              <Artwork
                                src={album.artwork}
                                alt={album.title}
                                kind="album"
                                className="w-full aspect-square shadow-lg"
                                rounded="rounded-xl"
                              />
                              <div className="text-sm font-semibold truncate">{album.title}</div>
                              <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                                {album.year || t.detail.albumBadge}
                              </div>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                ) : (
                  <div className="py-12 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
                    {t.detail.artistError(selectedArtistId)}
                  </div>
                )}
              </div>
            )}

            {/* LOCAL FILES VIEW */}
            {view === 'local' && (
              <LocalFilesView
                localTracks={localTracks}
                currentTrackId={currentTrack?.id || null}
                isPlaying={isPlaying}
                savedSongIds={savedSongIds}
                playlists={playlists}
                importing={importingLocal}
                onImportFiles={handleImportLocalFiles}
                onPlayTrack={(track, q) =>
                  playTrack(track, q, true, undefined, { radioMode: true })
                }
                onToggleSaveSong={toggleSaveSong}
                onAddToPlaylist={(track) => setPlaylistModalTrack(track)}
                onDeleteLocalTrack={handleDeleteLocalTrack}
              />
            )}

            {/* LYRICS VIEW */}
            {view === 'lyrics' && (
              <LyricsView
                currentTrack={currentTrack}
                currentTime={currentTime}
                duration={duration}
                isPlaying={isPlaying}
                isSynthetic={isCurrentSynthetic}
                settings={settings}
                coverColor={coverPalette?.primary || null}
                coverSecondaryColor={coverPalette?.secondary || null}
                coverAverageColor={coverPalette?.primary || null}
                customLyricsMap={customLyricsMap}
                onSaveCustomLyrics={(trackId, raw) => {
                  setCustomLyricsMap((prev) => {
                    const next = { ...prev };
                    if (raw.trim()) next[trackId] = raw;
                    else delete next[trackId];
                    return next;
                  });
                  showToast(raw.trim() ? tRef.current.toasts.customLyricsSaved : tRef.current.toasts.customLyricsCleared);
                }}
                onUpdateSettings={updateSettings}
                onSeek={handleSeek}
                coverOnly={lyricsCoverOnly}
                onToggleCoverOnly={() => setLyricsCoverOnly((v) => !v)}
                onTogglePlay={togglePlay}
                onPrev={playPrev}
                onNext={playNext}
                shuffle={shuffle}
                repeat={repeat}
                onToggleShuffle={() => setShuffle((s) => !s)}
                onCycleRepeat={() =>
                  setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
                }
                volume={volume}
                muted={muted}
                onVolumeChange={(v) => {
                  setVolume(v);
                  if (v > 0 && muted) setMuted(false);
                }}
                onToggleMute={() => setMuted((m) => !m)}
                onOpenMenu={() => setMobileNavOpen(true)}
                canGoBack={historyStack.length > 0}
                onGoBack={goBack}
                onAddToPlaylist={() => currentTrack && setPlaylistModalTrack(currentTrack)}
              />
            )}

            {/* VISUALIZER VIEW */}
            {view === 'visualizer' && (
              <VisualizerView
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                isSynthetic={isCurrentSynthetic}
                currentTime={currentTime}
                settings={settings}
                coverColor={coverPalette?.primary || null}
                coverSecondaryColor={coverPalette?.secondary || null}
                coverAverageColor={coverPalette?.primary || null}
                onUpdateSettings={updateSettings}
              />
            )}

            {/* AUDIO STUDIO */}
            {view === 'audio' && (
              <AudioStudioView
                audioSettings={audioSettings}
                currentTrack={currentTrack}
                isYouTubeBacked={isCurrentSynthetic}
                canInstallYtDlp={canInstallYtDlp}
                installingYtDlp={installingYtDlp}
                onUpdateAudio={handleUpdateAudio}
                onResetAudio={handleResetAudio}
                onSearchDirectAudio={handleSearchDirectAudio}
                onInstallYtDlp={handleInstallYtDlp}
              />
            )}

            {/* CUSTOMIZE STUDIO */}
            {view === 'customize' && (
              <CustomizeView
                settings={settings}
                customPresets={customPresets}
                customBgUrl={customBgUrl}
                currentCover={currentTrack?.artwork || null}
                coverAverageColor={coverPalette?.primary || null}
                cacheStats={cacheStats}
                onUpdateSettings={updateSettings}
                onSavePreset={(name) => {
                  const { language: _lang, ...visualSettings } = settings;
                  setCustomPresets((prev) => {
                    if (prev.length >= MAX_CUSTOM_PRESETS) return prev;
                    const next: CustomThemePreset = {
                      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                      name,
                      settings: visualSettings,
                      createdAt: Date.now(),
                    };
                    return [...prev, next];
                  });
                  showToast(tRef.current.settings.presetSavedToast(name));
                }}
                onApplyPreset={(preset) => {
                  pendingSettingsPatchRef.current = {};
                  if (settingsRafRef.current !== null) {
                    window.cancelAnimationFrame(settingsRafRef.current);
                    settingsRafRef.current = null;
                  }
                  setSettings((prev) => ({
                    ...DEFAULT_THEME_SETTINGS,
                    ...preset.settings,
                    language: prev.language,
                  }));
                  showToast(tRef.current.settings.presetAppliedToast(preset.name));
                }}
                onMovePreset={(id, direction) => {
                  setCustomPresets((prev) => {
                    const idx = prev.findIndex((p) => p.id === id);
                    if (idx === -1) return prev;
                    const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
                    if (targetIdx < 0 || targetIdx >= prev.length) return prev;
                    const copy = [...prev];
                    const [item] = copy.splice(idx, 1);
                    copy.splice(targetIdx, 0, item);
                    return copy;
                  });
                }}
                onDeletePreset={(id) => {
                  setCustomPresets((prev) => prev.filter((p) => p.id !== id));
                  showToast(tRef.current.settings.presetDeletedToast);
                }}
                onUploadCustomBg={handleUploadCustomBg}
                onClearCustomBg={handleClearCustomBg}
                onClearCache={handleClearAudioCache}
                onResetDefaults={() => {
                  pendingSettingsPatchRef.current = {};
                  if (settingsRafRef.current !== null) {
                    window.cancelAnimationFrame(settingsRafRef.current);
                    settingsRafRef.current = null;
                  }
                  setSettings((prev) => ({ ...DEFAULT_THEME_SETTINGS, language: prev.language }));
                  showToast(tRef.current.toasts.appearanceReset);
                }}
                onImportAppearance={async (imported) => {
                  pendingSettingsPatchRef.current = {};
                  if (settingsRafRef.current !== null) {
                    window.cancelAnimationFrame(settingsRafRef.current);
                    settingsRafRef.current = null;
                  }
                  if (imported.customBgUrl) {
                    try {
                      await saveCustomBackground(imported.customBgUrl);
                    } catch {
                      // Still apply the imported background image in memory
                    }
                    setCustomBgUrl(imported.customBgUrl);
                  }
                  setSettings((prev) => ({
                    ...DEFAULT_THEME_SETTINGS,
                    ...imported.settings,
                    ...(imported.customBgUrl ? { backgroundMode: 'custom' as const } : {}),
                    language: prev.language,
                  }));
                  showToast(tRef.current.toasts.appearanceImported);
                }}
                onNotifyCopied={() => showToast(tRef.current.toasts.appearanceCopied)}
                onGenerateCacheBackup={handleGenerateCacheBackup}
                onImportCacheBackup={handleImportCacheBackup}
                onNotifyBackupCopied={() => showToast(tRef.current.toasts.backupCopied)}
              />
            )}
          </div>
        </main>
      </div>

      {/* Bottom Floating Liquid Glass Player Bar */}
      {view !== 'lyrics' && (
      <PlayerBar
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isAudioBuffering}
        isSynthetic={isCurrentSynthetic}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeat={repeat}
        isSaved={currentTrack ? savedSongIds.has(currentTrack.id) : false}
        activeView={view}
        queueOpen={queueOpen}
        audioPopoverOpen={audioPopoverOpen}
        audioSettings={audioSettings}
        settings={settings}
        coverColor={coverPalette?.primary || null}
        coverSecondaryColor={coverPalette?.secondary || null}
        coverAverageColor={coverPalette?.primary || null}
        onTogglePlay={togglePlay}
        onPrev={playPrev}
        onNext={playNext}
        onSeek={handleSeek}
        onVolumeChange={(v) => {
          setVolume(v);
          if (v > 0 && muted) setMuted(false);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onToggleSave={() => currentTrack && toggleSaveSong(currentTrack)}
        onAddToPlaylist={() => currentTrack && setPlaylistModalTrack(currentTrack)}
        onNotify={(msg) => showToast(msg)}
        onOpenLyrics={() => {
          setQueueOpen(false);
          navigateTo('lyrics');
        }}
        onOpenVisualizer={() => navigateTo(view === 'visualizer' ? 'discover' : 'visualizer')}
        onToggleQueue={() => {
          setAudioPopoverOpen(false);
          setQueueOpen((open) => !open);
        }}
        onToggleAudioPopover={() => {
          setQueueOpen(false);
          setAudioPopoverOpen((open) => !open);
        }}
        onCloseAudioPopover={() => setAudioPopoverOpen(false)}
        onUpdateAudio={handleUpdateAudio}
        onResetAudio={handleResetAudio}
        onSearchDirectAudio={handleSearchDirectAudio}
        canInstallYtDlp={canInstallYtDlp}
        installingYtDlp={installingYtDlp}
        onInstallYtDlp={handleInstallYtDlp}
      />
      )}

      {/* Slide-Over Queue Drawer (overlays on top without pushing content) */}
      <QueueDrawer
        open={queueOpen}
        queue={queue}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        onClose={() => setQueueOpen(false)}
        onPlayTrack={(track) => {
          void playTrack(
            track,
            undefined,
            true,
            undefined,
            radioModeRef.current ? { radioMode: true } : undefined
          );
          if (radioModeRef.current && repeat === 'off' && !pendingRadioPromiseRef.current) {
            const clickedIdx = queue.findIndex((t) => t.id === track.id);
            if (clickedIdx >= 0 && queue.length - (clickedIdx + 1) <= 2) {
              void fetchAndAppendSimilarTracks(track);
            }
          }
        }}
        onRemoveTrack={(trackId) => {
          if (currentTrack?.id === trackId) return;
          setQueue((prev) => prev.filter((t) => t.id !== trackId));
        }}
        onClearUpcoming={() => {
          radioModeRef.current = false;
          radioSeqRef.current += 1;
          pendingRadioPromiseRef.current = null;
          setQueue((prev) => {
            if (!currentTrack) return [];
            const idx = prev.findIndex((t) => t.id === currentTrack.id);
            return idx >= 0 ? [prev[idx]] : [currentTrack];
          });
        }}
      />

      {/* Modals */}
      <ImportYouTubeModal
        open={showImportYtModal}
        onClose={() => setShowImportYtModal(false)}
        onImported={(playlist) => {
          setPlaylists((prev) => [playlist, ...prev]);
          setActivePlaylistId(playlist.id);
          navigateTo('playlist-detail');
          showToast(tRef.current.toasts.importedYt(playlist.name, playlist.tracks.length));
        }}
      />

      <CreatePlaylistModal
        open={showCreatePlModal}
        onClose={() => setShowCreatePlModal(false)}
        onImportYouTube={() => {
          setShowCreatePlModal(false);
          setShowImportYtModal(true);
        }}
        onCreated={(playlist) => {
          setPlaylists((prev) => [playlist, ...prev]);
          setActivePlaylistId(playlist.id);
          navigateTo('playlist-detail');
          showToast(tRef.current.toasts.createdPlaylist(playlist.name));
        }}
      />

      <AddToPlaylistModal
        track={playlistModalTrack}
        playlists={playlists}
        onClose={() => setPlaylistModalTrack(null)}
        onAddTrack={handleAddToPlaylist}
        onCreateAndAdd={(playlist) => {
          setPlaylists((prev) => [playlist, ...prev]);
          showToast(tRef.current.toasts.createdAndAdded(playlist.name));
        }}
      />

      {/* Subtle Floating Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key="app-toast"
            role="status"
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="fixed top-5 right-5 z-50 glass-bar px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 shadow-2xl"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
    </LanguageProvider>
  );
}
