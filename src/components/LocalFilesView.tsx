import { useRef, useState } from 'react';
import { FolderOpen, Upload, HardDrive, Play, Music2 } from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import { TrackRow } from './TrackRow';
import { useI18n } from '../lib/i18n';

interface LocalFilesViewProps {
  localTracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  savedSongIds: Set<string>;
  playlists: Playlist[];
  importing: boolean;
  onImportFiles: (files: FileList | File[]) => void;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onToggleSaveSong: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onDeleteLocalTrack: (trackId: string) => void;
}

function formatTotalSize(tracks: Track[]): string {
  const bytes = tracks.reduce((sum, t) => sum + (t.fileSize || 0), 0);
  if (bytes === 0) return '0 MB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function LocalFilesView({
  localTracks,
  currentTrackId,
  isPlaying,
  savedSongIds,
  playlists,
  importing,
  onImportFiles,
  onPlayTrack,
  onToggleSaveSong,
  onAddToPlaylist,
  onDeleteLocalTrack,
}: LocalFilesViewProps) {
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">{t.local.title}</h1>
          <div className="flex items-center gap-2 text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
            <span className="font-mono-num">{t.common.tracks(localTracks.length)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{t.local.storedLocally(formatTotalSize(localTracks))}</span>
            <span aria-hidden="true">·</span>
            <span>MP3, FLAC, WAV, M4A, OGG</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {localTracks.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayTrack(localTracks[0], localTracks)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold accent-btn cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {t.common.playAll}
            </button>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            {t.local.addFiles}
          </button>
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            {t.local.addFolder}
          </button>
        </div>
      </div>

      {/* Hidden File & Folder Pickers */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.flac,.mp3,.wav,.m4a,.ogg,.aac,.opus"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onImportFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        accept="audio/*,.flac,.mp3,.wav,.m4a,.ogg,.aac,.opus"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onImportFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`glass-panel transition-all duration-200 flex flex-col sm:flex-row items-center justify-between gap-4 ${
          localTracks.length === 0 ? 'p-12 text-center sm:text-left' : 'px-5 py-4'
        } ${dragging ? 'ring-2 ring-[var(--accent)] scale-[1.005]' : ''}`}
      >
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 glass-panel-subtle"
            style={{ color: 'var(--accent)' }}
          >
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-medium">
              {importing
                ? t.local.importing
                : t.local.dropHint}
            </p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--fg-muted)' }}>
              {t.local.dropSubhint}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-4 py-2 rounded-lg text-xs font-semibold glass-panel-subtle hover:bg-white/15 cursor-pointer whitespace-nowrap shrink-0"
        >
          {t.local.browsePc}
        </button>
      </div>

      {/* Track List */}
      {localTracks.length === 0 ? (
        <div className="py-12 flex flex-col items-center text-center gap-2">
          <Music2 className="w-8 h-8 opacity-40" />
          <p className="text-sm font-medium">{t.local.emptyTitle}</p>
          <p className="text-xs max-w-sm" style={{ color: 'var(--fg-muted)' }}>
            {t.local.emptyHint}
          </p>
        </div>
      ) : (
        <div className="glass-panel p-2 space-y-0.5">
          {localTracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              isCurrent={currentTrackId === track.id}
              isPlaying={isPlaying}
              isSaved={savedSongIds.has(track.id)}
              playlists={playlists}
              onPlay={() => onPlayTrack(track, localTracks)}
              onToggleSave={() => onToggleSaveSong(track)}
              onAddToPlaylist={() => onAddToPlaylist(track)}
              onRemove={() => onDeleteLocalTrack(track.id)}
              removeLabel={t.local.deleteFile}
            />
          ))}
        </div>
      )}
    </div>
  );
}
