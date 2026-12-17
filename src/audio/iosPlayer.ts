import { createBufferPlayer } from "@/audio/bufferPlayer";
import { createElementPlayer } from "@/audio/elementPlayer";
import type { Player } from "@/audio/player";

// A decoded song takes about 23 MB of memory a minute (stereo, 48 kHz), and a
// phone's browser reloads a page that takes too much.
const MAX_DECODED_SECONDS = 11 * 60;
// When iOS doesn't say how long a song is: about 11 minutes of 128 kbps MP3.
const MAX_DECODED_BYTES_UNKNOWN_LENGTH = 10 * 1024 * 1024;

type Decode = (file: File) => Promise<AudioBuffer>;

const decodeFile: Decode = async (file) => {
  // Decoding needs a context but no audio output, so an offline one does.
  const context = new OfflineAudioContext(2, 1, 44100);
  return context.decodeAudioData(await file.arrayBuffer());
};

/** iPhone or iPad, in any browser. An iPad says it is a Mac with a touch screen. */
export function isIos(device: {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
}): boolean {
  return (
    /iPhone|iPad|iPod/.test(device.userAgent) ||
    (device.platform === "MacIntel" && device.maxTouchPoints > 1)
  );
}

/**
 * Safari on iOS drops audio every time an <audio> element's speed changes, so
 * songs are decoded and played from memory. A song that is too long for that,
 * or won't decode, is played with the element.
 */
export function createIosPlayer(
  audio: HTMLAudioElement,
  decode: Decode = decodeFile,
): Player {
  const element = createElementPlayer(audio);
  const buffer = createBufferPlayer();
  let decoded = false;
  const active = () => (decoded ? buffer : element);

  return {
    prepare(url, file, duration, ready) {
      let cancelled = false;
      const fits =
        duration === null
          ? file.size <= MAX_DECODED_BYTES_UNKNOWN_LENGTH
          : duration <= MAX_DECODED_SECONDS;
      if (!fits) ready({ url });
      else
        void decode(file).then(
          (samples) => {
            if (!cancelled) ready({ url, decoded: samples });
          },
          () => {
            if (!cancelled) ready({ url });
          },
        );
      return () => {
        cancelled = true;
      };
    },
    load(song) {
      if (song.decoded) {
        element.dispose();
        decoded = true;
        buffer.load(song.decoded);
      } else {
        buffer.load(null);
        decoded = false;
        element.load(song);
      }
    },
    connect(context) {
      const input = context.createGain();
      element.connect(context).connect(input);
      buffer.connect(context).connect(input);
      return input;
    },
    play: () => active().play(),
    pause: () => active().pause(),
    get paused() {
      return active().paused;
    },
    get currentTime() {
      return active().currentTime;
    },
    get duration() {
      return active().duration;
    },
    get liveSpeed() {
      return decoded;
    },
    seek: (time) => active().seek(time),
    setSpeed(speed) {
      element.setSpeed(speed);
      buffer.setSpeed(speed);
    },
    subscribe(events) {
      const from = (mine: () => boolean) => ({
        time: () => mine() && events.time?.(),
        duration: () => mine() && events.duration?.(),
        play: () => mine() && events.play?.(),
        pause: () => mine() && events.pause?.(),
        error: () => mine() && events.error?.(),
      });
      const stopElement = element.subscribe(from(() => !decoded));
      const stopBuffer = buffer.subscribe(from(() => decoded));
      return () => {
        stopElement();
        stopBuffer();
      };
    },
    dispose() {
      buffer.dispose();
      element.dispose();
    },
  };
}
