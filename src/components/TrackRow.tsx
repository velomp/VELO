import { Heart, Pause, Play, Plus, Trash2 } from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import { Artwork } from './Artwork';
import { formatTime } from '../lib/storage';
import { useI18n } from '../lib/i18n';

interface TrackRowProps {
  track: Track;
  index: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isSaved: boolean;
  playlists?: Playlist[];
  onPlay: () => void;
  onToggleSave: () => void;
  onAddToPlaylist: (playlistId?: string) => void;
  onOpenAlbum?: () => void;
  onOpenArtist?: () => void;
  onRemove?: () => void;
  removeLabel?: string;
}

export function TrackRow({
  track,
  index,
  isCurrent,
  isPlaying,
  isSaved,
  playlists,
  onPlay,
  onToggleSave,
  onAddToPlaylist,
  onOpenAlbum,
  onOpenArtist,
  onRemove,
  removeLabel,
}: TrackRowProps) {
  const { t } = useI18n();
  const effectiveRemoveLabel = removeLabel || t.common.remove;

  const sourceLabel =
    track.source === 'spotify'
      ? 'Spotify'
      : track.source === 'ytmusic'
        ? 'YouTube Music'
        : track.source === 'soundcloud'
          ? track.isFullStream
            ? 'SoundCloud'
            : t.common.scPreview
          : track.source === 'audius'
            ? 'Audius'
            : track.source === 'youtube'
              ? 'YouTube'
              : track.source === 'local'
                ? t.common.localFile
                : track.previewFallback
                  ? t.common.preview30s
                  : t.common.fullSong;

  return (
    <div
      className={`group grid grid-cols-[32px_minmax(0,1.6fr)_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 rounded-xl transition-colors duration-150 ${
        isCurrent ? 'bg-white/10 dark:bg-white/[0.09]' : 'glass-row'
      }`}
    >
      {/* Index / Play toggle */}
      <button
        type="button"
        onClick={onPlay}
        className="w-8 h-8 flex items-center justify-center rounded-lg text-sm font-mono-num cursor-pointer"
        style={isCurrent ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
        aria-label={isCurrent && isPlaying ? t.common.pauseTitle(track.title) : t.common.playTitle(track.title)}
      >
        <span className={isCurrent ? 'hidden' : 'group-hover:hidden'}>{index + 1}</span>
        <span className={isCurrent ? 'flex items-center justify-center' : 'hidden group-hover:flex items-center justify-center'}>
          {isCurrent && isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </span>
      </button>

      {/* Artwork + Title + Artist */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onPlay}
          className="relative shrink-0 cursor-pointer rounded-lg overflow-hidden"
          aria-label={t.common.playTitle(track.title)}
        >
          <Artwork src={track.artwork} alt={track.title} className="w-10 h-10" rounded="rounded-lg" />
        </button>
        <div className="min-w-0">
          <button
            type="button"
            onClick={onPlay}
            className="block w-full text-left text-sm font-medium truncate cursor-pointer hover:underline"
            style={{ color: isCurrent ? 'var(--accent)' : 'var(--fg-primary)' }}
          >
            {track.title}
          </button>
          <div className="flex items-center gap-1.5 text-xs truncate" style={{ color: 'var(--fg-muted)' }}>
            {onOpenArtist && track.artistId && (track.source === 'itunes' || track.source === 'spotify') ? (
              <button
                type="button"
                onClick={onOpenArtist}
                className="truncate hover:underline cursor-pointer"
                style={{ color: 'var(--fg-secondary)' }}
              >
                {track.artist}
              </button>
            ) : (
              <span className="truncate">{track.artist}</span>
            )}
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap shrink-0">{sourceLabel}</span>
          </div>
        </div>
      </div>

      {/* Album */}
      <div className="min-w-0 hidden sm:block">
        {onOpenAlbum && track.albumId && (track.source === 'itunes' || track.source === 'spotify') ? (
          <button
            type="button"
            onClick={onOpenAlbum}
            className="text-xs truncate hover:underline cursor-pointer block max-w-full text-left"
            style={{ color: 'var(--fg-muted)' }}
          >
            {track.album}
          </button>
        ) : (
          <span className="text-xs truncate block" style={{ color: 'var(--fg-muted)' }}>
            {track.album}
          </span>
        )}
      </div>

      {/* Controls & Duration */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleSave}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            isSaved ? '' : 'opacity-60 group-hover:opacity-100'
          }`}
          style={isSaved ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
          aria-label={isSaved ? t.common.removeFromLibrary : t.common.saveToLibrary}
          title={isSaved ? t.common.savedInLibrary : t.common.saveToLibrary}
        >
          <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
        </button>

        {/* Open Add to Playlist modal */}
        <button
          type="button"
          onClick={() => onAddToPlaylist()}
          className="w-8 h-8 rounded-lg flex items-center justify-center opacity-60 group-hover:opacity-100 hover:bg-white/10 transition-colors cursor-pointer"
          style={{ color: 'var(--fg-muted)' }}
          aria-label={t.common.addToPlaylist}
          title={t.common.addToPlaylist}
        >
          <Plus className="w-4 h-4" />
        </button>

        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="w-8 h-8 rounded-lg flex items-center justify-center opacity-50 hover:opacity-100 hover:bg-red-500/15 hover:text-red-400 transition-colors cursor-pointer"
            style={{ color: 'var(--fg-muted)' }}
            aria-label={effectiveRemoveLabel}
            title={effectiveRemoveLabel}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}

        <span
          className="w-11 text-right text-xs font-mono-num shrink-0"
          style={{ color: 'var(--fg-muted)' }}
        >
          {track.duration > 0 ? formatTime(track.duration) : '--:--'}
        </span>
      </div>
    </div>
  );
}
