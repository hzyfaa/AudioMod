interface Controls {
  play(): void;
  pause(): void;
}

interface Playback {
  playing: boolean;
  position: number;
  /** 0 while unknown. */
  duration: number;
  speed: number;
}

/**
 * The system's media controls: the lock screen on a phone, media keys and the
 * browser's media control on a desktop. Does nothing where the browser has no
 * Media Session API.
 *
 * Play and pause only: iOS doesn't act on skipping or scrubbing for audio
 * played through Web Audio (ARCHITECTURE.md "Website player").
 */
export function createMediaSession(controls: Controls) {
  if (!("mediaSession" in navigator))
    return { setSong() {}, update() {}, dispose() {} };
  const session = navigator.mediaSession;

  const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
    ["play", () => controls.play()],
    ["pause", () => controls.pause()],
  ];
  const setHandler = (
    action: MediaSessionAction,
    handler: MediaSessionActionHandler | null,
  ) => {
    try {
      session.setActionHandler(action, handler);
    } catch {
      // This browser doesn't have this action. The others still work.
    }
  };
  handlers.forEach(([action, handler]) => setHandler(action, handler));

  return {
    setSong(title: string) {
      session.metadata = new MediaMetadata({
        title,
        artist: "AudioMod",
        artwork: [
          { src: "/artwork-512.png", sizes: "512x512", type: "image/png" },
        ],
      });
      session.playbackState = "paused";
    },
    update({ playing, position, duration, speed }: Playback) {
      if (!session.metadata) return;
      session.playbackState = playing ? "playing" : "paused";
      if (!Number.isFinite(duration) || duration <= 0) return;
      try {
        session.setPositionState?.({
          duration,
          position: Math.min(duration, Math.max(0, position)),
          playbackRate: speed,
        });
      } catch {
        // Only the time shown by the system is lost.
      }
    },
    dispose() {
      handlers.forEach(([action]) => setHandler(action, null));
      session.metadata = null;
      session.playbackState = "none";
    },
  };
}

export type MediaSessionControls = ReturnType<typeof createMediaSession>;
