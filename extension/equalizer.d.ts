// Types for equalizer.js, which is plain JavaScript so the extension can load
// it without a build step. The website imports the same file through Vite.

/** Centre frequency of each band, in Hz. */
export const EQ_FREQUENCIES: readonly [60, 150, 400, 1000, 2400, 15000];

export interface Equalizer {
  readonly input: BiquadFilterNode;
  readonly output: BiquadFilterNode;
  getGains(): number[];
  /** Band gain in dB, clamped to -12–12. Throws on an invalid band or gain. */
  setBand(index: number, value: number): void;
  disconnect(): void;
}

export function createEqualizer(context: BaseAudioContext): Equalizer;
