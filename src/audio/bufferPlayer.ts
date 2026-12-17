import type { PlayerEvents } from "@/audio/player";

// How often the position is reported while playing, like an element's
// timeupdate.
const TIME_EVERY_MS = 250;

/**
 * Plays a decoded song from memory. A source node plays once and can't be
 * paused, so pausing stops it and remembers the position, and playing or
 * seeking starts a new one. The speed is a parameter of the running node,
 * which is why it can change without a gap. The song repeats, by looping the
 * node itself, so it carries on with no help from the page.
 */
export function createBufferPlayer() {
  let context: AudioContext | null = null;
  let output: GainNode | null = null;
  let buffer: AudioBuffer | null = null;
  let node: AudioBufferSourceNode | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let speed = 1;
  // While a node plays, the position is `offset` plus the time since
  // `anchor` at the current speed. Otherwise it is just `offset`.
  let offset = 0;
  let anchor = 0;
  const subscribers = new Set<PlayerEvents>();
  const emit = (event: keyof PlayerEvents) =>
    subscribers.forEach((events) => events[event]?.());

  const length = () => buffer?.duration ?? 0;
  const position = () =>
    node && context && length() > 0
      ? (offset + (context.currentTime - anchor) * speed) % length()
      : offset;

  function stopNode() {
    clearInterval(timer);
    if (!node) return;
    offset = position();
    node.stop();
    node.disconnect();
    node = null;
  }

  function startNode() {
    if (!context || !output || !buffer) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = speed;
    source.connect(output);
    if (offset >= length() - 0.01) offset = 0;
    anchor = context.currentTime;
    source.start(0, offset);
    node = source;
    timer = setInterval(() => emit("time"), TIME_EVERY_MS);
  }

  return {
    load(song: AudioBuffer | null) {
      const wasPlaying = node !== null;
      stopNode();
      buffer = song;
      offset = 0;
      if (wasPlaying) emit("pause");
      emit("duration");
      emit("time");
    },
    connect(audioContext: AudioContext): AudioNode {
      context = audioContext;
      output = audioContext.createGain();
      return output;
    },
    async play() {
      if (!context || !buffer) throw new Error("No song to play");
      if (node) return;
      startNode();
      emit("play");
    },
    pause() {
      if (!node) return;
      stopNode();
      emit("pause");
    },
    get paused() {
      return node === null;
    },
    get currentTime() {
      return position();
    },
    get duration() {
      return length();
    },
    seek(time: number): number | null {
      if (!Number.isFinite(time) || !buffer) return null;
      const playing = node !== null;
      stopNode();
      offset = Math.min(length(), Math.max(0, time));
      if (playing) startNode();
      return offset;
    },
    setSpeed(value: number) {
      if (node && context) {
        offset = position();
        anchor = context.currentTime;
        node.playbackRate.setValueAtTime(value, context.currentTime);
      }
      speed = value;
    },
    subscribe(events: PlayerEvents) {
      subscribers.add(events);
      return () => {
        subscribers.delete(events);
      };
    },
    dispose() {
      stopNode();
      buffer = null;
      offset = 0;
      subscribers.clear();
      output?.disconnect();
    },
  };
}

export type BufferPlayer = ReturnType<typeof createBufferPlayer>;
