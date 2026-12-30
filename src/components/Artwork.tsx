import { useState, useEffect, type CSSProperties } from 'react';
import { Disc3, Music2, UserRound } from 'lucide-react';

interface ArtworkProps {
  src?: string;
  alt: string;
  className?: string;
  rounded?: string;
  kind?: 'track' | 'album' | 'artist' | 'playlist';
  imgStyle?: CSSProperties;
}

export function Artwork({
  src,
  alt,
  className = 'w-12 h-12',
  rounded = 'rounded-lg',
  kind = 'track',
  imgStyle,
}: ArtworkProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${className} ${rounded} shrink-0 flex items-center justify-center relative overflow-hidden`}
        style={{
          background:
            'linear-gradient(135deg, rgba(var(--accent-rgb), 0.30) 0%, rgba(15, 23, 42, 0.58) 100%)',
          border: '1px solid var(--glass-border)',
        }}
        aria-label={alt}
      >
        {kind === 'artist' ? (
          <UserRound className="w-[42%] h-[42%] opacity-70" />
        ) : kind === 'album' ? (
          <Disc3 className="w-[42%] h-[42%] opacity-70" />
        ) : (
          <Music2 className="w-[42%] h-[42%] opacity-70" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} ${rounded} object-cover shrink-0 select-none`}
      style={imgStyle}
      loading="lazy"
    />
  );
}
