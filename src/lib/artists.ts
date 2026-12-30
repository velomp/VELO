const PROTECTED_ARTIST_NAMES = new Set([
  'tyler, the creator',
  'earth, wind & fire',
  'crosby, stills & nash',
  'crosby, stills, nash & young',
  'emerson, lake & palmer',
  'blood, sweat & tears',
  'peter, paul & mary',
  'simon & garfunkel',
  'hall & oates',
  'daryl hall & john oates',
  'florence + the machine',
  'florence & the machine',
  'mumford & sons',
  'brooks & dunn',
  'dan + shay',
  'chase & status',
  'above & beyond',
  'angus & julia stone',
  'ike & tina turner',
  'sonny & cher',
  'kool & the gang',
  'tom petty & the heartbreakers',
  'nick cave & the bad seeds',
  'bob marley & the wailers',
  'huey lewis & the news',
  'gloria estefan & miami sound machine',
  'sly & the family stone',
  'captain & tennille',
  'loggins & messina',
  'peaches & herb',
  'sam & dave',
  'ashford & simpson',
  'tegan & sara',
  'brooks & dunn',
  'sunn o)))',
  'kiki & herb',
  'tame impala',
  'sigur ros',
  'foster the people',
  'portugal. the man',
]);

const NOISE_ARTISTS = new Set([
  '',
  'unknown',
  'unknown artist',
  'various artists',
  'youtube',
  'soundcloud',
  'audius',
  'local library',
]);

/**
 * Splits multi-artist credit strings like "Ektor, DJ Wich", "A & B", or "Artist feat. Guest"
 * into individual artist names while preserving well-known band names that contain commas or "&".
 */
export function splitArtistNames(raw: string): string[] {
  const cleaned = (raw || '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  const lower = cleaned.toLowerCase();
  if (NOISE_ARTISTS.has(lower)) return [];
  if (PROTECTED_ARTIST_NAMES.has(lower)) return [cleaned];

  // Temporarily shield protected names embedded inside longer collaboration strings
  let working = cleaned;
  const placeholders: string[] = [];
  for (const name of PROTECTED_ARTIST_NAMES) {
    if (!name.includes(',') && !name.includes('&') && !name.includes('+')) continue;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    working = working.replace(regex, (match) => {
      const token = `__ARTIST_KEEP_${placeholders.length}__`;
      placeholders.push(match);
      return token;
    });
  }

  // Split on standard collaboration separators
  const parts = working
    .split(/\s*(?:,|;|\bfeat\.?|\bft\.?|\bfeaturing\b|\bwith\b|\bprod\.?(?:\s+by)?)\s*|\s+(?:&|\+|\/|×|x)\s+/gi)
    .map((part) => {
      let restored = part.trim().replace(/^[,;&/+·•–—-]+|[,;&/+·•–—-]+$/g, '').trim();
      restored = restored.replace(/__ARTIST_KEEP_(\d+)__/g, (_m, idx) => placeholders[Number(idx)] || '');
      return restored.replace(/\s+/g, ' ').trim();
    })
    .filter((name) => name.length > 0 && !NOISE_ARTISTS.has(name.toLowerCase()));

  // Deduplicate case-insensitively while keeping first seen casing
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const name of parts) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(name);
  }

  return unique;
}

function stripDiacritics(input: string): string {
  return (input || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeMatchText(input: string): string {
  return stripDiacritics(input)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeArtistToken(raw: string): string {
  let text = stripDiacritics(raw)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Strip common YouTube channel/label suffixes ("Rest Official" -> "rest", "DrakeVEVO" -> "drake")
  text = text
    .replace(/vevo$/i, '')
    .replace(/\s+(?:official|vevo|topic|music|tv|channel|records|recordings)$/i, '')
    .trim();
  return text;
}

function cleanSongTitleForIdentity(rawTitle: string, rawArtist: string): {
  titleKey: string;
  extraArtists: string[];
} {
  let working = (rawTitle || '').trim();
  const extraArtists: string[] = [];

  // Strip "Artist - Title" prefix commonly added on YouTube / local filenames
  const dashMatch = working.match(/^(.{2,60}?)\s+[-–—]\s+(.{2,})$/);
  if (dashMatch) {
    const prefix = dashMatch[1].trim();
    const rest = dashMatch[2].trim();
    const prefixNorm = normalizeMatchText(prefix);
    const artistTokens = splitArtistNames(rawArtist)
      .map((a) => normalizeMatchText(a))
      .filter((a) => a.length >= 2);
    const prefixMatchesArtist =
      prefixNorm.length >= 2 &&
      artistTokens.some((a) => prefixNorm.includes(a) || a.includes(prefixNorm));
    if (prefixMatchesArtist) {
      extraArtists.push(...splitArtistNames(prefix));
      working = rest;
    }
  }

  // Strip benign media tags while keeping real version qualifiers (remix, live, acoustic, etc.)
  working = working
    .replace(/\s*[\(\[]\s*(?:official(?:\s+music)?\s*(?:video|audio|visualizer)?|music\s+video|lyric(?:s|\s+video)?|audio|hd|4k|hq|explicit|clean(?:\s+version)?|single(?:\s+version)?|album\s+version)\s*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring|prod\.?(?:\s+by)?)\s+[^\)\]]+[\)\]]/gi, '')
    .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i, '')
    .trim();

  return {
    titleKey: normalizeMatchText(working || rawTitle),
    extraArtists,
  };
}

export function extractTrackIdentity(track: {
  id?: string;
  title?: string;
  artist?: string;
  duration?: number;
  youtubeId?: string;
}): {
  titleKey: string;
  artistKeys: string[];
  duration: number;
} {
  const { titleKey, extraArtists } = cleanSongTitleForIdentity(
    track.title || '',
    track.artist || ''
  );
  const combinedArtists = [...splitArtistNames(track.artist || ''), ...extraArtists];
  const seen = new Set<string>();
  const artistKeys: string[] = [];
  for (const name of combinedArtists) {
    const norm = normalizeArtistToken(name);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    artistKeys.push(norm);
  }
  artistKeys.sort();
  return {
    titleKey,
    artistKeys,
    duration: Number(track.duration) || 0,
  };
}

/**
 * Determines whether two Track items represent the same song across different sources
 * (e.g. Spotify "Rest, DJ Wich" vs YouTube Music "Rest & DJ Wich").
 */
export function areSameTrack(
  a: { id?: string; title?: string; artist?: string; duration?: number; youtubeId?: string } | null | undefined,
  b: { id?: string; title?: string; artist?: string; duration?: number; youtubeId?: string } | null | undefined
): boolean {
  if (!a || !b) return false;
  if (a.id && b.id && a.id === b.id) return true;
  if (a.youtubeId && b.youtubeId && a.youtubeId === b.youtubeId) return true;

  const idA = extractTrackIdentity(a);
  const idB = extractTrackIdentity(b);
  if (!idA.titleKey || idA.titleKey !== idB.titleKey) return false;

  if (idA.duration > 35 && idB.duration > 35 && Math.abs(idA.duration - idB.duration) > 18) {
    return false;
  }

  if (idA.artistKeys.length === 0 || idB.artistKeys.length === 0) {
    return idA.artistKeys.length === idB.artistKeys.length;
  }

  // Exact artist set match or clean subset/superset overlap (e.g. single primary vs full feat. credit)
  const setB = new Set(idB.artistKeys);
  const allAInB = idA.artistKeys.every((k) => setB.has(k));
  if (allAInB) return true;

  const setA = new Set(idA.artistKeys);
  return idB.artistKeys.every((k) => setA.has(k));
}

const SOURCE_PRIORITY: Record<string, number> = {
  spotify: 6,
  local: 5,
  itunes: 4,
  ytmusic: 3,
  audius: 2,
  youtube: 1,
  soundcloud: 0,
};

export function getTrackSourcePriority(source?: string): number {
  return SOURCE_PRIORITY[source || ''] ?? 0;
}

/**
 * When two entries represent the same track across platforms, always prefer Spotify
 * (then local, catalog, YouTube Music, Audius, YouTube) while preserving artwork.
 */
export function pickPreferredTrack<T extends { source?: string; artwork?: string; duration?: number }>(
  a: T,
  b: T
): T {
  const pa = getTrackSourcePriority(a.source);
  const pb = getTrackSourcePriority(b.source);
  const winner = pa >= pb ? a : b;
  const fallback = winner === a ? b : a;
  if (!winner.artwork && fallback.artwork) {
    return { ...winner, artwork: fallback.artwork };
  }
  return winner;
}

/**
 * Deduplicates a list of tracks by canonical song identity, optionally excluding tracks
 * already present in a higher-priority list (e.g. Spotify results shown earlier).
 */
export function dedupeTrackList<
  T extends { id?: string; title?: string; artist?: string; duration?: number; youtubeId?: string; source?: string; artwork?: string }
>(tracks: T[], alreadyShown: T[] = []): T[] {
  const kept: T[] = [];
  for (const track of tracks) {
    if (!track?.id) continue;
    if (alreadyShown.some((other) => areSameTrack(other, track))) continue;
    if (kept.some((other) => areSameTrack(other, track))) continue;
    kept.push(track);
  }
  return kept;
}


