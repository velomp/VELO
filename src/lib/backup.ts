import type {
  Album,
  Artist,
  CustomThemePreset,
  Playlist,
  ThemeSettings,
  Track,
  TrackSource,
} from '../types/music';
import type { ListeningEntry } from './storage';
import { MAX_CUSTOM_PRESETS } from './storage';

export const BACKUP_PREFIX_COMPRESSED = 'VELO-CACHE:1:';
export const BACKUP_PREFIX_JSON = 'VELO-CACHE-JSON:1:';
export const WHATSAPP_SAFE_CHAR_LIMIT = 60_000;

const VALID_SOURCES = new Set<TrackSource>([
  'audius',
  'itunes',
  'spotify',
  'youtube',
  'ytmusic',
  'soundcloud',
  'local',
]);

export interface VeloCacheBackup {
  savedSongs: Track[];
  savedAlbums: Album[];
  savedArtists: Artist[];
  playlists: Playlist[];
  listeningHistory: ListeningEntry[];
  customLyricsMap: Record<string, string>;
  cachedTrackIds: string[];
  customPresets?: CustomThemePreset[];
}

export interface CompactBackupPayload {
  v: 1;
  s?: Track[];
  al?: Album[];
  ar?: Artist[];
  p?: Playlist[];
  h?: Array<{ t: Track; pc: number; lp: number }>;
  l?: Record<string, string>;
  c?: string[];
  cp?: CustomThemePreset[];
}

function cleanPresetForBackup(preset: CustomThemePreset): CustomThemePreset | null {
  if (
    !preset ||
    typeof preset !== 'object' ||
    typeof preset.id !== 'string' ||
    !preset.id ||
    typeof preset.name !== 'string' ||
    !preset.name.trim() ||
    !preset.settings ||
    typeof preset.settings !== 'object' ||
    Array.isArray(preset.settings)
  ) {
    return null;
  }
  const { language: _lang, ...visualSettings } = preset.settings as Partial<ThemeSettings>;
  return {
    id: preset.id,
    name: preset.name.trim().slice(0, 48),
    settings: visualSettings as Omit<ThemeSettings, 'language'>,
    createdAt: typeof preset.createdAt === 'number' && Number.isFinite(preset.createdAt)
      ? preset.createdAt
      : Date.now(),
  };
}

function cleanTrackForBackup(track: Track): Track | null {
  if (!track || typeof track.id !== 'string' || !track.id || typeof track.title !== 'string') {
    return null;
  }
  const source: TrackSource = VALID_SOURCES.has(track.source) ? track.source : 'youtube';
  const cleaned: Track = {
    id: track.id,
    title: track.title,
    artist: typeof track.artist === 'string' ? track.artist : '',
    album: typeof track.album === 'string' ? track.album : '',
    artwork: typeof track.artwork === 'string' ? track.artwork : '',
    duration: typeof track.duration === 'number' && Number.isFinite(track.duration) ? Math.max(0, Math.round(track.duration)) : 0,
    source,
    isFullStream: Boolean(track.isFullStream),
  };
  if (track.artistId) cleaned.artistId = track.artistId;
  if (track.albumId) cleaned.albumId = track.albumId;
  if (source !== 'spotify' && source !== 'itunes') {
    if (track.youtubeId) cleaned.youtubeId = track.youtubeId;
    if (track.soundcloudId) cleaned.soundcloudId = track.soundcloudId;
    if (
      track.streamUrl &&
      !track.streamUrl.startsWith('blob:') &&
      !track.streamUrl.startsWith('/api/youtube/audio/')
    ) {
      cleaned.streamUrl = track.streamUrl;
    }
  }
  if (track.year) cleaned.year = track.year;
  if (track.genre) cleaned.genre = track.genre;
  if (track.addedAt) cleaned.addedAt = track.addedAt;
  return cleaned;
}

function cleanAlbumForBackup(album: Album): Album | null {
  if (!album || typeof album.id !== 'string' || !album.id || typeof album.title !== 'string') {
    return null;
  }
  return {
    id: album.id,
    title: album.title,
    artist: typeof album.artist === 'string' ? album.artist : '',
    artwork: typeof album.artwork === 'string' ? album.artwork : '',
    source: album.source === 'spotify' ? 'spotify' : 'itunes',
    ...(album.artistId ? { artistId: album.artistId } : {}),
    ...(album.year ? { year: album.year } : {}),
    ...(album.genre ? { genre: album.genre } : {}),
    ...(typeof album.trackCount === 'number' ? { trackCount: album.trackCount } : {}),
    ...(typeof album.savedAt === 'number' ? { savedAt: album.savedAt } : {}),
  };
}

function cleanArtistForBackup(artist: Artist): Artist | null {
  if (!artist || typeof artist.id !== 'string' || !artist.id || typeof artist.name !== 'string') {
    return null;
  }
  const source: Artist['source'] =
    artist.source === 'audius' || artist.source === 'spotify' ? artist.source : 'itunes';
  return {
    id: artist.id,
    name: artist.name,
    source,
    ...(artist.genre ? { genre: artist.genre } : {}),
    ...(artist.artwork ? { artwork: artist.artwork } : {}),
    ...(typeof artist.savedAt === 'number' ? { savedAt: artist.savedAt } : {}),
  };
}

function cleanPlaylistForBackup(playlist: Playlist): Playlist | null {
  if (!playlist || typeof playlist.id !== 'string' || !playlist.id || typeof playlist.name !== 'string') {
    return null;
  }
  const tracks = Array.isArray(playlist.tracks)
    ? playlist.tracks
        .map(cleanTrackForBackup)
        .filter((t): t is Track => Boolean(t) && t!.source !== 'local')
    : [];
  return {
    id: playlist.id,
    name: playlist.name,
    tracks,
    createdAt: typeof playlist.createdAt === 'number' ? playlist.createdAt : Date.now(),
    updatedAt: typeof playlist.updatedAt === 'number' ? playlist.updatedAt : Date.now(),
    ...(playlist.description ? { description: playlist.description } : {}),
    ...(playlist.artwork ? { artwork: playlist.artwork } : {}),
    ...(playlist.accentColor ? { accentColor: playlist.accentColor } : {}),
    ...(playlist.isYouTubeImport ? { isYouTubeImport: true } : {}),
    ...(playlist.youtubePlaylistId ? { youtubePlaylistId: playlist.youtubePlaylistId } : {}),
    ...(playlist.youtubeAuthor ? { youtubeAuthor: playlist.youtubeAuthor } : {}),
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressStringDeflate(text: string): Promise<string | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const buffer = await new Response(stream).arrayBuffer();
    return bytesToBase64(new Uint8Array(buffer));
  } catch {
    return null;
  }
}

async function decompressStringDeflate(base64: string): Promise<string | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const bytes = base64ToBytes(base64);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(stream).text();
  } catch {
    return null;
  }
}

export function buildCompactBackupObject(backup: VeloCacheBackup): CompactBackupPayload {
  const savedSongs = backup.savedSongs
    .map(cleanTrackForBackup)
    .filter((t): t is Track => Boolean(t) && t!.source !== 'local');
  const savedAlbums = backup.savedAlbums
    .map(cleanAlbumForBackup)
    .filter((a): a is Album => Boolean(a));
  const savedArtists = backup.savedArtists
    .map(cleanArtistForBackup)
    .filter((a): a is Artist => Boolean(a));
  const playlists = backup.playlists
    .map(cleanPlaylistForBackup)
    .filter((p): p is Playlist => Boolean(p));
  const history = backup.listeningHistory
    .slice(0, 180)
    .map((entry) => {
      const t = cleanTrackForBackup(entry.track);
      if (!t || t.source === 'local') return null;
      return {
        t,
        pc: Math.max(1, Math.round(entry.playCount || 1)),
        lp: Math.round(entry.lastPlayedAt || Date.now()),
      };
    })
    .filter((e): e is { t: Track; pc: number; lp: number } => Boolean(e));
  const cachedTrackIds = [...new Set(backup.cachedTrackIds.filter((id) => typeof id === 'string' && !id.startsWith('local:')))];
  const customPresets = Array.isArray(backup.customPresets)
    ? backup.customPresets
        .map(cleanPresetForBackup)
        .filter((p): p is CustomThemePreset => Boolean(p))
        .slice(0, MAX_CUSTOM_PRESETS)
    : [];

  const payload: CompactBackupPayload = { v: 1 };
  if (savedSongs.length) payload.s = savedSongs;
  if (savedAlbums.length) payload.al = savedAlbums;
  if (savedArtists.length) payload.ar = savedArtists;
  if (playlists.length) payload.p = playlists;
  if (history.length) payload.h = history;
  if (Object.keys(backup.customLyricsMap).length) payload.l = backup.customLyricsMap;
  if (cachedTrackIds.length) payload.c = cachedTrackIds;
  if (customPresets.length) payload.cp = customPresets;
  return payload;
}

export async function serializeCacheBackup(backup: VeloCacheBackup): Promise<string> {
  const json = JSON.stringify(buildCompactBackupObject(backup));
  const compressed = await compressStringDeflate(json);
  if (compressed) {
    return `${BACKUP_PREFIX_COMPRESSED}${compressed}`;
  }
  return `${BACKUP_PREFIX_JSON}${json}`;
}

export async function parseCacheBackup(raw: string): Promise<VeloCacheBackup | null> {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let jsonText: string | null = null;
  if (trimmed.startsWith(BACKUP_PREFIX_COMPRESSED)) {
    jsonText = await decompressStringDeflate(trimmed.slice(BACKUP_PREFIX_COMPRESSED.length));
  } else if (trimmed.startsWith(BACKUP_PREFIX_JSON)) {
    jsonText = trimmed.slice(BACKUP_PREFIX_JSON.length);
  } else if (trimmed.startsWith('{')) {
    jsonText = trimmed;
  }

  if (!jsonText) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Partial<CompactBackupPayload>;
  if (obj.v !== 1) return null;

  const savedSongs = Array.isArray(obj.s)
    ? obj.s.map(cleanTrackForBackup).filter((t): t is Track => Boolean(t))
    : [];
  const savedAlbums = Array.isArray(obj.al)
    ? obj.al.map(cleanAlbumForBackup).filter((a): a is Album => Boolean(a))
    : [];
  const savedArtists = Array.isArray(obj.ar)
    ? obj.ar.map(cleanArtistForBackup).filter((a): a is Artist => Boolean(a))
    : [];
  const playlists = Array.isArray(obj.p)
    ? obj.p.map(cleanPlaylistForBackup).filter((p): p is Playlist => Boolean(p))
    : [];
  const listeningHistory: ListeningEntry[] = Array.isArray(obj.h)
    ? obj.h
        .map((entry) => {
          if (!entry || typeof entry !== 'object') return null;
          const t = cleanTrackForBackup((entry as { t: Track }).t);
          if (!t) return null;
          const pc = Number((entry as { pc?: number }).pc) || 1;
          const lp = Number((entry as { lp?: number }).lp) || Date.now();
          return {
            track: t,
            playCount: Math.max(1, Math.round(pc)),
            lastPlayedAt: lp,
          };
        })
        .filter((e): e is ListeningEntry => Boolean(e))
    : [];

  const customLyricsMap: Record<string, string> = {};
  if (obj.l && typeof obj.l === 'object') {
    for (const [k, v] of Object.entries(obj.l)) {
      if (typeof k === 'string' && typeof v === 'string' && v.trim()) {
        customLyricsMap[k] = v;
      }
    }
  }

  const cachedTrackIds = Array.isArray(obj.c)
    ? obj.c.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : [];

  const customPresets = Array.isArray(obj.cp)
    ? obj.cp
        .map(cleanPresetForBackup)
        .filter((p): p is CustomThemePreset => Boolean(p))
        .slice(0, MAX_CUSTOM_PRESETS)
    : [];

  return {
    savedSongs,
    savedAlbums,
    savedArtists,
    playlists,
    listeningHistory,
    customLyricsMap,
    cachedTrackIds,
    customPresets,
  };
}
