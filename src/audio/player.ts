/** A song that is ready to load. */
export interface Song {
  url: string;
  /** Its samples, if it is to be played from memory. */
  decoded?: AudioBuffer;
}

/**
 * What useAudio needs from whatever plays the song. Effects, file checks,
 * errors and state for the UI live in the hook; how the samples are played
 * lives behind this.
 */
export interface Player {
  /**
   * Gets a readable file ready to load, without touching the current song.
   * `duration` is in seconds, or null if the browser didn't say. Calls `ready`
   * once, unless the returned function cancels it first.
   */
  prepare(
    url: string,
    file: File,
    duration: number | null,
    ready: (song: Song) => void,
  ): () => void;
  /** Makes this the song. It starts from the beginning, paused, and repeats. */
  load(song: Song): void;
  /** The node that feeds the effects. Called once, with the context. */
  connect(context: AudioContext): AudioNode;
  play(): Promise<void>;
  pause(): void;
  readonly paused: boolean;
  /** Seconds, 0 while unknown. */
  readonly currentTime: number;
  /** Seconds, 0 while unknown. */
  readonly duration: number;
  /** Moves within the song and returns the new position, or null if it can't. */
  seek(time: number): number | null;
  /** Whether the loaded song's speed can change on every move of a slider. */
  readonly liveSpeed: boolean;
  /** The pitch follows the speed (slowed songs sound lower). */
  setSpeed(speed: number): void;
  /** Returns a function that stops the listening. */
  subscribe(events: PlayerEvents): () => void;
  dispose(): void;
}

export interface PlayerEvents {
  time?: () => void;
  duration?: () => void;
  play?: () => void;
  pause?: () => void;
  /** The song can't be read. */
  error?: () => void;
}
