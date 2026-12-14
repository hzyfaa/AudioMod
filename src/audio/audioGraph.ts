// Shared with the extension so both surfaces have the same equalizer and reverb.
import { createEqualizer, EQ_FREQUENCIES } from "../../extension/equalizer.js";
import { createReverb } from "../../extension/reverb.js";

// The website's sliders and settings use the extension's list of bands.
export { EQ_FREQUENCIES };
export const MAX_VOLUME_BOOST = 200;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** One effects chain per audio element, reused when its file changes. */
export function createAudioGraph(
  context: AudioContext,
  audio: HTMLAudioElement,
) {
  const boost = context.createGain();
  const equalizer = createEqualizer(context);
  // Builds its impulse once here, not on every upload.
  const reverb = createReverb(context);
  boost.gain.value = 1;

  const source = context.createMediaElementSource(audio);
  source.connect(equalizer.input);
  equalizer.output.connect(reverb.input);
  reverb.output.connect(boost);
  boost.connect(context.destination);

  const smooth = (parameter: AudioParam, value: number) => {
    // Smooth live slider changes to reduce abrupt discontinuities/clicks.
    parameter.cancelScheduledValues(context.currentTime);
    parameter.setTargetAtTime(value, context.currentTime, 0.015);
  };

  // The shared effects throw on invalid input; the website ignores it.
  return {
    setReverb(value: number) {
      if (!Number.isFinite(value)) return;
      reverb.setAmount(value);
    },
    setVolumeBoost(value: number) {
      if (!Number.isFinite(value)) return;
      // +100% means 2x gain; +200% retains the original 3x maximum.
      smooth(boost.gain, 1 + clamp(value, 0, MAX_VOLUME_BOOST) / 100);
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
      boost.disconnect();
    },
  };
}

export type AudioGraph = ReturnType<typeof createAudioGraph>;
