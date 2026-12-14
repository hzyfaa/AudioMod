// Shared with the extension so both surfaces have the same equalizer, reverb
// and volume.
import { createEqualizer, EQ_FREQUENCIES } from "../../extension/equalizer.js";
import { createReverb } from "../../extension/reverb.js";
import {
  createVolume,
  DEFAULT_VOLUME,
  MAX_VOLUME,
} from "../../extension/volume.js";

// The website's sliders and settings use the extension's bands and volume range.
export { DEFAULT_VOLUME, EQ_FREQUENCIES, MAX_VOLUME };

/** One effects chain per audio element, reused when its file changes. */
export function createAudioGraph(
  context: AudioContext,
  audio: HTMLAudioElement,
) {
  const volume = createVolume(context);
  const equalizer = createEqualizer(context);
  // Builds its impulse once here, not on every upload.
  const reverb = createReverb(context);

  const source = context.createMediaElementSource(audio);
  source.connect(equalizer.input);
  equalizer.output.connect(reverb.input);
  reverb.output.connect(volume.input);
  volume.output.connect(context.destination);

  // The shared effects throw on invalid input; the website ignores it.
  return {
    setReverb(value: number) {
      if (!Number.isFinite(value)) return;
      reverb.setAmount(value);
    },
    setVolume(value: number) {
      if (!Number.isFinite(value)) return;
      volume.setVolume(value);
    },
    setEQ(index: number, gain: number) {
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= EQ_FREQUENCIES.length ||
        !Number.isFinite(gain)
      )
        return;
      equalizer.setBand(index, gain);
    },
    disconnect() {
      source.disconnect();
      equalizer.disconnect();
      reverb.disconnect();
      volume.disconnect();
    },
  };
}

export type AudioGraph = ReturnType<typeof createAudioGraph>;
