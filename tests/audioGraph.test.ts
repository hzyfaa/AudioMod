import { describe, expect, it } from "vitest";
import { createAudioGraph, EQ_FREQUENCIES } from "../src/audio/audioGraph";
import {
  createEqualizer,
  EQ_FREQUENCIES as EXTENSION_EQ_FREQUENCIES,
} from "../extension/equalizer.js";
import { createReverb } from "../extension/reverb.js";
import { MockAudioContext } from "./audioMock";

function setup() {
  const context = new MockAudioContext();
  const graph = createAudioGraph(
    context as unknown as AudioContext,
    document.createElement("audio"),
  );
  // Creation order: the boost, then the shared reverb's input, output, dry and wet.
  const [boost, input, output, dry, wet] = context.gains;
  return { context, graph, boost, input, output, dry, wet };
}

describe("audio effects", () => {
  it("start dry, routes EQ through the shared reverb into the boost, and connects the output once", () => {
    const { context, boost, input, output, dry, wet } = setup();
    expect(dry.gain.value).toBe(1);
    expect(wet.gain.value).toBe(0);
    expect(boost.gain.value).toBe(1);
    expect(context.source.connect).toHaveBeenCalledWith(context.filters[0]);
    expect(context.filters[5].connect).toHaveBeenCalledExactlyOnceWith(input);
    expect(input.connect).toHaveBeenCalledWith(dry);
    expect(input.connect).toHaveBeenCalledWith(context.convolver);
    expect(context.convolver.connect).toHaveBeenCalledWith(wet);
    expect(output.connect).toHaveBeenCalledExactlyOnceWith(boost);
    expect(boost.connect).toHaveBeenCalledExactlyOnceWith(context.destination);
  });

  it("maps boost percentages accurately and caps gain at the original 3x maximum", () => {
    const { graph, boost } = setup();
    const gain = boost.gain;
    for (const [input, expected] of [
      [0, 1],
      [100, 2],
      [200, 3],
      [300, 3],
      [-1, 1],
    ]) {
      graph.setVolumeBoost(input);
      expect(gain.setTargetAtTime).toHaveBeenLastCalledWith(expected, 0, 0.015);
    }
    graph.setVolumeBoost(NaN);
    expect(gain.setTargetAtTime).toHaveBeenCalledTimes(5);
  });

  it("smooth reverb mix without recreating buffer, ignoring invalid values", () => {
    const { context, graph, dry, wet } = setup();
    graph.setReverb(100);
    // The shared reverb's equal-power blend: dry and wet both at 0.71.
    expect(dry.gain.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(
      Math.SQRT1_2,
      12,
    );
    expect(wet.gain.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(
      Math.SQRT1_2,
      12,
    );
    graph.setReverb(0);
    expect(wet.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.015);
    expect(() => graph.setReverb(NaN)).not.toThrow();
    expect(wet.gain.setTargetAtTime).toHaveBeenCalledTimes(2);
    expect(context.createBuffer).toHaveBeenCalledTimes(1);
  });

  it("uses the same reverb impulse as the extension", () => {
    const { context: website } = setup();
    const extension = new MockAudioContext();
    createReverb(extension as unknown as AudioContext);

    const impulse = (context: MockAudioContext) => {
      const buffer = context.convolver.buffer as unknown as AudioBuffer;
      return [0, 1].map((channel) => Array.from(buffer.getChannelData(channel)));
    };
    expect(impulse(website)).toEqual(impulse(extension));
  });

  it("takes its equalizer bands from the extension's equalizer", () => {
    // One list of bands, so the website's slider labels can't drift apart.
    expect(EQ_FREQUENCIES).toBe(EXTENSION_EQ_FREQUENCIES);
  });

  it("shapes sound with the same equalizer filters as the extension", () => {
    const website = new MockAudioContext();
    website.sampleRate = 48000;
    const graph = createAudioGraph(
      website as unknown as AudioContext,
      document.createElement("audio"),
    );
    const extension = new MockAudioContext();
    extension.sampleRate = 48000;
    const equalizer = createEqualizer(extension as unknown as AudioContext);

    graph.setEQ(0, 99);
    graph.setEQ(3, -4.5);
    equalizer.setBand(0, 99);
    equalizer.setBand(3, -4.5);

    const filterSettings = (context: MockAudioContext) =>
      context.filters.map((filter) => ({
        type: filter.type,
        frequency: filter.frequency.value,
        Q: filter.Q.value,
        gain: filter.gain.value,
        changes: filter.gain.setTargetAtTime.mock.calls,
      }));
    expect(filterSettings(website)).toEqual(filterSettings(extension));
  });

  it("clamp EQ and reject invalid band indices", () => {
    const { context, graph } = setup();
    graph.setEQ(0, 99);
    expect(context.filters[0].gain.setTargetAtTime).toHaveBeenCalledWith(
      12,
      0,
      0.015,
    );
    graph.setEQ(-1, 3);
    graph.setEQ(6, 3);
    graph.setEQ(0.5, 3);
    graph.setEQ(0, Infinity);
    expect(context.filters[0].gain.setTargetAtTime).toHaveBeenCalledTimes(1);
  });

  it("disconnect every node when disposed", () => {
    const { context, graph } = setup();
    graph.disconnect();
    for (const node of [
      context.source,
      ...context.filters,
      ...context.gains,
      context.convolver,
    ]) {
      expect(node.disconnect).toHaveBeenCalledTimes(1);
    }
  });
});
