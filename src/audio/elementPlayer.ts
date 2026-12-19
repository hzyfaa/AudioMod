import type { Player, PlayerEvents } from "@/audio/player";

/** Plays the song with an <audio> element. */
export function createElementPlayer(audio: HTMLAudioElement): Player {
  let speed = 1;
  const applySpeed = () => {
    audio.preservesPitch = false;
    if (audio.playbackRate !== speed) audio.playbackRate = speed;
  };
  const finite = (seconds: number) => (Number.isFinite(seconds) ? seconds : 0);

  return {
    prepare(url, _file, _duration, ready) {
      ready({ url });
      return () => {};
    },
    load(song) {
      audio.src = song.url;
      audio.loop = true;
    },
    liveSpeed: true,
    connect: (context) => context.createMediaElementSource(audio),
    play() {
      applySpeed();
      return audio.play();
    },
    pause: () => audio.pause(),
    get paused() {
      return audio.paused;
    },
    get currentTime() {
      return finite(audio.currentTime);
    },
    get duration() {
      return finite(audio.duration);
    },
    seek(time) {
      if (!Number.isFinite(time) || !(finite(audio.duration) > 0)) return null;
      audio.currentTime = Math.min(audio.duration, Math.max(0, time));
      return audio.currentTime;
    },
    setSpeed(value) {
      speed = value;
      if (audio.playbackRate !== speed) audio.playbackRate = speed;
    },
    subscribe(events: PlayerEvents) {
      // Loading a file resets the element's speed.
      const onDuration = () => {
        events.duration?.();
        applySpeed();
      };
      const listeners: [string, (() => void) | undefined][] = [
        ["timeupdate", events.time],
        ["loadedmetadata", onDuration],
        ["durationchange", onDuration],
        ["play", events.play],
        ["pause", events.pause],
        ["ended", events.pause],
        ["error", events.error],
      ];
      for (const [type, listener] of listeners)
        if (listener) audio.addEventListener(type, listener);
      return () => {
        for (const [type, listener] of listeners)
          if (listener) audio.removeEventListener(type, listener);
      };
    },
    dispose() {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    },
  };
}
