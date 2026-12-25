import { useEffect, useRef, useState } from "react";

const VIDEO_ID = "ZWUMvE-Iy3s";
const START_AT = 30; // şarkı 30. saniyeden başlar
const VOLUME = 22; // hafif kısık ses (0-100)

const STATE_ENDED = 0;
const STATE_PLAYING = 1;
const STATE_BUFFERING = 3;

interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTPlayerEvent {
  target: YTPlayer;
  data: number;
}

interface YTPlayerOptions {
  videoId: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: (event: YTPlayerEvent) => void;
    onStateChange?: (event: YTPlayerEvent) => void;
  };
}

interface YTNamespace {
  Player: new (element: HTMLElement, options: YTPlayerOptions) => YTPlayer;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise<YTNamespace>((resolve) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previous?.();
        if (window.YT) resolve(window.YT);
      };
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.appendChild(script);
    });
  }
  return apiPromise;
}

export default function MusicPlayer() {
  // muted: ses kapalı (kullanıcı kapattı ya da tarayıcı engellediği için sessiz başladı)
  const [muted, setMuted] = useState(false);
  // waiting: tarayıcı sesli otomatik oynatmayı engelledi, ilk dokunuşta ses açılacak
  const [waiting, setWaiting] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const needsUnlockRef = useRef(false);

  useEffect(() => {
    const wrapper = hostRef.current;
    if (!wrapper) return;

    let disposed = false;
    let checkTimer = 0;
    const host = document.createElement("div");
    wrapper.appendChild(host);

    // ilk kullanıcı etkileşiminde (dokunuş / tıklama / tuş) sesi aç
    const unlock = () => {
      const p = playerRef.current;
      if (disposed || !p || !needsUnlockRef.current) return;
      needsUnlockRef.current = false;
      setMuted(false);
      setWaiting(false);
      p.unMute();
      p.setVolume(VOLUME);
      if (p.getPlayerState() !== STATE_PLAYING) p.playVideo();
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("touchstart", unlock, true);
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    window.addEventListener("touchstart", unlock, true);

    loadYouTubeApi()
      .then((YT) => {
        if (disposed) return;
        playerRef.current = new YT.Player(host, {
          videoId: VIDEO_ID,
          playerVars: {
            autoplay: 1,
            start: START_AT,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
          },
          events: {
            onReady: (event) => {
              if (disposed) return;
              const p = event.target;
              p.setVolume(VOLUME);
              p.seekTo(START_AT, true);
              p.playVideo();
              window.clearTimeout(checkTimer);
              checkTimer = window.setTimeout(() => {
                if (disposed) return;
                const state = p.getPlayerState();
                if (state === STATE_PLAYING || state === STATE_BUFFERING) return;
                // tarayıcı sesli oynatmayı engelledi: sessiz başlat, ilk dokunuşta sesi aç
                needsUnlockRef.current = true;
                setMuted(true);
                setWaiting(true);
                p.mute();
                p.setVolume(VOLUME);
                p.playVideo();
              }, 1800);
            },
            onStateChange: (event) => {
              if (disposed) return;
              if (event.data === STATE_ENDED) {
                // şarkı bitince baştan değil, yine 30. saniyeden devam etsin
                event.target.seekTo(START_AT, true);
                event.target.playVideo();
              }
            },
          },
        });
      })
      .catch(() => {});

    return () => {
      disposed = true;
      window.clearTimeout(checkTimer);
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("touchstart", unlock, true);
      try {
        playerRef.current?.destroy();
      } catch {
        /* yoksay */
      }
      playerRef.current = null;
      needsUnlockRef.current = false;
      host.remove();
    };
  }, []);

  const toggle = () => {
    const p = playerRef.current;
    if (!p) return;
    if (needsUnlockRef.current || p.isMuted()) {
      needsUnlockRef.current = false;
      setMuted(false);
      setWaiting(false);
      p.unMute();
      p.setVolume(VOLUME);
      if (p.getPlayerState() !== STATE_PLAYING) p.playVideo();
    } else {
      setMuted(true);
      p.mute();
    }
  };

  return (
    <>
      {/* sesli oynatılabilmesi için görünmez YouTube iframe kapsayıcısı */}
      <div
        aria-hidden
        style={{
          position: "fixed",
          left: 0,
          top: 0,
          width: 1,
          height: 1,
          overflow: "hidden",
          opacity: 0,
          pointerEvents: "none",
          zIndex: -1,
        }}
      >
        <div ref={hostRef} />
      </div>

      <button
        type="button"
        onClick={toggle}
        aria-label={muted ? "Müziği aç" : "Müziği kapat"}
        aria-pressed={!muted}
        title={muted ? "Müziği aç" : "Müziği kapat"}
        className={`music-toggle fixed z-50 flex items-center justify-center rounded-full ${waiting ? "music-toggle-wait" : ""}`}
        style={{
          right: "max(14px, env(safe-area-inset-right))",
          top: "max(14px, env(safe-area-inset-top))",
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="17"
          height="17"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M9 18V6l10-2v12" />
          <circle cx="6.5" cy="18" r="2.5" />
          <circle cx="16.5" cy="16" r="2.5" />
          {muted && <line x1="3" y1="3" x2="21" y2="21" />}
        </svg>
      </button>
    </>
  );
}
