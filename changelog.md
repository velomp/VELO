Changelog — Velo (formerly Vespera)
Added
Core Desktop Player & Library: Built Vespera as a liquid-glass Windows music player supporting streaming, local files/folders, custom playlists, YouTube playlist import, and Library favorites for songs, albums, and artists.

Real-Time Lyrics: Integrated synced lyrics lookup across LRCLIB, Genius, and KaraokeTexty.cz (with tag cleanup and stanza extraction), plus a separate Lyrics Highlight Color setting (presets, custom picker, match button color, and song-cover averaging) and layout fixes for the lyrics panel.

Beat-Reactive Visualizers: Added five frame-rate-independent visualizers (requestAnimationFrame delta timing), scrolling support in the visualizer stage, and cover-art palette extraction.

Search Sources & Local Audio: Added YouTube Music and SoundCloud search engines alongside YouTube, Audius, and catalog matching, plus a local yt-dlp audio route for Windows playback.

Audio Studio Popover: Added a slimmer scrollable floating popover anchored to the bottom-right sliders button with playback speed (pitch-follows-speed default), 10-band EQ, presets, tone controls, reverb, balance, and loudness normalization; removed the video-clip camera button and centered the Add to Playlist modal with a + New Playlist action.

Appearance & Customization:

Added 8 preset colors (plus #7C50FF Velo Violet as default), a Song Cover average-color mode across buttons/lyrics/icon, corner roundness scaling, and a Round vs. Squircle shape toggle.

Added ambient cover warp/drift, a sidebar vs. three-lines drawer toggle (with slide-in drawer and modal animations), Frutiger Aero wallpaper, Pure Black backdrop (later requested as a solid color picker), and 8 fonts plus custom font input.

Added a vector Velo app icon with independent color controls and embedded Import from YouTube inside playlist creation (removing the standalone top-left/sidebar extra triggers).

Persistence & Home Feed: Added playback resume (track, queue, timestamp), local audio cache with a Clear Cache option, Czech/English localization, and a Home feed showing Recent Songs (6-column grid) and split artist cards with cached portraits.

Electron & Packaging: Added Electron entry/preload files, frameless window controls with Back/Forward navigation (later reverted to classic Windows controls while keeping electron-main.js and electron-preload.cjs), esbuild server bundling, NSIS/portable electron-builder setup, electron-updater, and GitHub Actions release workflows.

Fixed
Playback & Track Accuracy: Fixed track-row play/pause restarting the current song, upgraded 30-second catalog previews to full matches, and tightened SoundCloud/Audius matching so official tracks (such as EsDeeKid's 4 Raws) aren't replaced by remixes or re-uploads.

Backdrop & Visuals: Fixed AmbientBackdrop stacking behind #root so wallpapers and blurred covers render, removed the blue-tinted default background, removed secondary glow, and fixed artist collaboration splitting (Ektor, DJ Wich).

Electron Startup & CI: Fixed black-screen and spawn node ENOENT startup errors by running bundled server.js in-process with fs.readFile SPA fallback; flagged missing --legacy-peer-deps in GitHub Actions npm install for esbuild/vite conflicts.

Changed
Rebranding & Repo Sync: Renamed the app to Velo, updated package.json metadata, and noted repository migration/deletion steps for Google AI Studio GitHub sync.

Navigation & Home Layout: Removed Lyrics and Visualizer from the sidebar (kept in the player bar), removed the Discover hero banner, and replaced Your Mixes with Recent Songs and Your Artists.


Changelog — Velo (Part 2)
Added
Solid Color Backdrop Picker: Replaced the Pure Black background option with a Solid Color (Barva) picker including quick swatches, a color input with hex readout, and automatic migration keeping previous Pure Black users on #000000.

Lyrics Cover Mode & Layout Controls: Added a full-screen Cover Mode toggle (later switched to a background-free image icon with gray hover highlight), kept the three-lines menu and back arrow visible in the top-left corner, added a seekable time bar with timestamps, matched the play/pause button to Squircle/Round corner roundness, and moved lyrics customization (sync offset, text size, color) into a gear popover.

Lyrics Bottom Visualizer: Re-added a frameless bottom visualizer strip beneath scrolling lyrics with configurable visibility and top/bottom opacity fades.

Lyrics & Cover Volume Controls: Added a synced mute toggle and volume slider to both the Lyrics tab (desktop and mobile) and Cover Mode.

Spotify Search & Direct Audio Helper: Added Spotify as a search engine, removed SoundCloud from search, added cross-platform cache matching, and added a local Windows one-click yt-dlp helper (%LOCALAPPDATA%\Velo) in the Audio popover for smooth pitch-linked speed and EQ.

Changed
Lyrics Toolbar & Track Info: Removed Match Track and Paste LRC buttons, removed the mini visualizer from the Lyrics view, hid the bottom player bar on the Lyrics tab in favor of cover-anchored transport controls, and removed album name, lyrics source text, and Open on links.

Duplicate Deduplication & Catalog Search: Merged cross-source duplicate tracks in history, Recent Songs, and Daily Mixes (preferring Spotify when multiple engines match), and routed Albums and Artists searches/links through Spotify.

Audio Status Badge: Updated the player bar to show Loading… until audio is actually buffered before switching to Direct audio.

Fixed
Startup & Download Performance: Deferred blocking font loading, removed the unused startup catalog fetch, reused IndexedDB connections, deduplicated stream extraction, preserved playback intent across downloads, and added automatic fallback uploads for embed-blocked tracks like 4 Raws by EsDeeKid.

Slowdown & Local Caching: Fixed npm run dist failures caused by missing areSameTrack exports (requiring sync of src/lib/artists.ts, src/lib/mixes.ts, src/App.tsx, and related files), and clarified why direct/cached tracks support smooth slowdown while YouTube embed fallbacks stay locked.

Seek Bar Scrubbing: Fixed clicking the time bar so tracks jump to the selected timestamp instead of restarting from 0:00, using temporary range-seekable (206 Partial Content) fallback files and preserving pending seeks during initialization.

Streaming Speed & Proxy Safeguards: Replaced throttled full/open-ended requests with bounded 512 KB chunks, kept strict input/byte-range validation, scoped helper installation to loopback requests, and restricted media proxies to allowlisted HTTPS hosts.



hangelog — Velo (Part 3)
Added
Lyrics View Redesign & Cover Mode: Redesigned the Lyrics tab into a dual-column layout with no search bar, top-left menu/back controls, upper-right Settings, Lyric Source, and Cover Mode buttons, smooth slide-to-center cover mode transitions, backgroundless header icons, and a Scale cover to fit toggle for large and small windows.

Glass Refraction & Appearance Export: Added an optical SVG feDisplacementMap glass refraction filter with a strength slider in Appearance, a Visualizer Color setting with Follow Mode in the Visualizer tab, and plain-text Appearance export/import with automatic compression for custom background images.

Queue Drawer & Radio Autoplay: Added a slide-over QueueDrawer with a vertical volume popover in PlayerBar, and enabled continuous similar-song radio queues (matching artist, language, and genre) for non-playlist playback.

Cyrillic Transliteration & Backup/Restore: Added toggleable Cyrillic-to-Latin lyrics transliteration (enabled by default) and a WhatsApp-friendly compressed Backup & Restore section in Audio Cache for library, history, playlists, cached track metadata, and custom lyrics.

Promotional Teaser: Added a standalone 15-second 9:16 TikTok/HTML teaser (/velo-teaser.html under public/) featuring Drake's NOKIA.

Changed
UI Polish & Scrollbars: Removed the bottom blur box around the Lyrics visualizer in favor of direct progressive blur and feathered edges, removed the top-bar divider line across tabs, hid scrollbars across the app while keeping scrolling active, and matched Song Cover color extraction for buttons, lyrics, and the app icon to the visualizer's palette logic.

Custom Font Handling: Added and then removed special Italic suffix/style stripping in favor of injecting @font-face (VeloCustom, font-synthesis: none) with Google Fonts fallback, later expanding local name matching to Title Case and PostScript variants (such as Escape6-Bold) across font-weight: 100 900.

Packaging & Caching: Switched npm run dist from a self-extracting portable build to a Windows installer targeting %LOCALAPPDATA%\Programs\Velo (keeping npm run dist:portable available), disabled HTML caching in server.ts, and cleared Electron's HTTP cache on startup.

Fixed
Lyrics & Track Matching: Preferred timestamped LRCLIB entries, ignored parenthetical disambiguation tags like (rap) in KaraokeTexty.cz artist matching, prevented version qualifiers (Slowed, Super Slowed, Ultra Slowed, Speed Up, Hardstyle) from cross-matching unrelated tracks, and fixed PO SVOJEJ CESTE resolution.

Visualizer & Startup Performance: Fixed visualizer stretching/smearing when exiting Cover Mode, avoided wiping Chromium cache or blocking on yt-dlp checks at startup, skipped redundant probes, and pre-resolved the next queued track.



Changelog — Velo (Part 4)
Added
Whole Screen Cover Mode: Added a Cover Mode option to fit the album cover top-to-bottom with a blurred side backdrop, temporary cover-color styling (restoring saved settings on exit), viewport-scaled controls/visualizer, and a UI in whole screen cover toggle.

Cover Tint (3-Stop Luminance Map): Added a toggleable Cover tint color filter mapping 0% to black, 50% to the chosen color, and 100% to white, saved in custom presets/exports and temporarily paused during whole-screen cover mode.

Fallback Visualizer Backdrop: Stretched the visualizer full-width behind all elements at 12% opacity with a top fade when no lyrics are found.

NSIS yt-dlp.exe Hook: Configured the Windows installer to check for, download/verify, and store yt-dlp.exe when missing (noting portable builds update by replacing the .exe and fetching yt-dlp.exe on demand).

GitHub Pages Download Landing Page (docs/): Added an auto-updating download page pulling the latest .exe release metadata from adamkubowich/VELO, localized to English with radial/linear gradients, Greater Theory display typography, and an Apple-inspired glass showcase.

Changed
Custom Font Lookup: Expanded local font resolution for weight words like Bold (e.g., escape6 bold variants) and noted the 2026-12-25 screenshot date as the earliest exact date available from the pasted history.

Persistence & Recovery: Mirrored playlists, custom presets, library, history, custom lyrics, and theme/audio settings into IndexedDB with corrupt-read guards and preset backup/restore support; noted that cached audio count differs from saved/liked Library song count.

CI & Auto-Update Workflow: Wired electron-updater and GitHub Actions (Release Windows Installer) to adamkubowich/VELO, updated release.yml to use npm install --legacy-peer-deps, and guarded against missing build/ assets (such as build/installer.nsh).

Fixed
Lyrics Duration Mismatch: Downgraded LRCLIB synced lyrics to plain text when track duration differs by more than 20 seconds (such as intro-heavy video versions like Harantstrasse) and re-checked on playback duration shifts.

Audio Caching & Retries: Fixed background caching to receive resolved playable tracks, raised yt-dlp cold-start detection timeouts, added /api/capabilities retries, and added multi-attempt 403/410 retries.

Cover Color & Export Encoding: Improved cover-color extraction for B&W covers with colored text (such as Rage Valley), fixed theme image import/export decoding and clipboard fallbacks, and restored original saturate() filters after a brief un-saturated test.



Changelog — Velo (Final Segment: 1.0.0 → 1.0.5)
Added
Cover Tint Auto-Color: Added a Cover option to the Cover tint color picker using the extracted cover color, synced with custom presets, import/export, and backups.

Cover & Preset Swatches for Backgrounds: Added Cover and preset color swatches to both Gradient (start/end) and Solid Color backgrounds, persisted in presets, exports, and backups.

Ring Visualizer Cover Morph: In normal Cover Mode with the ring/round visualizer, the album cover transforms into a circle surrounded by the radial beat bars and glow without a duplicate background visualizer or edge clipping.

Repository Metadata & Icon Support: Added adamkubowich as author/copyright holder with a description in package.json, and removed build/ from .gitignore so build/icon.ico can be tracked and used in Windows builds.

Changed
GitHub Handle & Pages Migration: Updated all references, auto-updater targets, and GitHub Pages download page endpoints from adamkubowich/VELO to velomp/VELO ([https://velomp.github.io/VELO/](https://velomp.github.io/VELO/)).

Centered & Mirrored Visualizer Positioning: Moved the no-lyrics and normal Cover Mode visualizers to the screen center with vertical and horizontal mirroring and top/bottom edge fades (keeping whole-screen cover at the bottom).

Release Versioning: Bumped package versions through 1.0.1, 1.0.2, 1.0.3, 1.0.4, and 1.0.5 for GitHub Actions Release Windows Installer builds and in-app auto-updates.

Fixed
GitHub Release Publishing (422): Fixed electron-builder release creation failures by ensuring the v<version> tag and GitHub release exist before uploading the NSIS installer, blockmap, and latest.yml.

Gradient Cover Color Mismatch: Fixed the second gradient color when set to Cover so it uses the primary extracted cover color instead of a secondary accent shade.
