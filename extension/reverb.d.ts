// Types for reverb.js, which is plain JavaScript so the extension can load it
// without a build step. The website imports the same file through Vite.

export interface Reverb {
  readonly input: GainNode;
  readonly output: GainNode;
  getAmount(): number;
  /** Reverb amount in percent, clamped to 0–100. Throws if not finite. */
  setAmount(value: number): void;
  disconnect(): void;
}

export function createReverb(context: BaseAudioContext): Reverb;
