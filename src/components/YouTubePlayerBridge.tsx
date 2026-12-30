import { useEffect, useRef } from 'react';

interface YTPlayer {
  loadVideoById: (id: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  setPlaybackRate?: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayer }) => void;
            onStateChange?: (e: { data: number }) => void;
            onError?: (e?: { data?: number }) => void;
          };
        }
      ) => YTPlayer;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YouTubePlayerBridgeProps {
  videoId: string | null;
  isPlaying: boolean;
  volume: number; // 0..1
  muted: boolean;
  playbackRate: number;
  seekRequest: { time: number; seq: number } | null;
  visible: boolean;
  onProgress: (time: number, duration: number) => void;
  onEnded: () => void;
  onStateChange: (playing: boolean) => void;
  onError: (code?: number) => void;
}

let apiLoadPromise: Promise<void> | null = null;

function loadYouTubeApi(): Promise<void> {
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise<void>((resolve) => {
    const existing = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (existing) existing();
      resolve();
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    document.head.appendChild(tag);
  });
  return apiLoadPromise;
}

export function YouTubePlayerBridge({
  videoId,
  isPlaying,
  volume,
  muted,
  playbackRate,
  seekRequest,
  visible,
  onProgress,
  onEnded,
  onStateChange,
  onError,
}: YouTubePlayerBridgeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const readyRef = useRef(false);
  const loadedIdRef = useRef<string | null>(null);
  const callbacksRef = useRef({ onProgress, onEnded, onStateChange, onError });
  callbacksRef.current = { onProgress, onEnded, onStateChange, onError };
  const latestSeekRef = useRef<{ time: number; seq: number } | null>(seekRequest);
  latestSeekRef.current = seekRequest;
  const recentSeekTargetRef = useRef<{ time: number; until: number } | null>(null);

  useEffect(() => {
    let active = true;
    if (!videoId && !playerRef.current) return;

    loadYouTubeApi().then(() => {
      if (!active || !containerRef.current || playerRef.current) return;
      const mountNode = document.createElement('div');
      containerRef.current.innerHTML = '';
      containerRef.current.appendChild(mountNode);

      const playerVars: Record<string, string | number> = {
        autoplay: isPlaying ? 1 : 0,
        controls: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
      };
      if (typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)) {
        playerVars.origin = window.location.origin;
      }

      playerRef.current = new window.YT!.Player(mountNode, {
        videoId: videoId || undefined,
        playerVars,
        events: {
          onReady: (e) => {
            readyRef.current = true;
            loadedIdRef.current = videoId;
            e.target.setVolume(muted ? 0 : Math.round(volume * 100));
            e.target.setPlaybackRate?.(playbackRate);
            if (videoId && latestSeekRef.current && latestSeekRef.current.time > 0) {
              e.target.seekTo(latestSeekRef.current.time, true);
            }
            if (videoId && isPlaying) {
              e.target.playVideo();
            }
          },
          onStateChange: (e) => {
            if (e.data === 0) {
              callbacksRef.current.onEnded();
            } else if (e.data === 1) {
              callbacksRef.current.onStateChange(true);
            } else if (e.data === 2) {
              callbacksRef.current.onStateChange(false);
            }
          },
          onError: (e) => {
            callbacksRef.current.onError(typeof e?.data === 'number' ? e.data : undefined);
          },
        },
      });
    });

    return () => {
      active = false;
    };
  }, [videoId]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current) return;
    if (videoId) {
      if (loadedIdRef.current !== videoId) {
        loadedIdRef.current = videoId;
        playerRef.current.loadVideoById(videoId);
      }
      if (isPlaying) {
        playerRef.current.playVideo();
      } else {
        playerRef.current.pauseVideo();
      }
    } else {
      playerRef.current.pauseVideo();
      loadedIdRef.current = null;
    }
  }, [videoId, isPlaying]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current) return;
    playerRef.current.setVolume(muted ? 0 : Math.round(volume * 100));
  }, [volume, muted]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current) return;
    playerRef.current.setPlaybackRate?.(playbackRate);
  }, [playbackRate, videoId]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current || !seekRequest || !videoId) return;
    recentSeekTargetRef.current = { time: seekRequest.time, until: Date.now() + 900 };
    playerRef.current.seekTo(seekRequest.time, true);
  }, [seekRequest, videoId]);

  useEffect(() => {
    if (!videoId) return;
    const interval = setInterval(() => {
      if (!readyRef.current || !playerRef.current) return;
      try {
        const t = playerRef.current.getCurrentTime() || 0;
        const d = playerRef.current.getDuration() || 0;
        const recent = recentSeekTargetRef.current;
        if (recent && Date.now() < recent.until && Math.abs(t - recent.time) > 1.5) {
          return;
        }
        recentSeekTargetRef.current = null;
        callbacksRef.current.onProgress(t, d);
      } catch {
        // ignore
      }
    }, 250);
    return () => clearInterval(interval);
  }, [videoId]);

  return (
    <div
      className={
        visible && videoId
          ? 'fixed bottom-28 right-6 z-40 w-[304px] aspect-video rounded-xl overflow-hidden shadow-2xl border border-white/15 bg-black/90 transition-all duration-200'
          : 'fixed -left-[9999px] top-0 w-[320px] h-[180px] opacity-0 pointer-events-none'
      }
      aria-hidden={!visible || !videoId}
    >
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
}
