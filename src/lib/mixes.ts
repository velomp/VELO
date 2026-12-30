import type { Artist, Playlist, Track } from '../types/music';
import type { ListeningEntry } from './storage';
import { areSameTrack, pickPreferredTrack } from './artists';

export interface DailyMixPalette {
  bgFrom: string;
  bgTo: string;
  dotColor: string;
  accentHex: string;
}

export interface DailyMix extends Playlist {
  index: number; // 1..6
  subtitle: string;
  leadArtwork: string;
  palette: DailyMixPalette;
  isDailyMix: true;
}

export const DAILY_MIX_PALETTES: DailyMixPalette[] = [
  { bgFrom: '#202437', bgTo: '#131624', dotColor: '#b7c7ff', accentHex: '#7e93ff' }, // Slate Indigo
  { bgFrom: '#604b0e', bgTo: '#241c06', dotColor: '#f5d259', accentHex: '#e0b733' }, // Warm Gold
  { bgFrom: '#4f2431', bgTo: '#1f0e15', dotColor: '#f0b8c9', accentHex: '#d47493' }, // Dusty Rose
  { bgFrom: '#2a2a2f', bgTo: '#111114', dotColor: '#d7d7de', accentHex: '#a4a4b0' }, // Silver Charcoal
  { bgFrom: '#4f2f1c', bgTo: '#1e120b', dotColor: '#e9b68e', accentHex: '#c87e4b' }, // Warm Umber
  { bgFrom: '#541441', bgTo: '#1f0719', dotColor: '#ec9bd5', accentHex: '#c950a6' }, // Deep Plum
];

interface WeightedTrack {
  track: Track;
  weight: number;
  artistKey: string;
  genreKey: string;
}

function normKey(raw: string | undefined): string {
  return (raw || '')
    .toLowerCase()
    .replace(/\s*\((?:feat|ft)\.?[^)]*\)/gi, '')
    .replace(/\s+(?:feat|ft|featuring)\.?.*$/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function primaryArtist(artist: string): string {
  return artist.split(/\s*(?:,|&|\/|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)[0]?.trim() || artist;
}

function formatMixSubtitle(tracks: Track[], fallbackGenre?: string): string {
  const counts = new Map<string, { label: string; count: number }>();
  for (const t of tracks) {
    const label = primaryArtist(t.artist || '');
    const key = normKey(label);
    if (!key || key === 'local library' || key === 'youtube' || key === 'unknown') continue;
    const prev = counts.get(key);
    if (prev) prev.count += 1;
    else counts.set(key, { label, count: 1 });
  }
  const topArtists = [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((a) => a.label);

  if (topArtists.length > 0) {
    return topArtists.join(', ');
  }
  if (fallbackGenre) {
    return fallbackGenre;
  }
  return 'Mixed selection';
}

function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let s = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * Generates 6 distinct Daily Mixes from real user listening history, saved songs,
 * saved artists, playlists, and local tracks — falling back cleanly to live catalog
 * tracks when a user's library is still new.
 */
export function buildDailyMixes(input: {
  history: ListeningEntry[];
  savedSongs: Track[];
  savedArtists: Artist[];
  playlists: Playlist[];
  localTracks: Track[];
  fallbackTracks: Track[];
}): DailyMix[] {
  const { history, savedSongs, savedArtists, playlists, localTracks, fallbackTracks } = input;
  const now = Date.now();
  const trackMap = new Map<string, WeightedTrack>();
  const artistScores = new Map<string, { label: string; score: number }>();
  const genreScores = new Map<string, { label: string; score: number }>();

  const boostArtist = (artistName: string | undefined, amount: number) => {
    const label = primaryArtist(artistName || '');
    const key = normKey(label);
    if (!key || key === 'local library' || key === 'unknown' || key === 'youtube') return;
    const prev = artistScores.get(key);
    if (prev) prev.score += amount;
    else artistScores.set(key, { label, score: amount });
  };

  const boostGenre = (genreName: string | undefined, amount: number) => {
    const clean = (genreName || '').trim();
    const key = normKey(clean);
    if (!key || key === 'music' || key === 'soundcloud' || key === 'audius') return;
    const prev = genreScores.get(key);
    if (prev) prev.score += amount;
    else genreScores.set(key, { label: clean, score: amount });
  };

  const addTrack = (track: Track, weight: number, fromUserLibrary: boolean) => {
    if (!track || !track.id) return;
    const aKey = normKey(primaryArtist(track.artist));
    const gKey = normKey(track.genre);
    let existing = trackMap.get(track.id);
    if (!existing) {
      for (const candidate of trackMap.values()) {
        if (areSameTrack(candidate.track, track)) {
          existing = candidate;
          break;
        }
      }
    }
    if (existing) {
      existing.weight += weight;
      existing.track = pickPreferredTrack(existing.track, track);
    } else {
      trackMap.set(track.id, { track, weight, artistKey: aKey, genreKey: gKey });
    }
    if (fromUserLibrary) {
      boostArtist(track.artist, weight);
      boostGenre(track.genre, weight * 0.85);
    }
  };

  // 1. Most-played listening history (strongest taste signal)
  for (const entry of history) {
    const daysAgo = Math.max(0, (now - entry.lastPlayedAt) / (1000 * 60 * 60 * 24));
    const recencyBoost = Math.max(0.5, 3 - daysAgo * 0.15);
    const w = entry.playCount * 3.2 + recencyBoost;
    addTrack(entry.track, w, true);
  }

  // 2. Saved / liked songs
  for (const song of savedSongs) {
    addTrack(song, 2.8, true);
  }

  // 3. Playlist tracks
  for (const pl of playlists) {
    for (const t of pl.tracks) {
      addTrack(t, 2.0, true);
    }
  }

  // 4. Saved artists boost
  for (const artist of savedArtists) {
    boostArtist(artist.name, 4.0);
    boostGenre(artist.genre, 2.0);
  }

  // 5. Local tracks
  for (const lt of localTracks) {
    addTrack(lt, 1.2, true);
  }

  // 6. Live catalog tracks (used strictly to flesh out mixes when user library is sparse)
  const fallbackPool: Track[] = [];
  const seenFallback = new Set<string>();
  for (const ft of fallbackTracks) {
    if (!ft || !ft.id || seenFallback.has(ft.id)) continue;
    seenFallback.add(ft.id);
    fallbackPool.push(ft);
    const hasSame = [...trackMap.values()].some((w) => areSameTrack(w.track, ft));
    if (!hasSame) {
      trackMap.set(ft.id, {
        track: ft,
        weight: 0.2,
        artistKey: normKey(primaryArtist(ft.artist)),
        genreKey: normKey(ft.genre),
      });
    }
  }

  const allWeighted = [...trackMap.values()].sort((a, b) => b.weight - a.weight);
  const topArtists = [...artistScores.entries()].sort((a, b) => b[1].score - a[1].score);
  const topGenres = [...genreScores.entries()].sort((a, b) => b[1].score - a[1].score);

  // If the user has few personal signals yet, group the real live pool by genre/artist too
  if (topArtists.length < 4) {
    const fallbackArtistCounts = new Map<string, { label: string; score: number }>();
    for (const ft of fallbackPool) {
      const label = primaryArtist(ft.artist);
      const key = normKey(label);
      if (!key) continue;
      const prev = fallbackArtistCounts.get(key);
      if (prev) prev.score += 1;
      else fallbackArtistCounts.set(key, { label, score: 1 });
    }
    for (const [k, v] of [...fallbackArtistCounts.entries()].sort((a, b) => b[1].score - a[1].score)) {
      if (!artistScores.has(k)) {
        topArtists.push([k, v]);
      }
    }
  }

  if (topGenres.length < 3) {
    const fallbackGenreCounts = new Map<string, { label: string; score: number }>();
    for (const ft of fallbackPool) {
      const clean = (ft.genre || '').trim();
      const key = normKey(clean);
      if (!key || key === 'music' || key === 'soundcloud' || key === 'audius') continue;
      const prev = fallbackGenreCounts.get(key);
      if (prev) prev.score += 1;
      else fallbackGenreCounts.set(key, { label: clean, score: 1 });
    }
    for (const [k, v] of [...fallbackGenreCounts.entries()].sort((a, b) => b[1].score - a[1].score)) {
      if (!genreScores.has(k)) {
        topGenres.push([k, v]);
      }
    }
  }

  const MAX_TRACKS = 18;
  const mixes: DailyMix[] = [];
  const primaryLeadUsed = new Set<string>();
  const daySeed = Math.floor(now / (1000 * 60 * 60 * 24));

  for (let i = 0; i < 6; i++) {
    const mixNum = i + 1;
    const palette = DAILY_MIX_PALETTES[i % DAILY_MIX_PALETTES.length];
    const picked: Track[] = [];
    const pickedIds = new Set<string>();
    let focusLabel = '';

    const pushUnique = (t: Track) => {
      if (pickedIds.has(t.id) || picked.length >= MAX_TRACKS) return;
      if (picked.some((p) => areSameTrack(p, t))) return;
      pickedIds.add(t.id);
      picked.push(t);
    };

    if (i === 0) {
      // Mix 1: Top most-played songs + #1 favorite artist
      const anchorArtist = topArtists[0]?.[0];
      for (const wt of allWeighted) {
        if (wt.weight >= 1 && (!anchorArtist || wt.artistKey === anchorArtist)) {
          pushUnique(wt.track);
        }
      }
      for (const wt of allWeighted) {
        if (wt.weight >= 1) pushUnique(wt.track);
      }
    } else if (i >= 1 && i <= 3) {
      // Mixes 2–4: Distinct artist clusters ranked by listening affinity
      const artistEntry = topArtists[i - 1] || topArtists[i];
      const targetArtistKey = i === 1 ? topArtists[1]?.[0] : i === 2 ? topArtists[2]?.[0] : topArtists[3]?.[0];
      const targetGenre = topGenres[(i - 1) % Math.max(1, topGenres.length)]?.[0];
      focusLabel = artistEntry?.[1].label || '';

      if (targetArtistKey) {
        for (const wt of allWeighted) {
          if (wt.artistKey === targetArtistKey) pushUnique(wt.track);
        }
      }
      if (targetGenre) {
        for (const wt of allWeighted) {
          if (wt.genreKey && wt.genreKey === targetGenre) pushUnique(wt.track);
        }
      }
    } else if (i === 4) {
      // Mix 5: Genre focus / saved favorites rotation
      const genreEntry = topGenres[0];
      focusLabel = genreEntry?.[1].label || '';
      if (genreEntry) {
        for (const wt of allWeighted) {
          if (wt.genreKey === genreEntry[0]) pushUnique(wt.track);
        }
      }
      for (const wt of deterministicShuffle(
        allWeighted.filter((w) => w.weight >= 1.5),
        daySeed + 55
      )) {
        pushUnique(wt.track);
      }
    } else {
      // Mix 6: Fresh blend across user's secondary genres, artists & live discoveries
      const genreEntry = topGenres[1] || topGenres[0];
      focusLabel = genreEntry?.[1].label || '';
      if (genreEntry) {
        for (const wt of allWeighted) {
          if (wt.genreKey === genreEntry[0]) pushUnique(wt.track);
        }
      }
      const rotated = deterministicShuffle(allWeighted, daySeed + 99);
      for (const wt of rotated) {
        pushUnique(wt.track);
      }
    }

    // Pad with varied tracks from weighted pool / live fallback so every mix has rich playable depth
    const pool = deterministicShuffle(allWeighted, daySeed + mixNum * 131);
    for (const wt of pool) {
      if (picked.length >= Math.min(12, allWeighted.length)) break;
      pushUnique(wt.track);
    }

    // Choose a distinct lead artwork per mix so the 6 cards look visually varied
    let leadArtwork = '';
    for (const t of picked) {
      if (t.artwork && !primaryLeadUsed.has(t.artwork)) {
        leadArtwork = t.artwork;
        primaryLeadUsed.add(t.artwork);
        break;
      }
    }
    if (!leadArtwork) {
      leadArtwork = picked.find((t) => Boolean(t.artwork))?.artwork || '';
    }

    const subtitle = formatMixSubtitle(picked, focusLabel);

    mixes.push({
      id: `mix_${mixNum}`,
      index: mixNum,
      name: `Daily Mix ${mixNum}`,
      description: subtitle,
      subtitle,
      artwork: leadArtwork || undefined,
      leadArtwork,
      accentColor: palette.accentHex,
      palette,
      tracks: picked,
      createdAt: now,
      updatedAt: now,
      isDailyMix: true,
    });
  }

  return mixes;
}
