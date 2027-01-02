import { createContext, useContext, useEffect, type ReactNode } from 'react';
import type { AppLanguage } from '../types/music';

export interface Translations {
  // Navigation & Chrome
  nav: {
    discover: string;
    search: string;
    library: string;
    local: string;
    playlists: string;
    audio: string;
    customize: string;
    closeNav: string;
    openMenu: string;
    menu: string;
    goBack: string;
    createPlaylist: string;
    emptyPlaylistsHint: string;
    searchPlaceholder: string;
  };
  // Common actions & labels
  common: {
    cancel: string;
    delete: string;
    remove: string;
    save: string;
    retry: string;
    closeModal: string;
    playAll: string;
    shuffle: string;
    saved: string;
    saveToLibrary: string;
    savedInLibrary: string;
    removeFromLibrary: string;
    addToPlaylist: string;
    fullSong: string;
    preview30s: string;
    scPreview: string;
    directAudio: string;
    loadingAudio: string;
    matchingFull: string;
    localFile: string;
    localShort: string;
    tracks: (n: number) => string;
    songs: (n: number) => string;
    albums: (n: number) => string;
    artists: (n: number) => string;
    playlists: (n: number) => string;
    plays: (n: number) => string;
    playTitle: (title: string) => string;
    pauseTitle: (title: string) => string;
  };
  // Discover & Mixes
  discover: {
    your: string;
    mixes: string;
    recentSongsFirst: string;
    recentSongsAccent: string;
    yourArtistsFirst: string;
    yourArtistsAccent: string;
    emptyTitle: string;
    emptyHint: string;
    startListening: string;
    openArtist: (name: string) => string;
    playArtist: (name: string) => string;
    pauseArtist: (name: string) => string;
    emptyMixToast: string;
    mixName: (n: number) => string;
    mixedSelection: string;
    openMix: (name: string) => string;
    playMix: (name: string) => string;
    pauseMix: (name: string) => string;
  };
  // Search
  search: {
    title: string;
    resultsFor: (query: string) => string;
    subtitle: string;
    tabs: {
      all: string;
      spotify: string;
      ytmusic: string;
      youtube: string;
      audius: string;
      itunes: string;
      albums: string;
      artists: string;
    };
    loading: string;
    emptyTitle: string;
    emptyHint: string;
    artists: string;
    saveArtist: string;
    fullStreams: string;
    songs: string;
    albums: string;
    saveAlbum: string;
    failedToast: string;
  };
  // Library
  library: {
    title: string;
    tabs: {
      songs: string;
      albums: string;
      artists: string;
      playlists: string;
    };
    noSongsTitle: string;
    noSongsHint: string;
    playFavourites: string;
    noAlbumsTitle: string;
    noAlbumsHint: string;
    removeAlbum: string;
    noArtistsTitle: string;
    noArtistsHint: string;
    newPlaylist: string;
    importYt: string;
    noPlaylists: string;
  };
  // Playlists & Detail
  playlists: {
    title: string;
    subtitle: string;
    importYt: string;
    newPlaylist: string;
    emptyTitle: string;
    emptyHint: string;
    deleteLabel: (name: string) => string;
    badgeMix: string;
    badgeYt: string;
    badgeCustom: string;
    saveName: string;
    rename: string;
    emptyMixHint: string;
    emptyPlaylistHint: string;
    removeFromPlaylist: string;
  };
  // Album & Artist Detail
  detail: {
    loadingAlbum: string;
    albumBadge: string;
    playAlbum: string;
    saveAlbum: string;
    albumError: (id: string | null) => string;
    loadingArtist: string;
    artistBadge: string;
    playTop: string;
    saveArtist: string;
    popularSongs: string;
    albums: string;
    artistError: (id: string | null) => string;
  };
  // Local Files
  local: {
    title: string;
    storedLocally: (size: string) => string;
    addFiles: string;
    addFolder: string;
    importing: string;
    dropHint: string;
    dropSubhint: string;
    browsePc: string;
    emptyTitle: string;
    emptyHint: string;
    deleteFile: string;
  };
  // Player Bar
  player: {
    openLyrics: string;
    noTrack: string;
    nothingPlaying: string;
    selectTrack: string;
    shuffle: string;
    toggleShuffle: string;
    prev: string;
    next: string;
    play: string;
    pause: string;
    repeat: (mode: string) => string;
    seek: string;
    openVisualizer: string;
    lyricsTitle: string;
    visualizerTitle: string;
    audioStudioTitle: string;
    queueTitle: string;
    volumeControl: string;
    mute: string;
    unmute: string;
    volume: string;
    addToPlaylist: string;
    downloadTrack: string;
  };
  // Download Popover
  download: {
    title: string;
    closeLabel: string;
    qualityLabel: string;
    qBestMp3: string;
    qBalanced: string;
    qCompact: string;
    qAac: string;
    qLossless: string;
    metadataHint: string;
    downloadBtn: string;
    downloading: string;
    downloaded: string;
    errorFallback: string;
    savedToast: (title: string) => string;
  };
  // Queue Drawer
  queue: {
    title: string;
    nowPlaying: string;
    upNext: string;
    clear: string;
    emptyTitle: string;
    emptyHint: string;
    removeTrack: string;
  };
  // Audio Studio Popover
  audio: {
    dialogLabel: string;
    title: string;
    studioSubtitle: string;
    toneEffects: string;
    on: string;
    off: string;
    resetTitle: string;
    closeLabel: string;
    tabSpeed: string;
    tabEq: string;
    ytLockedMsg: string;
    findDirectAudio: string;
    installDirectAudio: string;
    installingDirectAudio: string;
    playbackSpeed: string;
    pitchFollows: string;
    pitchFollowsHint: string;
    bass: string;
    treble: string;
    reverb: string;
    preamp: string;
    balance: string;
    center: string;
    normalizer: string;
    flattenEq: string;
    bandLabel: (hz: string) => string;
    presets: Record<string, string>;
  };
  // Lyrics View
  lyrics: {
    auto: string;
    noTrackTitle: string;
    noTrackHint: string;
    customLrc: string;
    matchTrack: string;
    pasteLrc: string;
    refresh: string;
    titlePlaceholder: string;
    artistPlaceholder: string;
    findLyrics: string;
    syncedSuffix: string;
    openOn: (source: string) => string;
    syncOffset: string;
    romanizeCyrillic: string;
    scaleCover: string;
    wholeScreenCover: string;
    wholeScreenCoverUI: string;
    coverTint: string;
    coverTintColor: string;
    textSize: string;
    lyricsColor: string;
    coverShort: string;
    coverTooltip: string;
    customColorTip: string;
    notFound: (sources: string) => string;
    connectError: string;
    notFoundHint: string;
    editQuery: string;
    staticNotice: (source: string) => string;
    modalTitle: string;
    modalHint: string;
    modalPlaceholder: string;
    clearSaved: string;
    saveLyrics: string;
    coverOnly: string;
    showLyrics: string;
    customize: string;
    visualizer: string;
    vizBottomOpacity: string;
    vizTopOpacity: string;
    lyricSource: string;
  };
  // Visualizer View
  visualizer: {
    styles: {
      bars: string;
      orb: string;
      wave: string;
      particles: string;
      oscilloscope: string;
    };
    colors: {
      accent: string;
      cover: string;
      spectrum: string;
      mono: string;
    };
    modeSynthetic: string;
    modeLive: string;
    stageTitle: string;
    stageHint: string;
    enterFs: string;
    exitFs: string;
    styleLabel: string;
    colorLabel: string;
    sensitivity: string;
    mirror: string;
  };
  // Appearance / Settings View
  settings: {
    title: string;
    subtitle: string;
    resetDefaults: string;
    resetConfirmTitle: string;
    resetConfirmDesc: string;
    resetConfirmAction: string;
    languageTitle: string;
    languageDesc: string;
    quickPresets: string;
    customPresets: string;
    addPreset: string;
    presetLimitReached: string;
    presetNamePlaceholder: string;
    presetModalTitle: string;
    savePreset: string;
    presetHint: string;
    moveLeft: string;
    moveRight: string;
    presetOptions: string;
    scrollLeft: string;
    scrollRight: string;
    presetDark: string;
    presetLight: string;
    presetSavedToast: (name: string) => string;
    presetAppliedToast: (name: string) => string;
    presetDeletedToast: string;
    presets: Record<string, { name: string; description: string }>;
    accentTitle: string;
    useCover: string;
    usingCover: string;
    coverAvgTitle: string;
    primaryButton: string;
    coverTag: string;
    glassThemeMode: string;
    darkGlass: string;
    lightFrost: string;
    panelColor: string;
    reflectionColor: string;
    followMode: string;
    customColor: string;
    panelColorPicker: string;
    reflectionColorPicker: string;
    textColor: string;
    textColorPicker: string;
    lyricsHighlight: string;
    songCover: string;
    matchButton: string;
    customLyricsColor: string;
    appIconColor: string;
    original: string;
    customIconColor: string;
    visualizerColor: string;
    customVisualizerColor: string;
    liquidGlassTitle: string;
    bgBlur: string;
    bgDim: string;
    panelBlur: string;
    glassRefraction: string;
    glassOpacity: string;
    cornerRoundness: string;
    cornerShape: string;
    round: string;
    squircle: string;
    bgSourceTitle: string;
    bgModes: {
      cover: string;
      wallpaper: string;
      custom: string;
      gradient: string;
      solid: string;
    };
    bgCoverDesc: (px: number) => string;
    ambientWarp: string;
    wallpapers: Record<string, string>;
    replaceImage: string;
    uploadImage: string;
    customBgHint: string;
    startColor: string;
    endColor: string;
    solidColorLabel: string;
    solidColorHint: string;
    bgReactionTitle: string;
    bgReactionDesc: string;
    bgReactionShake: string;
    bgReactionLight: string;
    bgReactionFreq: string;
    bgReactionFreqHint: string;
    bgReactionShakeUI: string;
    navTypeTitle: string;
    navTypeDesc: string;
    miniVisualizer: string;
    navLayout: string;
    sidebar: string;
    menuBtn: string;
    typography: string;
    fonts: Record<string, string>;
    customFont: string;
    customFontDesc: string;
    activeFont: (name: string) => string;
    customFontPlaceholder: string;
    applyFont: string;
    tryLabel: string;
    autoSaveNote: (colorLabel: string, blur: number, defaultBlur: number) => string;
    cacheTitle: string;
    cacheDesc: string;
    clearCache: string;
    swatches: Record<string, string>;
    exportImportShortcut: string;
    exportImportTitle: string;
    exportImportDesc: string;
    exportTitle: string;
    importTitle: string;
    copyText: string;
    copied: string;
    pastePlaceholder: string;
    applyAppearance: string;
    clearText: string;
    charCount: (n: number) => string;
    includesCustomImage: string;
    compressingImage: string;
    importErrorInvalid: string;
    importErrorImage: string;
    backupTitle: string;
    backupDesc: string;
    backupExportTitle: string;
    backupImportTitle: string;
    backupPastePlaceholder: string;
    backupImportBtn: string;
    backupSummary: (songs: number, playlists: number, history: number, lyrics: number, presets?: number) => string;
    backupFitsWhatsApp: string;
    backupTooLongWhatsApp: string;
    backupErrorInvalid: string;
  };
  // Modals
  modals: {
    importTitle: string;
    importDesc: string;
    loadingPlaylist: string;
    fetchPlaylist: string;
    readyToImport: (n: number) => string;
    byAuthor: (author: string) => string;
    moreIncluded: (n: number) => string;
    saveLocalPlaylist: string;
    importedDesc: (author: string) => string;
    importErrFallback: string;
    importErrFetch: string;
    createTitle: string;
    playlistName: string;
    playlistNamePlaceholder: string;
    descriptionOptional: string;
    descriptionPlaceholder: string;
    coverAccent: string;
    importFromYt: string;
    createPlaylistBtn: string;
    addTitle: string;
    newPlaylist: string;
    playlistNameShortPlaceholder: string;
    createAndAdd: string;
    noPlaylistsTitle: string;
    noPlaylistsHint: string;
  };
  // Toasts
  toasts: {
    catalogOffline: string;
    cacheCleared: string;
    cacheClearFailed: string;
    localNotFound: string;
    scStreamFailed: string;
    hlsUnsupported: string;
    previewFallback: string;
    noStream: string;
    searchFailed: string;
    albumLoadFailed: string;
    artistLoadFailed: string;
    removedFromLib: (t: string) => string;
    savedToLib: (t: string) => string;
    removedAlbum: (t: string) => string;
    savedAlbum: (t: string) => string;
    unfollowedArtist: (n: string) => string;
    savedArtist: (n: string) => string;
    alreadyInPlaylist: (n: string) => string;
    addedToPlaylist: (n: string) => string;
    playlistDeleted: string;
    noAudioFiles: string;
    importedLocal: (n: number) => string;
    removedLocal: string;
    customBgUpdated: string;
    customBgRemoved: string;
    embedBlocked: string;
    customLyricsSaved: string;
    customLyricsCleared: string;
    appearanceReset: string;
    appearanceImported: string;
    appearanceCopied: string;
    backupCopied: string;
    backupImported: (n: number) => string;
    audioReset: string;
    importedYt: (name: string, n: number) => string;
    createdPlaylist: (name: string) => string;
    createdAndAdded: (name: string) => string;
  };
}

function csPlural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return `${n} ${one}`;
  if (n >= 2 && n <= 4) return `${n} ${few}`;
  return `${n} ${many}`;
}

function enPlural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

const en: Translations = {
  nav: {
    discover: 'Discover',
    search: 'Search',
    library: 'Library',
    local: 'Local Files',
    playlists: 'Playlists',
    audio: 'Audio Studio',
    customize: 'Appearance',
    closeNav: 'Close navigation',
    openMenu: 'Open navigation menu',
    menu: 'Menu',
    goBack: 'Go back',
    createPlaylist: 'Create Playlist',
    emptyPlaylistsHint: 'Create a playlist or paste a YouTube playlist URL to start.',
    searchPlaceholder: 'Search songs, artists, albums, or YouTube… (Ctrl+K)',
  },
  common: {
    cancel: 'Cancel',
    delete: 'Delete',
    remove: 'Remove',
    save: 'Save',
    retry: 'Retry',
    closeModal: 'Close modal',
    playAll: 'Play All',
    shuffle: 'Shuffle',
    saved: 'Saved',
    saveToLibrary: 'Save to Library',
    savedInLibrary: 'Saved in Library',
    removeFromLibrary: 'Remove from library',
    addToPlaylist: 'Add to playlist',
    fullSong: 'Full song',
    preview30s: '30s preview',
    scPreview: 'SC preview',
    directAudio: 'Direct audio',
    loadingAudio: 'Loading…',
    matchingFull: 'Matching full…',
    localFile: 'Local file',
    localShort: 'Local',
    tracks: (n) => enPlural(n, 'track', 'tracks'),
    songs: (n) => enPlural(n, 'song', 'songs'),
    albums: (n) => enPlural(n, 'album', 'albums'),
    artists: (n) => enPlural(n, 'artist', 'artists'),
    playlists: (n) => enPlural(n, 'playlist', 'playlists'),
    plays: (n) => enPlural(n, 'play', 'plays'),
    playTitle: (title) => `Play ${title}`,
    pauseTitle: (title) => `Pause ${title}`,
  },
  discover: {
    your: 'Your',
    mixes: 'Mixes',
    recentSongsFirst: 'Recent',
    recentSongsAccent: 'Songs',
    yourArtistsFirst: 'Your',
    yourArtistsAccent: 'Artists',
    emptyTitle: 'Nothing listened yet',
    emptyHint: 'Play a few songs and your recent tracks and artists will show up right here.',
    startListening: 'Search Music',
    openArtist: (name) => `Open ${name}`,
    playArtist: (name) => `Play ${name}`,
    pauseArtist: (name) => `Pause ${name}`,
    emptyMixToast: 'Play or save a few songs to build this mix',
    mixName: (n) => `Daily Mix ${n}`,
    mixedSelection: 'Mixed selection',
    openMix: (name) => `Open ${name}`,
    playMix: (name) => `Play ${name}`,
    pauseMix: (name) => `Pause ${name}`,
  },
  search: {
    title: 'Search Catalog',
    resultsFor: (q) => `Results for “${q}”`,
    subtitle:
      'Searches Spotify, YouTube Music, YouTube, Audius, and global albums & artists simultaneously',
    tabs: {
      all: 'All Engines',
      spotify: 'Spotify',
      ytmusic: 'YouTube Music',
      youtube: 'YouTube',
      audius: 'Audius',
      itunes: 'Catalog',
      albums: 'Albums',
      artists: 'Artists',
    },
    loading: 'Searching streaming platforms…',
    emptyTitle: 'Find your next favourite song, album, or artist',
    emptyHint: 'Type a search query above and press Enter.',
    artists: 'Artists',
    saveArtist: 'Save Artist',
    fullStreams: 'Full-Length Streams',
    songs: 'Songs',
    albums: 'Albums',
    saveAlbum: 'Save album',
    failedToast: 'Search failed. Please try again.',
  },
  library: {
    title: 'Library & Favourites',
    tabs: {
      songs: 'Songs',
      albums: 'Albums',
      artists: 'Artists',
      playlists: 'Playlists',
    },
    noSongsTitle: 'No saved songs yet',
    noSongsHint:
      'Click the heart icon on any streaming track, YouTube song, or local file to save it here.',
    playFavourites: 'Play Favourites',
    noAlbumsTitle: 'No saved albums yet',
    noAlbumsHint: 'Heart any album on Discover or Search to pin it to your library.',
    removeAlbum: 'Remove album',
    noArtistsTitle: 'No saved artists yet',
    noArtistsHint: 'Save any artist from Search or an Artist page to access their catalog quickly.',
    newPlaylist: 'New Playlist',
    importYt: 'Import YouTube Playlist',
    noPlaylists: 'No playlists created or imported yet.',
  },
  playlists: {
    title: 'Playlists',
    subtitle:
      'Build custom collections or paste a YouTube playlist URL to copy it as a local playlist.',
    importYt: 'Import from YouTube',
    newPlaylist: 'New Playlist',
    emptyTitle: 'No playlists yet',
    emptyHint:
      'Paste any public YouTube playlist link to import every track seamlessly, or create an empty playlist to curate your own mix.',
    deleteLabel: (name) => `Delete ${name}`,
    badgeMix: 'Personalized mix',
    badgeYt: 'Local copy of YouTube playlist',
    badgeCustom: 'Custom playlist',
    saveName: 'Save name',
    rename: 'Rename playlist',
    emptyMixHint: 'Play or save a few songs to populate this mix.',
    emptyPlaylistHint: 'This playlist is empty. Click the + button on any song to add it here.',
    removeFromPlaylist: 'Remove from playlist',
  },
  detail: {
    loadingAlbum: 'Loading album…',
    albumBadge: 'Album',
    playAlbum: 'Play Album',
    saveAlbum: 'Save Album',
    albumError: (id) => `Album details could not be loaded (${id}).`,
    loadingArtist: 'Loading artist…',
    artistBadge: 'Artist',
    playTop: 'Play Top Tracks',
    saveArtist: 'Save Artist',
    popularSongs: 'Popular Songs',
    albums: 'Albums',
    artistError: (id) => `Artist details could not be loaded (${id}).`,
  },
  local: {
    title: 'Local Files',
    storedLocally: (size) => `${size} stored locally`,
    addFiles: 'Add Audio Files',
    addFolder: 'Add Folder',
    importing: 'Importing audio files into local storage…',
    dropHint: 'Drag and drop music files from your PC',
    dropSubhint:
      'Files named “Artist - Title.mp3” auto-detect metadata and fetch real-time synced lyrics automatically.',
    browsePc: 'Browse PC',
    emptyTitle: 'Your local folder is empty',
    emptyHint:
      'Add audio files from your Windows PC to play them offline with full Web Audio beat visualization and synced lyrics.',
    deleteFile: 'Delete local file',
  },
  player: {
    openLyrics: 'Open real-time lyrics',
    noTrack: 'No track playing',
    nothingPlaying: 'Nothing playing',
    selectTrack: 'Select a track to start listening',
    shuffle: 'Shuffle',
    toggleShuffle: 'Toggle shuffle',
    prev: 'Previous track',
    next: 'Next track',
    play: 'Play',
    pause: 'Pause',
    repeat: (mode) => `Repeat: ${mode === 'off' ? 'off' : mode === 'all' ? 'all' : 'one'}`,
    seek: 'Seek position',
    openVisualizer: 'Open full visualizer',
    lyricsTitle: 'Real-time Lyrics',
    visualizerTitle: 'Visualizer Stage',
    audioStudioTitle: 'Audio Studio (Speed & EQ)',
    queueTitle: 'Up Next Queue',
    volumeControl: 'Volume Control',
    mute: 'Mute',
    unmute: 'Unmute',
    volume: 'Volume',
    addToPlaylist: 'Add to playlist',
    downloadTrack: 'Download with metadata',
  },
  download: {
    title: 'Download',
    closeLabel: 'Close download menu',
    qualityLabel: 'Choose audio quality',
    qBestMp3: 'Highest MP3 compatibility & detail',
    qBalanced: 'Great sound, smaller file size',
    qCompact: 'Smallest file, ideal for mobile',
    qAac: 'Crisp AAC audio for Apple & modern players',
    qLossless: 'Uncompressed lossless container',
    metadataHint: 'Includes embedded title, artist, album, and cover artwork.',
    downloadBtn: 'Download Track',
    downloading: 'Preparing download…',
    downloaded: 'Downloaded',
    errorFallback: 'Could not download this track right now.',
    savedToast: (title) => `Downloaded “${title}”`,
  },
  queue: {
    title: 'Queue',
    nowPlaying: 'Now Playing',
    upNext: 'Up Next',
    clear: 'Clear',
    emptyTitle: 'No upcoming songs',
    emptyHint: 'Play a playlist, album, or search song to build your Up Next queue.',
    removeTrack: 'Remove from queue',
  },
  audio: {
    dialogLabel: 'Audio customizer',
    title: 'Audio',
    studioSubtitle:
      'Fine-tune playback speed, pitch, room reverb, tone controls, and the 10-band equalizer in real time.',
    toneEffects: 'Tone & Effects',
    on: 'On',
    off: 'Off',
    resetTitle: 'Reset all audio settings',
    closeLabel: 'Close audio studio',
    tabSpeed: 'Speed & Tone',
    tabEq: '10-Band EQ',
    ytLockedMsg:
      'This track is playing from YouTube’s locked player, which blocks EQ/tone sliders and forces choppy time-stretching.',
    findDirectAudio: 'Find direct stream',
    installDirectAudio: 'Enable smooth speed & EQ (yt-dlp)',
    installingDirectAudio: 'Installing direct audio helper…',
    playbackSpeed: 'Playback Speed',
    pitchFollows: 'Pitch follows speed',
    pitchFollowsHint: 'Smooth waveform slowdown with no choppiness',
    bass: 'Bass Boost',
    treble: 'Treble',
    reverb: 'Room Reverb',
    preamp: 'Preamp',
    balance: 'Stereo Balance',
    center: 'Center',
    normalizer: 'Loudness Normalizer',
    flattenEq: 'Flatten EQ',
    bandLabel: (hz) => `${hz} Hz band`,
    presets: {
      flat: 'Flat',
      bass: 'Bass Boost',
      vocal: 'Vocal',
      electronic: 'Electronic',
      rock: 'Rock',
      lofi: 'Lo-Fi',
      night: 'Late Night',
      treble: 'Treble Lift',
    },
  },
  lyrics: {
    auto: 'Auto',
    noTrackTitle: 'No track playing',
    noTrackHint:
      'Play any streaming track, local file, or imported YouTube song to fetch real-time synced lyrics from LRCLIB, Genius, and KaraokeTexty.cz.',
    customLrc: 'Custom LRC',
    matchTrack: 'Match Track',
    pasteLrc: 'Paste LRC',
    refresh: 'Refresh lyrics',
    titlePlaceholder: 'Song title',
    artistPlaceholder: 'Artist name',
    findLyrics: 'Find Lyrics',
    syncedSuffix: ' (synced)',
    openOn: (source) => `Open on ${source}`,
    syncOffset: 'Sync Offset',
    romanizeCyrillic: 'Cyrillic to Latin',
    scaleCover: 'Scale cover to fit',
    wholeScreenCover: 'Whole screen cover',
    wholeScreenCoverUI: 'UI in whole screen cover',
    coverTint: 'Cover tint',
    coverTintColor: 'Cover tint color',
    textSize: 'Text Size',
    lyricsColor: 'Lyrics Color',
    coverShort: 'COVER',
    coverTooltip: 'Lyrics color: Song Cover',
    customColorTip: 'Pick custom lyrics color',
    notFound: (sources) => `No lyrics found on ${sources}.`,
    connectError: 'Could not connect to lyrics providers. Try again or pick another source.',
    notFoundHint:
      'You can try switching between LRCLIB, Genius, and KaraokeTexty.cz above, search a cleaned title, or paste custom LRC lyrics.',
    editQuery: 'Edit Search Query',
    staticNotice: (source) => `Full lyrics from ${source} · Static view (no timestamps available)`,
    modalTitle: 'Custom Lyrics / LRC',
    modalHint: 'Paste timestamped LRC lines like [01:12.40] Lyric text or plain lyrics.',
    modalPlaceholder: '[00:12.50] First synced line\n[00:16.80] Second synced line...',
    clearSaved: 'Clear Saved LRC',
    saveLyrics: 'Save Lyrics',
    coverOnly: 'Cover Mode',
    showLyrics: 'Show Lyrics',
    customize: 'Lyrics Settings',
    visualizer: 'Lyrics visualizer',
    vizBottomOpacity: 'Bottom opacity',
    vizTopOpacity: 'Top opacity',
    lyricSource: 'Lyric Source',
  },
  visualizer: {
    styles: {
      bars: 'Spectrum',
      orb: 'Radial Halo',
      wave: 'Liquid Wave',
      particles: 'Particles',
      oscilloscope: 'Waveform',
    },
    colors: {
      accent: 'Follow Mode',
      cover: 'Cover Art',
      spectrum: 'Harmonic',
      mono: 'Glass Mono',
    },
    modeSynthetic: 'Tempo-synced reactive visualizer',
    modeLive: 'Live Web Audio frequency visualizer',
    stageTitle: 'Visualizer Stage',
    stageHint: 'Start any song to watch the beat-reactive display come alive.',
    enterFs: 'Enter Fullscreen',
    exitFs: 'Exit Fullscreen',
    styleLabel: 'Visualizer Style',
    colorLabel: 'Color Mode',
    sensitivity: 'Sensitivity',
    mirror: 'Mirror Symmetry',
  },
  settings: {
    title: 'Appearance & Glass Studio',
    subtitle:
      'Personalize every button color, frosted blur layer, backdrop, typography pairing, and visualizer setting in real time.',
    resetDefaults: 'Reset Defaults',
    resetConfirmTitle: 'Reset appearance to defaults?',
    resetConfirmDesc:
      'This will reset all colors, glass effects, background, and font settings back to default. Your saved custom presets will be kept.',
    resetConfirmAction: 'Reset to Defaults',
    languageTitle: 'Language',
    languageDesc: 'Choose the display language for Velo.',
    quickPresets: 'Quick Presets',
    customPresets: 'Custom Presets',
    addPreset: 'Add Preset',
    presetLimitReached: 'Limit reached (20)',
    presetNamePlaceholder: 'Preset name...',
    presetModalTitle: 'Save Current Look',
    savePreset: 'Save Preset',
    presetHint: 'Save your current look',
    moveLeft: 'Move left',
    moveRight: 'Move right',
    presetOptions: 'Preset options',
    scrollLeft: 'Scroll left',
    scrollRight: 'Scroll right',
    presetDark: 'Dark',
    presetLight: 'Light',
    presetSavedToast: (name: string) => `Saved preset "${name}"`,
    presetAppliedToast: (name: string) => `Applied preset "${name}"`,
    presetDeletedToast: 'Preset deleted',
    presets: {
      'cover-aura': {
        name: 'Cover Aura',
        description: 'Album art backdrop with deep frosted glass',
      },
      'obsidian-glass': {
        name: 'Obsidian Silk',
        description: 'Smoked dark glass over liquid waves',
      },
      'warm-vinyl': {
        name: 'Warm Lounge',
        description: 'Warm glass mood inspired by tube amplifiers',
      },
      'frost-day': {
        name: 'Frost Day',
        description: 'Bright Nordic frosted acrylic for daylight',
      },
      'aurora-studio': {
        name: 'Aurora Studio',
        description: 'Cool mint glass over oceanic light',
      },
    },
    accentTitle: 'Button & Accent Color',
    useCover: 'Use Song Cover',
    usingCover: 'Using Song Cover',
    coverAvgTitle: 'Song Cover',
    primaryButton: 'Primary Button',
    coverTag: 'SONG COVER',
    glassThemeMode: 'Glass Theme Mode',
    darkGlass: 'Dark Glass',
    lightFrost: 'Light Frost',
    panelColor: 'Panel Color',
    reflectionColor: 'Reflection Color',
    followMode: 'Follow Mode',
    customColor: 'Custom Color',
    panelColorPicker: 'Custom Panel Color',
    reflectionColorPicker: 'Custom Reflection Color',
    textColor: 'Text Color',
    textColorPicker: 'Custom Text Color',
    lyricsHighlight: 'Lyrics Highlight Color',
    songCover: 'Song Cover',
    matchButton: 'Match Button Color',
    customLyricsColor: 'Custom Lyrics Color',
    appIconColor: 'App Icon Color',
    original: 'Original',
    customIconColor: 'Custom Icon Color',
    visualizerColor: 'Visualizer Color',
    customVisualizerColor: 'Custom Visualizer Color',
    liquidGlassTitle: 'Liquid Glass & Blur',
    bgBlur: 'Background Blur Level',
    bgDim: 'Background Dim Overlay',
    panelBlur: 'Panel Frost Blur',
    glassRefraction: 'Glass Refraction',
    glassOpacity: 'Glass Panel Opacity',
    cornerRoundness: 'Corner Roundness',
    cornerShape: 'Corner Shape',
    round: 'Round',
    squircle: 'Squircle',
    bgSourceTitle: 'Background Source',
    bgModes: {
      cover: 'Song Cover',
      wallpaper: 'Wallpapers',
      custom: 'Custom Image',
      gradient: 'Gradient',
      solid: 'Solid Color',
    },
    bgCoverDesc: (px) =>
      `The backdrop dynamically crossfades to match the currently playing song cover art, blurred according to your slider above (${px}px).`,
    ambientWarp: 'Ambient light warp & drift',
    wallpapers: {
      'obsidian-silk': 'Obsidian Silk',
      'aurora-glass': 'Aurora Glass',
      'amber-dusk': 'Amber Dusk',
      'pearl-mist': 'Pearl Mist',
      'frutiger-aero': 'Frutiger Aero',
    },
    replaceImage: 'Replace Image',
    uploadImage: 'Upload Background Image',
    customBgHint: 'Stored locally in your browser/app database so it persists across restarts.',
    startColor: 'Start Color',
    endColor: 'End Color',
    solidColorLabel: 'Background Color',
    solidColorHint: 'Flat solid color backdrop with zero glow, blur, or ambient tint.',
    bgReactionTitle: 'Background Reaction',
    bgReactionDesc: 'Shake and subtly light up the background on loud bass hits.',
    bgReactionShake: 'Shake Intensity',
    bgReactionLight: 'Light Intensity',
    bgReactionFreq: 'Reaction Frequency',
    bgReactionFreqHint: 'Reacts to bass and sound up to this frequency.',
    bgReactionShakeUI: 'Shake whole UI on loud bass',
    navTypeTitle: 'Navigation, Typography & Player Bar',
    navTypeDesc:
      'Choose between a full sidebar or a compact three-lines menu button at the top, pick fonts, and toggle the mini visualizer.',
    miniVisualizer: 'Show mini visualizer in player bar',
    navLayout: 'Navigation Layout',
    sidebar: 'Sidebar',
    menuBtn: 'Three-Lines Menu',
    typography: 'Typography',
    fonts: {
      modern: 'Modern Sans',
      geometric: 'Geometric',
      grotesk: 'Sharp Neo',
      inter: 'Clean Minimal',
      rounded: 'Warm Rounded',
      editorial: 'Editorial',
      serif: 'Classic Serif',
      mono: 'Retro Mono',
    },
    customFont: 'Custom Font',
    customFontDesc: 'Enter any Google Font name or a font installed on your computer.',
    activeFont: (name) => `Active: ${name}`,
    customFontPlaceholder: 'e.g. Syne, Poppins, Manrope, Arial...',
    applyFont: 'Apply Font',
    tryLabel: 'Try:',
    autoSaveNote: (colorLabel, blur, defaultBlur) =>
      `All appearance settings save automatically (${colorLabel} · ${blur}px blur · default ${defaultBlur}px).`,
    cacheTitle: 'Audio Cache',
    cacheDesc:
      'Songs you play are saved locally so they start instantly next time without re-downloading. Your imported Local Files and playlists are never deleted.',
    clearCache: 'Clear Cache',
    swatches: {
      'Velo Violet': 'Velo Violet',
      Yellow: 'Yellow',
      Lime: 'Lime',
      Sage: 'Sage',
      Blue: 'Blue',
      Pink: 'Pink',
      Mint: 'Mint',
      Red: 'Red',
      Violet: 'Violet',
    },
    exportImportShortcut: 'Export / Import',
    exportImportTitle: 'Export & Import Appearance',
    exportImportDesc:
      'Copy your complete theme settings as plain text or paste someone else’s setup to apply it instantly.',
    exportTitle: 'Export Appearance',
    importTitle: 'Import Appearance',
    copyText: 'Copy Text',
    copied: 'Copied',
    pastePlaceholder: 'Paste exported appearance text here...',
    applyAppearance: 'Apply Appearance',
    clearText: 'Clear',
    charCount: (n) => `${n.toLocaleString()} characters`,
    includesCustomImage: 'Includes compressed background image',
    compressingImage: 'Compressing background image…',
    importErrorInvalid:
      'Could not read appearance text. Make sure you pasted the complete exported text.',
    importErrorImage:
      'Colors applied, but the background image encoding was invalid or corrupted.',
    backupTitle: 'Backup & Restore Cache',
    backupDesc:
      'Copy a compact text backup (saved songs, albums, artists, playlists, history, cached track list, custom lyrics, and custom presets) to send via WhatsApp and restore after resetting your PC. Actual audio files re-cache automatically when played.',
    backupExportTitle: 'Export Backup',
    backupImportTitle: 'Import Backup',
    backupPastePlaceholder: 'Paste exported backup text here...',
    backupImportBtn: 'Restore Backup',
    backupSummary: (songs, playlists, history, lyrics, presets = 0) =>
      `${enPlural(songs, 'song', 'songs')} · ${enPlural(playlists, 'playlist', 'playlists')} · ${history} recent · ${enPlural(lyrics, 'lyric', 'lyrics')}${presets > 0 ? ` · ${enPlural(presets, 'preset', 'presets')}` : ''}`,
    backupFitsWhatsApp: 'Fits in 1 WhatsApp message',
    backupTooLongWhatsApp: 'Longer than 1 WhatsApp message',
    backupErrorInvalid:
      'Could not read backup text. Make sure you copied the full text.',
  },
  modals: {
    importTitle: 'Import YouTube Playlist',
    importDesc:
      'Paste a public or unlisted YouTube / YouTube Music playlist link (or single video URL) to save it locally inside Velo.',
    loadingPlaylist: 'Loading playlist…',
    fetchPlaylist: 'Fetch Playlist',
    readyToImport: (n) => `${enPlural(n, 'track', 'tracks')} ready to import`,
    byAuthor: (author) => `by ${author}`,
    moreIncluded: (n) => `+${n} more tracks included`,
    saveLocalPlaylist: 'Save as Local Playlist',
    importedDesc: (author) => `Imported from YouTube · ${author}`,
    importErrFallback: 'Could not import YouTube playlist.',
    importErrFetch: 'Failed to fetch playlist.',
    createTitle: 'New Custom Playlist',
    playlistName: 'Playlist Name',
    playlistNamePlaceholder: 'Late Night Drive',
    descriptionOptional: 'Description (optional)',
    descriptionPlaceholder: 'Ambient synths and nocturnal beats',
    coverAccent: 'Cover Accent',
    importFromYt: 'Import from YouTube',
    createPlaylistBtn: 'Create Playlist',
    addTitle: 'Add to Playlist',
    newPlaylist: 'New Playlist',
    playlistNameShortPlaceholder: 'Playlist name…',
    createAndAdd: 'Create & Add',
    noPlaylistsTitle: 'No playlists yet',
    noPlaylistsHint: 'Click New Playlist above to create one and add this song.',
  },
  toasts: {
    catalogOffline: 'Could not reach streaming catalog. Local files remain available.',
    cacheCleared: 'Audio cache cleared',
    cacheClearFailed: 'Could not clear audio cache',
    localNotFound: 'Local audio file not found in browser storage.',
    scStreamFailed: 'Unable to stream this SoundCloud track. Try another result.',
    hlsUnsupported: 'HLS playback is not supported in this browser.',
    previewFallback: 'Full match unavailable — playing 30s catalog preview.',
    noStream: 'No playable audio stream available for this track.',
    searchFailed: 'Search failed. Please try again.',
    albumLoadFailed: 'Could not load album tracklist.',
    artistLoadFailed: 'Could not load artist details.',
    removedFromLib: (t) => `Removed “${t}” from Library`,
    savedToLib: (t) => `Saved “${t}” to Library`,
    removedAlbum: (t) => `Removed album “${t}”`,
    savedAlbum: (t) => `Saved album “${t}”`,
    unfollowedArtist: (n) => `Unfollowed ${n}`,
    savedArtist: (n) => `Saved artist ${n}`,
    alreadyInPlaylist: (n) => `Already in “${n}”`,
    addedToPlaylist: (n) => `Added to “${n}”`,
    playlistDeleted: 'Playlist deleted',
    noAudioFiles: 'No supported audio files found.',
    importedLocal: (n) => `Imported ${enPlural(n, 'local track', 'local tracks')}`,
    removedLocal: 'Removed local file',
    customBgUpdated: 'Custom background updated',
    customBgRemoved: 'Custom background removed',
    embedBlocked: 'This stream cannot be embedded. Skipping to next…',
    customLyricsSaved: 'Custom lyrics saved',
    customLyricsCleared: 'Custom lyrics cleared',
    appearanceReset: 'Appearance reset to defaults',
    appearanceImported: 'Appearance imported',
    appearanceCopied: 'Appearance text copied',
    backupCopied: 'Backup text copied',
    backupImported: (n) =>
      n > 0 ? `Restored ${enPlural(n, 'item', 'items')}` : 'Backup already up to date',
    audioReset: 'Audio settings reset to defaults',
    importedYt: (name, n) => `Imported “${name}” (${enPlural(n, 'track', 'tracks')})`,
    createdPlaylist: (name) => `Created playlist “${name}”`,
    createdAndAdded: (name) => `Created “${name}” and added track`,
  },
};

const cs: Translations = {
  nav: {
    discover: 'Objevit',
    search: 'Hledat',
    library: 'Knihovna',
    local: 'Místní',
    playlists: 'Playlisty',
    audio: 'Audio studio',
    customize: 'Vzhled',
    closeNav: 'Zavřít menu',
    openMenu: 'Otevřít menu',
    menu: 'Menu',
    goBack: 'Zpět',
    createPlaylist: 'Nový playlist',
    emptyPlaylistsHint: 'Vytvoř playlist nebo vlož odkaz na YouTube.',
    searchPlaceholder: 'Hledat skladby, umělce, alba či YouTube… (Ctrl+K)',
  },
  common: {
    cancel: 'Zrušit',
    delete: 'Smazat',
    remove: 'Odebrat',
    save: 'Uložit',
    retry: 'Znovu',
    closeModal: 'Zavřít',
    playAll: 'Přehrát',
    shuffle: 'Náhodně',
    saved: 'Uloženo',
    saveToLibrary: 'Uložit',
    savedInLibrary: 'V knihovně',
    removeFromLibrary: 'Odebrat z knihovny',
    addToPlaylist: 'Do playlistu',
    fullSong: 'Celá',
    preview30s: 'Ukázka 30 s',
    scPreview: 'Ukázka SC',
    directAudio: 'Přímý zvuk',
    loadingAudio: 'Načítám…',
    matchingFull: 'Hledám…',
    localFile: 'Místní',
    localShort: 'Místní',
    tracks: (n) => csPlural(n, 'skladba', 'skladby', 'skladeb'),
    songs: (n) => csPlural(n, 'skladba', 'skladby', 'skladeb'),
    albums: (n) => csPlural(n, 'album', 'alba', 'alb'),
    artists: (n) => csPlural(n, 'umělec', 'umělci', 'umělců'),
    playlists: (n) => csPlural(n, 'playlist', 'playlisty', 'playlistů'),
    plays: (n) => `${n} přehrání`,
    playTitle: (title) => `Přehrát ${title}`,
    pauseTitle: (title) => `Pauza ${title}`,
  },
  discover: {
    your: 'Tvoje',
    mixes: 'Mixy',
    recentSongsFirst: 'Poslední',
    recentSongsAccent: 'Skladby',
    yourArtistsFirst: 'Tvoji',
    yourArtistsAccent: 'Umělci',
    emptyTitle: 'Zatím nic nepřehráno',
    emptyHint: 'Pusť si pár skladeb a objeví se ti tu historie i tvoji umělci.',
    startListening: 'Hledat hudbu',
    openArtist: (name) => `Otevřít ${name}`,
    playArtist: (name) => `Přehrát ${name}`,
    pauseArtist: (name) => `Pauza ${name}`,
    emptyMixToast: 'Pusť nebo ulož pár skladeb pro tento mix',
    mixName: (n) => `Denní mix ${n}`,
    mixedSelection: 'Výběr skladeb',
    openMix: (name) => `Otevřít ${name}`,
    playMix: (name) => `Přehrát ${name}`,
    pauseMix: (name) => `Pauza ${name}`,
  },
  search: {
    title: 'Hledání',
    resultsFor: (q) => `Výsledky pro „${q}“`,
    subtitle: 'Hledá na Spotify, YouTube Music, YouTube, Audiusu i v albech a u umělců',
    tabs: {
      all: 'Vše',
      spotify: 'Spotify',
      ytmusic: 'YouTube Music',
      youtube: 'YouTube',
      audius: 'Audius',
      itunes: 'Katalog',
      albums: 'Alba',
      artists: 'Umělci',
    },
    loading: 'Hledám…',
    emptyTitle: 'Najdi novou skladbu, album nebo umělce',
    emptyHint: 'Napiš dotaz nahoře a stiskni Enter.',
    artists: 'Umělci',
    saveArtist: 'Sledovat',
    fullStreams: 'Plné streamy',
    songs: 'Skladby',
    albums: 'Alba',
    saveAlbum: 'Uložit album',
    failedToast: 'Hledání selhalo. Zkus to znovu.',
  },
  library: {
    title: 'Knihovna',
    tabs: {
      songs: 'Skladby',
      albums: 'Alba',
      artists: 'Umělci',
      playlists: 'Playlisty',
    },
    noSongsTitle: 'Zatím žádné skladby',
    noSongsHint: 'Klikni na srdíčko u libovolné skladby a uloží se sem.',
    playFavourites: 'Přehrát oblíbené',
    noAlbumsTitle: 'Zatím žádná alba',
    noAlbumsHint: 'Ulož si album z hledání pomocí srdíčka.',
    removeAlbum: 'Odebrat album',
    noArtistsTitle: 'Zatím žádní umělci',
    noArtistsHint: 'Ulož si umělce z hledání nebo z jeho stránky.',
    newPlaylist: 'Nový playlist',
    importYt: 'Import z YouTube',
    noPlaylists: 'Zatím nemáš žádné playlisty.',
  },
  playlists: {
    title: 'Playlisty',
    subtitle: 'Vytvářej vlastní výběry nebo vlož odkaz na YouTube playlist.',
    importYt: 'Import z YouTube',
    newPlaylist: 'Nový playlist',
    emptyTitle: 'Zatím žádné playlisty',
    emptyHint: 'Vlož odkaz na veřejný YouTube playlist nebo vytvoř nový prázdný.',
    deleteLabel: (name) => `Smazat ${name}`,
    badgeMix: 'Osobní mix',
    badgeYt: 'Kopie z YouTube',
    badgeCustom: 'Vlastní playlist',
    saveName: 'Uložit název',
    rename: 'Přejmenovat',
    emptyMixHint: 'Pusť nebo ulož pár skladeb, aby se mix zaplnil.',
    emptyPlaylistHint: 'Tento playlist je prázdný. Přidej skladby tlačítkem +.',
    removeFromPlaylist: 'Odebrat z playlistu',
  },
  detail: {
    loadingAlbum: 'Načítám album…',
    albumBadge: 'Album',
    playAlbum: 'Přehrát album',
    saveAlbum: 'Uložit album',
    albumError: (id) => `Album se nepodařilo načíst (${id}).`,
    loadingArtist: 'Načítám umělce…',
    artistBadge: 'Umělec',
    playTop: 'Přehrát hity',
    saveArtist: 'Sledovat',
    popularSongs: 'Oblíbené skladby',
    albums: 'Alba',
    artistError: (id) => `Umělce se nepodařilo načíst (${id}).`,
  },
  local: {
    title: 'Místní soubory',
    storedLocally: (size) => `${size} v zařízení`,
    addFiles: 'Přidat soubory',
    addFolder: 'Přidat složku',
    importing: 'Nahrávám soubory…',
    dropHint: 'Přetáhni hudbu z počítače sem',
    dropSubhint: 'Název „Interpret - Skladba.mp3“ automaticky najde texty i údaje.',
    browsePc: 'Vybrat',
    emptyTitle: 'Místní složka je prázdná',
    emptyHint: 'Přidej zvukové soubory z PC a přehrávej je offline s texty i vizualizérem.',
    deleteFile: 'Smazat soubor',
  },
  player: {
    openLyrics: 'Otevřít texty',
    noTrack: 'Nic nehraje',
    nothingPlaying: 'Nic nehraje',
    selectTrack: 'Vyber skladbu k přehrání',
    shuffle: 'Náhodně',
    toggleShuffle: 'Náhodné přehrávání',
    prev: 'Předchozí',
    next: 'Další',
    play: 'Přehrát',
    pause: 'Pauza',
    repeat: (mode) =>
      `Opakovat: ${mode === 'off' ? 'vypnuto' : mode === 'all' ? 'vše' : 'jednu'}`,
    seek: 'Posun skladby',
    openVisualizer: 'Otevřít vizualizér',
    lyricsTitle: 'Texty',
    visualizerTitle: 'Vizualizér',
    audioStudioTitle: 'Zvuk a EQ',
    queueTitle: 'Fronta skladeb',
    volumeControl: 'Ovládání hlasitosti',
    mute: 'Ztlumit',
    unmute: 'Zapnout zvuk',
    volume: 'Hlasitost',
    addToPlaylist: 'Přidat do playlistu',
    downloadTrack: 'Stáhnout s metadaty',
  },
  download: {
    title: 'Stáhnout',
    closeLabel: 'Zavřít stahování',
    qualityLabel: 'Vyber kvalitu zvuku',
    qBestMp3: 'Nejvyšší MP3 kvalita a kompatibilita',
    qBalanced: 'Skvělý zvuk, menší velikost',
    qCompact: 'Nejmenší soubor',
    qAac: 'Čistý AAC formát',
    qLossless: 'Bezztrátový formát FLAC',
    metadataHint: 'Vloží název, interpreta, album i obal skladby.',
    downloadBtn: 'Stáhnout skladbu',
    downloading: 'Připravuji stažení…',
    downloaded: 'Staženo',
    errorFallback: 'Skladbu se teď nepodařilo stáhnout.',
    savedToast: (title) => `Staženo „${title}“`,
  },
  queue: {
    title: 'Fronta',
    nowPlaying: 'Právě hraje',
    upNext: 'Další ve frontě',
    clear: 'Vymazat',
    emptyTitle: 'Žádné další skladby',
    emptyHint: 'Pusť playlist, album nebo skladbu z hledání a fronta se doplní.',
    removeTrack: 'Odebrat z fronty',
  },
  audio: {
    dialogLabel: 'Nastavení zvuku',
    title: 'Zvuk',
    studioSubtitle:
      'Uprav rychlost přehrávání, výšku tónu, dozvuk, tónové korekce a 10pásmový ekvalizér v reálném čase.',
    toneEffects: 'Tón a efekty',
    on: 'Zap',
    off: 'Vyp',
    resetTitle: 'Obnovit zvuk',
    closeLabel: 'Zavřít zvuk',
    tabSpeed: 'Rychlost',
    tabEq: 'EQ',
    ytLockedMsg:
      'Skladba hraje přes zamčený přehrávač YouTube, který blokuje EQ a plynulou změnu tempa.',
    findDirectAudio: 'Najít přímý stream',
    installDirectAudio: 'Povolit plynulé zpomalení a EQ (yt-dlp)',
    installingDirectAudio: 'Instaluji pomocníka pro přímý zvuk…',
    playbackSpeed: 'Rychlost',
    pitchFollows: 'Výška podle tempa',
    pitchFollowsHint: 'Plynulé zpomalení bez sekání',
    bass: 'Basy',
    treble: 'Výšky',
    reverb: 'Dozvuk',
    preamp: 'Zesílení',
    balance: 'Vyvážení',
    center: 'Střed',
    normalizer: 'Normalizace',
    flattenEq: 'Vynulovat',
    bandLabel: (hz) => `Pásmo ${hz} Hz`,
    presets: {
      flat: 'Rovně',
      bass: 'Basy',
      vocal: 'Vokál',
      electronic: 'Elektro',
      rock: 'Rock',
      lofi: 'Lo-Fi',
      night: 'Noc',
      treble: 'Výšky',
    },
  },
  lyrics: {
    auto: 'Auto',
    noTrackTitle: 'Nic nehraje',
    noTrackHint:
      'Pusť jakoukoli skladbu pro zobrazení živých textů z LRCLIB, Geniusu a KaraokeTexty.cz.',
    customLrc: 'Vlastní LRC',
    matchTrack: 'Upřesnit',
    pasteLrc: 'Vložit LRC',
    refresh: 'Obnovit',
    titlePlaceholder: 'Název skladby',
    artistPlaceholder: 'Interpret',
    findLyrics: 'Najít text',
    syncedSuffix: ' (živě)',
    openOn: (source) => `Otevřít na ${source}`,
    syncOffset: 'Posun',
    romanizeCyrillic: 'Azbuka do latinky',
    scaleCover: 'Škálovat obal',
    wholeScreenCover: 'Obal přes celou obrazovku',
    wholeScreenCoverUI: 'Rozhraní v režimu celého obalu',
    coverTint: 'Tónování obalu',
    coverTintColor: 'Barva tónování obalu',
    textSize: 'Velikost',
    lyricsColor: 'Barva textu',
    coverShort: 'OBAL',
    coverTooltip: 'Barva textu: Obal skladby',
    customColorTip: 'Vlastní barva textu',
    notFound: (sources) => `Text nenalezen (${sources}).`,
    connectError: 'Nelze se spojit se zdroji textů. Zkus to znovu.',
    notFoundHint: 'Zkus jiný zdroj nahoře, upravit název nebo vložit vlastní LRC text.',
    editQuery: 'Upravit hledání',
    staticNotice: (source) => `Plný text z ${source} · Bez časových značek`,
    modalTitle: 'Vlastní text / LRC',
    modalHint: 'Vlož řádky LRC jako [01:12.40] Text nebo obyčejný text.',
    modalPlaceholder: '[00:12.50] První řádek\n[00:16.80] Druhý řádek...',
    clearSaved: 'Smazat LRC',
    saveLyrics: 'Uložit',
    coverOnly: 'Jen obal',
    showLyrics: 'Texty',
    customize: 'Nastavení textu',
    visualizer: 'Vizualizér v textu',
    vizBottomOpacity: 'Spodní krytí',
    vizTopOpacity: 'Horní krytí',
    lyricSource: 'Zdroj textu',
  },
  visualizer: {
    styles: {
      bars: 'Spektrum',
      orb: 'Prstenec',
      wave: 'Vlna',
      particles: 'Částice',
      oscilloscope: 'Křivka',
    },
    colors: {
      accent: 'Podle režimu',
      cover: 'Obal',
      spectrum: 'Duhová',
      mono: 'Mono',
    },
    modeSynthetic: 'Vizualizace podle tempa',
    modeLive: 'Živý Web Audio analizér',
    stageTitle: 'Vizualizér',
    stageHint: 'Pusť skladbu a sleduj reakci na rytmus.',
    enterFs: 'Celá obrazovka',
    exitFs: 'Zavřít celou obrazovku',
    styleLabel: 'Styl',
    colorLabel: 'Barvy',
    sensitivity: 'Citlivost',
    mirror: 'Zrcadlení',
  },
  settings: {
    title: 'Vzhled a nastavení',
    subtitle: 'Uprav si barvy, sklo, pozadí, písmo, jazyk i vizualizér v reálném čase.',
    resetDefaults: 'Obnovit',
    resetConfirmTitle: 'Obnovit výchozí vzhled?',
    resetConfirmDesc:
      'Tímto obnovíš všechny barvy, nastavení skla, pozadí i písmo na výchozí hodnoty. Uložené vlastní presety zůstanou zachovány.',
    resetConfirmAction: 'Obnovit výchozí',
    languageTitle: 'Jazyk',
    languageDesc: 'Vyber si jazyk rozhraní aplikace Velo.',
    quickPresets: 'Předvolby',
    customPresets: 'Vlastní presety',
    addPreset: 'Přidat preset',
    presetLimitReached: 'Limit dosažen (20)',
    presetNamePlaceholder: 'Název presetu...',
    presetModalTitle: 'Uložit aktuální vzhled',
    savePreset: 'Uložit preset',
    presetHint: 'Uložit aktuální vzhled',
    moveLeft: 'Posunout doleva',
    moveRight: 'Posunout doprava',
    presetOptions: 'Možnosti presetu',
    scrollLeft: 'Posunout vlevo',
    scrollRight: 'Posunout vpravo',
    presetDark: 'Tmavý',
    presetLight: 'Světlý',
    presetSavedToast: (name: string) => `Uložen preset „${name}“`,
    presetAppliedToast: (name: string) => `Použit preset „${name}“`,
    presetDeletedToast: 'Preset smazán',
    presets: {
      'cover-aura': {
        name: 'Aura obalu',
        description: 'Pozadí z obalu s hlubokým sklem',
      },
      'obsidian-glass': {
        name: 'Obsidián',
        description: 'Tmavé kouřové sklo nad vlnami',
      },
      'warm-vinyl': {
        name: 'Teplý tón',
        description: 'Hřejivé sklo ve stylu lampáče',
      },
      'frost-day': {
        name: 'Mrazivý den',
        description: 'Světlé matné sklo pro denní světlo',
      },
      'aurora-studio': {
        name: 'Polární záře',
        description: 'Chladné mátové sklo nad oceánem',
      },
    },
    accentTitle: 'Barva tlačítek',
    useCover: 'Podle obalu',
    usingCover: 'Z obalu',
    coverAvgTitle: 'Obal skladby',
    primaryButton: 'Hlavní barva',
    coverTag: 'OBAL',
    glassThemeMode: 'Motiv skla',
    darkGlass: 'Tmavé sklo',
    lightFrost: 'Světlé sklo',
    panelColor: 'Barva panelů',
    reflectionColor: 'Barva odlesku',
    followMode: 'Podle režimu',
    customColor: 'Vlastní barva',
    panelColorPicker: 'Vlastní barva panelů',
    reflectionColorPicker: 'Vlastní barva odlesku',
    textColor: 'Barva textu',
    textColorPicker: 'Vlastní barva textu',
    lyricsHighlight: 'Barva textů',
    songCover: 'Obal',
    matchButton: 'Jako tlačítka',
    customLyricsColor: 'Vlastní barva',
    appIconColor: 'Barva ikony',
    original: 'Výchozí',
    customIconColor: 'Vlastní barva',
    visualizerColor: 'Barva vizualizéru',
    customVisualizerColor: 'Vlastní barva vizualizéru',
    liquidGlassTitle: 'Sklo a rozostření',
    bgBlur: 'Rozostření pozadí',
    bgDim: 'Ztmavení pozadí',
    panelBlur: 'Rozostření panelů',
    glassRefraction: 'Lom skla',
    glassOpacity: 'Průhlednost skla',
    cornerRoundness: 'Zaoblení rohů',
    cornerShape: 'Tvar rohů',
    round: 'Oblé',
    squircle: 'Squircle',
    bgSourceTitle: 'Pozadí',
    bgModes: {
      cover: 'Obal',
      wallpaper: 'Tapety',
      custom: 'Vlastní',
      gradient: 'Přechod',
      solid: 'Barva',
    },
    bgCoverDesc: (px) =>
      `Pozadí se plynule mění podle obalu přehrávané skladby (rozostření ${px}px).`,
    ambientWarp: 'Plynulé vlnění barev',
    wallpapers: {
      'obsidian-silk': 'Obsidián',
      'aurora-glass': 'Aurora',
      'amber-dusk': 'Soumrak',
      'pearl-mist': 'Perla',
      'frutiger-aero': 'Frutiger Aero',
    },
    replaceImage: 'Změnit obrázek',
    uploadImage: 'Nahrát obrázek',
    customBgHint: 'Uloženo v zařízení, zůstane i po restartu.',
    startColor: 'První barva',
    endColor: 'Druhá barva',
    solidColorLabel: 'Barva pozadí',
    solidColorHint: 'Jednolité pozadí bez záře, rozostření a nádechu.',
    bgReactionTitle: 'Reakce pozadí na basy',
    bgReactionDesc: 'Při silných basech se pozadí jemně zatřese a rozsvítí.',
    bgReactionShake: 'Intenzita třesu',
    bgReactionLight: 'Intenzita světla',
    bgReactionFreq: 'Frekvence reakce',
    bgReactionFreqHint: 'Reaguje na basy a zvuk až do této frekvence.',
    bgReactionShakeUI: 'Třást celým rozhraním při silných basech',
    navTypeTitle: 'Navigace, písmo a přehrávač',
    navTypeDesc: 'Vyber si boční panel nebo horní tlačítko menu, písmo a mini vizualizér.',
    miniVisualizer: 'Mini vizualizér v přehrávači',
    navLayout: 'Rozvržení menu',
    sidebar: 'Panel',
    menuBtn: 'Menu',
    typography: 'Písmo',
    fonts: {
      modern: 'Moderní',
      geometric: 'Geometrické',
      grotesk: 'Neo Grotesk',
      inter: 'Minimal',
      rounded: 'Kulaté',
      editorial: 'Redakční',
      serif: 'Patkové',
      mono: 'Retro Mono',
    },
    customFont: 'Vlastní písmo',
    customFontDesc: 'Zadej název z Google Fonts nebo písmo z počítače.',
    activeFont: (name) => `Aktivní: ${name}`,
    customFontPlaceholder: 'např. Syne, Poppins, Manrope, Arial...',
    applyFont: 'Použít',
    tryLabel: 'Zkus:',
    autoSaveNote: (colorLabel, blur, defaultBlur) =>
      `Vše se ukládá automaticky (${colorLabel} · ${blur}px · výchozí ${defaultBlur}px).`,
    cacheTitle: 'Mezipaměť zvuku',
    cacheDesc:
      'Přehrané skladby se ukládají pro okamžité spuštění bez stahování. Místní soubory a playlisty se nemažou.',
    clearCache: 'Vymazat',
    swatches: {
      'Velo Violet': 'Fialová Velo',
      Yellow: 'Žlutá',
      Lime: 'Limetková',
      Sage: 'Šalvějová',
      Blue: 'Modrá',
      Pink: 'Růžová',
      Mint: 'Mátová',
      Red: 'Červená',
      Violet: 'Fialová',
    },
    exportImportShortcut: 'Export / Import',
    exportImportTitle: 'Export a import vzhledu',
    exportImportDesc:
      'Zkopíruj celé nastavení vzhledu jako čistý text nebo sem vlož nastavení od jiného uživatele.',
    exportTitle: 'Export vzhledu',
    importTitle: 'Import vzhledu',
    copyText: 'Kopírovat text',
    copied: 'Zkopírováno',
    pastePlaceholder: 'Sem vlož exportovaný text vzhledu...',
    applyAppearance: 'Použít vzhled',
    clearText: 'Vymazat',
    charCount: (n) => `${n.toLocaleString('cs-CZ')} znaků`,
    includesCustomImage: 'Obsahuje komprimovaný obrázek pozadí',
    compressingImage: 'Komprimuji obrázek pozadí…',
    importErrorInvalid:
      'Text vzhledu se nepodařilo načíst. Zkontroluj, že jsi vložil celý exportovaný text.',
    importErrorImage:
      'Barvy byly použity, ale zakódovaný obrázek pozadí je neplatný nebo poškozený.',
    backupTitle: 'Záloha a obnova mezipaměti',
    backupDesc:
      'Zkopíruj kompaktní textovou zálohu (uložené skladby, alba, interpreti, playlisty, historie, seznam kešovaných skladeb, vlastní texty a vlastní presety) pro poslání přes WhatsApp a obnovení po resetu PC. Audio se po přehrání znovu uloží samo.',
    backupExportTitle: 'Export zálohy',
    backupImportTitle: 'Import zálohy',
    backupPastePlaceholder: 'Sem vlož exportovaný text zálohy...',
    backupImportBtn: 'Obnovit zálohu',
    backupSummary: (songs, playlists, history, lyrics, presets = 0) =>
      `${csPlural(songs, 'skladba', 'skladby', 'skladeb')} · ${csPlural(playlists, 'playlist', 'playlisty', 'playlistů')} · ${history} historie · ${csPlural(lyrics, 'text', 'texty', 'textů')}${presets > 0 ? ` · ${csPlural(presets, 'preset', 'presety', 'presetů')}` : ''}`,
    backupFitsWhatsApp: 'Vejde se do 1 zprávy na WhatsApp',
    backupTooLongWhatsApp: 'Delší než 1 zpráva na WhatsApp',
    backupErrorInvalid:
      'Text zálohy se nepodařilo načíst. Zkontroluj, že jsi zkopíroval celý text.',
  },
  modals: {
    importTitle: 'Import z YouTube',
    importDesc:
      'Vlož odkaz na veřejný či neveřejný playlist (nebo video) z YouTube a ulož si ho do Velo.',
    loadingPlaylist: 'Načítám…',
    fetchPlaylist: 'Načíst',
    readyToImport: (n) => `Připraveno: ${csPlural(n, 'skladba', 'skladby', 'skladeb')}`,
    byAuthor: (author) => `od ${author}`,
    moreIncluded: (n) => `+ dalších ${n}`,
    saveLocalPlaylist: 'Uložit playlist',
    importedDesc: (author) => `Import z YouTube · ${author}`,
    importErrFallback: 'Playlist z YouTube nelze načíst.',
    importErrFetch: 'Chyba při načítání playlistu.',
    createTitle: 'Nový playlist',
    playlistName: 'Název',
    playlistNamePlaceholder: 'Noční jízda',
    descriptionOptional: 'Popis (volitelné)',
    descriptionPlaceholder: 'Klidná hudba na večer',
    coverAccent: 'Barva obalu',
    importFromYt: 'Import z YouTube',
    createPlaylistBtn: 'Vytvořit',
    addTitle: 'Přidat do playlistu',
    newPlaylist: 'Nový playlist',
    playlistNameShortPlaceholder: 'Název playlistu…',
    createAndAdd: 'Vytvořit',
    noPlaylistsTitle: 'Zatím žádné playlisty',
    noPlaylistsHint: 'Klikni na Nový playlist a přidej skladbu.',
  },
  toasts: {
    catalogOffline: 'Katalog je nedostupný. Místní soubory fungují dál.',
    cacheCleared: 'Mezipaměť vymazána',
    cacheClearFailed: 'Mezipaměť nelze vymazat',
    localNotFound: 'Místní soubor nebyl v úložišti nalezen.',
    scStreamFailed: 'Skladbu ze SoundCloudu nelze přehrát. Zkus jinou.',
    hlsUnsupported: 'Přehrávání HLS tento prohlížeč nepodporuje.',
    previewFallback: 'Plná verze nedostupná — hraje 30s ukázka.',
    noStream: 'Pro tuto skladbu není dostupný stream.',
    searchFailed: 'Hledání selhalo. Zkus to znovu.',
    albumLoadFailed: 'Album se nepodařilo načíst.',
    artistLoadFailed: 'Umělce se nepodařilo načíst.',
    removedFromLib: (t) => `Odebráno: „${t}“`,
    savedToLib: (t) => `Uloženo: „${t}“`,
    removedAlbum: (t) => `Odebráno album „${t}“`,
    savedAlbum: (t) => `Uloženo album „${t}“`,
    unfollowedArtist: (n) => `Zrušeno sledování: ${n}`,
    savedArtist: (n) => `Sleduješ: ${n}`,
    alreadyInPlaylist: (n) => `Už je v „${n}“`,
    addedToPlaylist: (n) => `Přidáno do „${n}“`,
    playlistDeleted: 'Playlist smazán',
    noAudioFiles: 'Žádné podporované zvukové soubory.',
    importedLocal: (n) => `Přidáno: ${csPlural(n, 'skladba', 'skladby', 'skladeb')}`,
    removedLocal: 'Soubor odebrán',
    customBgUpdated: 'Pozadí změněno',
    customBgRemoved: 'Pozadí odebráno',
    embedBlocked: 'Tento stream nelze vložit. Přeskakuji…',
    customLyricsSaved: 'Text uložen',
    customLyricsCleared: 'Text smazán',
    appearanceReset: 'Vzhled obnoven',
    appearanceImported: 'Vzhled importován',
    appearanceCopied: 'Text vzhledu zkopírován',
    backupCopied: 'Text zálohy zkopírován',
    backupImported: (n) =>
      n > 0 ? `Obnoveno: ${n} položek` : 'Záloha je už aktuální',
    audioReset: 'Zvuk obnoven',
    importedYt: (name, n) => `Importováno „${name}“ (${csPlural(n, 'skladba', 'skladby', 'skladeb')})`,
    createdPlaylist: (name) => `Vytvořen playlist „${name}“`,
    createdAndAdded: (name) => `Vytvořeno „${name}“ a přidáno`,
  },
};

export const DICTIONARIES: Record<AppLanguage, Translations> = { en, cs };

export function getTranslations(lang?: AppLanguage): Translations {
  return lang === 'cs' ? cs : en;
}

interface I18nContextValue {
  lang: AppLanguage;
  t: Translations;
}

const I18nContext = createContext<I18nContextValue>({ lang: 'en', t: en });

export function LanguageProvider({
  lang,
  children,
}: {
  lang: AppLanguage;
  children: ReactNode;
}) {
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <I18nContext.Provider value={{ lang, t: getTranslations(lang) }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
