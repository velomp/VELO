export type TrackSource = 'audius' | 'itunes' | 'spotify' | 'youtube' | 'ytmusic' | 'soundcloud' | 'local';

export interface Track {
  id: string;
  title: string;
  artist: string;
  artistId?: string;
  album: string;
  albumId?: string;
  artwork: string;
  duration: number;
  source: TrackSource;
  streamUrl?: string;
  previewUrl?: string;
  youtubeId?: string;
  soundcloudId?: string;
  year?: string;
  genre?: string;
  playCount?: number;
  isFullStream: boolean;
  previewFallback?: boolean;
  addedAt?: number;
  fileSize?: number;
  fileType?: string;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  artistId?: string;
  artwork: string;
  year?: string;
  genre?: string;
  trackCount?: number;
  source: 'itunes' | 'spotify';
  savedAt?: number;
}

export interface Artist {
  id: string;
  name: string;
  genre?: string;
  artwork?: string;
  source: 'itunes' | 'audius' | 'spotify';
  savedAt?: number;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  artwork?: string;
  accentColor?: string;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
  isYouTubeImport?: boolean;
  youtubePlaylistId?: string;
  youtubeAuthor?: string;
}

export type LyricsSourceId = 'auto' | 'lrclib' | 'genius' | 'karaoketexty';

export interface LyricLine {
  time: number; // seconds, or -1 if unsynced
  text: string;
}

export interface LyricsData {
  source: 'lrclib' | 'genius' | 'karaoketexty' | 'custom';
  sourceUrl?: string;
  matchedTitle: string;
  matchedArtist: string;
  synced: boolean;
  lines: LyricLine[];
  plainLyrics: string;
  rawLrc?: string;
}

export type VisualizerStyle = 'bars' | 'orb' | 'wave' | 'particles' | 'oscilloscope';
export type VisualizerColorMode = 'accent' | 'cover' | 'mono' | 'spectrum';

export type BackgroundMode = 'cover' | 'wallpaper' | 'custom' | 'gradient' | 'solid';
export type GlassMode = 'dark' | 'light';
export type FontPairing =
  | 'modern'
  | 'geometric'
  | 'editorial'
  | 'grotesk'
  | 'inter'
  | 'rounded'
  | 'serif'
  | 'mono'
  | 'custom';
export type NavigationStyle = 'sidebar' | 'menu';
export type CornerStyle = 'round' | 'squircle';
export type AppLanguage = 'en' | 'cs';

export interface ThemeSettings {
  language: AppLanguage;
  accentColor: string;
  accentFromCover?: boolean;
  logoColor: string;
  logoFromCover?: boolean;
  glassMode: GlassMode;
  backgroundMode: BackgroundMode;
  ambientCoverWarp: boolean;
  navigationStyle: NavigationStyle;
  wallpaperId: string;
  gradientStart: string;
  gradientEnd: string;
  solidBackgroundColor: string;
  gradientStartFromCover?: boolean;
  gradientEndFromCover?: boolean;
  solidBackgroundFromCover?: boolean;
  backgroundBlur: number; // 0 to 80 px
  backgroundDim: number; // 0 to 85 %
  bgReactionEnabled?: boolean;
  bgReactionShake?: number; // 0 to 100 %
  bgReactionLight?: number; // 0 to 100 %
  bgReactionSensitivity?: number; // 0 to 100 % (trigger threshold only)
  bgReactionShakeUI?: boolean;
  glassOpacity: number; // 12 to 82 %
  glassBlur: number; // 8 to 48 px
  glassRefraction?: number; // 0 to 80 optical displacement map scale
  panelRadius: number; // 0 to 28 px
  cornerStyle: CornerStyle;
  glassPanelCustomColor: boolean;
  glassPanelFromCover?: boolean;
  glassPanelColor: string;
  glassReflectionCustomColor: boolean;
  glassReflectionFromCover?: boolean;
  glassReflectionColor: string;
  glassTextCustomColor: boolean;
  glassTextFromCover?: boolean;
  glassTextColor: string;
  fontPairing: FontPairing;
  customFontFamily: string;
  visualizerStyle: VisualizerStyle;
  visualizerColorMode: VisualizerColorMode;
  visualizerColor: string;
  visualizerFromCover?: boolean;
  visualizerSensitivity: number; // 0.4 to 2.5
  visualizerMirror: boolean;
  lyricsFontSize: number; // 18 to 38 px
  lyricsOffsetSec: number; // -3 to +3 s
  lyricsRomanizeCyrillic?: boolean;
  lyricsColor: string; // separate active lyric highlight color
  lyricsFromCover?: boolean;
  lyricsVisualizerEnabled: boolean;
  lyricsVisualizerBottomOpacity: number; // 0 to 100 %
  lyricsVisualizerTopOpacity: number; // 0 to 100 %
  compactVisualizerInPlayer: boolean;
  coverScaleWithSpace?: boolean;
  wholeScreenCover?: boolean;
  wholeScreenCoverUI?: boolean;
  coverTintEnabled?: boolean;
  coverTintColor?: string;
  coverTintFromCover?: boolean;
}

export interface CustomThemePreset {
  id: string;
  name: string;
  settings: Omit<ThemeSettings, 'language'>;
  createdAt: number;
}

export interface AudioSettings {
  enabled: boolean;
  playbackRate: number; // 0.5 to 2.0
  preservesPitch: boolean;
  eqPreset: string;
  eqBands: number[]; // 10 bands (-12 to +12 dB)
  bassBoost: number; // -6 to +12 dB
  trebleBoost: number; // -6 to +12 dB
  preamp: number; // -12 to +6 dB
  balance: number; // -1 (L) to +1 (R)
  reverb: number; // 0 to 100 %
  compressor: boolean;
}

export type AppView =
  | 'discover'
  | 'search'
  | 'library'
  | 'local'
  | 'playlists'
  | 'playlist-detail'
  | 'album-detail'
  | 'artist-detail'
  | 'lyrics'
  | 'visualizer'
  | 'audio'
  | 'customize';

export type RepeatMode = 'off' | 'all' | 'one';
