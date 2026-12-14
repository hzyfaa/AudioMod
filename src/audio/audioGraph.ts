// Shared with the extension so both surfaces have the same reverb.
import { createReverb } from "../../extension/reverb.js";

export const EQ_FREQUENCIES = [60, 150, 400, 1000, 2400, 15000] as const;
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
  const filters = EQ_FREQUENCIES.map((frequency) => {
    const filter = context.createBiquadFilter();
    filter.type = "peaking";
    filter.frequency.value = Math.min(frequency, context.sampleRate / 2);
    filter.Q.value = 1;
    filter.gain.value = 0;
    return filter;
  });
  // Builds its impulse once here, not on every upload.
  const reverb = createReverb(context);
  boost.gain.value = 1;

  const source = context.createMediaElementSource(audio);
  let previous: AudioNode = source;
  for (const filter of filters) {
    previous.connect(filter);
    previous = filter;
  }
  previous.connect(reverb.input);
  reverb.output.connect(boost);
  boost.connect(context.destination);

  const smooth = (parameter: AudioParam, value: number) => {
    // Smooth live slider changes to reduce abrupt discontinuities/clicks.
    parameter.cancelScheduledValues(context.currentTime);
    parameter.setTargetAtTime(value, context.currentTime, 0.015);
  };

  return {
    setReverb(value: number) {
      // The shared reverb throws on invalid input; the website ignores it.
      if (!Number.isFinite(value)) return;
      reverb.setAmount(value);
    },
    setVolumeBoost(value: number) {
      if (!Number.isFinite(value)) return;
      // +100% means 2x gain; +200% retains the original 3x maximum.
      smooth(boost.gain, 1 + clamp(value, 0, MAX_VOLUME_BOOST) / 100);
    },
    setEQ(index: number, gain: number) {
      if (!Number.isInteger(index) || !filters[index] || !Number.isFinite(gain))
        return;
      smooth(filters[index].gain, clamp(gain, -12, 12));
    },
    disconnect() {
      for (const node of [source, ...filters, boost]) {
        node.disconnect();
      }
      reverb.disconnect();
    },
  };
}

export type AudioGraph = ReturnType<typeof createAudioGraph>;
