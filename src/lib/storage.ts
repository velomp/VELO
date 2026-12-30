import type {
  Album,
  Artist,
  AudioSettings,
  CustomThemePreset,
  Playlist,
  ThemeSettings,
  Track,
} from '../types/music';
import { DEFAULT_THEME_SETTINGS } from './theme';
import { DEFAULT_AUDIO_SETTINGS } from './audioEngine';

const KEYS = {
  theme: 'vespera_theme_v1',
  audio: 'vespera_audio_v2',
  savedSongs: 'vespera_saved_songs_v1',
  savedAlbums: 'vespera_saved_albums_v1',
  savedArtists: 'vespera_saved_artists_v1',
  playlists: 'vespera_playlists_v1',
  volume: 'vespera_volume_v1',
  customLyrics: 'vespera_custom_lyrics_v1',
  history: 'vespera_history_v1',
  playbackState: 'vespera_playback_state_v1',
  customPresets: 'vespera_custom_presets_v1',
};

export const MAX_CUSTOM_PRESETS = 20;

export interface ListeningEntry {
  track: Track;
  playCount: number;
  lastPlayedAt: number;
}

export interface SavedPlaybackState {
  track: Track;
  queue: Track[];
  currentTime: number;
  duration: number;
  radioMode?: boolean;
  savedAt: number;
}

export const STORAGE_KEYS = KEYS;

const readFailedKeys = new Set<string>();

export function hasStorageReadFailure(key: string): boolean {
  return readFailedKeys.has(key);
}

export function hasStoredKey(key: string): boolean {
  try {
    const raw = localStorage.getItem(key);
    return typeof raw === 'string' && raw.trim().length > 0;
  } catch {
    return false;
  }
}

export function clearStorageReadFailure(key: string) {
  readFailedKeys.delete(key);
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    readFailedKeys.delete(key);
    return parsed;
  } catch {
    // Prevent mount-time save effects from overwriting unreadable data with empty lists
    readFailedKeys.add(key);
    try {
      const corruptRaw = localStorage.getItem(key);
      if (corruptRaw) {
        localStorage.setItem(`${key}_corrupt_backup`, corruptRaw);
      }
    } catch {
      // ignore backup write errors
    }
    return fallback;
  }
}

function safeWrite(key: string, value: unknown, force = false) {
  if (!force && readFailedKeys.has(key)) {
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
    if (force) {
      readFailedKeys.delete(key);
    }
  } catch {
    // ignore quota errors gracefully
  }
}

export function loadThemeSettings(): ThemeSettings {
  const stored = safeRead<
    Partial<Omit<ThemeSettings, 'backgroundMode'>> & {
      secondaryColor?: unknown;
      backgroundMode?: ThemeSettings['backgroundMode'] | 'black';
    }
  >(KEYS.theme, {});
  const { secondaryColor: _removed, backgroundMode, ...rest } = stored;
  const migratedMode: ThemeSettings['backgroundMode'] =
    backgroundMode === 'black'
      ? 'solid'
      : backgroundMode || DEFAULT_THEME_SETTINGS.backgroundMode;
  return {
    ...DEFAULT_THEME_SETTINGS,
    ...rest,
    backgroundMode: migratedMode,
    solidBackgroundColor:
      typeof rest.solidBackgroundColor === 'string' && rest.solidBackgroundColor
        ? rest.solidBackgroundColor
        : '#000000',
  };
}

export function saveThemeSettings(settings: ThemeSettings, force = false) {
  safeWrite(KEYS.theme, settings, force);
}

export function loadCustomPresets(): CustomThemePreset[] {
  const stored = safeRead<unknown>(KEYS.customPresets, []);
  if (!Array.isArray(stored)) return [];
  return stored
    .filter(
      (item): item is CustomThemePreset =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CustomThemePreset).id === 'string' &&
        typeof (item as CustomThemePreset).name === 'string' &&
        Boolean((item as CustomThemePreset).settings) &&
        typeof (item as CustomThemePreset).settings === 'object'
    )
    .slice(0, MAX_CUSTOM_PRESETS);
}

export function saveCustomPresets(presets: CustomThemePreset[], force = false) {
  safeWrite(KEYS.customPresets, presets.slice(0, MAX_CUSTOM_PRESETS), force);
}

export function loadAudioSettings(): AudioSettings {
  const stored = safeRead<Partial<AudioSettings>>(KEYS.audio, {});
  const bands =
    Array.isArray(stored.eqBands) && stored.eqBands.length === 10
      ? stored.eqBands.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0))
      : [...DEFAULT_AUDIO_SETTINGS.eqBands];
  return { ...DEFAULT_AUDIO_SETTINGS, ...stored, eqBands: bands };
}

export function saveAudioSettings(settings: AudioSettings, force = false) {
  safeWrite(KEYS.audio, settings, force);
}

export function loadSavedSongs(): Track[] {
  return safeRead<Track[]>(KEYS.savedSongs, []);
}

export function saveSavedSongs(songs: Track[], force = false) {
  safeWrite(KEYS.savedSongs, songs, force);
}

export function loadSavedAlbums(): Album[] {
  return safeRead<Album[]>(KEYS.savedAlbums, []);
}

export function saveSavedAlbums(albums: Album[], force = false) {
  safeWrite(KEYS.savedAlbums, albums, force);
}

export function loadSavedArtists(): Artist[] {
  return safeRead<Artist[]>(KEYS.savedArtists, []);
}

export function saveSavedArtists(artists: Artist[], force = false) {
  safeWrite(KEYS.savedArtists, artists, force);
}

export function loadPlaylists(): Playlist[] {
  return safeRead<Playlist[]>(KEYS.playlists, []);
}

export function savePlaylists(playlists: Playlist[], force = false) {
  safeWrite(KEYS.playlists, playlists, force);
}

export function loadVolume(): number {
  const val = safeRead<number>(KEYS.volume, 0.8);
  return typeof val === 'number' && Number.isFinite(val) ? Math.min(1, Math.max(0, val)) : 0.8;
}

export function saveVolume(volume: number) {
  safeWrite(KEYS.volume, volume);
}

export function loadCustomLyricsMap(): Record<string, string> {
  return safeRead<Record<string, string>>(KEYS.customLyrics, {});
}

export function saveCustomLyricsMap(map: Record<string, string>, force = false) {
  safeWrite(KEYS.customLyrics, map, force);
}

export function loadListeningHistory(): ListeningEntry[] {
  const list = safeRead<ListeningEntry[]>(KEYS.history, []);
  return Array.isArray(list) ? list.filter((e) => e && e.track && e.track.id) : [];
}

export function saveListeningHistory(entries: ListeningEntry[], force = false) {
  safeWrite(KEYS.history, entries.slice(0, 180), force);
}

function sanitizeTrackForStorage(track: Track): Track {
  if (track.source === 'local') return track;
  if (track.source === 'spotify' || track.source === 'itunes') {
    return {
      ...track,
      youtubeId: undefined,
      soundcloudId: undefined,
      streamUrl: undefined,
    };
  }
  return {
    ...track,
    streamUrl: track.streamUrl?.startsWith('/api/youtube/audio/') ? undefined : track.streamUrl,
  };
}

export function loadPlaybackState(): SavedPlaybackState | null {
  const raw = safeRead<Partial<SavedPlaybackState> | null>(KEYS.playbackState, null);
  if (!raw || !raw.track || !raw.track.id) return null;
  return {
    track: sanitizeTrackForStorage(raw.track),
    queue: Array.isArray(raw.queue)
      ? raw.queue.filter((t) => t && t.id).map(sanitizeTrackForStorage)
      : [sanitizeTrackForStorage(raw.track)],
    currentTime:
      typeof raw.currentTime === 'number' && Number.isFinite(raw.currentTime)
        ? Math.max(0, raw.currentTime)
        : 0,
    duration:
      typeof raw.duration === 'number' && Number.isFinite(raw.duration)
        ? Math.max(0, raw.duration)
        : raw.track.duration || 0,
    radioMode: Boolean(raw.radioMode),
    savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : Date.now(),
  };
}

export function savePlaybackState(state: SavedPlaybackState | null) {
  if (!state || !state.track?.id) return;
  safeWrite(KEYS.playbackState, {
    track: sanitizeTrackForStorage(state.track),
    queue: state.queue.slice(0, 80).map(sanitizeTrackForStorage),
    currentTime: Math.max(0, Number.isFinite(state.currentTime) ? state.currentTime : 0),
    duration: Math.max(0, Number.isFinite(state.duration) ? state.duration : 0),
    radioMode: Boolean(state.radioMode),
    savedAt: Date.now(),
  });
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function parseLocalFileName(fileName: string): { artist: string; title: string } {
  const withoutExt = fileName.replace(/\.(mp3|flac|wav|m4a|ogg|aac|opus|webm|wma)$/i, '');
  const clean = withoutExt.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const match = clean.match(/^(.+?)\s+-\s+(.+)$/);
  if (match) {
    return {
      artist: match[1].trim(),
      title: match[2].trim(),
    };
  }
  return {
    artist: 'Local Library',
    title: clean || 'Untitled Track',
  };
}

export function parseCustomLrc(raw: string): Array<{ time: number; text: string }> {
  const lines: Array<{ time: number; text: string }> = [];
  const rows = raw.split(/\r?\n/);
  const timeRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const row of rows) {
    const matches = [...row.matchAll(timeRegex)];
    if (!matches.length) continue;
    const text = row.replace(timeRegex, '').trim();
    for (const m of matches) {
      const min = Number(m[1]);
      const sec = Number(m[2]);
      const fracRaw = m[3] || '0';
      const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
      lines.push({ time: min * 60 + sec + frac, text });
    }
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}
