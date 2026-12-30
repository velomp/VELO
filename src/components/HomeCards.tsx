import { Play, Pause } from 'lucide-react';
import type { Track } from '../types/music';
import { Artwork } from './Artwork';
import { useI18n } from '../lib/i18n';

export interface ListenedArtistSummary {
  key: string;
  name: string;
  artistId?: string;
  artwork?: string;
  tracks: Track[];
  playCount: number;
  lastPlayedAt: number;
}

interface HomeSongCardProps {
  track: Track;
  isCurrent: boolean;
  isPlaying: boolean;
  onPlay: () => void;
  onOpenArtist?: () => void;
}

export function HomeSongCard({
  track,
  isCurrent,
  isPlaying,
  onPlay,
  onOpenArtist,
}: HomeSongCardProps) {
  const { t } = useI18n();
  const isThisPlaying = isCurrent && isPlaying;

  return (
    <div className="group flex flex-col gap-2.5 min-w-0">
      <div className="relative">
        <button
          type="button"
          onClick={onPlay}
          className="block w-full text-left rounded-2xl overflow-hidden cursor-pointer transition-transform duration-200 group-hover:scale-[1.015] shadow-lg"
          aria-label={isThisPlaying ? t.common.pauseTitle(track.title) : t.common.playTitle(track.title)}
        >
          <Artwork
            src={track.artwork}
            alt={track.title}
            kind="track"
            className="w-full aspect-square"
            rounded="rounded-2xl"
          />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlay();
          }}
          className={`absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center accent-btn shadow-xl cursor-pointer transition-all duration-200 ${
            isThisPlaying
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
          }`}
          aria-label={isThisPlaying ? t.common.pauseTitle(track.title) : t.common.playTitle(track.title)}
          title={isThisPlaying ? t.common.pauseTitle(track.title) : t.common.playTitle(track.title)}
        >
          {isThisPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      </div>

      <div className="min-w-0 px-0.5">
        <button
          type="button"
          onClick={onPlay}
          className="block w-full text-left text-sm font-semibold truncate cursor-pointer hover:underline"
          style={isCurrent ? { color: 'var(--accent)' } : undefined}
        >
          {track.title}
        </button>
        {onOpenArtist ? (
          <button
            type="button"
            onClick={onOpenArtist}
            className="block w-full text-left text-xs truncate mt-0.5 cursor-pointer hover:underline"
            style={{ color: 'var(--fg-muted)' }}
          >
            {track.artist}
          </button>
        ) : (
          <div className="text-xs truncate mt-0.5" style={{ color: 'var(--fg-muted)' }}>
            {track.artist}
          </div>
        )}
      </div>
    </div>
  );
}

interface HomeArtistCardProps {
  artist: ListenedArtistSummary;
  isCurrentArtistPlaying: boolean;
  onOpen: () => void;
  onPlay: () => void;
}

export function HomeArtistCard({
  artist,
  isCurrentArtistPlaying,
  onOpen,
  onPlay,
}: HomeArtistCardProps) {
  const { t } = useI18n();

  return (
    <div className="group flex flex-col gap-2.5 min-w-0">
      <div className="relative">
        <button
          type="button"
          onClick={onOpen}
          className="keep-circle block w-full rounded-full overflow-hidden cursor-pointer transition-transform duration-200 group-hover:scale-[1.015] shadow-lg"
          aria-label={t.discover.openArtist(artist.name)}
        >
          <Artwork
            src={artist.artwork}
            alt={artist.name}
            kind="artist"
            className="w-full aspect-square"
            rounded="rounded-full"
          />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlay();
          }}
          className={`keep-circle absolute bottom-2 right-2 w-9 h-9 rounded-full flex items-center justify-center accent-btn shadow-xl cursor-pointer transition-all duration-200 ${
            isCurrentArtistPlaying
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
          }`}
          aria-label={
            isCurrentArtistPlaying
              ? t.discover.pauseArtist(artist.name)
              : t.discover.playArtist(artist.name)
          }
          title={
            isCurrentArtistPlaying
              ? t.discover.pauseArtist(artist.name)
              : t.discover.playArtist(artist.name)
          }
        >
          {isCurrentArtistPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      </div>

      <button
        type="button"
        onClick={onOpen}
        className="min-w-0 text-center cursor-pointer px-0.5"
      >
        <div className="text-sm font-semibold truncate">{artist.name}</div>
        <div
          className="text-xs truncate mt-0.5 opacity-80"
          style={{ color: 'var(--fg-secondary)' }}
        >
          {t.common.plays(artist.playCount)}
        </div>
      </button>
    </div>
  );
}
