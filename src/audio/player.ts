/**
 * What useAudio needs from whatever plays the song. Effects, file checks,
 * errors and state for the UI live in the hook; how the samples are played
 * lives behind this.
 */
export interface Player {
  /** Makes `url` the song. It starts from the beginning, paused. */
  load(url: string): void;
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
  /** Also when the song reaches its end. */
  pause?: () => void;
  /** The song can't be read. */
  error?: () => void;
}
