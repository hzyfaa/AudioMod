// Types for volume.js, which is plain JavaScript so the extension can load it
// without a build step. The website imports the same file through Vite.

/** 100: the sound unchanged. */
export const DEFAULT_VOLUME: number;
/** 200: double. */
export const MAX_VOLUME: number;

export interface Volume {
  readonly input: GainNode;
  readonly output: GainNode;
  getVolume(): number;
  /** Volume in percent, clamped to 0–200. Throws if not finite. */
  setVolume(value: number): void;
  disconnect(): void;
}

export function createVolume(context: BaseAudioContext): Volume;
