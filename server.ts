import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import net from 'net';
import dns from 'dns/promises';
import { spawn } from 'child_process';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.json({ limit: '1mb' }));

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// In-memory LRU-style cache for catalog and lyrics to keep UI snappy
const cache = new Map<string, { value: unknown; expiresAt: number }>();

function getCache<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCache(key: string, value: unknown, ttlMs = 5 * 60 * 1000) {
  if (cache.size > 400) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateIp(lower.slice(7));
    }
  }
  return false;
}

async function assertPublicHttpsUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS URLs are permitted');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Disallowed host');
  }
  if (net.isIP(hostname) && isPrivateIp(hostname)) {
    throw new Error('Disallowed IP');
  }
  const resolved = await dns.lookup(hostname, { all: true });
  for (const addr of resolved) {
    if (isPrivateIp(addr.address)) {
      throw new Error('Resolved address is not public');
    }
  }
  return parsed;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 10000
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function readWithInactivityTimeout(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  timeoutMs = 12000
): Promise<ReadableStreamReadResult<Uint8Array>> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      reader.read(),
      new Promise<ReadableStreamReadResult<Uint8Array>>((_resolve, reject) => {
        timer = setTimeout(() => {
          reader.cancel().catch(() => {});
          reject(new Error('Upstream stream read timed out'));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#x2F;/g, '/')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripLyricsQueryNoise(text: string): string {
  return decodeHtmlEntities(text || '')
    .replace(/\s*\((?:official|music|lyric|lyrics|hd|4k|hq|visualizer|audio|video|remaster|live|feat\.?|ft\.?|prod\.?|with|bonus|deluxe|explicit|clean|version|edit|radio|extended|original|klip|videoklip|text)[^)]*\)/gi, '')
    .replace(/\s*\[(?:official|music|lyric|lyrics|hd|4k|hq|visualizer|audio|video|remaster|live|feat\.?|ft\.?|prod\.?|with|bonus|deluxe|explicit|clean|version|edit|radio|extended|original|klip|videoklip|text)[^\]]*\]/gi, '')
    .replace(/\s*\([^)]*$/g, '')
    .replace(/\s*\[[^\]]*$/g, '')
    .replace(/\s+(?:feat\.?|ft\.?|featuring|prod\.?(?:\s+by)?)\s+.*$/i, '')
    .replace(/\s*\|\s*.*$/g, '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const VERSION_QUALIFIER_WORDS_RE =
  /^(?:super|ultra|mega|extreme|extra|very|slow(?:ed)?|speed(?:\s*up)?|sped(?:\s*up)?|fast|reverb|bass(?:\s*boosted)?|nightcore|daycore|8d|remix|rmx|flip|edit|rework|refix|bootleg|mashup|vip|dub|extended|radio|short|club|original|mix|version|ver|instrumental|karaoke|acapella|acoustic|unplugged|live|demo|remaster(?:ed)?|mono|stereo|clean|explicit|bonus|track|hardstyle|hardtekk|phonk|tiktok|viral|pt\.?\s*\d+|\d{4}|and|&|\+|\/|-|\s)+$/i;

function isVersionQualifierSegment(segment: string): boolean {
  const s = (segment || '').replace(/[\[\]()]/g, '').trim();
  if (!s) return false;
  return VERSION_QUALIFIER_WORDS_RE.test(s);
}

function cleanTrackTitle(raw: string): { artist: string; title: string } {
  const cleaned = decodeHtmlEntities(raw || '')
    .replace(/\s*\((official\s*(music\s*)?video|official\s*audio|lyric(s)?\s*video|hd|4k|hq|visualizer|audio|video|remastered\s*\d*|live.*?|prod\.?[^)]*|videoklip)\)/gi, '')
    .replace(/\s*\[(official\s*(music\s*)?video|official\s*audio|lyric(s)?\s*video|hd|4k|hq|visualizer|audio|video|remastered\s*\d*|lyrics?|prod\.?[^\]]*|videoklip)\]/gi, '')
    .replace(/\s*\|\s*(official.*|lyrics?.*|vevo.*)$/i, '')
    .replace(/\s*-\s*topic$/i, '')
    .trim();

  const sepMatch = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (sepMatch && !isVersionQualifierSegment(sepMatch[2].trim())) {
    return {
      artist: sepMatch[1].trim(),
      title: sepMatch[2].trim(),
    };
  }
  return { artist: '', title: cleaned };
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function upscaleArtwork(url: string | undefined): string {
  if (!url) return '';
  return url.replace(/\/\d+x\d+bb\.(jpg|png)/i, '/600x600bb.$1');
}

function formatDurationSeconds(raw: string | number | undefined): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.round(raw));
  if (typeof raw !== 'string') return 0;
  const parts = raw.trim().split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

interface UnifiedTrack {
  id: string;
  title: string;
  artist: string;
  artistId?: string;
  album: string;
  albumId?: string;
  artwork: string;
  duration: number;
  source: 'audius' | 'itunes' | 'spotify' | 'youtube' | 'ytmusic' | 'soundcloud';
  streamUrl?: string;
  previewUrl?: string;
  youtubeId?: string;
  soundcloudId?: string;
  year?: string;
  genre?: string;
  playCount?: number;
  isFullStream: boolean;
}

interface UnifiedAlbum {
  id: string;
  title: string;
  artist: string;
  artistId?: string;
  artwork: string;
  year?: string;
  genre?: string;
  trackCount?: number;
  source: 'itunes' | 'spotify';
}

interface UnifiedArtist {
  id: string;
  name: string;
  genre?: string;
  artwork?: string;
  source: 'itunes' | 'audius' | 'spotify';
}

interface LyricLine {
  time: number;
  text: string;
}

interface LyricsPayload {
  source: 'lrclib' | 'genius' | 'karaoketexty';
  sourceUrl?: string;
  matchedTitle: string;
  matchedArtist: string;
  synced: boolean;
  lines: LyricLine[];
  plainLyrics: string;
  rawLrc?: string;
}

// Audius discovery helper
let cachedAudiusHost = 'https://discoveryprovider.audius.co';
let audiusHostExpiry = 0;

async function getAudiusHost(): Promise<string> {
  if (Date.now() < audiusHostExpiry && cachedAudiusHost) {
    return cachedAudiusHost;
  }
  try {
    const res = await fetchWithTimeout('https://api.audius.co', {}, 5000);
    if (res.ok) {
      const json = (await res.json()) as { data?: string[] };
      const host = json?.data?.[0];
      if (typeof host === 'string' && host.startsWith('https://')) {
        cachedAudiusHost = host.replace(/\/$/, '');
        audiusHostExpiry = Date.now() + 10 * 60 * 1000;
        return cachedAudiusHost;
      }
    }
  } catch {
    // fallback to default discoveryprovider
  }
  return 'https://discoveryprovider.audius.co';
}

function mapAudiusTrack(t: Record<string, unknown>): UnifiedTrack | null {
  const id = typeof t.id === 'string' ? t.id : '';
  if (!id || !/^[A-Za-z0-9_-]{1,32}$/.test(id)) return null;
  const user = (t.user || {}) as Record<string, unknown>;
  const artworkObj = (t.artwork || {}) as Record<string, string>;
  const artwork =
    artworkObj['480x480'] || artworkObj['1000x1000'] || artworkObj['150x150'] || '';
  const releaseDate = typeof t.release_date === 'string' ? t.release_date : '';
  return {
    id: `audius:${id}`,
    title: String(t.title || 'Untitled'),
    artist: String(user.name || user.handle || 'Independent Artist'),
    artistId: typeof user.id === 'string' ? `audius:${user.id}` : undefined,
    album: typeof t.mood === 'string' && t.mood ? `${t.mood} Session` : 'Single',
    artwork,
    duration: Number(t.duration) || 0,
    source: 'audius',
    streamUrl: `/api/audius/stream/${encodeURIComponent(id)}`,
    year: releaseDate ? releaseDate.slice(0, 4) : undefined,
    genre: typeof t.genre === 'string' ? t.genre : undefined,
    playCount: Number(t.play_count) || 0,
    isFullStream: true,
  };
}

function mapItunesTrack(item: Record<string, unknown>): UnifiedTrack {
  const preview = typeof item.previewUrl === 'string' ? item.previewUrl : '';
  const releaseDate = typeof item.releaseDate === 'string' ? item.releaseDate : '';
  return {
    id: `itunes:${String(item.trackId)}`,
    title: String(item.trackName || 'Untitled'),
    artist: String(item.artistName || 'Unknown Artist'),
    artistId: item.artistId ? `itunes:${String(item.artistId)}` : undefined,
    album: String(item.collectionName || 'Single'),
    albumId: item.collectionId ? `itunes:${String(item.collectionId)}` : undefined,
    artwork: upscaleArtwork(String(item.artworkUrl100 || '')),
    duration: item.trackTimeMillis ? Math.round(Number(item.trackTimeMillis) / 1000) : 30,
    source: 'itunes',
    previewUrl: preview,
    streamUrl: preview
      ? `/api/itunes-preview-proxy?url=${encodeURIComponent(preview)}`
      : undefined,
    year: releaseDate ? releaseDate.slice(0, 4) : undefined,
    genre: typeof item.primaryGenreName === 'string' ? item.primaryGenreName : undefined,
    isFullStream: false,
  };
}

function mapItunesAlbum(item: Record<string, unknown>): UnifiedAlbum {
  const releaseDate = typeof item.releaseDate === 'string' ? item.releaseDate : '';
  return {
    id: `itunes:${String(item.collectionId)}`,
    title: String(item.collectionName || 'Untitled Album'),
    artist: String(item.artistName || 'Unknown Artist'),
    artistId: item.artistId ? `itunes:${String(item.artistId)}` : undefined,
    artwork: upscaleArtwork(String(item.artworkUrl100 || '')),
    year: releaseDate ? releaseDate.slice(0, 4) : undefined,
    genre: typeof item.primaryGenreName === 'string' ? item.primaryGenreName : undefined,
    trackCount: Number(item.trackCount) || undefined,
    source: 'itunes',
  };
}

function mapItunesArtist(item: Record<string, unknown>, artwork = ''): UnifiedArtist {
  return {
    id: `itunes:${String(item.artistId)}`,
    name: String(item.artistName || 'Unknown Artist'),
    genre: typeof item.primaryGenreName === 'string' ? item.primaryGenreName : undefined,
    artwork,
    source: 'itunes',
  };
}

function isValidArtistImageUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.startsWith('https://')) return false;
  if (url.includes('/artist//') || url.includes('d41d8cd98f00b204e9800998ecf8427e')) return false;
  return true;
}

async function fetchArtistPhoto(rawName: string): Promise<string> {
  const name = rawName.trim().slice(0, 120);
  if (!name) return '';

  const normQuery = normalizeForMatch(name);
  if (!normQuery) return '';

  const cacheKey = `artist-photo:v1:${normQuery}`;
  const cached = getCache<{ url: string }>(cacheKey);
  if (cached) return cached.url;

  let photoUrl = '';

  // 1. Primary: Deezer public artist search (fast JSON, high-res real artist portraits)
  try {
    const res = await fetchWithTimeout(
      `https://api.deezer.com/search/artist?q=${encodeURIComponent(name)}&limit=8`,
      {},
      5500
    );
    if (res.ok) {
      const json = (await res.json()) as {
        data?: Array<{
          name?: string;
          nb_fan?: number;
          picture_big?: string;
          picture_xl?: string;
          picture_medium?: string;
          picture?: string;
        }>;
      };
      const items = Array.isArray(json.data) ? json.data : [];
      const exactMatches = items
        .filter((it) => normalizeForMatch(String(it.name || '')) === normQuery)
        .sort((a, b) => (Number(b.nb_fan) || 0) - (Number(a.nb_fan) || 0));

      const best =
        exactMatches[0] ||
        items
          .filter((it) => {
            const n = normalizeForMatch(String(it.name || ''));
            return n && (n.startsWith(normQuery) || normQuery.startsWith(n));
          })
          .sort((a, b) => (Number(b.nb_fan) || 0) - (Number(a.nb_fan) || 0))[0];

      if (best) {
        const candidate = [best.picture_big, best.picture_xl, best.picture_medium, best.picture].find(
          isValidArtistImageUrl
        );
        if (candidate) photoUrl = candidate;
      }
    }
  } catch {
    // ignore transient error and try fallback
  }

  // 2. Fallback: Audius user profile picture for indie artists not on Deezer
  if (!photoUrl) {
    try {
      const host = await getAudiusHost();
      const res = await fetchWithTimeout(
        `${host}/v1/users/search?query=${encodeURIComponent(name)}&app_name=VeloPlayer&limit=4`,
        {},
        4500
      );
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<{
            name?: string;
            handle?: string;
            follower_count?: number;
            profile_picture?: Record<string, string>;
          }>;
        };
        const users = Array.isArray(json.data) ? json.data : [];
        const match = users
          .filter((u) => {
            const un = normalizeForMatch(String(u.name || ''));
            const uh = normalizeForMatch(String(u.handle || ''));
            return un === normQuery || uh === normQuery;
          })
          .sort((a, b) => (Number(b.follower_count) || 0) - (Number(a.follower_count) || 0))[0];
        const pic =
          match?.profile_picture?.['480x480'] ||
          match?.profile_picture?.['1000x1000'] ||
          match?.profile_picture?.['150x150'];
        if (isValidArtistImageUrl(pic)) photoUrl = pic;
      }
    } catch {
      // ignore fallback error
    }
  }

  setCache(cacheKey, { url: photoUrl }, photoUrl ? 6 * 60 * 60 * 1000 : 20 * 60 * 1000);
  return photoUrl;
}

// ---------- CATALOG API ----------

app.get('/api/catalog/trending', async (_req: Request, res: Response) => {
  const cacheKey = 'catalog:trending';
  const cached = getCache<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const host = await getAudiusHost();
    const [audiusRes, itunesAlbumsRes, itunesSongsRes] = await Promise.allSettled([
      fetchWithTimeout(`${host}/v1/tracks/trending?app_name=VeloPlayer&limit=18`, {}, 7000),
      fetchWithTimeout(
        'https://itunes.apple.com/search?term=indie+electronic+ambient+pop+2024&entity=album&limit=12',
        {},
        7000
      ),
      fetchWithTimeout(
        'https://itunes.apple.com/search?term=the+weeknd+billie+eilish+daft+punk+tame+impala&entity=song&limit=16',
        {},
        7000
      ),
    ]);

    const audiusTracks: UnifiedTrack[] = [];
    if (audiusRes.status === 'fulfilled' && audiusRes.value.ok) {
      const json = (await audiusRes.value.json()) as { data?: Record<string, unknown>[] };
      for (const t of json.data || []) {
        const mapped = mapAudiusTrack(t);
        if (mapped) audiusTracks.push(mapped);
      }
    }

    const albums: UnifiedAlbum[] = [];
    if (itunesAlbumsRes.status === 'fulfilled' && itunesAlbumsRes.value.ok) {
      const json = (await itunesAlbumsRes.value.json()) as { results?: Record<string, unknown>[] };
      for (const a of json.results || []) {
        if (a.collectionId) albums.push(mapItunesAlbum(a));
      }
    }

    const featuredSongs: UnifiedTrack[] = [];
    if (itunesSongsRes.status === 'fulfilled' && itunesSongsRes.value.ok) {
      const json = (await itunesSongsRes.value.json()) as { results?: Record<string, unknown>[] };
      for (const s of json.results || []) {
        if (s.trackId && s.previewUrl) featuredSongs.push(mapItunesTrack(s));
      }
    }

    const payload = {
      audiusTracks,
      featuredSongs,
      albums,
    };
    setCache(cacheKey, payload, 10 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('Trending error:', err);
    res.status(502).json({ error: 'Unable to load streaming catalog right now.' });
  }
});

app.get('/api/catalog/search', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().slice(0, 120);
  if (!q) {
    res.json({ tracks: [], audiusTracks: [], albums: [], artists: [] });
    return;
  }

  const cacheKey = `catalog:search:${q.toLowerCase()}`;
  const cached = getCache<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const host = await getAudiusHost();
    const encoded = encodeURIComponent(q);
    const [audiusRes, songRes, albumRes, artistRes] = await Promise.allSettled([
      fetchWithTimeout(
        `${host}/v1/tracks/search?query=${encoded}&app_name=VeloPlayer&limit=12`,
        {},
        7000
      ),
      fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encoded}&entity=song&limit=20`,
        {},
        7000
      ),
      fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encoded}&entity=album&limit=12`,
        {},
        7000
      ),
      fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encoded}&entity=musicArtist&limit=8`,
        {},
        7000
      ),
    ]);

    const audiusTracks: UnifiedTrack[] = [];
    if (audiusRes.status === 'fulfilled' && audiusRes.value.ok) {
      const json = (await audiusRes.value.json()) as { data?: Record<string, unknown>[] };
      for (const t of json.data || []) {
        const mapped = mapAudiusTrack(t);
        if (mapped) audiusTracks.push(mapped);
      }
    }

    const tracks: UnifiedTrack[] = [];
    const artistArtMap = new Map<string, string>();
    if (songRes.status === 'fulfilled' && songRes.value.ok) {
      const json = (await songRes.value.json()) as { results?: Record<string, unknown>[] };
      for (const s of json.results || []) {
        if (s.trackId) {
          const track = mapItunesTrack(s);
          tracks.push(track);
          if (track.artistId && track.artwork && !artistArtMap.has(track.artistId)) {
            artistArtMap.set(track.artistId, track.artwork);
          }
        }
      }
    }

    const albums: UnifiedAlbum[] = [];
    if (albumRes.status === 'fulfilled' && albumRes.value.ok) {
      const json = (await albumRes.value.json()) as { results?: Record<string, unknown>[] };
      for (const a of json.results || []) {
        if (a.collectionId) {
          const album = mapItunesAlbum(a);
          albums.push(album);
          if (album.artistId && album.artwork && !artistArtMap.has(album.artistId)) {
            artistArtMap.set(album.artistId, album.artwork);
          }
        }
      }
    }

    const artists: UnifiedArtist[] = [];
    if (artistRes.status === 'fulfilled' && artistRes.value.ok) {
      const json = (await artistRes.value.json()) as { results?: Record<string, unknown>[] };
      const rawArtists = (json.results || []).filter((ar) => Boolean(ar.artistId));
      const realPhotos = await Promise.all(
        rawArtists.map((ar) => fetchArtistPhoto(String(ar.artistName || '')))
      );
      for (let i = 0; i < rawArtists.length; i++) {
        const ar = rawArtists[i];
        const id = `itunes:${String(ar.artistId)}`;
        const artwork = realPhotos[i] || artistArtMap.get(id) || '';
        artists.push(mapItunesArtist(ar, artwork));
      }
    }

    const payload = { tracks, audiusTracks, albums, artists };
    setCache(cacheKey, payload, 5 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('Search error:', err);
    res.status(502).json({ error: 'Search failed. Please try again.' });
  }
});

app.get('/api/catalog/album/:id', async (req: Request, res: Response) => {
  const fullId = String(req.params.id || '').trim();
  const isSpotify = fullId.startsWith('spotify:') || /^[A-Za-z0-9]{22}$/.test(fullId);

  if (isSpotify) {
    const spId = fullId.replace(/^spotify:/, '');
    if (!/^[A-Za-z0-9]{10,32}$/.test(spId)) {
      res.status(400).json({ error: 'Invalid Spotify album ID' });
      return;
    }
    const cacheKey = `catalog:sp-album:v1:${spId}`;
    const cached = getCache<unknown>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    try {
      const entity = await fetchSpotifyEmbedEntity('album', spId);
      if (!entity) {
        res.status(404).json({ error: 'Album not found' });
        return;
      }
      const images = [...(entity.visualIdentity?.image || [])].sort(
        (a, b) => (Number(b.maxWidth) || 0) - (Number(a.maxWidth) || 0)
      );
      const artwork = images[0]?.url || '';
      const albumTitle = String(entity.name || entity.title || 'Album').trim();
      const albumArtist = String(entity.subtitle || 'Artist').replace(/\u00a0/g, ' ').trim();
      const rawTracks = Array.isArray(entity.trackList) ? entity.trackList : [];
      const tracks: UnifiedTrack[] = rawTracks
        .map((t): UnifiedTrack | null => {
          const tId = String(t.uri || '').split(':').pop() || '';
          if (!tId || !/^[A-Za-z0-9]{10,32}$/.test(tId)) return null;
          const durMs = Number(t.duration) || 0;
          return {
            id: `spotify:${tId}`,
            title: String(t.title || 'Untitled').trim(),
            artist: String(t.subtitle || albumArtist).replace(/\u00a0/g, ' ').trim(),
            album: albumTitle,
            albumId: `spotify:${spId}`,
            artwork,
            duration: durMs > 0 ? Math.round(durMs / 1000) : 0,
            source: 'spotify',
            isFullStream: true,
          };
        })
        .filter((t): t is UnifiedTrack => t !== null);

      const year =
        typeof entity.releaseDate?.isoString === 'string'
          ? entity.releaseDate.isoString.slice(0, 4)
          : undefined;
      const payload = {
        album: {
          id: `spotify:${spId}`,
          title: albumTitle,
          artist: albumArtist,
          artwork,
          year,
          trackCount: tracks.length || undefined,
          source: 'spotify' as const,
        },
        tracks,
      };
      setCache(cacheKey, payload, 15 * 60 * 1000);
      res.json(payload);
      return;
    } catch (err) {
      console.error('Spotify album lookup error:', err);
      res.status(502).json({ error: 'Failed to load Spotify album' });
      return;
    }
  }

  const rawId = fullId.replace(/^itunes:/, '');
  if (!/^\d{1,20}$/.test(rawId)) {
    res.status(400).json({ error: 'Invalid album ID' });
    return;
  }

  const cacheKey = `catalog:album:${rawId}`;
  const cached = getCache<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const response = await fetchWithTimeout(
      `https://itunes.apple.com/lookup?id=${rawId}&entity=song`,
      {},
      7000
    );
    if (!response.ok) {
      res.status(502).json({ error: 'Failed to load album details' });
      return;
    }
    const json = (await response.json()) as { results?: Record<string, unknown>[] };
    const results = json.results || [];
    const albumInfo = results.find((r) => r.wrapperType === 'collection');
    const tracks = results
      .filter((r) => r.wrapperType === 'track' && r.kind === 'song')
      .map(mapItunesTrack);

    const payload = {
      album: albumInfo ? mapItunesAlbum(albumInfo) : null,
      tracks,
    };
    setCache(cacheKey, payload, 15 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('Album lookup error:', err);
    res.status(502).json({ error: 'Failed to load album' });
  }
});

app.get('/api/catalog/artist/:id', async (req: Request, res: Response) => {
  const fullId = String(req.params.id || '').trim();
  const isSpotify = fullId.startsWith('spotify:') || /^[A-Za-z0-9]{22}$/.test(fullId);

  if (isSpotify) {
    const spId = fullId.replace(/^spotify:/, '');
    if (!/^[A-Za-z0-9]{10,32}$/.test(spId)) {
      res.status(400).json({ error: 'Invalid Spotify artist ID' });
      return;
    }
    const cacheKey = `catalog:sp-artist:v1:${spId}`;
    const cached = getCache<unknown>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    try {
      const entity = await fetchSpotifyEmbedEntity('artist', spId);
      if (!entity) {
        res.status(404).json({ error: 'Artist not found' });
        return;
      }
      const images = [...(entity.visualIdentity?.image || [])].sort(
        (a, b) => (Number(b.maxWidth) || 0) - (Number(a.maxWidth) || 0)
      );
      const artistName = String(entity.name || entity.title || 'Artist').trim();
      const embedArtwork = images[0]?.url || '';
      const rawTracks = Array.isArray(entity.trackList) ? entity.trackList : [];
      const tracks: UnifiedTrack[] = rawTracks
        .map((t): UnifiedTrack | null => {
          const tId = String(t.uri || '').split(':').pop() || '';
          if (!tId || !/^[A-Za-z0-9]{10,32}$/.test(tId)) return null;
          const durMs = Number(t.duration) || 0;
          return {
            id: `spotify:${tId}`,
            title: String(t.title || 'Untitled').trim(),
            artist: String(t.subtitle || artistName).replace(/\u00a0/g, ' ').trim(),
            artistId: `spotify:${spId}`,
            album: artistName,
            artwork: embedArtwork,
            duration: durMs > 0 ? Math.round(durMs / 1000) : 0,
            source: 'spotify',
            isFullStream: true,
          };
        })
        .filter((t): t is UnifiedTrack => t !== null);

      const spCatalog = await searchSpotifyCatalog(artistName).catch(() => ({
        tracks: [] as UnifiedTrack[],
        albums: [] as UnifiedAlbum[],
        artists: [] as UnifiedArtist[],
      }));
      const normName = normalizeForMatch(artistName);
      const albums = spCatalog.albums.filter(
        (a) =>
          a.artistId === `spotify:${spId}` ||
          normalizeForMatch(a.artist).includes(normName)
      );
      // Match artwork from Spotify search tracks when available
      const artByTitle = new Map<string, string>();
      for (const st of spCatalog.tracks) {
        if (st.artwork) artByTitle.set(normalizeForMatch(st.title), st.artwork);
      }
      for (const tr of tracks) {
        const cover = artByTitle.get(normalizeForMatch(tr.title));
        if (cover) tr.artwork = cover;
      }

      const photo = (await fetchArtistPhoto(artistName).catch(() => '')) || embedArtwork;
      const payload = {
        artist: {
          id: `spotify:${spId}`,
          name: artistName,
          artwork: photo,
          source: 'spotify' as const,
        },
        tracks,
        albums,
      };
      setCache(cacheKey, payload, 15 * 60 * 1000);
      res.json(payload);
      return;
    } catch (err) {
      console.error('Spotify artist lookup error:', err);
      res.status(502).json({ error: 'Failed to load Spotify artist' });
      return;
    }
  }

  const rawId = fullId.replace(/^itunes:/, '');
  if (!/^\d{1,20}$/.test(rawId)) {
    res.status(400).json({ error: 'Invalid artist ID' });
    return;
  }

  const cacheKey = `catalog:artist:${rawId}`;
  const cached = getCache<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const [songsRes, albumsRes] = await Promise.all([
      fetchWithTimeout(`https://itunes.apple.com/lookup?id=${rawId}&entity=song&limit=15`, {}, 7000),
      fetchWithTimeout(`https://itunes.apple.com/lookup?id=${rawId}&entity=album&limit=12`, {}, 7000),
    ]);
    const songsJson = (await songsRes.json()) as { results?: Record<string, unknown>[] };
    const albumsJson = (await albumsRes.json()) as { results?: Record<string, unknown>[] };

    const artistObj = (songsJson.results || []).find((r) => r.wrapperType === 'artist');
    const tracks = (songsJson.results || [])
      .filter((r) => r.wrapperType === 'track' && r.kind === 'song')
      .map(mapItunesTrack);
    const albums = (albumsJson.results || [])
      .filter((r) => r.wrapperType === 'collection')
      .map(mapItunesAlbum);

    const realArtistPhoto = artistObj?.artistName
      ? await fetchArtistPhoto(String(artistObj.artistName))
      : '';
    const artwork = realArtistPhoto || albums[0]?.artwork || tracks[0]?.artwork || '';
    const payload = {
      artist: artistObj ? mapItunesArtist(artistObj, artwork) : null,
      tracks,
      albums,
    };
    setCache(cacheKey, payload, 15 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('Artist lookup error:', err);
    res.status(502).json({ error: 'Failed to load artist' });
  }
});

app.get('/api/catalog/artist-image', async (req: Request, res: Response) => {
  const name = String(req.query.name || '').trim().slice(0, 120);
  if (!name) {
    res.json({ name: '', artwork: '' });
    return;
  }
  const artwork = await fetchArtistPhoto(name);
  res.json({ name, artwork });
});

app.post('/api/catalog/artist-images', async (req: Request, res: Response) => {
  const rawNames = Array.isArray(req.body?.names) ? req.body.names : [];
  const names: string[] = [];
  const seen = new Set<string>();
  for (const item of rawNames) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 120);
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    names.push(trimmed);
    if (names.length >= 24) break;
  }

  const photos: Record<string, string> = {};
  await Promise.all(
    names.map(async (name) => {
      photos[name.toLowerCase()] = await fetchArtistPhoto(name);
    })
  );
  res.json({ photos });
});

// ---------- SIMILAR SONG RADIO / AUTOPLAY RECOMMENDATIONS ----------

interface LanguageSignal {
  script:
    | 'cyrillic'
    | 'hangul'
    | 'japanese'
    | 'cjk'
    | 'arabic'
    | 'devanagari'
    | 'thai'
    | 'greek'
    | 'hebrew'
    | 'latin';
  subLang: string | null;
}

function detectLanguageSignal(rawText: string): LanguageSignal {
  const text = (rawText || '').trim();
  if (/[\u0400-\u04FF]/.test(text)) return { script: 'cyrillic', subLang: 'cyrillic' };
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) return { script: 'hangul', subLang: 'ko' };
  if (/[\u3040-\u30FF]/.test(text)) return { script: 'japanese', subLang: 'ja' };
  if (/[\u4E00-\u9FFF]/.test(text)) return { script: 'cjk', subLang: 'zh' };
  if (/[\u0600-\u06FF]/.test(text)) return { script: 'arabic', subLang: 'ar' };
  if (/[\u0900-\u097F]/.test(text)) return { script: 'devanagari', subLang: 'hi' };
  if (/[\u0E00-\u0E7F]/.test(text)) return { script: 'thai', subLang: 'th' };
  if (/[\u0370-\u03FF]/.test(text)) return { script: 'greek', subLang: 'el' };
  if (/[\u0590-\u05FF]/.test(text)) return { script: 'hebrew', subLang: 'he' };

  const lower = text.toLowerCase();
  if (/[čďěňřšťůžľĺŕ]/i.test(lower)) return { script: 'latin', subLang: 'cs_sk' };
  if (/[ąćęłńśźż]/i.test(lower)) return { script: 'latin', subLang: 'pl' };
  if (/[ñ¿¡ãõ]/i.test(lower)) return { script: 'latin', subLang: 'es_pt' };
  if (/ß/i.test(lower)) return { script: 'latin', subLang: 'de' };
  if (/[ğış]/i.test(lower)) return { script: 'latin', subLang: 'tr' };
  if (/[åæø]/i.test(lower)) return { script: 'latin', subLang: 'nordic' };
  if (/[őű]/i.test(lower)) return { script: 'latin', subLang: 'hu' };
  if (/[àâæêëîïôœùûüÿ]/i.test(lower)) return { script: 'latin', subLang: 'fr' };
  if (
    /\b(jsem|jsou|neni|není|proc|proč|kdyz|když|svet|svět|svety|světy|laska|láska|prazdnej|prázdnej|cernobilej|černobílej|pribehy|příběhy|vsechno|všechno|nikdy|takze|takže|jeste|ještě|taky|nebo|mezi|možná|mozna|srdce|mesto|město|holka|kluk|chci|můžu|muzu)\b/i.test(
      lower
    )
  ) {
    return { script: 'latin', subLang: 'cs_sk' };
  }
  return { script: 'latin', subLang: null };
}

function inferSubLangFromGenre(genre: string): string | null {
  const g = (genre || '').toLowerCase();
  if (!g) return null;
  if (g.includes('k-pop')) return 'ko';
  if (g.includes('j-pop') || g.includes('j-rock') || g.includes('anime')) return 'ja';
  if (g.includes('mandopop') || g.includes('cantopop') || g.includes('chinese')) return 'zh';
  if (g.includes('latin') || g.includes('urbano') || g.includes('reggaeton') || g.includes('mexicana') || g.includes('salsa') || g.includes('sertanejo') || g.includes('funk carioca')) return 'es_pt';
  if (g.includes('french')) return 'fr';
  if (g.includes('german') || g.includes('schlager')) return 'de';
  if (g.includes('turkish')) return 'tr';
  if (g.includes('arabic')) return 'ar';
  return null;
}

function normalizeGenreFamily(genre: string): string {
  const g = (genre || '').toLowerCase();
  if (!g) return '';
  if (/(hip[\s-]?hop|rap|trap|drill|grime|boom bap)/i.test(g)) return 'hiphop';
  if (/(r&b|rnb|soul|neo[\s-]?soul|funk)/i.test(g)) return 'rnb';
  if (/(electronic|edm|dance|house|techno|trance|dubstep|dnb|drum and bass|synth)/i.test(g)) return 'electronic';
  if (/(rock|metal|punk|grunge|alternative|indie)/i.test(g)) return 'rock';
  if (/(latin|reggaeton|urbano|bachata|salsa|cumbia|corridos|mexican)/i.test(g)) return 'latin';
  if (/(country|americana|folk|bluegrass)/i.test(g)) return 'country';
  if (/(jazz|blues)/i.test(g)) return 'jazz';
  if (/(classical|orchestral|symphony)/i.test(g)) return 'classical';
  if (/(reggae|dancehall|dub)/i.test(g)) return 'reggae';
  if (/(afrobeats|afropop)/i.test(g)) return 'afro';
  if (/(k-pop|j-pop|pop|synthpop|electropop)/i.test(g)) return 'pop';
  return g;
}

function genresAlign(seedGenre: string, candGenre: string): boolean | null {
  const f1 = normalizeGenreFamily(seedGenre);
  const f2 = normalizeGenreFamily(candGenre);
  if (!f1 || !f2) return null;
  if (f1 === f2) return true;
  if (
    (f1 === 'hiphop' && f2 === 'rnb') ||
    (f1 === 'rnb' && f2 === 'hiphop') ||
    (f1 === 'pop' && (f2 === 'rnb' || f2 === 'electronic' || f2 === 'latin')) ||
    (f2 === 'pop' && (f1 === 'rnb' || f1 === 'electronic' || f1 === 'latin'))
  ) {
    return true;
  }
  return false;
}

function extractPrimaryArtistName(artist: string): string {
  return (artist || '')
    .split(/\s*(?:,|&|\/|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)[0]
    ?.trim() || (artist || '').trim();
}

function splitArtistTokens(artist: string): string[] {
  return (artist || '')
    .split(/\s*(?:,|&|\/|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)
    .map((s) => normalizeForMatch(s))
    .filter((s) => s.length >= 2);
}

function isJunkDerivativeTitle(candTitle: string, seedTitle: string): boolean {
  const junkTerms = [
    'karaoke',
    'instrumental',
    'backing track',
    '8d audio',
    'nightcore',
    'slowed',
    'sped up',
    'tutorial',
    'reaction',
    'podcast',
    'interview',
    'ringtone',
    'parody',
    'type beat',
    'acapella',
  ];
  const lowerCand = (candTitle || '').toLowerCase();
  const lowerSeed = (seedTitle || '').toLowerCase();
  for (const term of junkTerms) {
    if (lowerCand.includes(term) && !lowerSeed.includes(term)) return true;
  }
  return false;
}

async function fetchYtMusicRadioTracks(videoId: string): Promise<Array<{ track: UnifiedTrack; hasOfficialAlbum: boolean }>> {
  const res = await fetchWithTimeout(
    'https://music.youtube.com/youtubei/v1/next?prettyPrint=false',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://music.youtube.com',
        Referer: 'https://music.youtube.com/',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB_REMIX',
            clientVersion: '1.20241204.01.00',
            hl: 'en',
            gl: 'US',
          },
        },
        videoId,
        playlistId: `RDAMVM${videoId}`,
        isAudioOnly: true,
      }),
    },
    8000
  );
  if (!res.ok) return [];
  const json = (await res.json()) as {
    contents?: {
      singleColumnMusicWatchNextResultsRenderer?: {
        tabbedRenderer?: {
          watchNextTabbedResultsRenderer?: {
            tabs?: Array<{
              tabRenderer?: {
                content?: {
                  musicQueueRenderer?: {
                    content?: {
                      playlistPanelRenderer?: {
                        contents?: Array<{
                          playlistPanelVideoRenderer?: {
                            videoId?: string;
                            title?: { runs?: Array<{ text?: string }> };
                            shortBylineText?: { runs?: Array<{ text?: string }> };
                            longBylineText?: {
                              runs?: Array<{
                                text?: string;
                                navigationEndpoint?: {
                                  browseEndpoint?: {
                                    browseEndpointContextSupportedConfigs?: {
                                      browseEndpointContextMusicConfig?: {
                                        pageType?: string;
                                      };
                                    };
                                  };
                                };
                              }>;
                            };
                            lengthText?: { runs?: Array<{ text?: string }> };
                            thumbnail?: { thumbnails?: Array<{ url?: string }> };
                          };
                        }>;
                      };
                    };
                  };
                };
              };
            }>;
          };
        };
      };
    };
  };

  const panelItems =
    json?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer
      ?.watchNextTabbedResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.musicQueueRenderer
      ?.content?.playlistPanelRenderer?.contents || [];

  const out: Array<{ track: UnifiedTrack; hasOfficialAlbum: boolean }> = [];
  const seen = new Set<string>();

  for (const item of panelItems) {
    const r = item?.playlistPanelVideoRenderer;
    if (!r?.videoId || !/^[A-Za-z0-9_-]{11}$/.test(r.videoId) || seen.has(r.videoId)) continue;
    seen.add(r.videoId);

    const title = (r.title?.runs || []).map((x) => x.text || '').join('').trim();
    if (!title) continue;

    const artistRuns: string[] = [];
    let album = '';
    let year: string | undefined;
    for (const run of r.longBylineText?.runs || []) {
      const txt = (run.text || '').trim();
      if (!txt || txt === '•' || txt === '·' || txt === '&' || txt === ',') continue;
      const pageType =
        run.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs
          ?.browseEndpointContextMusicConfig?.pageType;
      if (pageType === 'MUSIC_PAGE_TYPE_ARTIST') {
        artistRuns.push(txt);
      } else if (pageType === 'MUSIC_PAGE_TYPE_ALBUM' && !album) {
        album = txt;
      } else if (/^(?:19|20)\d{2}$/.test(txt) && !year) {
        year = txt;
      }
    }

    const shortArtist = (r.shortBylineText?.runs || [])
      .map((x) => x.text || '')
      .join('')
      .trim();
    const artist = artistRuns.join(', ') || shortArtist || 'YouTube Music';
    const hasOfficialAlbum = Boolean(album);
    const duration = formatDurationSeconds(r.lengthText?.runs?.[0]?.text);
    const rawThumb = r.thumbnail?.thumbnails?.slice(-1)?.[0]?.url;
    const artwork =
      upscaleYtMusicArt(rawThumb) || `https://i.ytimg.com/vi/${r.videoId}/hqdefault.jpg`;

    out.push({
      hasOfficialAlbum,
      track: {
        id: `ytmusic:${r.videoId}`,
        title,
        artist,
        album: album || 'YouTube Music',
        artwork,
        duration,
        source: 'ytmusic',
        youtubeId: r.videoId,
        year,
        isFullStream: true,
      },
    });
  }

  return out;
}

app.post('/api/catalog/similar', async (req: Request, res: Response) => {
  const rawTitle = String(req.body?.title || '').trim().slice(0, 140);
  const rawArtist = String(req.body?.artist || '').trim().slice(0, 140);
  const rawAlbum = String(req.body?.album || '').trim().slice(0, 120);
  const rawGenre = String(req.body?.genre || '').trim().slice(0, 80);
  const rawYtId = String(req.body?.youtubeId || '').trim();
  const limit = Math.min(20, Math.max(5, Number(req.body?.limit) || 15));

  const excludeIds = new Set<string>(
    (Array.isArray(req.body?.excludeIds) ? req.body.excludeIds : [])
      .filter((x: unknown): x is string => typeof x === 'string')
      .map((x: string) => x.trim())
  );
  const excludeKeys = new Set<string>(
    (Array.isArray(req.body?.excludeKeys) ? req.body.excludeKeys : [])
      .filter((x: unknown): x is string => typeof x === 'string')
      .map((x: string) => x.trim().toLowerCase())
  );

  if (!rawTitle && !rawArtist && !rawYtId) {
    res.json({ tracks: [] });
    return;
  }

  const parsedTitle = cleanTrackTitle(rawTitle);
  const cleanTitle = parsedTitle.title || rawTitle;
  const cleanArtist =
    rawArtist && !/^(youtube|youtube music|various artists|unknown)$/i.test(rawArtist)
      ? rawArtist
      : parsedTitle.artist || rawArtist;
  const seedPrimaryArtist = extractPrimaryArtistName(cleanArtist);
  const seedArtistNorm = normalizeForMatch(seedPrimaryArtist);
  const seedTitleNorm = normalizeForMatch(cleanTitle);

  if (rawYtId && /^[A-Za-z0-9_-]{11}$/.test(rawYtId)) {
    excludeIds.add(rawYtId);
    excludeIds.add(`ytmusic:${rawYtId}`);
    excludeIds.add(`youtube:${rawYtId}`);
  }
  if (seedArtistNorm && seedTitleNorm) {
    excludeKeys.add(`${seedArtistNorm}|${seedTitleNorm}`);
  }

  try {
    // 1. Resolve seed YouTube videoId (if missing), Deezer artist intelligence, and iTunes genre in parallel
    const validInputYtId = /^[A-Za-z0-9_-]{11}$/.test(rawYtId) ? rawYtId : '';

    const [ytSeedRes, dzArtistRes, itunesSeedRes] = await Promise.allSettled([
      validInputYtId
        ? Promise.resolve(validInputYtId)
        : searchYouTubeMusic(`${seedPrimaryArtist} ${cleanTitle}`.trim()).then(
            (list) => list[0]?.youtubeId || ''
          ),
      seedPrimaryArtist
        ? fetchWithTimeout(
            `https://api.deezer.com/search/artist?q=${encodeURIComponent(seedPrimaryArtist)}&limit=4`,
            {},
            5500
          ).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),
      fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(
          `${seedPrimaryArtist} ${cleanTitle}`.trim()
        )}&entity=song&limit=10`,
        {},
        5500
      ).then((r) => (r.ok ? r.json() : null)),
    ]);

    const seedVideoId = ytSeedRes.status === 'fulfilled' ? ytSeedRes.value : '';

    // Pick best Deezer artist match
    const dzArtists =
      dzArtistRes.status === 'fulfilled' && Array.isArray(dzArtistRes.value?.data)
        ? (dzArtistRes.value.data as Array<{ id?: number; name?: string }>)
        : [];
    const matchedDzArtist =
      dzArtists.find((a) => normalizeForMatch(String(a.name || '')) === seedArtistNorm) ||
      dzArtists.find((a) => normalizeForMatch(String(a.name || '')).includes(seedArtistNorm)) ||
      dzArtists[0];
    const dzArtistId = matchedDzArtist?.id;

    // Extract seed genre from iTunes metadata when available (strictly matching artist)
    let seedGenre = rawGenre;
    let seedDuration = 0;
    const itunesResults =
      itunesSeedRes.status === 'fulfilled' && Array.isArray(itunesSeedRes.value?.results)
        ? (itunesSeedRes.value.results as Array<Record<string, unknown>>)
        : [];
    const matchedItunes =
      itunesResults.find(
        (r) =>
          seedArtistNorm &&
          normalizeForMatch(String(r.artistName || '')).includes(seedArtistNorm) &&
          normalizeForMatch(String(r.trackName || '')).includes(seedTitleNorm)
      ) ||
      itunesResults.find(
        (r) =>
          seedArtistNorm &&
          normalizeForMatch(String(r.artistName || '')).includes(seedArtistNorm)
      );
    if (matchedItunes) {
      if (!seedGenre && typeof matchedItunes.primaryGenreName === 'string') {
        seedGenre = matchedItunes.primaryGenreName;
      }
      if (typeof matchedItunes.trackTimeMillis === 'number') {
        seedDuration = Math.round(matchedItunes.trackTimeMillis / 1000);
      }
    }

    // 2. Fetch YouTube Music Up Next Radio + Deezer Artist Radio + Related Artists + Top Tracks in parallel
    const [ytmRadioRes, dzRadioRes, dzRelatedRes, dzTopRes] = await Promise.allSettled([
      seedVideoId ? fetchYtMusicRadioTracks(seedVideoId) : Promise.resolve([]),
      dzArtistId
        ? fetchWithTimeout(`https://api.deezer.com/artist/${dzArtistId}/radio?limit=30`, {}, 6000).then((r) =>
            r.ok ? r.json() : null
          )
        : Promise.resolve(null),
      dzArtistId
        ? fetchWithTimeout(`https://api.deezer.com/artist/${dzArtistId}/related?limit=15`, {}, 5500).then((r) =>
            r.ok ? r.json() : null
          )
        : Promise.resolve(null),
      dzArtistId
        ? fetchWithTimeout(`https://api.deezer.com/artist/${dzArtistId}/top?limit=10`, {}, 5500).then((r) =>
            r.ok ? r.json() : null
          )
        : Promise.resolve(null),
    ]);

    const ytmRadio = ytmRadioRes.status === 'fulfilled' ? ytmRadioRes.value : [];
    const dzRadioTracks =
      dzRadioRes.status === 'fulfilled' && Array.isArray(dzRadioRes.value?.data)
        ? (dzRadioRes.value.data as Array<{
            title?: string;
            duration?: number;
            artist?: { name?: string };
            album?: { title?: string; cover_big?: string; cover_medium?: string };
          }>)
        : [];
    const dzRelatedArtists =
      dzRelatedRes.status === 'fulfilled' && Array.isArray(dzRelatedRes.value?.data)
        ? (dzRelatedRes.value.data as Array<{ name?: string }>)
        : [];
    const dzTopTracks =
      dzTopRes.status === 'fulfilled' && Array.isArray(dzTopRes.value?.data)
        ? (dzTopRes.value.data as Array<{ title?: string }>)
        : [];

    const relatedArtistNorms = new Set<string>();
    for (const ra of dzRelatedArtists) {
      const n = normalizeForMatch(String(ra.name || ''));
      if (n.length >= 2) relatedArtistNorms.add(n);
    }

    const dzRadioKeys = new Set<string>();
    for (const dr of dzRadioTracks) {
      const aNorm = normalizeForMatch(extractPrimaryArtistName(String(dr.artist?.name || '')));
      const tNorm = normalizeForMatch(String(dr.title || ''));
      if (aNorm && tNorm) dzRadioKeys.add(`${aNorm}|${tNorm}`);
    }

    // Build seed language profile from title/album/artist + Deezer artist top tracks + genre cues
    const sampleCorpus = [
      rawTitle,
      rawAlbum,
      cleanArtist,
      ...dzTopTracks.map((t) => String(t.title || '')),
      ...ytmRadio.slice(0, 6).map((x) => `${x.track.title} ${x.track.artist}`),
    ].join(' ');
    const seedLang = detectLanguageSignal(sampleCorpus);
    const genreSubLang = inferSubLangFromGenre(seedGenre);
    if (!seedLang.subLang && genreSubLang) {
      seedLang.subLang = genreSubLang;
    }

    interface ScoredCandidate {
      track: UnifiedTrack;
      score: number;
      primaryArtistKey: string;
    }

    const scoredCandidates: ScoredCandidate[] = [];
    const seenCandidateKeys = new Set<string>();

    const evaluateAndPush = (
      track: UnifiedTrack,
      baseScore: number,
      hasOfficialAlbum: boolean
    ) => {
      const candPrimaryArtist = extractPrimaryArtistName(track.artist);
      const candArtistNorm = normalizeForMatch(candPrimaryArtist);
      const candTitleClean = cleanTrackTitle(track.title).title || track.title;
      const candTitleNorm = normalizeForMatch(candTitleClean);
      if (!candTitleNorm) return;

      const candKey = `${candArtistNorm}|${candTitleNorm}`;
      if (
        excludeIds.has(track.id) ||
        (track.youtubeId && excludeIds.has(track.youtubeId)) ||
        excludeKeys.has(candKey) ||
        seenCandidateKeys.has(candKey)
      ) {
        return;
      }
      if (
        seedTitleNorm &&
        seedArtistNorm &&
        candArtistNorm === seedArtistNorm &&
        (candTitleNorm === seedTitleNorm ||
          candTitleNorm.startsWith(`${seedTitleNorm} `) ||
          seedTitleNorm.startsWith(`${candTitleNorm} `))
      ) {
        return;
      }
      if (isJunkDerivativeTitle(track.title, cleanTitle)) return;
      if (track.duration > 0 && (track.duration < 45 || (seedDuration > 0 && seedDuration < 360 && track.duration > 600))) {
        return;
      }

      let score = baseScore;
      const artistTokens = splitArtistTokens(track.artist);
      const isSamePrimary = Boolean(seedArtistNorm && candArtistNorm === seedArtistNorm);
      const isRelatedArtist =
        artistTokens.some((tok) => relatedArtistNorms.has(tok)) ||
        relatedArtistNorms.has(candArtistNorm);

      if (isRelatedArtist) score += 42;
      else if (isSamePrimary) score += 24;

      if (dzRadioKeys.has(candKey)) score += 36;
      if (hasOfficialAlbum) score += 10;

      // Language / script compatibility scoring
      const candLang = detectLanguageSignal(`${track.title} ${track.album} ${track.artist}`);
      if (seedLang.script !== 'latin') {
        if (candLang.script === seedLang.script) {
          score += 45;
        } else if (candLang.script === 'latin' && (isSamePrimary || isRelatedArtist)) {
          // e.g. K-pop / J-pop group releasing an English-titled track in the same scene
          score += 12;
        } else {
          score -= 85;
        }
      } else {
        if (candLang.script !== 'latin') {
          score -= isSamePrimary ? 10 : 85;
        } else if (seedLang.subLang) {
          if (candLang.subLang === seedLang.subLang) {
            score += 35;
          } else if (!candLang.subLang && (isSamePrimary || isRelatedArtist || dzRadioKeys.has(candKey))) {
            score += 22;
          } else if (candLang.subLang && candLang.subLang !== seedLang.subLang && !isSamePrimary) {
            score -= 65;
          }
        } else if (candLang.subLang && !isSamePrimary && !isRelatedArtist && !dzRadioKeys.has(candKey)) {
          score -= 35;
        }
      }

      // Genre alignment when candidate carries a genre
      if (seedGenre && track.genre) {
        const align = genresAlign(seedGenre, track.genre);
        if (align === true) score += 26;
        else if (align === false) score -= 55;
      }

      if (score < 0) return;

      seenCandidateKeys.add(candKey);
      scoredCandidates.push({
        track: seedGenre && !track.genre ? { ...track, genre: seedGenre } : track,
        score,
        primaryArtistKey: candArtistNorm || candKey,
      });
    };

    for (let i = 0; i < ytmRadio.length; i++) {
      const item = ytmRadio[i];
      // Earlier items in YouTube Music Radio have stronger acoustic/genre/language affinity
      const rankBonus = Math.max(0, 32 - i * 0.7);
      evaluateAndPush(item.track, 40 + rankBonus, item.hasOfficialAlbum);
    }

    // Enrich with Deezer Artist Radio tracks resolved onto playable YouTube Music tracks if needed
    if (dzRadioTracks.length > 0 && scoredCandidates.length < limit + 6) {
      const toResolve: typeof dzRadioTracks = [];
      for (const dr of dzRadioTracks) {
        const aName = String(dr.artist?.name || '').trim();
        const tName = String(dr.title || '').trim();
        if (!aName || !tName) continue;
        const key = `${normalizeForMatch(extractPrimaryArtistName(aName))}|${normalizeForMatch(tName)}`;
        if (excludeKeys.has(key) || seenCandidateKeys.has(key)) continue;
        toResolve.push(dr);
        if (toResolve.length >= 6) break;
      }
      const resolvedDz = await Promise.all(
        toResolve.map((dr) =>
          searchYouTubeMusic(`${dr.artist?.name || ''} ${dr.title || ''}`.trim())
            .then((hits) => hits[0] || null)
            .catch(() => null)
        )
      );
      for (const ytHit of resolvedDz) {
        if (ytHit) {
          evaluateAndPush(ytHit, 62, true);
        }
      }
    }

    // Last-resort catalog fallback (same artist / genre) if both YouTube Music Radio and Deezer returned very little
    if (scoredCandidates.length < 4) {
      const fallbackQuery = `${seedPrimaryArtist || seedGenre} music`.trim();
      const ytFallback = await searchYouTubeMusic(fallbackQuery).catch(() => []);
      for (const ytHit of ytFallback) {
        evaluateAndPush(ytHit, 25, ytHit.album !== 'YouTube Music');
      }
    }

    // Sort highest affinity first, then enforce smooth artist spacing so the user gets
    // both similar artists and occasional same-artist songs without back-to-back monotony
    scoredCandidates.sort((a, b) => b.score - a.score);

    const picked: UnifiedTrack[] = [];
    const deferred: ScoredCandidate[] = [];
    const artistPickCount = new Map<string, number>();

    for (const cand of scoredCandidates) {
      if (picked.length >= limit) break;
      const count = artistPickCount.get(cand.primaryArtistKey) || 0;
      const lastPickedArtist =
        picked.length > 0
          ? normalizeForMatch(extractPrimaryArtistName(picked[picked.length - 1].artist))
          : '';
      const isSameAsSeed = Boolean(seedArtistNorm && cand.primaryArtistKey === seedArtistNorm);

      // Avoid playing same artist 2+ times in a row when other similar artists are ready
      if (
        (cand.primaryArtistKey === lastPickedArtist || (isSameAsSeed && count >= 3) || count >= 3) &&
        scoredCandidates.length > limit
      ) {
        deferred.push(cand);
        continue;
      }
      picked.push(cand.track);
      artistPickCount.set(cand.primaryArtistKey, count + 1);
    }

    for (const cand of deferred) {
      if (picked.length >= limit) break;
      const count = artistPickCount.get(cand.primaryArtistKey) || 0;
      if (count >= 4 && deferred.length > limit - picked.length) continue;
      picked.push(cand.track);
      artistPickCount.set(cand.primaryArtistKey, count + 1);
    }

    res.json({
      tracks: picked.slice(0, limit),
      detectedGenre: seedGenre || undefined,
      detectedLang: seedLang.subLang || seedLang.script,
    });
  } catch (err) {
    console.error('Similar catalog lookup error:', err);
    res.status(502).json({ error: 'Failed to find similar songs' });
  }
});

// ---------- CORS-SAFE AUDIO STREAM PROXIES (FOR REAL WEB AUDIO VISUALIZER) ----------

app.get('/api/audius/stream/:trackId', async (req: Request, res: Response) => {
  const trackId = String(req.params.trackId || '');
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(trackId)) {
    res.status(400).json({ error: 'Invalid Audius track ID' });
    return;
  }

  try {
    const host = await getAudiusHost();
    const initialUrl = `${host}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=VeloPlayer`;
    const rangeHeader = req.headers.range;
    const headers: Record<string, string> = { 'User-Agent': USER_AGENT };
    if (rangeHeader) headers['Range'] = rangeHeader;

    // Manually follow up to 3 redirects, checking each hop is public HTTPS
    let targetUrl = initialUrl;
    let upstream: globalThis.Response | null = null;
    for (let i = 0; i < 4; i++) {
      await assertPublicHttpsUrl(targetUrl);
      const r = await fetchWithTimeout(targetUrl, { headers, redirect: 'manual' }, 15000);
      if (r.status >= 300 && r.status < 400) {
        const location = r.headers.get('location');
        if (!location) break;
        targetUrl = new URL(location, targetUrl).toString();
        continue;
      }
      upstream = r;
      break;
    }

    if (!upstream || !upstream.ok) {
      res.status(upstream?.status || 502).json({ error: 'Stream unavailable' });
      return;
    }

    res.status(upstream.status);
    const passthroughHeaders = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
    for (const h of passthroughHeaders) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');

    const reader = upstream.body?.getReader();
    if (!reader) {
      res.end();
      return;
    }
    req.on('close', () => {
      reader.cancel().catch(() => {});
    });
    while (true) {
      const { done, value } = await readWithInactivityTimeout(reader, 15000);
      if (done) break;
      if (value) res.write(Buffer.from(value));
    }
    res.end();
  } catch (err) {
    console.error('Audius proxy error:', err);
    if (!res.headersSent) {
      res.status(502).json({ error: 'Failed to stream audio' });
    } else {
      res.end();
    }
  }
});

app.get('/api/itunes-preview-proxy', async (req: Request, res: Response) => {
  const rawUrl = String(req.query.url || '');
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'audio-ssl.itunes.apple.com') {
      res.status(400).json({ error: 'Disallowed preview host' });
      return;
    }
    const headers: Record<string, string> = { 'User-Agent': USER_AGENT };
    if (req.headers.range) headers['Range'] = String(req.headers.range);

    const upstream = await fetchWithTimeout(parsed.toString(), { headers }, 10000);
    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).json({ error: 'Preview unavailable' });
      return;
    }

    res.status(upstream.status);
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');

    const reader = upstream.body?.getReader();
    if (!reader) {
      res.end();
      return;
    }
    req.on('close', () => {
      reader.cancel().catch(() => {});
    });
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) res.write(Buffer.from(value));
    }
    res.end();
  } catch {
    if (!res.headersSent) {
      res.status(400).json({ error: 'Invalid preview URL' });
    }
  }
});

// ---------- LYRICS ENGINE: LRCLIB, GENIUS, KARAOKETEXTY.CZ ----------

function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const rows = lrc.split(/\r?\n/);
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
      const time = min * 60 + sec + frac;
      lines.push({ time, text });
    }
  }
  lines.sort((a, b) => a.time - b.time);
  return lines.filter((l, idx) => l.text.length > 0 || (idx > 0 && lines[idx - 1].text.length > 0));
}

async function fetchLrclibLyrics(
  title: string,
  artist: string,
  album: string,
  duration: number,
  rawTitle = ''
): Promise<LyricsPayload | null> {
  const MAX_SYNC_DURATION_DIFF = 20;

  const isDurationMismatch = (data: Record<string, unknown>): boolean => {
    const itemDuration =
      typeof data.duration === 'number' && Number.isFinite(data.duration) ? data.duration : 0;
    return duration > 0 && itemDuration > 0 && Math.abs(itemDuration - duration) > MAX_SYNC_DURATION_DIFF;
  };

  const toLrclibPayload = (data: Record<string, unknown>): LyricsPayload | null => {
    const syncedLrc = typeof data.syncedLyrics === 'string' ? data.syncedLyrics.trim() : '';
    const plain = typeof data.plainLyrics === 'string' ? data.plainLyrics.trim() : '';
    const parsedSynced = syncedLrc ? parseLrc(syncedLrc) : [];
    const allowSynced = parsedSynced.length > 0 && !isDurationMismatch(data);
    if (!allowSynced && !plain && parsedSynced.length === 0) return null;
    const fallbackPlain = plain || syncedLrc.replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, '').trim();
    if (!allowSynced && !fallbackPlain) return null;
    return {
      source: 'lrclib',
      sourceUrl: 'https://lrclib.net',
      matchedTitle: String(data.trackName || rawTitle || title),
      matchedArtist: String(data.artistName || artist),
      synced: allowSynced,
      lines: allowSynced
        ? parsedSynced
        : fallbackPlain.split(/\r?\n/).map((text) => ({ time: -1, text })),
      plainLyrics: fallbackPlain,
      rawLrc: allowSynced ? syncedLrc : undefined,
    };
  };

  const tryExactGet = async (trackName: string, artistName: string): Promise<LyricsPayload | null> => {
    if (!trackName || !artistName) return null;
    const params = new URLSearchParams({
      track_name: trackName,
      artist_name: artistName,
    });
    if (album) params.set('album_name', album);
    if (duration > 0) params.set('duration', String(Math.round(duration)));
    try {
      const exactRes = await fetchWithTimeout(
        `https://lrclib.net/api/get?${params.toString()}`,
        { headers: { 'Lrclib-Client': 'VeloDesktopPlayer/1.0' } },
        5500
      );
      if (!exactRes.ok) return null;
      const data = (await exactRes.json()) as Record<string, unknown>;
      return toLrclibPayload(data);
    } catch {
      return null;
    }
  };

  try {
    const primaryArtist = extractPrimaryArtistName(artist) || artist;
    let plainFallback: LyricsPayload | null = null;

    // 1. Exact /api/get lookup (try original title first so "(feat. ...)" synced tracks match directly, then cleaned title)
    const exactCandidates: Array<[string, string]> = [];
    const pushExact = (t: string, a: string) => {
      if (!t || !a) return;
      if (!exactCandidates.some(([et, ea]) => et === t && ea === a)) {
        exactCandidates.push([t, a]);
      }
    };
    if (rawTitle) pushExact(rawTitle, artist);
    if (rawTitle && primaryArtist !== artist) pushExact(rawTitle, primaryArtist);
    pushExact(title, artist);
    if (primaryArtist !== artist) pushExact(title, primaryArtist);

    for (const [et, ea] of exactCandidates) {
      const exact = await tryExactGet(et, ea);
      if (exact?.synced) return exact;
      if (exact && !plainFallback) plainFallback = exact;
    }

    // 2. Search across all LRCLIB entries and strongly prefer any synced match for this song
    const searchQueries: string[] = [];
    const pushQuery = (qStr: string) => {
      const cleanQ = qStr.trim();
      if (cleanQ && !searchQueries.includes(cleanQ)) searchQueries.push(cleanQ);
    };
    pushQuery([primaryArtist, title].filter(Boolean).join(' '));
    if (rawTitle && normalizeForMatch(rawTitle) !== normalizeForMatch(title)) {
      pushQuery([primaryArtist, rawTitle].filter(Boolean).join(' '));
    }
    if (title) pushQuery(title);

    const allResults: Record<string, unknown>[] = [];
    const seenResultIds = new Set<string>();
    for (const q of searchQueries) {
      try {
        const searchRes = await fetchWithTimeout(
          `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
          { headers: { 'Lrclib-Client': 'VeloDesktopPlayer/1.0' } },
          6000
        );
        if (!searchRes.ok) continue;
        const rows = (await searchRes.json()) as Record<string, unknown>[];
        if (!Array.isArray(rows)) continue;
        let foundSyncedInBatch = false;
        for (const row of rows) {
          const idKey = row.id ? String(row.id) : `${row.artistName}|${row.trackName}|${row.duration}`;
          if (!seenResultIds.has(idKey)) {
            seenResultIds.add(idKey);
            allResults.push(row);
          }
          if (
            typeof row.syncedLyrics === 'string' &&
            parseLrc(row.syncedLyrics).length > 0 &&
            !isDurationMismatch(row)
          ) {
            foundSyncedInBatch = true;
          }
        }
        if (foundSyncedInBatch) break;
      } catch {
        // try next search query
      }
    }

    if (allResults.length === 0) return plainFallback;

    const normCleanTitle = normalizeForMatch(title);
    const normRawTitle = normalizeForMatch(rawTitle || title);
    const normArtist = normalizeForMatch(artist);
    const normPrimaryArtist = normalizeForMatch(primaryArtist);
    const inputArtistTokens = new Set(
      [
        ...splitArtistTokens(artist),
        ...splitArtistTokens(stripLyricsQueryNoise(artist)),
      ].filter((t) => t.length >= 2)
    );

    const scoreLyricsArtist = (candidateArtist: string): number => {
      if (!normArtist) return 20;
      const strippedCand = candidateArtist
        .replace(/\s*\([^)]*\)\s*/g, ' ')
        .replace(/\s*\[[^\]]*\]\s*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const aRaw = normalizeForMatch(candidateArtist);
      const aStripped = normalizeForMatch(strippedCand);
      const aPrimary = normalizeForMatch(extractPrimaryArtistName(strippedCand || candidateArtist));
      const itemTokens = splitArtistTokens(strippedCand || candidateArtist);

      if (
        (normArtist && (aRaw === normArtist || aStripped === normArtist)) ||
        (normPrimaryArtist && (aRaw === normPrimaryArtist || aStripped === normPrimaryArtist))
      ) {
        return 35;
      }
      if (normPrimaryArtist && aPrimary && aPrimary === normPrimaryArtist) {
        return 32;
      }
      if (
        normPrimaryArtist &&
        (` ${aStripped} `.includes(` ${normPrimaryArtist} `) ||
          ` ${aRaw} `.includes(` ${normPrimaryArtist} `))
      ) {
        return 25;
      }
      if (
        itemTokens.some((tok) => inputArtistTokens.has(tok)) ||
        [...inputArtistTokens].some(
          (tok) => tok.length >= 2 && ` ${aStripped} `.includes(` ${tok} `)
        )
      ) {
        return 22;
      }
      return 0;
    };

    const scored = allResults
      .map((item) => {
        const rawItemTitle = String(item.trackName || '');
        const cleanItemTitle = stripLyricsQueryNoise(rawItemTitle) || cleanTrackTitle(rawItemTitle).title;
        const tRaw = normalizeForMatch(rawItemTitle);
        const tClean = normalizeForMatch(cleanItemTitle);

        let titleScore = 0;
        if (
          (normRawTitle && tRaw === normRawTitle) ||
          (normCleanTitle && (tRaw === normCleanTitle || tClean === normCleanTitle))
        ) {
          titleScore = 45;
        } else if (
          normCleanTitle &&
          normCleanTitle.length >= 2 &&
          (` ${tRaw} `.includes(` ${normCleanTitle} `) ||
            ` ${tClean} `.includes(` ${normCleanTitle} `) ||
            (tClean.length >= 3 && ` ${normCleanTitle} `.includes(` ${tClean} `)))
        ) {
          titleScore = 25;
        }

        const artistScore = scoreLyricsArtist(String(item.artistName || ''));

        // Never return lyrics from an unrelated artist or unrelated song title
        if (titleScore === 0 || (normArtist && artistScore === 0)) {
          return null;
        }

        const payload = toLrclibPayload(item);
        if (!payload) return null;

        let score = titleScore + artistScore;
        if (normRawTitle && tRaw === normRawTitle) score += 12;

        const itemDuration =
          typeof item.duration === 'number' && Number.isFinite(item.duration) ? item.duration : 0;
        if (duration > 0 && itemDuration > 0) {
          const diff = Math.abs(itemDuration - duration);
          if (diff <= 4) score += 25;
          else if (diff <= 10) score += 12;
          else if (diff <= MAX_SYNC_DURATION_DIFF) score += 4;
          else score -= 40;
        }

        // Strongly prefer synced timestamps only when the track duration genuinely matches
        if (payload.synced) {
          score += 250;
        } else {
          score += 5;
        }

        return { payload, score };
      })
      .filter((x): x is { payload: LyricsPayload; score: number } => Boolean(x))
      .sort((a, b) => b.score - a.score);

    const bestSearch = scored[0]?.payload || null;
    if (bestSearch?.synced) return bestSearch;
    return plainFallback || bestSearch;
  } catch {
    return null;
  }
}

function extractGeniusLyricsFromHtml(html: string): string {
  const blocks: string[] = [];
  const containerRegex = /data-lyrics-container="true"[^>]*>([\s\S]*?)<\/div>/gi;
  let match: RegExpExecArray | null;
  while ((match = containerRegex.exec(html)) !== null) {
    let chunk = match[1];
    // Handle nested divs inside container simply by removing tags while keeping <br>
    chunk = chunk
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li)>/gi, '\n')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, '');
    const decoded = decodeHtmlEntities(chunk).trim();
    if (decoded) blocks.push(decoded);
  }

  // Fallback for newer Genius pages with Lyrics__Container nested divs
  if (blocks.length === 0) {
    const startIdx = html.indexOf('data-lyrics-container="true"');
    if (startIdx !== -1) {
      const slice = html.slice(startIdx, startIdx + 25000);
      const endIdx = slice.search(/<div[^>]*data-exclude-from-selection="true"|<div[^>]*class="[^"]*RightSidebar/i);
      const body = endIdx > 0 ? slice.slice(0, endIdx) : slice;
      const cleaned = decodeHtmlEntities(
        body
          .replace(/^[^>]*>/, '')
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/(p|div)>/gi, '\n')
          .replace(/<script[\s\S]*?<\/script>/gi, '')
          .replace(/<style[\s\S]*?<\/style>/gi, '')
          .replace(/<[^>]+>/g, '')
      );
      const filtered = cleaned
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => !/^(embed|you might also like|\d+\s*contributors?|translations)/i.test(l))
        .join('\n')
        .trim();
      if (filtered.length > 40) blocks.push(filtered);
    }
  }

  return blocks
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\d+\s*Contributors?[\s\S]*?Lyrics/i, '')
    .replace(/You might also like/gi, '')
    .replace(/\d*Embed$/i, '')
    .trim();
}

function stripArtistDisambiguation(name: string): string {
  return (name || '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreLyricsArtistMatch(candidateArtist: string, inputArtist: string): number {
  const normArtist = normalizeForMatch(inputArtist);
  if (!normArtist) return 20;
  const primaryInput = extractPrimaryArtistName(inputArtist);
  const normPrimaryInput = normalizeForMatch(primaryInput);
  const inputTokens = new Set(splitArtistTokens(inputArtist).filter((t) => t.length >= 2));

  const strippedCand = stripArtistDisambiguation(candidateArtist);
  const aRaw = normalizeForMatch(candidateArtist);
  const aStripped = normalizeForMatch(strippedCand);
  const aPrimary = normalizeForMatch(extractPrimaryArtistName(strippedCand || candidateArtist));
  const candTokens = splitArtistTokens(strippedCand || candidateArtist);

  if (
    (normArtist && (aRaw === normArtist || aStripped === normArtist)) ||
    (normPrimaryInput && (aRaw === normPrimaryInput || aStripped === normPrimaryInput))
  ) {
    return 35;
  }
  if (normPrimaryInput && aPrimary && aPrimary === normPrimaryInput) {
    return 32;
  }
  if (
    normPrimaryInput &&
    (` ${aStripped} `.includes(` ${normPrimaryInput} `) ||
      ` ${aRaw} `.includes(` ${normPrimaryInput} `))
  ) {
    return 25;
  }
  if (
    candTokens.some((tok) => inputTokens.has(tok)) ||
    [...inputTokens].some((tok) => ` ${aStripped} `.includes(` ${tok} `))
  ) {
    return 20;
  }
  return 0;
}

function extractFeatTokens(rawTitle: string): string[] {
  const m = (rawTitle || '').match(/\b(?:feat\.?|ft\.?|featuring)\s+([^)\]]+)/i);
  if (!m) return [];
  return splitArtistTokens(m[1]);
}

async function fetchGeniusLyrics(title: string, artist: string, rawTitle = ''): Promise<LyricsPayload | null> {
  try {
    const primaryArtist = extractPrimaryArtistName(artist) || artist;
    const q = [primaryArtist, title].filter(Boolean).join(' ').trim();
    if (!q) return null;

    const searchRes = await fetchWithTimeout(
      `https://genius.com/api/search/multi?per_page=8&q=${encodeURIComponent(q)}`,
      {},
      6500
    );
    if (!searchRes.ok) return null;
    const json = (await searchRes.json()) as {
      response?: {
        sections?: Array<{
          type?: string;
          hits?: Array<{
            result?: {
              url?: string;
              title?: string;
              primary_artist?: { name?: string };
              full_title?: string;
            };
          }>;
        }>;
      };
    };

    const normCleanTitle = normalizeForMatch(title);
    const normRawTitle = normalizeForMatch(rawTitle || title);
    const featTokens = extractFeatTokens(rawTitle);
    const normArtist = normalizeForMatch(artist);

    type GeniusHit = {
      result?: {
        url?: string;
        title?: string;
        primary_artist?: { name?: string };
        full_title?: string;
      };
    };

    const songSection = json.response?.sections?.find((s) => s.type === 'song') || json.response?.sections?.[0];
    const rankedHits = ((songSection?.hits || []) as GeniusHit[])
      .filter((h) => h.result?.url?.includes('genius.com'))
      .map((h) => {
        const resTitle = String(h.result?.title || '');
        const resFullTitle = String(h.result?.full_title || resTitle);
        const resArtist = String(h.result?.primary_artist?.name || '');
        const tRaw = normalizeForMatch(resTitle);
        const tClean = normalizeForMatch(stripLyricsQueryNoise(resTitle) || resTitle);
        const tFull = normalizeForMatch(resFullTitle);

        let titleScore = 0;
        if (
          (normRawTitle && tRaw === normRawTitle) ||
          (normCleanTitle && (tRaw === normCleanTitle || tClean === normCleanTitle))
        ) {
          titleScore = 45;
        } else if (
          normCleanTitle &&
          (` ${tRaw} `.includes(` ${normCleanTitle} `) ||
            ` ${tClean} `.includes(` ${normCleanTitle} `))
        ) {
          titleScore = 25;
        }
        const artistScore = scoreLyricsArtistMatch(resArtist, artist);
        if (titleScore === 0 || (normArtist && artistScore === 0)) return null;

        let score = titleScore + artistScore;
        for (const ft of featTokens) {
          if (` ${tFull} `.includes(` ${ft} `)) score += 10;
        }
        return { hit: h, score };
      })
      .filter((x): x is { hit: GeniusHit; score: number } => Boolean(x))
      .sort((a, b) => b.score - a.score);

    const hit = rankedHits[0]?.hit;
    const songUrl = hit?.result?.url;
    if (!songUrl) return null;

    const parsedUrl = new URL(songUrl);
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'genius.com') return null;

    const pageRes = await fetchWithTimeout(parsedUrl.toString(), {}, 7000);
    if (!pageRes.ok) return null;
    const html = await pageRes.text();
    const lyrics = extractGeniusLyricsFromHtml(html);
    if (!lyrics || lyrics.length < 20) return null;

    return {
      source: 'genius',
      sourceUrl: parsedUrl.toString(),
      matchedTitle: hit?.result?.title || title,
      matchedArtist: hit?.result?.primary_artist?.name || artist,
      synced: false,
      lines: lyrics.split(/\r?\n/).map((text) => ({ time: -1, text })),
      plainLyrics: lyrics,
    };
  } catch {
    return null;
  }
}

async function fetchKaraokeTextyLyrics(title: string, artist: string, rawTitle = ''): Promise<LyricsPayload | null> {
  try {
    const cleanTitle = stripLyricsQueryNoise(title) || title;
    const cleanArtist = stripLyricsQueryNoise(artist) || artist;
    const primaryArtist = extractPrimaryArtistName(cleanArtist) || cleanArtist;
    const queries = [
      [primaryArtist, cleanTitle].filter(Boolean).join(' ').trim(),
      [cleanArtist, cleanTitle].filter(Boolean).join(' ').trim(),
      cleanTitle,
    ].filter((q, idx, arr) => q.length > 0 && arr.indexOf(q) === idx);

    if (queries.length === 0) return null;

    const normCleanTitle = normalizeForMatch(cleanTitle || title);
    const normRawTitle = normalizeForMatch(rawTitle || title);
    const normArtist = normalizeForMatch(cleanArtist || artist);
    const featTokens = extractFeatTokens(rawTitle);

    let best: { path: string; label: string; score: number } | null = null;

    for (const q of queries) {
      const searchUrl = `https://www.karaoketexty.cz/search?q=${encodeURIComponent(q)}`;
      const searchRes = await fetchWithTimeout(searchUrl, {}, 7000);
      if (!searchRes.ok) continue;
      const searchHtml = await searchRes.text();

      // Actual song links on KaraokeTexty.cz have 2 path segments: /texty-pisni/<artist>/<song>-<id>
      const songRowRegex =
        /<span[^>]*class="[^"]*searchresrow_songs[^"]*"[^>]*>[\s\S]*?href="(\/texty-pisni\/[^/"#?]+\/[^/"#?]+)"[^>]*>([^<]+)<\/a>/gi;
      const genericSongRegex =
        /href="(\/texty-pisni\/[^/"#?]+\/[^/"#?]+)"[^>]*>([^<]+)<\/a>/gi;

      const candidates: Array<{ path: string; label: string; score: number }> = [];
      const seenPaths = new Set<string>();

      const collect = (regex: RegExp, bonus: number) => {
        let m: RegExpExecArray | null;
        while ((m = regex.exec(searchHtml)) !== null) {
          const href = m[1];
          if (seenPaths.has(href)) continue;
          seenPaths.add(href);
          const label = decodeHtmlEntities(m[2]).trim();
          if (label.length <= 1) continue;

          const parts = label.split(/\s+[-–—]\s+/);
          const artistPart = parts.length > 1 ? parts[0].trim() : '';
          const titlePart = parts.length > 1 ? parts.slice(1).join(' - ').trim() : label;
          const cleanTitlePart = stripLyricsQueryNoise(titlePart) || titlePart;

          const tRaw = normalizeForMatch(titlePart);
          const tClean = normalizeForMatch(cleanTitlePart);
          const slugParts = href.split('/').filter(Boolean);
          const artistSlug = normalizeForMatch((slugParts[1] || '').replace(/-/g, ' '));

          let titleScore = 0;
          if (
            (normRawTitle && tRaw === normRawTitle) ||
            (normCleanTitle && (tRaw === normCleanTitle || tClean === normCleanTitle))
          ) {
            titleScore = 50;
          } else if (
            normCleanTitle &&
            (` ${tRaw} `.includes(` ${normCleanTitle} `) ||
              ` ${tClean} `.includes(` ${normCleanTitle} `))
          ) {
            titleScore = 26;
          }

          // Match artist name ignoring parenthetical disambiguations like "SAX (rap)"
          const artistScore = Math.max(
            scoreLyricsArtistMatch(artistPart, cleanArtist),
            scoreLyricsArtistMatch(artistSlug, cleanArtist)
          );

          // Never pick a song from a completely different artist (e.g. Ewa Farna when searching SAX)
          if (titleScore === 0 || (normArtist && artistScore === 0)) {
            continue;
          }

          let score = bonus + titleScore + artistScore;
          if (normRawTitle && tRaw === normRawTitle) score += 15;
          for (const ft of featTokens) {
            if (` ${tRaw} `.includes(` ${ft} `)) score += 12;
          }
          candidates.push({ path: href, label, score });
        }
      };

      collect(songRowRegex, 20);
      if (candidates.length === 0) collect(genericSongRegex, 0);

      candidates.sort((a, b) => b.score - a.score);
      if (candidates[0]) {
        if (!best || candidates[0].score > best.score) {
          best = candidates[0];
        }
        // High-confidence exact title + artist match found — stop querying
        if (candidates[0].score >= 85) {
          break;
        }
      }
    }

    if (!best) return null;

    const songUrl = new URL(best.path, 'https://www.karaoketexty.cz');
    if (songUrl.protocol !== 'https:' || songUrl.hostname !== 'www.karaoketexty.cz') return null;

    const pageRes = await fetchWithTimeout(songUrl.toString(), {}, 7000);
    if (!pageRes.ok) return null;
    const html = await pageRes.text();

    // Extract all original-lyric spans (<span class="para_1lyrics_col1">...</span>) skipping translations (col2)
    let rawBlock = '';
    const col1Spans = [
      ...html.matchAll(/<span[^>]*class="[^"]*para_\d*lyrics_col1[^"]*"[^>]*>([\s\S]*?)<\/span>/gi),
    ];
    if (col1Spans.length > 0) {
      rawBlock = col1Spans
        .map((s) => s[1].replace(/[\r\n]+/g, ' ').replace(/<br\s*\/?>/gi, '\n').trim())
        .join('\n\n');
    } else {
      const allParas = [...html.matchAll(/<p[^>]*class="para_\d+"[^>]*>([\s\S]*?)<\/p>/gi)];
      if (allParas.length > 0) {
        rawBlock = allParas
          .map((p) => p[1].replace(/[\r\n]+/g, ' ').replace(/<br\s*\/?>/gi, '\n').trim())
          .join('\n\n');
      } else {
        const contIdx = html.indexOf('class="lyrics_cont"');
        if (contIdx !== -1) {
          const slice = html.slice(contIdx, contIdx + 12000);
          const endIdx = slice.indexOf('<div class="lyrics_footer') !== -1
            ? slice.indexOf('<div class="lyrics_footer')
            : slice.indexOf('<div id="comments') !== -1
              ? slice.indexOf('<div id="comments')
              : slice.length;
          rawBlock = slice
            .slice(0, endIdx)
            .replace(/^[^>]*>/, '')
            .replace(/[\r\n]+/g, ' ')
            .replace(/<br\s*\/?>/gi, '\n');
        }
      }
    }

    const cleaned = decodeHtmlEntities(
      rawBlock
        .replace(/<\/(p|div)>/gi, '\n\n')
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, '')
    )
      .split('\n')
      .map((l) => l.trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!cleaned || cleaned.length < 25) return null;

    const parts = best.label.split(/\s+[-–—]\s+/);
    return {
      source: 'karaoketexty',
      sourceUrl: songUrl.toString(),
      matchedTitle: parts.length > 1 ? parts.slice(1).join(' - ').trim() : best.label || title,
      matchedArtist: parts.length > 1 ? parts[0].trim() : artist || 'KaraokeTexty.cz',
      synced: false,
      lines: cleaned.split(/\r?\n/).map((text) => ({ time: -1, text })),
      plainLyrics: cleaned,
    };
  } catch {
    return null;
  }
}

app.get('/api/lyrics', async (req: Request, res: Response) => {
  const rawTitle = String(req.query.title || '').trim().slice(0, 150);
  const rawArtist = String(req.query.artist || '').trim().slice(0, 120);
  const rawAlbum = String(req.query.album || '').trim().slice(0, 120);
  const duration = Number(req.query.duration) || 0;
  const requestedSource = String(req.query.source || 'auto').toLowerCase();

  if (!rawTitle) {
    res.status(400).json({ error: 'Track title is required' });
    return;
  }

  const parsed = cleanTrackTitle(rawTitle);
  const title = stripLyricsQueryNoise(parsed.title || rawTitle) || parsed.title || rawTitle;
  const artist = stripLyricsQueryNoise(rawArtist || parsed.artist) || rawArtist || parsed.artist;

  const cacheKey = `lyrics:v6:${requestedSource}:${normalizeForMatch(artist)}:${normalizeForMatch(title)}:${normalizeForMatch(rawTitle)}:${Math.round(duration)}`;
  const cached = getCache<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    if (requestedSource === 'lrclib') {
      const result = await fetchLrclibLyrics(title, artist, rawAlbum, duration, rawTitle);
      const payload = { lyrics: result, searched: { title, artist } };
      if (result) setCache(cacheKey, payload, 30 * 60 * 1000);
      res.json(payload);
      return;
    }

    if (requestedSource === 'genius') {
      const result = await fetchGeniusLyrics(title, artist, rawTitle);
      const payload = { lyrics: result, searched: { title, artist } };
      if (result) setCache(cacheKey, payload, 30 * 60 * 1000);
      res.json(payload);
      return;
    }

    if (requestedSource === 'karaoketexty') {
      const result = await fetchKaraokeTextyLyrics(title, artist, rawTitle);
      const payload = { lyrics: result, searched: { title, artist } };
      if (result) setCache(cacheKey, payload, 30 * 60 * 1000);
      res.json(payload);
      return;
    }

    // Auto mode: query LRCLIB first (best for real-time synced LRC), then Genius & KaraokeTexty.cz in parallel
    const lrclib = await fetchLrclibLyrics(title, artist, rawAlbum, duration, rawTitle);
    if (lrclib && lrclib.synced) {
      const payload = { lyrics: lrclib, searched: { title, artist } };
      setCache(cacheKey, payload, 30 * 60 * 1000);
      res.json(payload);
      return;
    }

    const [geniusRes, ktRes] = await Promise.allSettled([
      fetchGeniusLyrics(title, artist, rawTitle),
      fetchKaraokeTextyLyrics(title, artist, rawTitle),
    ]);

    const genius = geniusRes.status === 'fulfilled' ? geniusRes.value : null;
    const kt = ktRes.status === 'fulfilled' ? ktRes.value : null;

    const best = lrclib || genius || kt;
    const payload = { lyrics: best, searched: { title, artist } };
    if (best) setCache(cacheKey, payload, 30 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('Lyrics fetch error:', err);
    res.status(502).json({ error: 'Unable to download lyrics right now.' });
  }
});

// ---------- YOUTUBE PLAYLIST & SINGLE VIDEO IMPORT ----------

function extractYouTubeIds(input: string): { playlistId: string | null; videoId: string | null } {
  const trimmed = input.trim();
  // Bare playlist ID
  if (/^(PL|OLAK5uy_|RD|UU|FL)[A-Za-z0-9_-]{8,60}$/.test(trimmed)) {
    return { playlistId: trimmed, videoId: null };
  }
  // Bare video ID
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    return { playlistId: null, videoId: trimmed };
  }

  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.toLowerCase();
    const allowed = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'];
    if (!allowed.includes(host)) {
      return { playlistId: null, videoId: null };
    }
    const listParam = parsed.searchParams.get('list');
    const vParam = parsed.searchParams.get('v');
    const playlistId = listParam && /^[A-Za-z0-9_-]{8,80}$/.test(listParam) ? listParam : null;
    let videoId = vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam) ? vParam : null;
    if (!videoId && host === 'youtu.be') {
      const candidate = parsed.pathname.slice(1).split('/')[0];
      if (/^[A-Za-z0-9_-]{11}$/.test(candidate)) videoId = candidate;
    }
    return { playlistId, videoId };
  } catch {
    return { playlistId: null, videoId: null };
  }
}

function extractYtInitialData(html: string): Record<string, unknown> | null {
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', 'ytInitialData = '];
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx === -1) continue;
    const start = html.indexOf('{', idx + marker.length);
    if (start === -1) continue;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (inString) continue;
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(html.slice(start, i + 1)) as Record<string, unknown>;
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
}

function findPlaylistVideosRecursive(node: unknown, out: UnifiedTrack[], seen: Set<string>) {
  if (!node || typeof node !== 'object' || out.length >= 120) return;
  if (Array.isArray(node)) {
    for (const item of node) findPlaylistVideosRecursive(item, out, seen);
    return;
  }

  const record = node as Record<string, unknown>;
  const pvr = record.playlistVideoRenderer as Record<string, unknown> | undefined;
  if (pvr && typeof pvr.videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(pvr.videoId)) {
    const videoId = pvr.videoId;
    if (!seen.has(videoId)) {
      seen.add(videoId);
      const titleObj = pvr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
      const rawTitle = titleObj?.runs?.map((r) => r.text || '').join('') || titleObj?.simpleText || '';
      const shortByline = pvr.shortBylineText as { runs?: Array<{ text?: string }> } | undefined;
      const channel = shortByline?.runs?.[0]?.text || '';
      const lengthText = (pvr.lengthText as { simpleText?: string } | undefined)?.simpleText;
      const lengthSeconds = pvr.lengthSeconds ? Number(pvr.lengthSeconds) : formatDurationSeconds(lengthText);
      const thumbs = (pvr.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined)?.thumbnails || [];
      const artwork = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      if (rawTitle && rawTitle !== '[Deleted video]' && rawTitle !== '[Private video]') {
        const cleaned = cleanTrackTitle(rawTitle);
        out.push({
          id: `youtube:${videoId}`,
          title: cleaned.title || rawTitle,
          artist: cleaned.artist || channel.replace(/\s*-\s*Topic$/i, '') || 'YouTube',
          album: 'YouTube Import',
          artwork,
          duration: lengthSeconds,
          source: 'youtube',
          youtubeId: videoId,
          isFullStream: true,
        });
      }
    }
    return;
  }

  const vr = record.videoRenderer as Record<string, unknown> | undefined;
  if (vr && typeof vr.videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(vr.videoId)) {
    const videoId = vr.videoId;
    if (!seen.has(videoId)) {
      seen.add(videoId);
      const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
      const rawTitle = titleObj?.runs?.map((r) => r.text || '').join('') || titleObj?.simpleText || '';
      const ownerText = vr.ownerText as { runs?: Array<{ text?: string }> } | undefined;
      const channel = ownerText?.runs?.[0]?.text || '';
      const lengthText = (vr.lengthText as { simpleText?: string } | undefined)?.simpleText;
      const thumbs = (vr.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined)?.thumbnails || [];
      const artwork = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      if (rawTitle) {
        const cleaned = cleanTrackTitle(rawTitle);
        out.push({
          id: `youtube:${videoId}`,
          title: cleaned.title || rawTitle,
          artist: cleaned.artist || channel.replace(/\s*-\s*Topic$/i, '') || 'YouTube',
          album: 'YouTube',
          artwork,
          duration: formatDurationSeconds(lengthText),
          source: 'youtube',
          youtubeId: videoId,
          isFullStream: true,
        });
      }
    }
    return;
  }

  for (const value of Object.values(record)) {
    findPlaylistVideosRecursive(value, out, seen);
  }
}

app.post('/api/youtube/playlist', async (req: Request, res: Response) => {
  const url = String(req.body?.url || '').trim();
  if (!url) {
    res.status(400).json({ error: 'Please paste a valid YouTube playlist or video link.' });
    return;
  }

  const { playlistId, videoId } = extractYouTubeIds(url);
  if (!playlistId && !videoId) {
    res.status(400).json({
      error: 'Unrecognized link. Paste a YouTube playlist URL (containing list=...) or a YouTube video link.',
    });
    return;
  }

  try {
    if (playlistId) {
      const playlistUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}&hl=en`;
      const pageRes = await fetchWithTimeout(playlistUrl, {
        headers: {
          Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+668;',
        },
      }, 12000);

      if (!pageRes.ok) {
        res.status(502).json({ error: 'Could not reach YouTube playlist. Check if it is public.' });
        return;
      }

      const html = await pageRes.text();
      const data = extractYtInitialData(html);
      const tracks: UnifiedTrack[] = [];
      const seen = new Set<string>();

      let playlistTitle = 'Imported YouTube Playlist';
      let playlistAuthor = 'YouTube';
      let playlistArtwork = '';

      if (data) {
        const meta = data.metadata as { playlistMetadataRenderer?: { title?: string } } | undefined;
        if (meta?.playlistMetadataRenderer?.title) {
          playlistTitle = meta.playlistMetadataRenderer.title;
        }
        const header = data.header as {
          playlistHeaderRenderer?: {
            title?: { simpleText?: string };
            ownerText?: { runs?: Array<{ text?: string }> };
            playlistHeaderBanner?: {
              heroPlaylistThumbnailRenderer?: {
                thumbnail?: { thumbnails?: Array<{ url?: string }> };
              };
            };
          };
          pageHeaderRenderer?: {
            pageTitle?: string;
          };
        } | undefined;
        if (header?.playlistHeaderRenderer?.title?.simpleText) {
          playlistTitle = header.playlistHeaderRenderer.title.simpleText;
        } else if (header?.pageHeaderRenderer?.pageTitle) {
          playlistTitle = header.pageHeaderRenderer.pageTitle;
        }
        if (header?.playlistHeaderRenderer?.ownerText?.runs?.[0]?.text) {
          playlistAuthor = header.playlistHeaderRenderer.ownerText.runs[0].text;
        }
        const bannerThumbs =
          header?.playlistHeaderRenderer?.playlistHeaderBanner?.heroPlaylistThumbnailRenderer?.thumbnail?.thumbnails;
        if (bannerThumbs && bannerThumbs.length > 0) {
          playlistArtwork = bannerThumbs[bannerThumbs.length - 1].url || '';
        }

        findPlaylistVideosRecursive(data, tracks, seen);
      }

      // Fallback regex if metadata title wasn't found in ytInitialData
      if (playlistTitle === 'Imported YouTube Playlist') {
        const titleTag = html.match(/<title>([\s\S]*?)<\/title>/i);
        if (titleTag) {
          playlistTitle = decodeHtmlEntities(titleTag[1].replace(/\s*-\s*YouTube$/i, '')).trim();
        }
      }

      if (tracks.length === 0) {
        res.status(404).json({
          error: 'No public videos found in this playlist. Make sure the playlist is set to Public or Unlisted.',
        });
        return;
      }

      if (!playlistArtwork) {
        playlistArtwork = tracks[0]?.artwork || '';
      }

      res.json({
        playlist: {
          title: playlistTitle,
          author: playlistAuthor,
          artwork: playlistArtwork,
          youtubePlaylistId: playlistId,
          tracks,
        },
      });
      return;
    }

    // Single video import via oEmbed
    const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId!)}`;
    const oembedRes = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
      {},
      7000
    );
    if (!oembedRes.ok) {
      res.status(404).json({ error: 'Could not retrieve YouTube video details.' });
      return;
    }
    const meta = (await oembedRes.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
    const cleaned = cleanTrackTitle(meta.title || 'YouTube Track');
    const track: UnifiedTrack = {
      id: `youtube:${videoId}`,
      title: cleaned.title || meta.title || 'YouTube Track',
      artist: cleaned.artist || meta.author_name || 'YouTube',
      album: 'YouTube Import',
      artwork: meta.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration: 0,
      source: 'youtube',
      youtubeId: videoId!,
      isFullStream: true,
    };

    res.json({
      playlist: {
        title: track.title,
        author: track.artist,
        artwork: track.artwork,
        tracks: [track],
      },
    });
  } catch (err) {
    console.error('YouTube playlist import error:', err);
    res.status(502).json({ error: 'Failed to import YouTube playlist. Please try again.' });
  }
});

app.get('/api/youtube/search', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().slice(0, 120);
  if (!q) {
    res.json({ tracks: [] });
    return;
  }

  const cacheKey = `yt:search:${q.toLowerCase()}`;
  const cached = getCache<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=en`;
    const pageRes = await fetchWithTimeout(
      searchUrl,
      { headers: { Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+668;' } },
      10000
    );
    if (!pageRes.ok) {
      res.status(502).json({ error: 'YouTube search unavailable' });
      return;
    }
    const html = await pageRes.text();
    const data = extractYtInitialData(html);
    const tracks: UnifiedTrack[] = [];
    const seen = new Set<string>();
    if (data) findPlaylistVideosRecursive(data, tracks, seen);
    const payload = { tracks: tracks.slice(0, 16) };
    setCache(cacheKey, payload, 10 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('YouTube search error:', err);
    res.status(502).json({ error: 'YouTube search failed' });
  }
});

// ---------- YOUTUBE MUSIC SEARCH (FULL STUDIO TRACKS) ----------

function upscaleYtMusicArt(url: string | undefined): string {
  if (!url) return '';
  if (url.includes('googleusercontent.com') || url.includes('ggpht.com')) {
    return url.replace(/=w\d+-h\d+[^&]*/i, '=w544-h544-l90-rj');
  }
  return url;
}

async function searchYouTubeMusic(query: string): Promise<UnifiedTrack[]> {
  const res = await fetchWithTimeout(
    'https://music.youtube.com/youtubei/v1/search?prettyPrint=false',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://music.youtube.com',
        Referer: 'https://music.youtube.com/',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB_REMIX',
            clientVersion: '1.20241204.01.00',
            hl: 'en',
            gl: 'US',
          },
        },
        query,
        // Songs filter on YouTube Music
        params: 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D',
      }),
    },
    9000
  );

  if (!res.ok) return [];
  const json = (await res.json()) as {
    contents?: {
      tabbedSearchResultsRenderer?: {
        tabs?: Array<{
          tabRenderer?: {
            content?: {
              sectionListRenderer?: {
                contents?: Array<{
                  musicShelfRenderer?: {
                    contents?: Array<{
                      musicResponsiveListItemRenderer?: Record<string, unknown>;
                    }>;
                  };
                }>;
              };
            };
          };
        }>;
      };
    };
  };

  const sections =
    json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content
      ?.sectionListRenderer?.contents || [];

  const tracks: UnifiedTrack[] = [];
  const seen = new Set<string>();

  for (const section of sections) {
    const items = section?.musicShelfRenderer?.contents || [];
    for (const item of items) {
      const li = item?.musicResponsiveListItemRenderer;
      if (!li) continue;
      const videoId = (li.playlistItemData as { videoId?: string } | undefined)?.videoId;
      if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId) || seen.has(videoId)) continue;
      seen.add(videoId);

      const flexCols = (li.flexColumns as Array<{
        musicResponsiveListItemFlexColumnRenderer?: {
          text?: { runs?: Array<{ text?: string }> };
        };
      }>) || [];

      const title =
        flexCols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs
          ?.map((r) => r.text || '')
          .join('')
          .trim() || '';
      if (!title) continue;

      const subRuns =
        flexCols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.map((r) =>
          (r.text || '').trim()
        ) || [];
      const subParts = subRuns
        .filter((part) => part && part !== '•' && part !== '·' && part !== '&' && part !== ',');

      let duration = 0;
      let album = 'YouTube Music';
      const artistParts: string[] = [];

      // YouTube Music subtitle format: "Artist • Album • 3:45" (sometimes with leading "Song •")
      const filtered = subParts.filter((p) => !/^(song|video|single|ep|album|plays?)$/i.test(p));
      if (filtered.length > 0 && /^\d{1,2}:\d{2}(:\d{2})?$/.test(filtered[filtered.length - 1])) {
        duration = formatDurationSeconds(filtered.pop());
      }
      if (filtered.length >= 2) {
        album = filtered.pop() || 'YouTube Music';
        artistParts.push(...filtered);
      } else if (filtered.length === 1) {
        artistParts.push(filtered[0]);
      }

      const thumbs = (
        li.thumbnail as {
          musicThumbnailRenderer?: { thumbnail?: { thumbnails?: Array<{ url?: string }> } };
        }
      )?.musicThumbnailRenderer?.thumbnail?.thumbnails;
      const rawArt = thumbs && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : '';
      const artwork = upscaleYtMusicArt(rawArt) || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      tracks.push({
        id: `ytmusic:${videoId}`,
        title,
        artist: artistParts.join(', ') || 'YouTube Music',
        album,
        artwork,
        duration,
        source: 'ytmusic',
        youtubeId: videoId,
        isFullStream: true,
      });

      if (tracks.length >= 20) return tracks;
    }
  }

  return tracks;
}

app.get('/api/ytmusic/search', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().slice(0, 120);
  if (!q) {
    res.json({ tracks: [] });
    return;
  }

  const cacheKey = `ytm:search:${q.toLowerCase()}`;
  const cached = getCache<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const tracks = await searchYouTubeMusic(q);
    const payload = { tracks };
    setCache(cacheKey, payload, 10 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('YouTube Music search error:', err);
    res.status(502).json({ error: 'YouTube Music search unavailable' });
  }
});

// ---------- SPOTIFY SEARCH ENGINE ----------

let cachedSpotifyToken = '';
let spotifyTokenExpiry = 0;

async function getSpotifyWebToken(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && cachedSpotifyToken && Date.now() < spotifyTokenExpiry) {
    return cachedSpotifyToken;
  }
  try {
    const embedRes = await fetchWithTimeout(
      'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC',
      {},
      8000
    );
    if (!embedRes.ok) return null;
    const html = await embedRes.text();
    const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!match?.[1]) return null;
    const parsed = JSON.parse(match[1]) as {
      props?: {
        pageProps?: {
          state?: {
            settings?: {
              session?: {
                accessToken?: string;
                accessTokenExpirationTimestampMs?: number;
              };
            };
          };
        };
      };
    };
    const ses = parsed?.props?.pageProps?.state?.settings?.session;
    if (ses?.accessToken) {
      cachedSpotifyToken = ses.accessToken;
      const expMs = Number(ses.accessTokenExpirationTimestampMs) || Date.now() + 25 * 60 * 1000;
      spotifyTokenExpiry = Math.max(Date.now() + 60_000, expMs - 60_000);
      return cachedSpotifyToken;
    }
  } catch {
    // ignore fetch/parse failure
  }
  return null;
}

const SPOTIFY_SEARCH_HASH = 'bc1ca2fcd0ba1013a0fc88e6cc4f190af501851e3dafd3e1ef85840297694428';

async function searchSpotify(query: string): Promise<UnifiedTrack[]> {
  let token = await getSpotifyWebToken(false);
  if (!token) return [];

  const buildUrl = () => {
    const variables = JSON.stringify({
      searchTerm: query,
      offset: 0,
      limit: 20,
      numberOfTopResults: 5,
      includeAudiobooks: false,
    });
    const extensions = JSON.stringify({
      persistedQuery: {
        version: 1,
        sha256Hash: SPOTIFY_SEARCH_HASH,
      },
    });
    return (
      `https://api-partner.spotify.com/pathfinder/v1/query?operationName=searchTracks` +
      `&variables=${encodeURIComponent(variables)}&extensions=${encodeURIComponent(extensions)}`
    );
  };

  let res = await fetchWithTimeout(
    buildUrl(),
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'app-platform': 'WebPlayer',
      },
    },
    8000
  );

  if (res.status === 401 || res.status === 403) {
    token = await getSpotifyWebToken(true);
    if (!token) return [];
    res = await fetchWithTimeout(
      buildUrl(),
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'app-platform': 'WebPlayer',
        },
      },
      8000
    );
  }

  if (!res.ok) return [];
  const json = (await res.json()) as {
    data?: {
      searchV2?: {
        tracksV2?: {
          items?: Array<{
            item?: {
              data?: {
                id?: string;
                uri?: string;
                name?: string;
                duration?: { totalMilliseconds?: number };
                artists?: {
                  items?: Array<{
                    uri?: string;
                    profile?: { name?: string };
                  }>;
                };
                albumOfTrack?: {
                  id?: string;
                  name?: string;
                  coverArt?: {
                    sources?: Array<{ url?: string; width?: number; height?: number }>;
                  };
                };
              };
            };
          }>;
        };
      };
    };
  };

  const items = json?.data?.searchV2?.tracksV2?.items || [];
  const tracks: UnifiedTrack[] = [];
  const seen = new Set<string>();

  for (const entry of items) {
    const d = entry?.item?.data;
    const rawId = d?.id || d?.uri?.split(':').pop() || '';
    if (!rawId || !/^[A-Za-z0-9]{10,32}$/.test(rawId) || seen.has(rawId)) continue;
    seen.add(rawId);

    const title = String(d?.name || '').trim();
    if (!title) continue;

    const artistNames = (d?.artists?.items || [])
      .map((a) => String(a?.profile?.name || '').trim())
      .filter(Boolean);
    const artist = artistNames.join(', ') || 'Spotify Artist';
    const firstArtistUri = d?.artists?.items?.[0]?.uri;
    const artistId = firstArtistUri ? firstArtistUri.split(':').pop() : undefined;

    const artSources = [...(d?.albumOfTrack?.coverArt?.sources || [])].sort(
      (a, b) => (Number(b.width) || 0) - (Number(a.width) || 0)
    );
    const artwork = artSources[0]?.url || '';
    const durMs = Number(d?.duration?.totalMilliseconds) || 0;

    tracks.push({
      id: `spotify:${rawId}`,
      title,
      artist,
      artistId: artistId ? `spotify:${artistId}` : undefined,
      album: String(d?.albumOfTrack?.name || 'Spotify'),
      albumId: d?.albumOfTrack?.id ? `spotify:${d.albumOfTrack.id}` : undefined,
      artwork,
      duration: durMs > 0 ? Math.round(durMs / 1000) : 0,
      source: 'spotify',
      isFullStream: true,
    });
  }

  return tracks;
}

interface SpotifyEmbedEntity {
  name?: string;
  title?: string;
  subtitle?: string;
  releaseDate?: { isoString?: string } | null;
  visualIdentity?: {
    image?: Array<{ url?: string; maxWidth?: number; maxHeight?: number }>;
  };
  trackList?: Array<{
    uri?: string;
    title?: string;
    subtitle?: string;
    duration?: number;
  }>;
}

async function fetchSpotifyEmbedEntity(
  type: 'album' | 'artist',
  id: string
): Promise<SpotifyEmbedEntity | null> {
  try {
    const res = await fetchWithTimeout(
      `https://open.spotify.com/embed/${type}/${encodeURIComponent(id)}`,
      {},
      8000
    );
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!match?.[1]) return null;
    const parsed = JSON.parse(match[1]) as {
      props?: { pageProps?: { state?: { data?: { entity?: SpotifyEmbedEntity } } } };
    };
    return parsed?.props?.pageProps?.state?.data?.entity || null;
  } catch {
    return null;
  }
}

function scoreCatalogMatch(query: string, title: string, secondary = ''): number {
  const nQuery = normalizeForMatch(query);
  const qTokens = nQuery.split(' ').filter((w) => w.length >= 2);
  if (qTokens.length === 0) return 0;

  const nTitle = normalizeForMatch(title);
  const nSec = normalizeForMatch(secondary);
  const combined = `${nTitle} ${nSec}`.trim();
  let hits = 0;
  for (const tok of qTokens) {
    if (combined.includes(tok)) hits += 1;
  }
  if (hits === 0) return 0;

  let score = hits * 30;
  if (nTitle && nQuery.includes(nTitle)) score += 35;
  if (nTitle && qTokens.some((tok) => nTitle === tok)) score += 25;
  if (hits === qTokens.length) score += 45;
  return score;
}

async function searchSpotifyCatalog(query: string): Promise<{
  tracks: UnifiedTrack[];
  albums: UnifiedAlbum[];
  artists: UnifiedArtist[];
}> {
  const tracks = await searchSpotify(query);

  // Build ranked album list directly from Spotify search tracks (multi-track hits = full studio albums)
  const albumBuckets = new Map<
    string,
    { album: UnifiedAlbum; count: number; queryScore: number }
  >();
  const artistBuckets = new Map<
    string,
    { artist: UnifiedArtist; count: number; queryScore: number }
  >();

  for (const t of tracks) {
    if (t.albumId && t.album) {
      const prev = albumBuckets.get(t.albumId);
      if (prev) {
        prev.count += 1;
        if (!prev.album.artwork && t.artwork) prev.album.artwork = t.artwork;
      } else {
        const queryScore = scoreCatalogMatch(query, t.album, t.artist);
        albumBuckets.set(t.albumId, {
          album: {
            id: t.albumId,
            title: t.album,
            artist: t.artist,
            artistId: t.artistId,
            artwork: t.artwork,
            source: 'spotify',
          },
          count: 1,
          queryScore,
        });
      }
    }

    if (t.artistId && t.artist) {
      const primaryName = t.artist.split(',')[0]?.trim() || t.artist;
      const prev = artistBuckets.get(t.artistId);
      if (prev) {
        prev.count += 1;
      } else {
        artistBuckets.set(t.artistId, {
          artist: {
            id: t.artistId,
            name: primaryName,
            artwork: t.artwork,
            source: 'spotify',
          },
          count: 1,
          queryScore: scoreCatalogMatch(query, primaryName, t.title),
        });
      }
    }
  }

  // Collapse duplicate album releases with the same (title, artist) preferring the one with more track hits
  const sortedAlbums = [...albumBuckets.values()].sort(
    (a, b) => b.queryScore + b.count * 12 - (a.queryScore + a.count * 12)
  );
  const albums: UnifiedAlbum[] = [];
  const seenAlbumKeys = new Set<string>();
  for (const entry of sortedAlbums) {
    if (entry.queryScore <= 0 && entry.count < 2) continue;
    const key = `${normalizeForMatch(entry.album.title)}::${normalizeForMatch(
      entry.album.artist.split(',')[0] || entry.album.artist
    )}`;
    if (seenAlbumKeys.has(key)) continue;
    seenAlbumKeys.add(key);
    albums.push(entry.album);
    if (albums.length >= 10) break;
  }

  const sortedArtists = [...artistBuckets.values()]
    .sort((a, b) => b.queryScore + b.count * 8 - (a.queryScore + a.count * 8))
    .slice(0, 6);
  const photos = await Promise.all(
    sortedArtists.map((entry) => fetchArtistPhoto(entry.artist.name).catch(() => ''))
  );
  const artists: UnifiedArtist[] = sortedArtists.map((entry, idx) => ({
    ...entry.artist,
    artwork: photos[idx] || entry.artist.artwork || '',
  }));

  return { tracks, albums, artists };
}

app.get('/api/spotify/search', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().slice(0, 120);
  if (!q) {
    res.json({ tracks: [], albums: [], artists: [] });
    return;
  }

  const cacheKey = `spotify:search:v2:${q.toLowerCase()}`;
  const cached = getCache<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const payload = await searchSpotifyCatalog(q);
    setCache(cacheKey, payload, 10 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('Spotify search error:', err);
    res.status(502).json({ error: 'Spotify search unavailable' });
  }
});

// ---------- SOUNDCLOUD SEARCH & CORS-SAFE HLS AUDIO PROXY ----------

let cachedScClientId = '';
let scClientIdExpiry = 0;

async function getSoundCloudClientId(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && cachedScClientId && Date.now() < scClientIdExpiry) {
    return cachedScClientId;
  }
  try {
    const homeRes = await fetchWithTimeout('https://soundcloud.com', {}, 8000);
    if (!homeRes.ok) return null;
    const html = await homeRes.text();
    const scriptMatches = [...html.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"']+\.js/g)];
    const scriptUrls = [...new Set(scriptMatches.map((m) => m[0]))];
    for (const sUrl of scriptUrls.slice(-6).reverse()) {
      const jsRes = await fetchWithTimeout(sUrl, {}, 6000);
      if (!jsRes.ok) continue;
      const js = await jsRes.text();
      const idMatch = js.match(/client_id:"([a-zA-Z0-9]{32})"/);
      if (idMatch?.[1]) {
        cachedScClientId = idMatch[1];
        scClientIdExpiry = Date.now() + 30 * 60 * 1000;
        return cachedScClientId;
      }
    }
  } catch {
    // ignore fetch error
  }
  return null;
}

function isAllowedSoundCloudMediaHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower.endsWith('.soundcloud.cloud') ||
    lower === 'soundcloud.cloud' ||
    lower.endsWith('.sndcdn.com') ||
    lower === 'sndcdn.com' ||
    lower === 'api-v2.soundcloud.com'
  );
}

interface SoundCloudRawTrack {
  id?: number;
  title?: string;
  duration?: number;
  full_duration?: number;
  policy?: string;
  genre?: string;
  artwork_url?: string;
  track_authorization?: string;
  playback_count?: number;
  created_at?: string;
  user?: {
    id?: number;
    username?: string;
    avatar_url?: string;
  };
  media?: {
    transcodings?: Array<{
      url?: string;
      snipped?: boolean;
      format?: {
        protocol?: string;
        mime_type?: string;
      };
    }>;
  };
}

async function searchSoundCloud(query: string): Promise<UnifiedTrack[]> {
  let clientId = await getSoundCloudClientId(false);
  if (!clientId) return [];

  let res = await fetchWithTimeout(
    `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&client_id=${encodeURIComponent(clientId)}&limit=24`,
    {},
    8000
  );

  if (res.status === 401 || res.status === 403) {
    clientId = await getSoundCloudClientId(true);
    if (!clientId) return [];
    res = await fetchWithTimeout(
      `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&client_id=${encodeURIComponent(clientId)}&limit=24`,
      {},
      8000
    );
  }

  if (!res.ok) return [];
  const json = (await res.json()) as { collection?: SoundCloudRawTrack[] };
  const rawTracks = json.collection || [];

  const fullTracks: UnifiedTrack[] = [];
  const previewTracks: UnifiedTrack[] = [];

  for (const t of rawTracks) {
    const idNum = Number(t.id);
    if (!Number.isInteger(idNum) || idNum <= 0) continue;
    const transcodings = t.media?.transcodings || [];
    const hasPlayableHls = transcodings.some(
      (tr) => tr.url && tr.format?.protocol === 'hls' && tr.format?.mime_type?.includes('mp4')
    );
    const hasPlayableProg = transcodings.some(
      (tr) => tr.url && tr.format?.protocol === 'progressive'
    );
    if (!hasPlayableHls && !hasPlayableProg) continue;

    const durMs = Number(t.duration) || 0;
    const fullDurMs = Number(t.full_duration) || durMs;
    const isSnip = t.policy === 'SNIP' || (fullDurMs > 45000 && durMs < fullDurMs * 0.85);
    const rawArt = t.artwork_url || t.user?.avatar_url || '';
    const artwork = rawArt ? rawArt.replace(/-large\./i, '-t500x500.') : '';

    const mapped: UnifiedTrack = {
      id: `soundcloud:${idNum}`,
      title: String(t.title || 'Untitled'),
      artist: String(t.user?.username || 'SoundCloud Artist'),
      artistId: t.user?.id ? `soundcloud:${t.user.id}` : undefined,
      album: t.genre || 'SoundCloud',
      artwork,
      duration: Math.round(durMs / 1000),
      source: 'soundcloud',
      soundcloudId: String(idNum),
      streamUrl: `/api/soundcloud/hls/${idNum}`,
      year: typeof t.created_at === 'string' ? t.created_at.slice(0, 4) : undefined,
      genre: t.genre || undefined,
      playCount: Number(t.playback_count) || 0,
      isFullStream: !isSnip,
    };

    if (isSnip) {
      previewTracks.push(mapped);
    } else {
      fullTracks.push(mapped);
    }
  }

  // Prefer full-length streams exclusively when available; otherwise fall back to previews
  return fullTracks.length >= 3 ? fullTracks.slice(0, 20) : [...fullTracks, ...previewTracks].slice(0, 20);
}

app.get('/api/soundcloud/search', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().slice(0, 120);
  if (!q) {
    res.json({ tracks: [] });
    return;
  }

  const cacheKey = `sc:search:v1:${q.toLowerCase()}`;
  const cached = getCache<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const tracks = await searchSoundCloud(q);
    const payload = { tracks };
    setCache(cacheKey, payload, 10 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('SoundCloud search error:', err);
    res.status(502).json({ error: 'SoundCloud search unavailable' });
  }
});

app.get('/api/soundcloud/hls/:trackId', async (req: Request, res: Response) => {
  const trackId = String(req.params.trackId || '');
  if (!/^\d{1,20}$/.test(trackId)) {
    res.status(400).json({ error: 'Invalid SoundCloud track ID' });
    return;
  }

  try {
    let clientId = await getSoundCloudClientId(false);
    if (!clientId) {
      res.status(502).json({ error: 'SoundCloud unavailable' });
      return;
    }

    let metaRes = await fetchWithTimeout(
      `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(trackId)}?client_id=${encodeURIComponent(clientId)}`,
      {},
      8000
    );
    if (metaRes.status === 401 || metaRes.status === 403) {
      clientId = await getSoundCloudClientId(true);
      if (!clientId) {
        res.status(502).json({ error: 'SoundCloud unavailable' });
        return;
      }
      metaRes = await fetchWithTimeout(
        `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(trackId)}?client_id=${encodeURIComponent(clientId)}`,
        {},
        8000
      );
    }

    if (!metaRes.ok) {
      res.status(metaRes.status).json({ error: 'Track metadata unavailable' });
      return;
    }

    const track = (await metaRes.json()) as SoundCloudRawTrack;
    const transcodings = track.media?.transcodings || [];
    const hlsMp4 =
      transcodings.find(
        (tr) => !tr.snipped && tr.url && tr.format?.protocol === 'hls' && tr.format?.mime_type?.includes('mp4')
      ) ||
      transcodings.find(
        (tr) => tr.url && tr.format?.protocol === 'hls' && tr.format?.mime_type?.includes('mp4')
      ) ||
      transcodings.find((tr) => tr.url && tr.format?.protocol === 'hls');

    if (!hlsMp4?.url) {
      res.status(404).json({ error: 'No HLS stream available for this track' });
      return;
    }

    const transUrl = new URL(hlsMp4.url);
    if (transUrl.protocol !== 'https:' || !isAllowedSoundCloudMediaHost(transUrl.hostname)) {
      res.status(400).json({ error: 'Disallowed SoundCloud transcoding host' });
      return;
    }
    transUrl.searchParams.set('client_id', clientId);

    const resolveRes = await fetchWithTimeout(transUrl.toString(), {}, 8000);
    if (!resolveRes.ok) {
      res.status(502).json({ error: 'Unable to resolve SoundCloud stream URL' });
      return;
    }
    const resolveJson = (await resolveRes.json()) as { url?: string };
    if (!resolveJson.url) {
      res.status(404).json({ error: 'Empty SoundCloud stream URL' });
      return;
    }

    const m3uParsed = await assertPublicHttpsUrl(resolveJson.url);
    if (!isAllowedSoundCloudMediaHost(m3uParsed.hostname)) {
      res.status(400).json({ error: 'Disallowed SoundCloud playlist host' });
      return;
    }

    const m3uRes = await fetchWithTimeout(m3uParsed.toString(), {}, 8000);
    if (!m3uRes.ok) {
      res.status(502).json({ error: 'Unable to load SoundCloud playlist' });
      return;
    }
    const manifest = await m3uRes.text();

    // Rewrite every segment and EXT-X-MAP URI to go through our CORS-safe segment proxy
    const rewritten = manifest
      .split(/\r?\n/)
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (trimmed.startsWith('#')) {
          return line.replace(/URI="([^"]+)"/g, (_m, uri: string) => {
            try {
              const abs = new URL(uri, m3uParsed).toString();
              return `URI="/api/soundcloud/segment?url=${encodeURIComponent(abs)}"`;
            } catch {
              return _m;
            }
          });
        }
        try {
          const abs = new URL(trimmed, m3uParsed).toString();
          return `/api/soundcloud/segment?url=${encodeURIComponent(abs)}`;
        } catch {
          return line;
        }
      })
      .join('\n');

    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(rewritten);
  } catch (err) {
    console.error('SoundCloud HLS error:', err);
    if (!res.headersSent) {
      res.status(502).json({ error: 'Failed to load SoundCloud stream' });
    }
  }
});

app.get('/api/soundcloud/segment', async (req: Request, res: Response) => {
  const rawUrl = String(req.query.url || '');
  try {
    const parsed = await assertPublicHttpsUrl(rawUrl);
    if (!isAllowedSoundCloudMediaHost(parsed.hostname)) {
      res.status(400).json({ error: 'Disallowed media host' });
      return;
    }
    const headers: Record<string, string> = { 'User-Agent': USER_AGENT };
    if (req.headers.range) headers['Range'] = String(req.headers.range);

    const upstream = await fetchWithTimeout(parsed.toString(), { headers }, 12000);
    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).json({ error: 'Segment unavailable' });
      return;
    }

    res.status(upstream.status);
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');

    const reader = upstream.body?.getReader();
    if (!reader) {
      res.end();
      return;
    }
    req.on('close', () => {
      reader.cancel().catch(() => {});
    });
    while (true) {
      const { done, value } = await readWithInactivityTimeout(reader, 15000);
      if (done) break;
      if (value) res.write(Buffer.from(value));
    }
    res.end();
  } catch {
    if (!res.headersSent) {
      res.status(400).json({ error: 'Invalid media segment URL' });
    } else {
      res.end();
    }
  }
});

// ---------- AUTO FULL-TRACK RESOLVER (FOR CATALOG / ITUNES SONGS) ----------

function stripLeadingArtist(title: string, artist: string): string {
  const noExt = title.replace(/\.(?:mp3|wav|flac|m4a|ogg|aac|opus)$/i, '').trim();
  const parts = noExt.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) {
    const left = normalizeForMatch(parts[0]);
    const nArtist = normalizeForMatch(artist);
    if (nArtist && left && (left.includes(nArtist) || nArtist.includes(left))) {
      return parts.slice(1).join(' - ').trim();
    }
    return parts.slice(1).join(' - ').trim();
  }
  return noExt;
}

const MATCH_NOISE_WORDS = [
  'live',
  'karaoke',
  'instrumental',
  'cover',
  'slowed',
  'reverb',
  'nightcore',
  '8d',
  'sped',
  'speed up',
  'sped up',
  'remix',
  'rmx',
  'mashup',
  'mash',
  'bootleg',
  'flip',
  'edit',
  'rework',
  'refix',
  'vip',
  'dub',
  'bass boosted',
  '8bit',
  '8-bit',
  'acoustic',
  'demo',
  'tribute',
  'loop',
  'extended',
  'snippet',
  'preview',
  'teaser',
  'leak',
  'unreleased',
  'free download',
  'type beat',
  'backing track',
  'ai cover',
  'parody',
];

const FEATURE_TOKENS = ['feat', 'ft', 'featuring', 'with'];

function hasWord(normalizedText: string, phrase: string): boolean {
  const nPhrase = normalizeForMatch(phrase);
  if (!nPhrase) return false;
  return ` ${normalizedText} `.includes(` ${nPhrase} `);
}

function stripBenignTitleTags(title: string): string {
  return title
    .replace(/\.(?:mp3|wav|flac|m4a|ogg|aac|opus)$/i, '')
    .replace(
      /\s*[\[(](?:official\s*(?:music\s*)?(?:audio|video|lyric\s*video|visualizer)|audio|music\s*video|lyric\s*video|lyrics?|visualizer|hq|hd|4k|explicit|clean|original(?:\s*mix)?|full\s*version)[\])]/gi,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function hasUnexpectedNoiseOrFeature(
  candidateTitle: string,
  targetTitle: string,
  targetArtist: string
): boolean {
  const nCandTitle = normalizeForMatch(candidateTitle);
  const nTargetTitle = normalizeForMatch(targetTitle);
  const nTargetArtist = normalizeForMatch(targetArtist);

  for (const word of MATCH_NOISE_WORDS) {
    if (hasWord(nCandTitle, word) && !hasWord(nTargetTitle, word)) {
      return true;
    }
  }

  for (const tok of FEATURE_TOKENS) {
    if (hasWord(nCandTitle, tok) && !hasWord(nTargetTitle, tok) && !hasWord(nTargetArtist, tok)) {
      return true;
    }
  }

  return false;
}

function getTitleArtistPrefix(rawTitle: string): { prefix: string; song: string } {
  const cleaned = stripBenignTitleTags(rawTitle);
  const parts = cleaned.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) {
    const rest = parts.slice(1).join(' - ').trim();
    if (!isVersionQualifierSegment(rest)) {
      return {
        prefix: parts[0].trim(),
        song: rest,
      };
    }
  }
  return { prefix: '', song: cleaned };
}

function extractVersionQualifiers(title: string): Set<string> {
  const n = normalizeForMatch(stripBenignTitleTags(title));
  const out = new Set<string>();
  const words = n.split(' ').filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === 'slowed' || w === 'slow') out.add('slowed');
    else if (w === 'super') out.add('super');
    else if (w === 'ultra') out.add('ultra');
    else if (w === 'mega') out.add('mega');
    else if (w === 'extreme' || w === 'ultimate') out.add('extreme');
    else if (w === 'speed' || w === 'sped') out.add('speedup');
    else if (w === 'reverb') out.add('reverb');
    else if (w === 'nightcore') out.add('nightcore');
    else if (w === 'daycore') out.add('daycore');
    else if (w === '8d') out.add('8d');
    else if (w === 'remix' || w === 'rmx') out.add('remix');
    else if (w === 'hardstyle') out.add('hardstyle');
    else if (w === 'hardtekk') out.add('hardtekk');
    else if (w === 'instrumental') out.add('instrumental');
    else if (w === 'karaoke') out.add('karaoke');
    else if (w === 'acapella') out.add('acapella');
    else if (w === 'acoustic') out.add('acoustic');
    else if (w === 'live') out.add('live');
    else if (w === 'cover') out.add('cover');
    else if (w === 'mashup' || w === 'mash') out.add('mashup');
    else if (w === 'bootleg') out.add('bootleg');
    else if (w === 'extended') out.add('extended');
    else if (w === 'demo') out.add('demo');
    else if (w === 'loop') out.add('loop');
    else if (w === 'hour') out.add('hour');
    else if (w === 'vip') out.add('vip');
  }
  return out;
}

const QUALIFIER_TOKEN_STRIP_SET = new Set([
  'slowed', 'slow', 'super', 'ultra', 'mega', 'extreme', 'ultimate',
  'speed', 'sped', 'up', 'reverb', 'nightcore', 'daycore', '8d',
  'remix', 'rmx', 'hardstyle', 'hardtekk', 'instrumental', 'karaoke',
  'acapella', 'acoustic', 'live', 'cover', 'mashup', 'mash', 'bootleg',
  'extended', 'demo', 'loop', 'hour', 'vip', 'version', 'ver', 'edit',
  'tiktok', 'bass', 'boosted',
]);

function getBaseTitleWithoutQualifiers(normalizedTitle: string): string {
  return normalizedTitle
    .split(' ')
    .filter((w) => w && !QUALIFIER_TOKEN_STRIP_SET.has(w))
    .join(' ')
    .trim();
}

function getNumericTokens(normalizedTitle: string): Set<string> {
  const nums = new Set<string>();
  for (const w of normalizedTitle.split(' ')) {
    if (/^\d+$/.test(w)) nums.add(w);
  }
  return nums;
}

function artistNamesStronglyMatch(candidateArtist: string, targetArtist: string): boolean {
  const nCand = normalizeForMatch(candidateArtist);
  const nTarget = normalizeForMatch(targetArtist);
  if (!nTarget) return true;
  if (!nCand) return false;
  if (nCand === nTarget) return true;
  // Strip harmless uploader suffixes like "Official", "VEVO", "Music", "Topic"
  const stripSuffix = (s: string) =>
    s.replace(/\b(?:official|vevo|music|topic|records|tv)\b/g, '').replace(/\s+/g, ' ').trim();
  const cClean = stripSuffix(nCand);
  const tClean = stripSuffix(nTarget);
  return Boolean(cClean && tClean && cClean === tClean);
}

function scoreTrackCandidate(
  candidate: UnifiedTrack,
  targetTitle: string,
  targetArtist: string,
  targetDuration: number
): number {
  const nTargetTitle = normalizeForMatch(stripBenignTitleTags(targetTitle));
  const targetCleanBase =
    cleanTrackTitle(stripBenignTitleTags(targetTitle)).title || targetTitle;
  const nTargetCore = normalizeForMatch(
    stripLyricsQueryNoise(targetCleanBase) || targetCleanBase
  );
  const nTargetBase = getBaseTitleWithoutQualifiers(nTargetCore || nTargetTitle);

  const { prefix, song } = getTitleArtistPrefix(candidate.title);
  const nCandTitle = normalizeForMatch(stripBenignTitleTags(candidate.title));
  const nStrippedTitle = normalizeForMatch(song);
  const nCandCore = normalizeForMatch(stripLyricsQueryNoise(song) || song);
  const nCandBase = getBaseTitleWithoutQualifiers(nCandCore || nStrippedTitle || nCandTitle);
  const nPrefix = normalizeForMatch(prefix);

  const nTargetArtist = normalizeForMatch(targetArtist);
  const nTargetPrimary = normalizeForMatch(extractPrimaryArtistName(targetArtist));
  const nCandArtist = normalizeForMatch(candidate.artist);
  const nCandPrimary = normalizeForMatch(extractPrimaryArtistName(candidate.artist));

  let titleScore = 0;
  if (nTargetTitle && (nCandTitle === nTargetTitle || nStrippedTitle === nTargetTitle)) {
    titleScore = 65;
  } else if (
    nTargetBase &&
    nCandBase &&
    nCandBase === nTargetBase
  ) {
    titleScore = 60;
  } else if (
    nTargetCore &&
    nCandCore &&
    (nCandCore === nTargetCore || nStrippedTitle === nTargetCore || nCandTitle === nTargetCore)
  ) {
    titleScore = 58;
  } else if (
    nTargetBase &&
    nTargetBase.length >= 3 &&
    (nCandBase.includes(nTargetBase) ||
      (nCandBase.length >= 3 && nTargetBase.includes(nCandBase)))
  ) {
    titleScore = 28;
    if (nCandBase !== nTargetBase) {
      titleScore -= 10;
    }
  } else if (nTargetBase) {
    const targetWords = nTargetBase.split(' ').filter((w) => w.length >= 2);
    const candWordSet = new Set(nCandBase.split(' ').filter((w) => w.length >= 2));
    if (targetWords.length >= 2) {
      const hits = targetWords.filter((w) => candWordSet.has(w)).length;
      if (hits / targetWords.length >= 0.75) {
        titleScore = 22;
      }
    }
  }

  // Never allow a candidate with zero base-title similarity to win on artist/duration/source alone
  if (titleScore <= 0) {
    return -200;
  }

  let score = titleScore;

  // Strictly match version qualifiers (Slowed vs Super Slowed vs Ultra Slowed vs Speed Up vs Hardstyle vs Normal)
  const targetQuals = extractVersionQualifiers(targetTitle);
  const candQuals = extractVersionQualifiers(candidate.title);
  let qualMismatchCount = 0;
  for (const q of candQuals) {
    if (!targetQuals.has(q)) qualMismatchCount++;
  }
  for (const q of targetQuals) {
    if (!candQuals.has(q)) qualMismatchCount++;
  }
  if (qualMismatchCount > 0) {
    score -= qualMismatchCount * 90;
  } else if (targetQuals.size > 0) {
    score += 22;
  }

  // Strictly reject sequel number mismatches (e.g. "MONTAGEM POLYCHROME" vs "MONTAGEM POLYCHROME 2")
  const targetNums = getNumericTokens(nTargetBase);
  const candNums = getNumericTokens(nCandBase);
  let numMismatch = false;
  for (const num of candNums) {
    if (!targetNums.has(num)) numMismatch = true;
  }
  for (const num of targetNums) {
    if (!candNums.has(num)) numMismatch = true;
  }
  if (numMismatch) {
    score -= 90;
  }

  const targetArtistTokens = new Set(splitArtistTokens(targetArtist));
  const candArtistTokens = splitArtistTokens(candidate.artist);

  let artistScore = 0;
  if (artistNamesStronglyMatch(candidate.artist, targetArtist)) {
    artistScore = 38;
  } else if (
    nTargetPrimary &&
    nCandPrimary &&
    (nTargetPrimary === nCandPrimary ||
      artistNamesStronglyMatch(
        extractPrimaryArtistName(candidate.artist),
        extractPrimaryArtistName(targetArtist)
      ))
  ) {
    artistScore = 34;
  } else if (nTargetArtist && (nCandArtist.includes(nTargetArtist) || nTargetArtist.includes(nCandArtist))) {
    artistScore = 24;
  } else if (candArtistTokens.some((tok) => targetArtistTokens.has(tok))) {
    artistScore = 18;
  } else if (nTargetPrimary && nPrefix && nPrefix === nTargetPrimary) {
    artistScore = 20;
  } else if (nTargetArtist && nPrefix && nPrefix.includes(nTargetArtist) && nPrefix !== nTargetArtist) {
    artistScore = -40;
  } else if (nTargetPrimary && nCandTitle.includes(nTargetPrimary)) {
    artistScore = 12;
  } else if (nTargetArtist) {
    artistScore = -45;
  }

  score += artistScore;

  // Prefer YouTube Music studio tracks only when title & artist actually match
  if (candidate.source === 'ytmusic' && artistScore > 0) {
    score += 14;
  }

  // Reject short snippets/teasers/previews when resolving a full-length song
  if (targetDuration > 45 && candidate.duration > 0) {
    if (candidate.duration < 35 || candidate.duration < targetDuration * 0.45) {
      return -200;
    }
  }

  // Strongly prefer studio versions matching the real song duration
  if (targetDuration > 30 && candidate.duration > 30) {
    const diff = Math.abs(candidate.duration - targetDuration);
    if (diff <= 3) score += 32;
    else if (diff <= 8) score += 22;
    else if (diff <= 15) score += 10;
    else if (diff <= 30) score += 2;
    else if (diff <= 45) score -= 25;
    else if (diff <= 60) score -= 50;
    else score -= 85;
  }

  // Reject unexpected guest features not in target title/artist
  const nTargetArtistNorm = normalizeForMatch(targetArtist);
  for (const tok of FEATURE_TOKENS) {
    if (hasWord(nCandTitle, tok) && !hasWord(nTargetTitle, tok) && !hasWord(nTargetArtistNorm, tok)) {
      score -= 75;
    }
  }

  return score;
}

async function searchAudiusDirect(query: string): Promise<UnifiedTrack[]> {
  try {
    const host = await getAudiusHost();
    const res = await fetchWithTimeout(
      `${host}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=VeloPlayer&limit=10`,
      {},
      6000
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: Record<string, unknown>[] };
    return (json.data || [])
      .map((item) => mapAudiusTrack(item))
      .filter((t): t is UnifiedTrack => Boolean(t));
  } catch {
    return [];
  }
}

function isStrictDirectAudioMatch(
  candidate: UnifiedTrack,
  targetTitle: string,
  targetArtist: string,
  targetDuration: number
): { ok: boolean; score: number } {
  const isDirectSource =
    (candidate.source === 'soundcloud' && Boolean(candidate.soundcloudId)) ||
    (candidate.source === 'audius' && Boolean(candidate.streamUrl));

  if (!candidate.isFullStream || !isDirectSource || !candidate.streamUrl || candidate.duration < 35) {
    return { ok: false, score: -100 };
  }

  const nTargetTitle = normalizeForMatch(targetTitle);
  const nTargetArtist = normalizeForMatch(targetArtist);
  if (!nTargetTitle) {
    return { ok: false, score: -100 };
  }

  // Strictly reject remixes, edits, slowed, nightcore, covers, live, or unexpected guest features
  if (hasUnexpectedNoiseOrFeature(candidate.title, targetTitle, targetArtist)) {
    return { ok: false, score: -100 };
  }

  const { prefix, song } = getTitleArtistPrefix(candidate.title);
  const nCandTitle = normalizeForMatch(stripBenignTitleTags(candidate.title));
  const nSong = normalizeForMatch(song);
  const nPrefix = normalizeForMatch(prefix);

  // Require EXACT song title match (no extra rapper names or tags appended)
  const titleExact = nCandTitle === nTargetTitle || nSong === nTargetTitle;
  if (!titleExact) {
    return { ok: false, score: -100 };
  }

  // If the candidate title includes an "Artist - Title" prefix, that prefix MUST match target artist closely
  // (blocks "ESDEEKID, TIMOTHEE CHALAMET - 4 RAWS" from matching "EsDeeKid - 4 Raws")
  if (nTargetArtist && nPrefix && nPrefix !== nTargetArtist) {
    return { ok: false, score: -100 };
  }

  // Require the actual SoundCloud/Audius UPLOADER account to be the real artist
  // (never hijack official tracks with random re-uploaders like "VaLentinoff" or "ShldaReleased")
  if (nTargetArtist && !artistNamesStronglyMatch(candidate.artist, targetArtist)) {
    return { ok: false, score: -100 };
  }

  // Require very tight duration match when target duration is known
  if (targetDuration > 30) {
    const durationDiff = Math.abs(candidate.duration - targetDuration);
    if (durationDiff > 5) {
      return { ok: false, score: -100 };
    }
  }

  const score = scoreTrackCandidate(candidate, targetTitle, targetArtist, targetDuration);
  return { ok: score >= 100, score };
}

async function findDirectAudioMatch(
  rawTitle: string,
  rawArtist: string,
  targetDuration: number
): Promise<UnifiedTrack | null> {
  try {
    const cleaned = cleanTrackTitle(rawTitle);
    const cleanTitle = stripLyricsQueryNoise(cleaned.title || rawTitle);
    const cleanArtist = stripLyricsQueryNoise(rawArtist || cleaned.artist);
    const matchTitle = cleanTitle || rawTitle;
    const matchArtist = cleanArtist || rawArtist;
    const query = [matchArtist, matchTitle].filter(Boolean).join(' ').trim();
    if (!query) return null;

    const [scTracks, audiusTracks] = await Promise.all([
      searchSoundCloud(query).catch(() => [] as UnifiedTrack[]),
      searchAudiusDirect(query).catch(() => [] as UnifiedTrack[]),
    ]);

    const ranked = [...scTracks, ...audiusTracks]
      .map((c) => ({ c, ...isStrictDirectAudioMatch(c, matchTitle, matchArtist, targetDuration) }))
      .filter((r) => r.ok)
      .sort((a, b) => b.score - a.score);

    return ranked[0]?.c || null;
  } catch {
    return null;
  }
}

app.get('/api/resolve-direct-audio', async (req: Request, res: Response) => {
  const rawTitle = String(req.query.title || '').trim().slice(0, 140);
  const rawArtist = String(req.query.artist || '').trim().slice(0, 120);
  const targetDuration = Number(req.query.duration) || 0;

  if (!rawTitle) {
    res.status(400).json({ error: 'Track title required' });
    return;
  }

  const cacheKey = `resolve-direct:v3:${normalizeForMatch(rawArtist)}:${normalizeForMatch(rawTitle)}:${Math.round(targetDuration / 5)}`;
  const cached = getCache<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  const match = await findDirectAudioMatch(rawTitle, rawArtist, targetDuration);
  if (!match || !match.streamUrl) {
    const miss = { found: false };
    setCache(cacheKey, miss, 30 * 60 * 1000);
    res.json(miss);
    return;
  }

  const payload = {
    found: true,
    source: match.source,
    soundcloudId: match.soundcloudId,
    streamUrl: match.streamUrl,
    duration: match.duration || targetDuration,
    matchedTitle: match.title,
    matchedArtist: match.artist,
  };
  setCache(cacheKey, payload, 6 * 60 * 60 * 1000);
  res.json(payload);
});

app.get('/api/resolve-full-track', async (req: Request, res: Response) => {
  const rawTitle = String(req.query.title || '').trim().slice(0, 140);
  const rawArtist = String(req.query.artist || '').trim().slice(0, 120);
  const targetDuration = Number(req.query.duration) || 0;

  if (!rawTitle) {
    res.status(400).json({ error: 'Track title required' });
    return;
  }

  const cacheKey = `resolve:v8:${normalizeForMatch(rawArtist)}:${normalizeForMatch(rawTitle)}:${Math.round(targetDuration / 5)}`;
  const cached = getCache<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const primaryArtist = extractPrimaryArtistName(rawArtist);
    const coreTitle = (
      stripLyricsQueryNoise(cleanTrackTitle(rawTitle).title || rawTitle) || rawTitle
    )
      .replace(/\s+[-–—]\s+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const cleanQuery = [primaryArtist, coreTitle].filter(Boolean).join(' ').trim();
    const rawQuery = [rawArtist, rawTitle].filter(Boolean).join(' ').trim();

    // Check YouTube Music + verified official SoundCloud/Audius streams in parallel.
    // Don't let slow SoundCloud/Audius searches stall playback once YouTube Music has a confident match.
    let directSettled = false;
    let directResult: UnifiedTrack | null = null;
    const directPromise = findDirectAudioMatch(rawTitle, rawArtist, targetDuration)
      .then((m) => {
        directSettled = true;
        directResult = m;
        return m;
      })
      .catch(() => {
        directSettled = true;
        return null;
      });

    const ytCandidates = await searchYouTubeMusic(cleanQuery || rawQuery).catch(
      () => [] as UnifiedTrack[]
    );

    // Score YouTube Music studio songs first
    let best = ytCandidates
      .filter((c) => c.youtubeId)
      .map((c) => ({ c, score: scoreTrackCandidate(c, rawTitle, rawArtist, targetDuration) }))
      .sort((a, b) => b.score - a.score)[0];

    const graceMs = best && best.score >= 90 ? 300 : 1500;
    const directMatch = directSettled
      ? directResult
      : await Promise.race([
          directPromise,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), graceMs)),
        ]);

    if (directMatch?.streamUrl) {
      const payload = {
        source: directMatch.source,
        soundcloudId: directMatch.soundcloudId,
        streamUrl: directMatch.streamUrl,
        duration: directMatch.duration || targetDuration,
        matchedTitle: directMatch.title,
        matchedArtist: directMatch.artist,
      };
      setCache(cacheKey, payload, 6 * 60 * 60 * 1000);
      res.json(payload);
      return;
    }

    // Already scored YouTube Music studio songs above

    // If YouTube Music had no confident studio match, search regular YouTube with clean queries
    if (!best || best.score < 90) {
      const ytQueries = Array.from(
        new Set([cleanQuery, `${cleanQuery} audio`].map((q) => q.trim()).filter(Boolean))
      );
      const ytResponses = await Promise.allSettled(
        ytQueries.map((q) =>
          fetchWithTimeout(
            `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=en`,
            { headers: { Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+668;' } },
            8000
          )
        )
      );

      const ytTracks: UnifiedTrack[] = [];
      const seen = new Set<string>();
      for (const r of ytResponses) {
        if (r.status === 'fulfilled' && r.value.ok) {
          const html = await r.value.text();
          const data = extractYtInitialData(html);
          const found: UnifiedTrack[] = [];
          const localSeen = new Set<string>();
          if (data) findPlaylistVideosRecursive(data, found, localSeen);
          for (const t of found.slice(0, 12)) {
            if (t.youtubeId && !seen.has(t.youtubeId)) {
              seen.add(t.youtubeId);
              ytTracks.push(t);
            }
          }
        }
      }

      const ytBest = ytTracks
        .filter((c) => c.youtubeId)
        .map((c) => ({ c, score: scoreTrackCandidate(c, rawTitle, rawArtist, targetDuration) }))
        .sort((a, b) => b.score - a.score)[0];
      if (ytBest && (!best || ytBest.score > best.score)) {
        best = ytBest;
      }
    }

    if (!best || !best.c.youtubeId || best.score < 45) {
      res.status(404).json({ error: 'No full-length match found' });
      return;
    }

    const payload = {
      youtubeId: best.c.youtubeId,
      duration: best.c.duration || targetDuration,
      matchedTitle: best.c.title,
      matchedArtist: best.c.artist,
      source: best.c.source,
    };
    setCache(cacheKey, payload, 6 * 60 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('Resolve full track error:', err);
    res.status(502).json({ error: 'Failed to resolve full-length track' });
  }
});

// Find clean alternative YouTube uploads for a song when the primary ID cannot be embedded
app.get('/api/youtube/alternatives', async (req: Request, res: Response) => {
  const rawTitle = String(req.query.title || '').trim().slice(0, 140);
  const rawArtist = String(req.query.artist || '').trim().slice(0, 120);
  const targetDuration = Number(req.query.duration) || 0;
  const excludeRaw = String(req.query.exclude || '');
  const exclude = new Set(
    excludeRaw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[A-Za-z0-9_-]{11}$/.test(s))
  );

  if (!rawTitle) {
    res.status(400).json({ error: 'Track title required' });
    return;
  }

  const listCacheKey = `yt-alts:v4:${normalizeForMatch(rawArtist)}:${normalizeForMatch(rawTitle)}:${Math.round(targetDuration / 5)}`;
  let ranked = getCache<Array<{ youtubeId: string; title: string; artist: string; duration: number; score: number }>>(listCacheKey);

  if (!ranked) {
    try {
      const primaryArtist = extractPrimaryArtistName(rawArtist);
      const coreTitle = (
        stripLyricsQueryNoise(cleanTrackTitle(rawTitle).title || rawTitle) || rawTitle
      )
        .replace(/\s+[-–—]\s+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const query = [primaryArtist, coreTitle].filter(Boolean).join(' ').trim();
      const [ytmRes, ytRes, ytAudioRes] = await Promise.allSettled([
        searchYouTubeMusic(query),
        fetchWithTimeout(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en`,
          { headers: { Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+668;' } },
          7000
        ),
        fetchWithTimeout(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(`${query} audio`)}&hl=en`,
          { headers: { Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+668;' } },
          7000
        ),
      ]);

      const pool: UnifiedTrack[] = [];
      const seenIds = new Set<string>();
      const pushCandidate = (t: UnifiedTrack) => {
        if (!t.youtubeId || seenIds.has(t.youtubeId)) return;
        seenIds.add(t.youtubeId);
        pool.push(t);
      };

      if (ytmRes.status === 'fulfilled') {
        for (const t of ytmRes.value) pushCandidate(t);
      }

      for (const r of [ytRes, ytAudioRes]) {
        if (r.status === 'fulfilled' && r.value.ok) {
          const html = await r.value.text();
          const data = extractYtInitialData(html);
          const found: UnifiedTrack[] = [];
          const localSeen = new Set<string>();
          if (data) findPlaylistVideosRecursive(data, found, localSeen);
          for (const t of found.slice(0, 12)) pushCandidate(t);
        }
      }

      ranked = pool
        .map((c) => ({
          youtubeId: c.youtubeId!,
          title: c.title,
          artist: c.artist,
          duration: c.duration || targetDuration,
          score: scoreTrackCandidate(c, rawTitle, rawArtist, targetDuration),
        }))
        .filter((item) => item.score >= 55)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);

      setCache(listCacheKey, ranked, 60 * 60 * 1000);
    } catch {
      ranked = [];
    }
  }

  const candidates = ranked.filter((item) => !exclude.has(item.youtubeId));
  res.json({ candidates, best: candidates[0] || null });
});

// ---------- CORS-SAFE ARTWORK PROXY (FOR VISUALIZER COVER COLOR EXTRACTION) ----------

function isAllowedArtworkHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  const suffixes = [
    '.googleusercontent.com',
    'googleusercontent.com',
    '.ggpht.com',
    'ggpht.com',
    '.ytimg.com',
    'ytimg.com',
    '.mzstatic.com',
    'mzstatic.com',
    '.sndcdn.com',
    'sndcdn.com',
    '.audius.co',
    'audius.co',
    '.theaudius.org',
    'theaudius.org',
    '.audius.org',
    'audius.org',
    '.scdn.co',
    'scdn.co',
    '.spotifycdn.com',
    'spotifycdn.com',
  ];
  return suffixes.some((s) => (s.startsWith('.') ? lower.endsWith(s) : lower === s));
}

app.get('/api/image-proxy', async (req: Request, res: Response) => {
  const rawUrl = String(req.query.url || '');
  try {
    const parsed = await assertPublicHttpsUrl(rawUrl);
    if (!isAllowedArtworkHost(parsed.hostname)) {
      res.status(400).json({ error: 'Disallowed artwork host' });
      return;
    }
    const upstream = await fetchWithTimeout(parsed.toString(), {}, 8000);
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: 'Artwork unavailable' });
      return;
    }
    const ct = (upstream.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) {
      res.status(400).json({ error: 'Upstream response is not an image' });
      return;
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length > 5 * 1024 * 1024) {
      res.status(413).json({ error: 'Artwork too large' });
      return;
    }
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  } catch {
    if (!res.headersSent) {
      res.status(400).json({ error: 'Invalid artwork URL' });
    }
  }
});

// ---------- LOCAL PC YOUTUBE DIRECT AUDIO PROXY (Native InnerTube + yt-dlp) ----------

type YtDlpCmd = { bin: string; prefixArgs: string[] };
type ResolvedYouTubeAudio = {
  url: string;
  headers: Record<string, string>;
  mimeType?: string;
  clientName?: string;
};

let cachedYtDlp: YtDlpCmd | null | undefined = undefined;
let lastYtDlpMissAt = 0;
let ytDlpDetectPromise: Promise<YtDlpCmd | null> | null = null;
const ytUrlInFlight = new Map<string, Promise<ResolvedYouTubeAudio>>();

let cachedNativeYtOk: boolean | null = null;
let nativeYtCheckedAt = 0;
let nativeYtProbePromise: Promise<boolean> | null = null;

function probeCommand(bin: string, args: string[], timeoutMs = 7000): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok: boolean) => {
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    };
    try {
      const child = spawn(bin, args, { stdio: 'ignore', windowsHide: true });
      const timer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        done(false);
      }, timeoutMs);
      child.on('error', () => {
        clearTimeout(timer);
        done(false);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        done(code === 0);
      });
    } catch {
      done(false);
    }
  });
}

function getWindowsYtDlpPaths(): string[] {
  if (process.platform !== 'win32') return [];
  const candidates: string[] = [];
  const localAppData = process.env.LOCALAPPDATA || '';
  const userProfile = process.env.USERPROFILE || '';
  const programData = process.env.ProgramData || 'C:\\ProgramData';
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const appData = process.env.APPDATA || '';
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR || '';
  const execDir = path.dirname(process.execPath);

  if (portableDir) {
    candidates.push(path.join(portableDir, 'yt-dlp.exe'));
  }
  candidates.push(path.join(execDir, 'yt-dlp.exe'));
  candidates.push(path.join(process.cwd(), 'yt-dlp.exe'));
  candidates.push(path.join(__dirname, 'yt-dlp.exe'));
  if (localAppData) {
    candidates.push(path.join(localAppData, 'Velo', 'yt-dlp.exe'));
    candidates.push(path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'yt-dlp.exe'));
    candidates.push(path.join(localAppData, 'Programs', 'yt-dlp', 'yt-dlp.exe'));
  }
  if (userProfile) {
    candidates.push(path.join(userProfile, 'Downloads', 'yt-dlp.exe'));
    candidates.push(path.join(userProfile, 'scoop', 'shims', 'yt-dlp.exe'));
    candidates.push(path.join(userProfile, 'bin', 'yt-dlp.exe'));
  }
  if (programData) {
    candidates.push(path.join(programData, 'chocolatey', 'bin', 'yt-dlp.exe'));
  }
  if (programFiles) {
    candidates.push(path.join(programFiles, 'yt-dlp', 'yt-dlp.exe'));
  }
  if (appData) {
    candidates.push(path.join(appData, 'Velo', 'yt-dlp.exe'));
    candidates.push(path.join(appData, 'yt-dlp', 'yt-dlp.exe'));
  }
  return [...new Set(candidates)].filter((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
}

async function detectYtDlp(): Promise<YtDlpCmd | null> {
  if (cachedYtDlp) return cachedYtDlp;
  if (cachedYtDlp === null && Date.now() - lastYtDlpMissAt < 15_000) return null;
  if (ytDlpDetectPromise) return ytDlpDetectPromise;

  const candidates: YtDlpCmd[] = [
    ...getWindowsYtDlpPaths().map((bin) => ({ bin, prefixArgs: [] })),
    { bin: 'yt-dlp', prefixArgs: [] },
    { bin: 'yt-dlp.exe', prefixArgs: [] },
    { bin: 'py', prefixArgs: ['-m', 'yt_dlp'] },
    { bin: 'python3', prefixArgs: ['-m', 'yt_dlp'] },
    { bin: 'python', prefixArgs: ['-m', 'yt_dlp'] },
  ];

  ytDlpDetectPromise = (async () => {
    let winner: YtDlpCmd | null = null;
    for (const cand of candidates) {
      const ok = await probeCommand(cand.bin, [...cand.prefixArgs, '--version'], 7000);
      if (ok) {
        winner = cand;
        break;
      }
    }
    if (winner) {
      cachedYtDlp = winner;
    } else {
      cachedYtDlp = null;
      lastYtDlpMissAt = Date.now();
    }
    return winner;
  })().finally(() => {
    ytDlpDetectPromise = null;
  });

  return ytDlpDetectPromise;
}

interface InnerTubeClientSpec {
  name: string;
  version: string;
  userAgent: string;
  clientExtra: Record<string, unknown>;
  playbackContext?: Record<string, unknown>;
}

const INNERTUBE_CLIENTS: InnerTubeClientSpec[] = [
  {
    name: 'ANDROID_VR',
    version: '1.60.19',
    userAgent:
      'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
    clientExtra: {
      deviceMake: 'Oculus',
      deviceModel: 'Quest 3',
      osName: 'Android',
      osVersion: '12L',
      androidSdkVersion: 32,
    },
  },
  {
    name: 'IOS',
    version: '20.10.4',
    userAgent: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
    clientExtra: {
      deviceMake: 'Apple',
      deviceModel: 'iPhone16,2',
      osName: 'iPhone',
      osVersion: '18.3.2.22D82',
    },
  },
  {
    name: 'ANDROID',
    version: '20.10.38',
    userAgent: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
    clientExtra: {
      osName: 'Android',
      osVersion: '14',
      androidSdkVersion: 34,
    },
  },
  {
    name: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
    version: '2.0',
    userAgent: 'Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version',
    clientExtra: {
      clientScreen: 'EMBED',
    },
    playbackContext: {
      contentPlaybackContext: {
        embedUrl: 'https://www.youtube.com/',
      },
    },
  },
];

interface AdaptiveFormat {
  itag?: number;
  url?: string;
  mimeType?: string;
  bitrate?: number;
}

function pickBestProgressiveAudio(formats: AdaptiveFormat[]): AdaptiveFormat | null {
  const candidates = formats.filter(
    (f) =>
      typeof f.url === 'string' &&
      f.url.startsWith('https://') &&
      !f.url.includes('manifest.googlevideo.com') &&
      !f.url.includes('.m3u8') &&
      (f.mimeType || '').toLowerCase().startsWith('audio/')
  );
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const aMp4 = (a.mimeType || '').includes('audio/mp4') ? 1 : 0;
    const bMp4 = (b.mimeType || '').includes('audio/mp4') ? 1 : 0;
    if (aMp4 !== bMp4) return bMp4 - aMp4;
    const aBitrate = Number(a.bitrate) || 0;
    const bBitrate = Number(b.bitrate) || 0;
    // Prefer standard ~128-192kbps over ultra-low or bloated streams
    const aScore = aBitrate <= 260000 ? aBitrate : 200000;
    const bScore = bBitrate <= 260000 ? bBitrate : 200000;
    return bScore - aScore;
  });

  return candidates[0] || null;
}

let cachedYtVisitorData = '';
let ytVisitorDataExpiry = 0;
let ytVisitorDataMissAt = 0;
let lastWorkingYtClientName = '';

async function getYouTubeVisitorData(): Promise<string> {
  if (cachedYtVisitorData && Date.now() < ytVisitorDataExpiry) {
    return cachedYtVisitorData;
  }
  if (Date.now() - ytVisitorDataMissAt < 60_000) {
    return '';
  }
  try {
    const res = await fetchWithTimeout('https://www.youtube.com/embed', {}, 2500);
    if (res.ok) {
      const html = await res.text();
      const match = html.match(/"visitorData":"([^"]+)"/);
      if (match?.[1]) {
        cachedYtVisitorData = match[1];
        ytVisitorDataExpiry = Date.now() + 30 * 60 * 1000;
        return cachedYtVisitorData;
      }
    }
  } catch {
    // ignore visitorData fetch error
  }
  ytVisitorDataMissAt = Date.now();
  return '';
}

async function probeAudioStreamUrl(url: string, headers: Record<string, string>): Promise<boolean> {
  try {
    const parsed = await assertPublicHttpsUrl(url);
    if (!isAllowedGoogleVideoHost(parsed.hostname)) return false;
    const probeRes = await fetchWithTimeout(
      parsed.toString(),
      {
        headers: {
          ...headers,
          Range: 'bytes=0-1',
        },
      },
      4500
    );
    try {
      await probeRes.body?.cancel();
    } catch {
      // ignore
    }
    return probeRes.status === 200 || probeRes.status === 206;
  } catch {
    return false;
  }
}

async function resolveYouTubeAudioNative(
  videoId: string,
  skipClients?: Set<string>,
  verifyStream = false
): Promise<{
  audio: ResolvedYouTubeAudio | null;
  botBlocked: boolean;
}> {
  let botBlocked = false;
  const visitorData =
    cachedYtVisitorData && Date.now() < ytVisitorDataExpiry
      ? cachedYtVisitorData
      : await getYouTubeVisitorData().catch(() => '');

  const orderedClients = lastWorkingYtClientName
    ? [
        ...INNERTUBE_CLIENTS.filter((c) => c.name === lastWorkingYtClientName),
        ...INNERTUBE_CLIENTS.filter((c) => c.name !== lastWorkingYtClientName),
      ]
    : INNERTUBE_CLIENTS;

  for (const client of orderedClients) {
    if (skipClients?.has(client.name)) continue;
    try {
      const isEmbedClient = client.name === 'TVHTML5_SIMPLY_EMBEDDED_PLAYER';
      const body: Record<string, unknown> = {
        context: {
          client: {
            clientName: client.name,
            clientVersion: client.version,
            hl: 'en',
            gl: 'US',
            ...(visitorData ? { visitorData } : {}),
            ...client.clientExtra,
          },
          ...(isEmbedClient ? { thirdParty: { embedUrl: 'https://www.youtube.com/' } } : {}),
        },
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
      };
      if (client.playbackContext) {
        body.playbackContext = client.playbackContext;
      }

      const reqHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': client.userAgent,
      };
      if (visitorData) reqHeaders['X-Goog-Visitor-Id'] = visitorData;
      if (isEmbedClient) reqHeaders['Origin'] = 'https://www.youtube.com';

      const res = await fetchWithTimeout(
        'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
        {
          method: 'POST',
          headers: reqHeaders,
          body: JSON.stringify(body),
        },
        4500
      );
      if (!res.ok) continue;

      const json = (await res.json()) as {
        playabilityStatus?: { status?: string; reason?: string };
        streamingData?: { adaptiveFormats?: AdaptiveFormat[]; formats?: AdaptiveFormat[] };
      };
      const status = json?.playabilityStatus?.status;
      if (status === 'LOGIN_REQUIRED') {
        botBlocked = true;
        continue;
      }
      if (status !== 'OK') continue;

      const allFormats = [
        ...(json?.streamingData?.adaptiveFormats || []),
        ...(json?.streamingData?.formats || []),
      ];
      const best = pickBestProgressiveAudio(allFormats);
      if (best?.url) {
        const audioHeaders = { 'User-Agent': client.userAgent };
        if (verifyStream) {
          const playable = await probeAudioStreamUrl(best.url, audioHeaders);
          if (!playable) {
            continue;
          }
        }
        lastWorkingYtClientName = client.name;
        return {
          audio: {
            url: best.url,
            headers: audioHeaders,
            mimeType: best.mimeType,
            clientName: client.name,
          },
          botBlocked: false,
        };
      }
    } catch {
      // try next client
    }
  }
  return { audio: null, botBlocked };
}

async function probeNativeYouTubeAudio(): Promise<boolean> {
  if (cachedNativeYtOk !== null && Date.now() - nativeYtCheckedAt < 10 * 60 * 1000) {
    return cachedNativeYtOk;
  }
  if (nativeYtProbePromise) return nativeYtProbePromise;

  nativeYtProbePromise = resolveYouTubeAudioNative('dQw4w9WgXcQ', undefined, true)
    .then(({ audio, botBlocked }) => {
      const ok = Boolean(audio) && !botBlocked;
      cachedNativeYtOk = ok;
      nativeYtCheckedAt = Date.now();
      return ok;
    })
    .catch(() => {
      cachedNativeYtOk = false;
      nativeYtCheckedAt = Date.now();
      return false;
    })
    .finally(() => {
      nativeYtProbePromise = null;
    });

  return nativeYtProbePromise;
}

function resolveYouTubeAudioViaYtDlp(cmd: YtDlpCmd, videoId: string): Promise<ResolvedYouTubeAudio> {
  const existing = ytUrlInFlight.get(videoId);
  if (existing) return existing;

  const promise = new Promise<ResolvedYouTubeAudio>((resolve, reject) => {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const args = [
      ...cmd.prefixArgs,
      '--no-playlist',
      '--no-warnings',
      '--no-progress',
      '--skip-download',
      '--socket-timeout',
      '12',
      '-f',
      'bestaudio[ext=m4a][protocol^=http][protocol!*=m3u8]/bestaudio[ext=webm][protocol^=http][protocol!*=m3u8]/bestaudio[protocol^=http][protocol!*=m3u8]/bestaudio',
      '-j',
      '--',
      watchUrl,
    ];
    let stdout = '';
    let stderr = '';
    let settled = false;

    const child = spawn(cmd.bin, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        reject(new Error('yt-dlp timed out'));
      }
    }, 25000);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 2000) stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
    child.on('close', async (code) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      if (code !== 0) {
        reject(new Error(stderr.trim() || `yt-dlp exited with ${code}`));
        return;
      }
      try {
        const info = JSON.parse(stdout.trim()) as {
          url?: string;
          http_headers?: Record<string, string>;
          ext?: string;
          protocol?: string;
        };
        if (
          info?.url &&
          info.url.startsWith('https://') &&
          !info.url.includes('.m3u8') &&
          !info.url.includes('manifest.googlevideo.com')
        ) {
          const headers = info.http_headers || { 'User-Agent': USER_AGENT };
          resolve({
            url: info.url,
            headers,
            mimeType: info.ext === 'webm' ? 'audio/webm' : 'audio/mp4',
            clientName: 'yt-dlp',
          });
          return;
        }
        reject(new Error('No progressive direct audio URL returned'));
      } catch {
        reject(new Error('Failed to parse yt-dlp metadata'));
      }
    });
  }).finally(() => {
    ytUrlInFlight.delete(videoId);
  });

  ytUrlInFlight.set(videoId, promise);
  return promise;
}

const YT_TEMP_CACHE_DIR = path.resolve(os.tmpdir(), 'velo-yt-cache');
interface CachedYtAudioFile {
  filePath: string;
  size: number;
  mimeType: string;
  expiresAt: number;
}
const ytTempFileCache = new Map<string, CachedYtAudioFile>();
const ytTempFileInFlight = new Map<string, Promise<CachedYtAudioFile | null>>();

function getSafeTempAudioPath(videoId: string, ext: string): string {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    throw new Error('Invalid videoId');
  }
  const safeExt = ext === 'webm' ? 'webm' : 'm4a';
  const resolved = path.resolve(YT_TEMP_CACHE_DIR, `${videoId}.${safeExt}`);
  if (!resolved.startsWith(YT_TEMP_CACHE_DIR + path.sep)) {
    throw new Error('Unsafe cache path');
  }
  return resolved;
}

function getValidCachedYtFile(videoId: string): CachedYtAudioFile | null {
  const entry = ytTempFileCache.get(videoId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt || !fs.existsSync(entry.filePath)) {
    ytTempFileCache.delete(videoId);
    fs.promises.unlink(entry.filePath).catch(() => {});
    return null;
  }
  return entry;
}

function pruneYtTempCache() {
  const now = Date.now();
  for (const [id, entry] of ytTempFileCache.entries()) {
    if (now > entry.expiresAt) {
      ytTempFileCache.delete(id);
      fs.promises.unlink(entry.filePath).catch(() => {});
    }
  }
  while (ytTempFileCache.size > 8) {
    const oldestKey = ytTempFileCache.keys().next().value;
    if (!oldestKey) break;
    const oldEntry = ytTempFileCache.get(oldestKey);
    ytTempFileCache.delete(oldestKey);
    if (oldEntry) {
      fs.promises.unlink(oldEntry.filePath).catch(() => {});
    }
  }
}

async function ensureYouTubeTempFileViaYtDlp(
  cmd: YtDlpCmd,
  videoId: string
): Promise<CachedYtAudioFile | null> {
  const cached = getValidCachedYtFile(videoId);
  if (cached) return cached;

  const existing = ytTempFileInFlight.get(videoId);
  if (existing) return existing;

  const promise = (async (): Promise<CachedYtAudioFile | null> => {
    try {
      await fs.promises.mkdir(YT_TEMP_CACHE_DIR, { recursive: true });
      const targetPath = getSafeTempAudioPath(videoId, 'm4a');
      const partPath = `${targetPath}.part`;
      await fs.promises.unlink(partPath).catch(() => {});

      const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
      const args = [
        ...cmd.prefixArgs,
        '--no-playlist',
        '--no-warnings',
        '--no-progress',
        '--socket-timeout',
        '12',
        '-f',
        'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio',
        '-o',
        partPath,
        '--',
        watchUrl,
      ];

      const ok = await new Promise<boolean>((resolve) => {
        const child = spawn(cmd.bin, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
        const timer = setTimeout(() => {
          try {
            child.kill('SIGKILL');
          } catch {
            // ignore
          }
          resolve(false);
        }, 45000);
        child.on('error', () => {
          clearTimeout(timer);
          resolve(false);
        });
        child.on('close', (code) => {
          clearTimeout(timer);
          resolve(code === 0);
        });
      });

      if (!ok) {
        await fs.promises.unlink(partPath).catch(() => {});
        return null;
      }

      const stat = await fs.promises.stat(partPath).catch(() => null);
      if (!stat || stat.size < 1024) {
        await fs.promises.unlink(partPath).catch(() => {});
        return null;
      }

      await fs.promises.rename(partPath, targetPath);
      let detectedMime = 'audio/mp4';
      try {
        const fh = await fs.promises.open(targetPath, 'r');
        const head = Buffer.alloc(4);
        await fh.read(head, 0, 4, 0);
        await fh.close();
        if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
          detectedMime = 'audio/webm';
        } else if (head.toString('ascii') === 'OggS') {
          detectedMime = 'audio/ogg';
        }
      } catch {
        // default audio/mp4
      }
      const entry: CachedYtAudioFile = {
        filePath: targetPath,
        size: stat.size,
        mimeType: detectedMime,
        expiresAt: Date.now() + 25 * 60 * 1000,
      };
      ytTempFileCache.set(videoId, entry);
      pruneYtTempCache();
      return entry;
    } catch {
      return null;
    }
  })().finally(() => {
    ytTempFileInFlight.delete(videoId);
  });

  ytTempFileInFlight.set(videoId, promise);
  return promise;
}

function serveSeekableCachedFile(entry: CachedYtAudioFile, req: Request, res: Response) {
  const totalSize = entry.size;
  const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
  const rangeMatch = /^bytes=(\d+)-(\d*)$/.exec(rawRange);
  const hasRangeHeader = Boolean(rangeMatch);
  const reqStart = rangeMatch ? Number(rangeMatch[1]) : 0;
  const reqEnd = rangeMatch && rangeMatch[2] ? Number(rangeMatch[2]) : null;

  if (
    !Number.isFinite(reqStart) ||
    (reqEnd !== null && (!Number.isFinite(reqEnd) || reqEnd < reqStart)) ||
    reqStart >= totalSize
  ) {
    res.status(416);
    res.setHeader('Content-Range', `bytes */${totalSize}`);
    res.end();
    return;
  }

  const end = reqEnd !== null ? Math.min(reqEnd, totalSize - 1) : totalSize - 1;
  const chunkLen = end - reqStart + 1;

  res.status(hasRangeHeader ? 206 : 200);
  if (hasRangeHeader) {
    res.setHeader('Content-Range', `bytes ${reqStart}-${end}/${totalSize}`);
  }
  res.setHeader('Content-Type', entry.mimeType);
  res.setHeader('Content-Length', String(chunkLen));
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=1800');

  const stream = fs.createReadStream(entry.filePath, { start: reqStart, end });
  const closeStream = () => {
    if (!stream.destroyed) stream.destroy();
  };
  req.on('close', closeStream);
  stream.on('error', () => {
    if (!res.writableEnded) res.end();
  });
  stream.on('close', () => {
    req.off('close', closeStream);
  });
  stream.pipe(res);
}

async function streamYouTubeAudioViaYtDlpPipe(
  cmd: YtDlpCmd,
  videoId: string,
  req: Request,
  res: Response
): Promise<boolean> {
  const entry = await ensureYouTubeTempFileViaYtDlp(cmd, videoId);
  if (!entry) return false;
  if (req.destroyed || res.writableEnded) return true;
  serveSeekableCachedFile(entry, req, res);
  return true;
}

function isAllowedGoogleVideoHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower.endsWith('.googlevideo.com') || lower === 'googlevideo.com';
}

function isLoopbackRequest(req: Request): boolean {
  const ip = String(req.socket?.remoteAddress || req.ip || '').toLowerCase();
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/capabilities', async (req: Request, res: Response) => {
  const ytDlpPromise = detectYtDlp();
  const nativePromise = probeNativeYouTubeAudio();
  const ytDlp = cachedYtDlp || (await Promise.race([
    ytDlpPromise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
  ]));
  const nativeOk =
    cachedNativeYtOk !== null
      ? cachedNativeYtOk
      : ytDlp
        ? false
        : await Promise.race([
            nativePromise,
            new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3500)),
          ]);
  const pending = cachedYtDlp === undefined || (!ytDlp && cachedNativeYtOk === null);
  res.json({
    localYouTubeAudio: Boolean(ytDlp) || Boolean(nativeOk),
    hasYtDlp: Boolean(ytDlp),
    hasFfmpeg: Boolean(await detectFfmpeg()),
    canInstallYtDlp: process.platform === 'win32' && !ytDlp && isLoopbackRequest(req),
    pending,
  });
});

app.post('/api/youtube/install-helper', async (req: Request, res: Response) => {
  if (process.platform !== 'win32' || !isLoopbackRequest(req)) {
    res.status(403).json({ error: 'Helper installer is only available on local Windows builds.' });
    return;
  }

  const existing = await detectYtDlp();
  if (existing) {
    res.json({ ok: true, alreadyInstalled: true });
    return;
  }

  const localAppData = process.env.LOCALAPPDATA || process.env.APPDATA || '';
  if (!localAppData) {
    res.status(500).json({ error: 'Could not locate Windows LocalAppData directory.' });
    return;
  }

  const baseDir = path.resolve(localAppData, 'Velo');
  const targetPath = path.resolve(baseDir, 'yt-dlp.exe');
  if (!targetPath.startsWith(baseDir + path.sep)) {
    res.status(400).json({ error: 'Invalid target path' });
    return;
  }

  try {
    await fs.promises.mkdir(baseDir, { recursive: true });
    const dlRes = await fetchWithTimeout(
      'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe',
      { redirect: 'follow' },
      45000
    );
    if (!dlRes.ok || !dlRes.url.startsWith('https://')) {
      res.status(502).json({ error: `Download failed (${dlRes.status})` });
      return;
    }
    const buf = Buffer.from(await dlRes.arrayBuffer());
    // Verify Windows PE header ('MZ') and sane binary size bounds (1 MB .. 50 MB)
    if (buf.length < 1_000_000 || buf.length > 50_000_000 || buf[0] !== 0x4d || buf[1] !== 0x5a) {
      res.status(502).json({ error: 'Downloaded file failed executable verification.' });
      return;
    }

    const tempPath = path.resolve(baseDir, `yt-dlp.${Date.now()}.tmp`);
    if (!tempPath.startsWith(baseDir + path.sep)) {
      res.status(400).json({ error: 'Invalid staging path' });
      return;
    }
    await fs.promises.writeFile(tempPath, buf);
    await fs.promises.rename(tempPath, targetPath);

    const verified = await probeCommand(targetPath, ['--version'], 10000);
    if (!verified) {
      await fs.promises.unlink(targetPath).catch(() => {});
      res.status(502).json({ error: 'yt-dlp.exe failed startup verification.' });
      return;
    }

    cachedYtDlp = { bin: targetPath, prefixArgs: [] };
    lastYtDlpMissAt = 0;
    cache.clear();
    res.json({ ok: true });
  } catch (err) {
    console.error('Failed to install yt-dlp helper:', err);
    res.status(502).json({ error: 'Failed to install yt-dlp helper.' });
  }
});

app.get('/api/youtube/audio/:videoId', async (req: Request, res: Response) => {
  const videoId = String(req.params.videoId || '');
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    res.status(400).json({ error: 'Invalid YouTube video ID' });
    return;
  }

  const cachedYtFile = getValidCachedYtFile(videoId);
  if (cachedYtFile) {
    serveSeekableCachedFile(cachedYtFile, req, res);
    return;
  }

  const cacheKey = `yt-audio-resolved:v4:${videoId}`;
  let resolvedAudio = getCache<ResolvedYouTubeAudio>(cacheKey);
  const upstreamAbort = new AbortController();
  let clientClosed = false;
  const onClose = () => {
    clientClosed = true;
    upstreamAbort.abort();
  };
  req.on('close', onClose);

  let ytDlp: YtDlpCmd | null = cachedYtDlp ?? null;
  const failedClients = new Set<string>();
  let bgCacheTimer: ReturnType<typeof setTimeout> | null = null;

  const ensureYtDlp = async (): Promise<YtDlpCmd | null> => {
    if (!ytDlp) {
      ytDlp = await detectYtDlp();
    }
    return ytDlp;
  };

  const scheduleBgDiskCache = () => {
    if (bgCacheTimer || clientClosed || !ytDlp) return;
    const cmd = ytDlp;
    bgCacheTimer = setTimeout(() => {
      bgCacheTimer = null;
      if (!clientClosed && !getValidCachedYtFile(videoId)) {
        ensureYouTubeTempFileViaYtDlp(cmd, videoId).catch(() => null);
      }
    }, 1500);
  };

  const resolveFresh = async (excludeClients?: Set<string>): Promise<ResolvedYouTubeAudio | null> => {
    // Try fast native InnerTube HTTP first (~200-500ms); fall back to yt-dlp only if needed
    const nativeResult = await resolveYouTubeAudioNative(videoId, excludeClients, false);
    if (nativeResult.audio) return nativeResult.audio;

    if (!excludeClients?.has('yt-dlp')) {
      const cmd = await ensureYtDlp();
      if (cmd) {
        try {
          const ytDlpAudio = await resolveYouTubeAudioViaYtDlp(cmd, videoId);
          if (ytDlpAudio) return ytDlpAudio;
        } catch {
          // ignore yt-dlp failure
        }
      }
    }

    if (excludeClients && excludeClients.size > 0) {
      const retryAny = await resolveYouTubeAudioNative(videoId, undefined, false);
      if (retryAny.audio) return retryAny.audio;
    }
    return null;
  };

  try {
    if (!resolvedAudio) {
      resolvedAudio = await resolveFresh();
      if (resolvedAudio) {
        setCache(cacheKey, resolvedAudio, 35 * 60 * 1000);
      }
    }
    if (clientClosed) return;

    if (!resolvedAudio) {
      const cmd = await ensureYtDlp();
      if (cmd) {
        req.off('close', onClose);
        const piped = await streamYouTubeAudioViaYtDlpPipe(cmd, videoId, req, res);
        if (piped) return;
      }
      if (!res.headersSent) {
        res.status(503).json({
          error: 'Local YouTube audio is unavailable for this track.',
          code: 'YT_LOCAL_UNAVAILABLE',
        });
      }
      return;
    }

    let activeAudio = resolvedAudio;
    let parsed = await assertPublicHttpsUrl(activeAudio.url);
    if (!isAllowedGoogleVideoHost(parsed.hostname)) {
      res.status(400).json({ error: 'Disallowed upstream audio host' });
      return;
    }

    // Use 2 MB chunks to cover ~70-90s per upstream fetch instead of dropping at 512 KB (~17s)
    const CHUNK_SIZE = 2 * 1024 * 1024;
    const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
    const rangeMatch = /^bytes=(\d+)-(\d*)$/.exec(rawRange);
    const hasRangeHeader = Boolean(rangeMatch);
    const reqStart = rangeMatch ? Number(rangeMatch[1]) : 0;
    const reqEnd = rangeMatch && rangeMatch[2] ? Number(rangeMatch[2]) : null;
    if (
      !Number.isFinite(reqStart) ||
      (reqEnd !== null && (!Number.isFinite(reqEnd) || reqEnd < reqStart))
    ) {
      res.status(416).end();
      return;
    }

    const fetchRangeChunk = async (
      audioMeta: ResolvedYouTubeAudio,
      targetUrl: URL,
      start: number,
      end: number,
      timeoutMs = 12000
    ) => {
      const chunkController = new AbortController();
      const onParentAbort = () => chunkController.abort();
      if (upstreamAbort.signal.aborted) {
        chunkController.abort();
      } else {
        upstreamAbort.signal.addEventListener('abort', onParentAbort, { once: true });
      }
      const timer = setTimeout(() => chunkController.abort(), timeoutMs);
      try {
        return await fetch(targetUrl.toString(), {
          headers: {
            ...audioMeta.headers,
            Range: `bytes=${start}-${end}`,
          },
          signal: chunkController.signal,
        });
      } finally {
        clearTimeout(timer);
        upstreamAbort.signal.removeEventListener('abort', onParentAbort);
      }
    };

    const firstEnd =
      reqEnd !== null ? Math.min(reqEnd, reqStart + CHUNK_SIZE - 1) : reqStart + CHUNK_SIZE - 1;
    let firstRes = await fetchRangeChunk(activeAudio, parsed, reqStart, firstEnd);

    for (
      let retry = 0;
      retry < 3 && (firstRes.status === 403 || firstRes.status === 410) && !clientClosed;
      retry++
    ) {
      if (activeAudio.clientName) {
        failedClients.add(activeAudio.clientName);
        if (lastWorkingYtClientName === activeAudio.clientName) {
          lastWorkingYtClientName = '';
        }
      }
      cache.delete(cacheKey);
      const fresh = await resolveFresh(failedClients);
      if (clientClosed || !fresh) break;
      try {
        const freshParsed = await assertPublicHttpsUrl(fresh.url);
        if (!isAllowedGoogleVideoHost(freshParsed.hostname)) {
          res.status(400).json({ error: 'Disallowed upstream audio host' });
          return;
        }
        activeAudio = fresh;
        parsed = freshParsed;
        setCache(cacheKey, fresh, 35 * 60 * 1000);
        firstRes = await fetchRangeChunk(activeAudio, parsed, reqStart, firstEnd);
      } catch {
        break;
      }
    }

    if (!firstRes.ok && firstRes.status !== 206) {
      const cmd = await ensureYtDlp();
      if (cmd && !clientClosed) {
        req.off('close', onClose);
        const piped = await streamYouTubeAudioViaYtDlpPipe(cmd, videoId, req, res);
        if (piped) return;
      }
      if (!res.headersSent) {
        res.status(firstRes.status === 403 ? 503 : firstRes.status).json({
          error: 'Unable to stream YouTube audio directly',
          code: 'YT_LOCAL_UNAVAILABLE',
        });
      }
      return;
    }

    // Stream is live — queue background disk caching gently so it never competes with first-byte startup
    scheduleBgDiskCache();

    const pipeResponseBody = async (resp: globalThis.Response): Promise<number> => {
      const reader = resp.body?.getReader();
      if (!reader) return 0;
      let written = 0;
      try {
        while (!clientClosed) {
          const { done, value } = await readWithInactivityTimeout(reader, 12000);
          if (done || clientClosed) break;
          if (value && value.length > 0) {
            written += value.length;
            const ok = res.write(Buffer.from(value));
            if (!ok) {
              await new Promise<void>((resolve) => {
                const doneWait = () => resolve();
                res.once('drain', doneWait);
                res.once('close', doneWait);
              });
            }
          }
        }
      } catch {
        // Allow outer loop to recover remaining bytes via range retry
      } finally {
        reader.cancel().catch(() => {});
      }
      return written;
    };

    const pipeRemainingFromDisk = async (
      fileEntry: CachedYtAudioFile,
      startOffset: number,
      endOffset: number
    ): Promise<number> => {
      if (clientClosed || endOffset < startOffset || fileEntry.size <= endOffset) return 0;
      return new Promise<number>((resolve) => {
        let sent = 0;
        const stream = fs.createReadStream(fileEntry.filePath, {
          start: startOffset,
          end: endOffset,
        });
        const onAbort = () => {
          if (!stream.destroyed) stream.destroy();
          resolve(sent);
        };
        req.once('close', onAbort);
        stream.on('data', (chunk: string | Buffer) => {
          if (clientClosed) {
            stream.destroy();
            return;
          }
          const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
          sent += buf.length;
          if (!res.write(buf)) {
            stream.pause();
            res.once('drain', () => {
              if (!stream.destroyed && !clientClosed) stream.resume();
            });
          }
        });
        stream.on('end', () => {
          req.off('close', onAbort);
          resolve(sent);
        });
        stream.on('error', () => {
          req.off('close', onAbort);
          resolve(sent);
        });
      });
    };

    const contentRangeHeader = firstRes.headers.get('content-range') || '';
    const crMatch = /^bytes\s+\d+-\d+\/(\d+)$/i.exec(contentRangeHeader);
    let totalSize = crMatch ? Number(crMatch[1]) : 0;
    const contentType =
      firstRes.headers.get('content-type') || activeAudio.mimeType || 'audio/mp4';
    let totalSent = 0;
    let targetEnd = 0;

    // If upstream returned 200 without Content-Range, preserve seek offsets instead of restarting at byte 0
    if (firstRes.status === 200 || !totalSize) {
      const clNum = Number(firstRes.headers.get('content-length') || '0');
      if (hasRangeHeader && reqStart > 0 && clNum > 0) {
        if (reqStart >= clNum) {
          res.status(416);
          res.setHeader('Content-Range', `bytes */${clNum}`);
          res.end();
          return;
        }
        const sliceEnd = reqEnd !== null ? Math.min(reqEnd, clNum - 1) : clNum - 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${reqStart}-${sliceEnd}/${clNum}`);
        res.setHeader('Content-Length', String(sliceEnd - reqStart + 1));
        res.setHeader('Content-Type', contentType);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'private, max-age=1800');
        const reader = firstRes.body?.getReader();
        if (reader) {
          let offset = 0;
          try {
            while (!clientClosed && offset <= sliceEnd) {
              const { done, value } = await readWithInactivityTimeout(reader, 12000);
              if (done || clientClosed) break;
              if (!value || value.length === 0) continue;
              const chunkStart = offset;
              const chunkEnd = offset + value.length - 1;
              offset += value.length;
              if (chunkEnd < reqStart) continue;
              const from = Math.max(0, reqStart - chunkStart);
              const to = Math.min(value.length, sliceEnd - chunkStart + 1);
              if (to > from) {
                const sliceBuf = Buffer.from(value.subarray(from, to));
                totalSent += sliceBuf.length;
                const ok = res.write(sliceBuf);
                if (!ok) {
                  await new Promise<void>((resolve) => {
                    const doneWait = () => resolve();
                    res.once('drain', doneWait);
                    res.once('close', doneWait);
                  });
                }
              }
            }
          } catch {
            // fall through to range recovery below if bytes remain
          } finally {
            reader.cancel().catch(() => {});
          }
        }
        if (reqStart + totalSent > sliceEnd || clNum <= 0) {
          if (!res.writableEnded) res.end();
          return;
        }
        totalSize = clNum;
        targetEnd = sliceEnd;
      } else {
        res.status(firstRes.status);
        res.setHeader('Content-Type', contentType);
        const cl = firstRes.headers.get('content-length');
        if (cl) res.setHeader('Content-Length', cl);
        if (contentRangeHeader) res.setHeader('Content-Range', contentRangeHeader);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'private, max-age=1800');
        totalSent = await pipeResponseBody(firstRes);
        if (!clNum || totalSent >= clNum) {
          if (!res.writableEnded) res.end();
          return;
        }
        totalSize = clNum;
        targetEnd = clNum - 1;
      }
    } else {
      if (reqStart >= totalSize) {
        res.status(416);
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        res.end();
        return;
      }

      targetEnd = reqEnd !== null ? Math.min(reqEnd, totalSize - 1) : totalSize - 1;
      const totalResponseBytes = targetEnd - reqStart + 1;

      res.status(hasRangeHeader ? 206 : 200);
      if (hasRangeHeader) {
        res.setHeader('Content-Range', `bytes ${reqStart}-${targetEnd}/${totalSize}`);
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(totalResponseBytes));
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=1800');

      totalSent = await pipeResponseBody(firstRes);
    }

    while (!clientClosed && reqStart + totalSent <= targetEnd) {
      const nextStart = reqStart + totalSent;
      const nextEnd = Math.min(nextStart + CHUNK_SIZE - 1, targetEnd);

      // If background yt-dlp disk cache already completed with matching byte range, finish from disk at full speed
      const readyDisk = getValidCachedYtFile(videoId);
      if (readyDisk && readyDisk.size >= targetEnd + 1) {
        const diskBytes = await pipeRemainingFromDisk(readyDisk, nextStart, targetEnd);
        totalSent += diskBytes;
        break;
      }

      let chunkBytes = 0;
      for (let attempt = 0; attempt < 4 && !clientClosed; attempt++) {
        let chunkRes: globalThis.Response | null = null;
        try {
          chunkRes = await fetchRangeChunk(activeAudio, parsed, nextStart, nextEnd);
        } catch {
          chunkRes = null;
        }

        if (!chunkRes || (!chunkRes.ok && chunkRes.status !== 206)) {
          if (activeAudio.clientName) failedClients.add(activeAudio.clientName);
          cache.delete(cacheKey);
          const fresh = await resolveFresh(failedClients);
          if (fresh && !clientClosed) {
            try {
              const freshParsed = await assertPublicHttpsUrl(fresh.url);
              if (isAllowedGoogleVideoHost(freshParsed.hostname)) {
                activeAudio = fresh;
                parsed = freshParsed;
                setCache(cacheKey, fresh, 35 * 60 * 1000);
              }
            } catch {
              // ignore invalid URL
            }
          }
          await new Promise((r) => setTimeout(r, 180 * (attempt + 1)));
          continue;
        }

        const streamed = await pipeResponseBody(chunkRes);
        if (streamed > 0) {
          chunkBytes = streamed;
          break;
        }

        if (activeAudio.clientName) failedClients.add(activeAudio.clientName);
        cache.delete(cacheKey);
        const fresh = await resolveFresh(failedClients);
        if (fresh && !clientClosed) {
          try {
            const freshParsed = await assertPublicHttpsUrl(fresh.url);
            if (isAllowedGoogleVideoHost(freshParsed.hostname)) {
              activeAudio = fresh;
              parsed = freshParsed;
              setCache(cacheKey, fresh, 35 * 60 * 1000);
            }
          } catch {
            // ignore
          }
        }
        await new Promise((r) => setTimeout(r, 180 * (attempt + 1)));
      }

      if (chunkBytes <= 0) {
        // Last resort: if yt-dlp finished downloading the full file in the background, read remainder from disk
        const cmd = await ensureYtDlp();
        if (cmd && !clientClosed) {
          const waitedDisk = await ensureYouTubeTempFileViaYtDlp(cmd, videoId).catch(() => null);
          if (waitedDisk && waitedDisk.size >= targetEnd + 1) {
            const diskBytes = await pipeRemainingFromDisk(waitedDisk, nextStart, targetEnd);
            totalSent += diskBytes;
          }
        }
        break;
      }
      totalSent += chunkBytes;
    }

    if (!res.writableEnded) res.end();
  } catch (err) {
    if (clientClosed) return;
    console.warn('Local YouTube audio unavailable:', err instanceof Error ? err.message : err);
    cache.delete(cacheKey);
    if (!res.headersSent) {
      res.status(503).json({
        error: 'Local YouTube audio unavailable on this host',
        code: 'YT_LOCAL_UNAVAILABLE',
      });
    } else if (!res.writableEnded) {
      res.end();
    }
  } finally {
    if (bgCacheTimer) clearTimeout(bgCacheTimer);
    req.off('close', onClose);
  }
});

// ---------- TRACK DOWNLOAD WITH QUALITY & EMBEDDED METADATA ----------

let cachedFfmpeg: string | null | undefined = undefined;
let ffmpegDetectPromise: Promise<string | null> | null = null;
let lastFfmpegMissAt = 0;

function getWindowsFfmpegPaths(): string[] {
  const candidates: string[] = [];
  const localAppData = process.env.LOCALAPPDATA || '';
  const userProfile = process.env.USERPROFILE || '';
  const programData = process.env.ProgramData || 'C:\\ProgramData';
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR || '';
  const execDir = path.dirname(process.execPath);

  if (portableDir) candidates.push(path.join(portableDir, 'ffmpeg.exe'));
  candidates.push(path.join(execDir, 'ffmpeg.exe'));
  candidates.push(path.join(process.cwd(), 'ffmpeg.exe'));
  candidates.push(path.join(__dirname, 'ffmpeg.exe'));
  if (localAppData) {
    candidates.push(path.join(localAppData, 'Velo', 'ffmpeg.exe'));
    candidates.push(path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'));
  }
  if (userProfile) {
    candidates.push(path.join(userProfile, 'scoop', 'shims', 'ffmpeg.exe'));
    candidates.push(path.join(userProfile, 'bin', 'ffmpeg.exe'));
  }
  if (programData) {
    candidates.push(path.join(programData, 'chocolatey', 'bin', 'ffmpeg.exe'));
  }
  if (programFiles) {
    candidates.push(path.join(programFiles, 'ffmpeg', 'bin', 'ffmpeg.exe'));
  }
  return [...new Set(candidates)].filter((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
}

async function detectFfmpeg(): Promise<string | null> {
  if (cachedFfmpeg) return cachedFfmpeg;
  if (cachedFfmpeg === null && Date.now() - lastFfmpegMissAt < 20_000) return null;
  if (ffmpegDetectPromise) return ffmpegDetectPromise;

  const candidates = [...getWindowsFfmpegPaths(), 'ffmpeg', 'ffmpeg.exe'];
  ffmpegDetectPromise = (async () => {
    for (const bin of candidates) {
      const ok = await probeCommand(bin, ['-version'], 5000);
      if (ok) {
        cachedFfmpeg = bin;
        return bin;
      }
    }
    cachedFfmpeg = null;
    lastFfmpegMissAt = Date.now();
    return null;
  })().finally(() => {
    ffmpegDetectPromise = null;
  });
  return ffmpegDetectPromise;
}

function encodeSynchsafeInt(val: number): Buffer {
  return Buffer.from([
    (val >> 21) & 0x7f,
    (val >> 14) & 0x7f,
    (val >> 7) & 0x7f,
    val & 0x7f,
  ]);
}

function buildId3TextFrame(id: string, value: string): Buffer | null {
  const clean = value.trim();
  if (!clean) return null;
  const bom = Buffer.from([0xff, 0xfe]);
  const textBytes = Buffer.from(clean, 'utf16le');
  const payload = Buffer.concat([Buffer.from([0x01]), bom, textBytes]); // 0x01 = UTF-16 with BOM
  const header = Buffer.alloc(10);
  header.write(id, 0, 4, 'ascii');
  header.writeUInt32BE(payload.length, 4);
  header.writeUInt16BE(0, 8);
  return Buffer.concat([header, payload]);
}

function buildId3ApicFrame(imageBuf: Buffer, mimeType: string): Buffer {
  const safeMime = mimeType.toLowerCase().includes('png') ? 'image/png' : 'image/jpeg';
  const payload = Buffer.concat([
    Buffer.from([0x00]), // ISO-8859-1 encoding for mime/desc
    Buffer.from(safeMime, 'ascii'),
    Buffer.from([0x00]), // null terminator for mime
    Buffer.from([0x03]), // picture type: Front cover
    Buffer.from([0x00]), // empty description null terminator
    imageBuf,
  ]);
  const header = Buffer.alloc(10);
  header.write('APIC', 0, 4, 'ascii');
  header.writeUInt32BE(payload.length, 4);
  header.writeUInt16BE(0, 8);
  return Buffer.concat([header, payload]);
}

function stripExistingId3v2(buf: Buffer): Buffer {
  if (buf.length < 10 || buf.toString('ascii', 0, 3) !== 'ID3') return buf;
  const size =
    ((buf[6] & 0x7f) << 21) |
    ((buf[7] & 0x7f) << 14) |
    ((buf[8] & 0x7f) << 7) |
    (buf[9] & 0x7f);
  const offset = 10 + size;
  return offset < buf.length ? buf.subarray(offset) : buf;
}

function applyPureNodeId3v2(
  mp3Buf: Buffer,
  meta: { title: string; artist: string; album: string },
  cover?: { data: Buffer; mime: string } | null
): Buffer {
  const frames: Buffer[] = [];
  const tit2 = buildId3TextFrame('TIT2', meta.title);
  const tpe1 = buildId3TextFrame('TPE1', meta.artist);
  const talb = buildId3TextFrame('TALB', meta.album);
  if (tit2) frames.push(tit2);
  if (tpe1) frames.push(tpe1);
  if (talb) frames.push(talb);
  if (cover && cover.data.length > 0 && cover.data.length < 10 * 1024 * 1024) {
    frames.push(buildId3ApicFrame(cover.data, cover.mime));
  }
  if (frames.length === 0) return mp3Buf;
  const body = Buffer.concat(frames);
  const header = Buffer.alloc(10);
  header.write('ID3', 0, 3, 'ascii');
  header[3] = 3; // ID3v2.3
  header[4] = 0;
  header[5] = 0;
  encodeSynchsafeInt(body.length).copy(header, 6);
  return Buffer.concat([header, body, stripExistingId3v2(mp3Buf)]);
}

function sanitizeDownloadFilename(raw: string): string {
  return (
    raw
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'Velo Track'
  );
}

function toAsciiFallbackName(name: string): string {
  const ascii = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]+/g, '')
    .replace(/["\\]/g, '')
    .trim();
  return ascii || 'Velo Track';
}

async function fetchPublicBufferWithLimit(
  initialUrl: string,
  extraHeaders: Record<string, string>,
  maxBytes: number,
  timeoutMs: number
): Promise<{ data: Buffer; contentType: string }> {
  let targetUrl = initialUrl;
  let upstream: globalThis.Response | null = null;
  for (let i = 0; i < 4; i++) {
    await assertPublicHttpsUrl(targetUrl);
    const r = await fetchWithTimeout(
      targetUrl,
      { headers: { 'User-Agent': USER_AGENT, ...extraHeaders }, redirect: 'manual' },
      timeoutMs
    );
    if (r.status >= 300 && r.status < 400) {
      const location = r.headers.get('location');
      if (!location) break;
      targetUrl = new URL(location, targetUrl).toString();
      continue;
    }
    upstream = r;
    break;
  }
  if (!upstream || !upstream.ok) {
    throw new Error(`Upstream request failed (${upstream?.status || 'no response'})`);
  }
  const declaredLen = Number(upstream.headers.get('content-length') || 0);
  if (declaredLen > maxBytes) {
    throw new Error('File exceeds size limit');
  }
  const reader = upstream.body?.getReader();
  if (!reader) throw new Error('Empty upstream response');
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await readWithInactivityTimeout(reader, timeoutMs);
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        reader.cancel().catch(() => {});
        throw new Error('File exceeds size limit');
      }
      chunks.push(Buffer.from(value));
    }
  }
  return {
    data: Buffer.concat(chunks),
    contentType: upstream.headers.get('content-type') || 'application/octet-stream',
  };
}

function runFfmpeg(bin: string, args: string[], timeoutMs = 120_000): Promise<void> {
  return new Promise((resolve, reject) => {
    let stderr = '';
    let settled = false;
    const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        reject(new Error('Audio conversion timed out'));
      }
    }, timeoutMs);
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 2500) stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      if (code === 0) resolve();
      else reject(new Error(stderr.trim().slice(-300) || `ffmpeg exited with code ${code}`));
    });
  });
}

function unwrapCoverUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/image-proxy?')) {
    try {
      const parsed = new URL(trimmed, 'http://localhost');
      const inner = parsed.searchParams.get('url');
      return inner && inner.startsWith('https://') ? inner : null;
    } catch {
      return null;
    }
  }
  return trimmed.startsWith('https://') ? trimmed : null;
}

const DOWNLOAD_PROFILES: Record<
  string,
  { ext: string; mime: string; codecArgs: string[]; supportsAttachedPic: boolean }
> = {
  'mp3-320': {
    ext: 'mp3',
    mime: 'audio/mpeg',
    codecArgs: ['-c:a', 'libmp3lame', '-b:a', '320k', '-id3v2_version', '3'],
    supportsAttachedPic: true,
  },
  'mp3-192': {
    ext: 'mp3',
    mime: 'audio/mpeg',
    codecArgs: ['-c:a', 'libmp3lame', '-b:a', '192k', '-id3v2_version', '3'],
    supportsAttachedPic: true,
  },
  'mp3-128': {
    ext: 'mp3',
    mime: 'audio/mpeg',
    codecArgs: ['-c:a', 'libmp3lame', '-b:a', '128k', '-id3v2_version', '3'],
    supportsAttachedPic: true,
  },
  'm4a-256': {
    ext: 'm4a',
    mime: 'audio/mp4',
    codecArgs: ['-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart'],
    supportsAttachedPic: true,
  },
  flac: {
    ext: 'flac',
    mime: 'audio/flac',
    codecArgs: ['-c:a', 'flac', '-compression_level', '5'],
    supportsAttachedPic: true,
  },
};

app.post('/api/download-track', async (req: Request, res: Response) => {
  const body = (req.body || {}) as {
    youtubeId?: string;
    audiusId?: string;
    soundcloudId?: string;
    previewUrl?: string;
    title?: string;
    artist?: string;
    album?: string;
    coverUrl?: string;
    quality?: string;
  };

  const qualityKey =
    typeof body.quality === 'string' && Object.prototype.hasOwnProperty.call(DOWNLOAD_PROFILES, body.quality)
      ? body.quality
      : 'mp3-320';
  const profile = DOWNLOAD_PROFILES[qualityKey];

  const title = String(body.title || 'Unknown Title').trim().slice(0, 200);
  const artist = String(body.artist || 'Unknown Artist').trim().slice(0, 200);
  const album = String(body.album || '').trim().slice(0, 200);

  const youtubeId =
    typeof body.youtubeId === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(body.youtubeId)
      ? body.youtubeId
      : null;
  const audiusId =
    typeof body.audiusId === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(body.audiusId)
      ? body.audiusId
      : null;
  const soundcloudId =
    typeof body.soundcloudId === 'string' && /^\d{1,20}$/.test(body.soundcloudId)
      ? body.soundcloudId
      : null;
  const previewUrl =
    typeof body.previewUrl === 'string' && body.previewUrl.startsWith('https://')
      ? body.previewUrl
      : null;

  if (!youtubeId && !audiusId && !soundcloudId && !previewUrl) {
    res.status(400).json({ error: 'No downloadable audio source found for this track.' });
    return;
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'velo-dl-'));
  const cleanup = () => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  };

  try {
    const ffmpegBin = await detectFfmpeg();
    let inputPath: string | null = null;
    let inputUrl: string | null = null;
    let inputMime = 'audio/mpeg';

    // 1. Resolve and download cover art (best-effort)
    let coverData: { data: Buffer; mime: string } | null = null;
    let coverPath: string | null = null;
    const resolvedCoverUrl = typeof body.coverUrl === 'string' ? unwrapCoverUrl(body.coverUrl) : null;
    if (resolvedCoverUrl) {
      try {
        const fetched = await fetchPublicBufferWithLimit(resolvedCoverUrl, {}, 10 * 1024 * 1024, 9000);
        if (fetched.contentType.toLowerCase().startsWith('image/')) {
          coverData = { data: fetched.data, mime: fetched.contentType };
          const imgExt = fetched.contentType.includes('png')
            ? '.png'
            : fetched.contentType.includes('webp')
              ? '.webp'
              : '.jpg';
          coverPath = path.join(tempDir, `cover${imgExt}`);
          fs.writeFileSync(coverPath, fetched.data);
        }
      } catch {
        coverData = null;
        coverPath = null;
      }
    }

    // 2. Resolve audio source
    const MAX_AUDIO_BYTES = 100 * 1024 * 1024;
    if (youtubeId) {
      const cachedFile = getValidCachedYtFile(youtubeId);
      if (cachedFile) {
        inputPath = cachedFile.filePath;
        inputMime = cachedFile.mimeType;
      } else {
        let resolved = await resolveYouTubeAudioNative(youtubeId, undefined, false).then((r) => r.audio);
        if (!resolved) {
          const ytDlp = await detectYtDlp();
          if (ytDlp) {
            resolved = await resolveYouTubeAudioViaYtDlp(ytDlp, youtubeId).catch(() => null);
          }
        }
        if (!resolved?.url) {
          throw new Error('Could not resolve YouTube audio stream for download.');
        }
        const dl = await fetchPublicBufferWithLimit(resolved.url, resolved.headers || {}, MAX_AUDIO_BYTES, 45_000);
        inputMime = resolved.mimeType || dl.contentType;
        const ext = inputMime.includes('webm') ? '.webm' : inputMime.includes('mp4') ? '.m4a' : '.mp3';
        inputPath = path.join(tempDir, `input${ext}`);
        fs.writeFileSync(inputPath, dl.data);
      }
    } else if (audiusId) {
      const host = await getAudiusHost();
      const streamUrl = `${host}/v1/tracks/${encodeURIComponent(audiusId)}/stream?app_name=VeloPlayer`;
      const dl = await fetchPublicBufferWithLimit(streamUrl, {}, MAX_AUDIO_BYTES, 45_000);
      inputMime = dl.contentType;
      const ext = inputMime.includes('mp4') ? '.m4a' : inputMime.includes('flac') ? '.flac' : '.mp3';
      inputPath = path.join(tempDir, `input${ext}`);
      fs.writeFileSync(inputPath, dl.data);
    } else if (soundcloudId) {
      let clientId = await getSoundCloudClientId(false);
      if (!clientId) throw new Error('SoundCloud unavailable');
      let metaRes = await fetchWithTimeout(
        `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(soundcloudId)}?client_id=${encodeURIComponent(clientId)}`,
        {},
        8000
      );
      if (metaRes.status === 401 || metaRes.status === 403) {
        clientId = await getSoundCloudClientId(true);
        if (!clientId) throw new Error('SoundCloud unavailable');
        metaRes = await fetchWithTimeout(
          `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(soundcloudId)}?client_id=${encodeURIComponent(clientId)}`,
          {},
          8000
        );
      }
      if (!metaRes.ok) throw new Error('SoundCloud metadata unavailable');
      const scTrack = (await metaRes.json()) as SoundCloudRawTrack;
      const transcodings = scTrack.media?.transcodings || [];
      const progressive = transcodings.find(
        (tr) => !tr.snipped && tr.url && tr.format?.protocol === 'progressive'
      );
      const hls =
        transcodings.find(
          (tr) => !tr.snipped && tr.url && tr.format?.protocol === 'hls' && tr.format?.mime_type?.includes('mp4')
        ) || transcodings.find((tr) => tr.url && tr.format?.protocol === 'hls');

      const chosen = progressive || hls;
      if (!chosen?.url) throw new Error('No SoundCloud stream available.');
      const transUrl = new URL(chosen.url);
      transUrl.searchParams.set('client_id', clientId);
      if (scTrack.track_authorization) {
        transUrl.searchParams.set('track_authorization', scTrack.track_authorization);
      }
      const streamRes = await fetchWithTimeout(transUrl.toString(), {}, 8000);
      if (!streamRes.ok) throw new Error('SoundCloud stream resolution failed.');
      const streamJson = (await streamRes.json()) as { url?: string };
      if (!streamJson.url || !streamJson.url.startsWith('https://')) {
        throw new Error('Invalid SoundCloud stream URL.');
      }
      await assertPublicHttpsUrl(streamJson.url);

      if (progressive) {
        const dl = await fetchPublicBufferWithLimit(streamJson.url, {}, MAX_AUDIO_BYTES, 45_000);
        inputMime = dl.contentType;
        inputPath = path.join(tempDir, 'input.mp3');
        fs.writeFileSync(inputPath, dl.data);
      } else if (ffmpegBin) {
        inputUrl = streamJson.url;
      } else {
        throw new Error('ffmpeg is required to download SoundCloud HLS streams.');
      }
    } else if (previewUrl) {
      const dl = await fetchPublicBufferWithLimit(previewUrl, {}, MAX_AUDIO_BYTES, 30_000);
      inputMime = dl.contentType;
      const ext = inputMime.includes('mp4') ? '.m4a' : inputMime.includes('webm') ? '.webm' : '.mp3';
      inputPath = path.join(tempDir, `input${ext}`);
      fs.writeFileSync(inputPath, dl.data);
    }

    const baseName = sanitizeDownloadFilename(album ? `${artist} - ${title}` : `${artist} - ${title}`);
    let outBuffer: Buffer;
    let outExt = profile.ext;
    let outMime = profile.mime;

    if (ffmpegBin && (inputPath || inputUrl)) {
      const sourceArg = inputPath || inputUrl!;
      const outputPath = path.join(tempDir, `output.${profile.ext}`);
      const metaArgs = [
        '-metadata', `title=${title}`,
        '-metadata', `artist=${artist}`,
        ...(album ? ['-metadata', `album=${album}`] : []),
      ];

      let convertedWithCover = false;
      if (coverPath && profile.supportsAttachedPic) {
        const coverArgs =
          profile.ext === 'mp3'
            ? [
                '-y', '-i', sourceArg, '-i', coverPath,
                '-map', '0:a:0', '-map', '1:0',
                ...profile.codecArgs,
                '-c:v', 'mjpeg',
                '-metadata:s:v', 'title=Album cover',
                '-metadata:s:v', 'comment=Cover (front)',
                ...metaArgs,
                outputPath,
              ]
            : [
                '-y', '-i', sourceArg, '-i', coverPath,
                '-map', '0:a:0', '-map', '1:0',
                ...profile.codecArgs,
                '-c:v', 'mjpeg',
                '-disposition:v:0', 'attached_pic',
                ...metaArgs,
                outputPath,
              ];
        try {
          await runFfmpeg(ffmpegBin, coverArgs);
          convertedWithCover = true;
        } catch {
          convertedWithCover = false;
        }
      }

      if (!convertedWithCover) {
        const audioOnlyArgs = [
          '-y', '-i', sourceArg,
          '-map', '0:a:0',
          ...profile.codecArgs,
          ...metaArgs,
          outputPath,
        ];
        await runFfmpeg(ffmpegBin, audioOnlyArgs);
      }

      outBuffer = fs.readFileSync(outputPath);
    } else if (inputPath) {
      // No ffmpeg installed: deliver original stream (with pure-Node ID3v2.3 tags + cover when MP3)
      const rawBuf = fs.readFileSync(inputPath);
      if (inputMime.includes('mpeg') || inputMime.includes('mp3') || inputPath.endsWith('.mp3')) {
        outBuffer = applyPureNodeId3v2(rawBuf, { title, artist, album }, coverData);
        outExt = 'mp3';
        outMime = 'audio/mpeg';
      } else {
        outBuffer = rawBuf;
        outExt = inputMime.includes('webm') ? 'webm' : 'm4a';
        outMime = inputMime.includes('webm') ? 'audio/webm' : 'audio/mp4';
      }
    } else {
      throw new Error('Could not prepare audio file for download.');
    }

    const fullName = `${baseName}.${outExt}`;
    const asciiName = `${toAsciiFallbackName(baseName)}.${outExt}`;
    res.setHeader('Content-Type', outMime);
    res.setHeader('Content-Length', String(outBuffer.length));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fullName)}`
    );
    res.setHeader('X-Velo-Format', outExt);
    res.end(outBuffer);
  } catch (err) {
    console.error('Download track error:', err);
    if (!res.headersSent) {
      const msg = err instanceof Error ? err.message : 'Download failed';
      res.status(502).json({ error: msg });
    }
  } finally {
    cleanup();
  }
});

// ---------- STATIC / VITE INTEGRATION ----------

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          index: false,
          maxAge: '1h',
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('.html')) {
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            }
          },
        })
      );
      app.get('*', (_req: Request, res: Response) => {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        fs.readFile(indexHtmlPath, 'utf8', (err, html) => {
          if (err) {
            res.status(500).send(`Failed to read index.html: ${err.message}`);
            return;
          }
          res.type('html').send(html);
        });
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Velo server running on http://localhost:${PORT}`);
    // Pre-warm yt-dlp, native InnerTube, and SoundCloud client detection off the critical path
    detectYtDlp().catch(() => {});
    probeNativeYouTubeAudio().catch(() => {});
    getSoundCloudClientId(false).catch(() => {});
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
