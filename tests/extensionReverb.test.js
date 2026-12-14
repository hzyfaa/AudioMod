import { describe, expect, it } from "vitest";
import { createReverb } from "../extension/reverb.js";
import { MockAudioContext } from "./audioMock";

function setup() {
	const context = new MockAudioContext();
	const reverb = createReverb(context);

	return { context, reverb };
}

describe("extension reverb", () => {
	it("starts dry and routes both paths to the output", () => {
		const { context, reverb } = setup();
		const [input, output, dry, wet] = context.gains;

		expect(reverb.getAmount()).toBe(0);
		expect(dry.gain.value).toBe(1);
		expect(wet.gain.value).toBe(0);

		expect(input.connect).toHaveBeenCalledWith(dry);
		expect(input.connect).toHaveBeenCalledWith(context.convolver);
		expect(context.convolver.connect).toHaveBeenCalledWith(wet);
		expect(dry.connect).toHaveBeenCalledWith(output);
		expect(wet.connect).toHaveBeenCalledWith(output);
	});

	it("clamps and smooths the blend without rebuilding the impulse", () => {
		const { context, reverb } = setup();
		const [, , dry, wet] = context.gains;

		reverb.setAmount(150);

		expect(reverb.getAmount()).toBe(100);
		for (const node of [dry, wet]) {
			const [value, startTime, timeConstant] =
				node.gain.setTargetAtTime.mock.lastCall;
			expect(value).toBeCloseTo(Math.SQRT1_2, 12);
			expect([startTime, timeConstant]).toEqual([0, 0.015]);
		}

		reverb.setAmount(-10);

		expect(reverb.getAmount()).toBe(0);
		expect(dry.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, 0.015);
		expect(wet.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.015);

		expect(() => reverb.setAmount(NaN)).toThrow();
		expect(() => reverb.setAmount(Infinity)).toThrow();
		expect(reverb.getAmount()).toBe(0);
		expect(wet.gain.setTargetAtTime).toHaveBeenCalledTimes(2);
		expect(context.createBuffer).toHaveBeenCalledTimes(1);
	});

	it("keeps the overall loudness constant across the slider", () => {
		const { context, reverb } = setup();
		const [, , dry, wet] = context.gains;
		const lastTarget = (node) => node.gain.setTargetAtTime.mock.lastCall[0];

		for (const amount of [0, 10, 25, 50, 75, 90, 100]) {
			reverb.setAmount(amount);
			// The wet signal is uncorrelated with the dry one, so their powers add.
			expect(lastTarget(dry) ** 2 + lastTarget(wet) ** 2).toBeCloseTo(1, 10);
		}
		expect(lastTarget(wet)).toBeCloseTo(lastTarget(dry), 10);

		reverb.setAmount(0);
		expect(lastTarget(dry)).toBe(1);
		expect(lastTarget(wet)).toBe(0);
	});

	it("passes pink noise (music's typical tilt) through the wet path at its own level", () => {
		const { context } = setup();
		const impulse = context.convolver.buffer;

		// Seeded pink noise: white noise through Paul Kellet's pinking filter.
		let seed = 42;
		const white = () => {
			seed = (seed * 1664525 + 1013904223) >>> 0;
			return (seed / 4294967296) * 2 - 1;
		};
		const pink = new Float64Array(60000);
		let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
		for (let i = 0; i < pink.length; i++) {
			const w = white();
			b0 = 0.99886 * b0 + w * 0.0555179;
			b1 = 0.99332 * b1 + w * 0.0750759;
			b2 = 0.969 * b2 + w * 0.153852;
			b3 = 0.8665 * b3 + w * 0.3104856;
			b4 = 0.55 * b4 + w * 0.5329522;
			b5 = -0.7616 * b5 - w * 0.016898;
			pink[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
			b6 = w * 0.115926;
		}

		for (const channel of [0, 1]) {
			const h = impulse.getChannelData(channel);
			let inPower = 0;
			let outPower = 0;
			// Measure after the impulse has fully overlapped the noise.
			for (let n = h.length; n < pink.length; n++) {
				let y = 0;
				for (let k = 0; k < h.length; k++) y += h[k] * pink[n - k];
				inPower += pink[n] ** 2;
				outPower += y * y;
			}
			const levelDb = 10 * Math.log10(outPower / inPower);
			expect(Math.abs(levelDb)).toBeLessThan(0.5);
		}
	});

	it("turns off the browser's own impulse normalization before assigning the impulse", () => {
		const context = new MockAudioContext();
		let normalizeWhenBufferSet;
		let buffer;
		Object.defineProperty(context.convolver, "buffer", {
			get: () => buffer,
			set(value) {
				// Chrome reads `normalize` when the buffer is assigned.
				normalizeWhenBufferSet = context.convolver.normalize;
				buffer = value;
			},
		});

		createReverb(context);

		expect(normalizeWhenBufferSet).toBe(false);
		expect(buffer).toBeDefined();
	});

	it("disconnects all reverb nodes during cleanup", () => {
		const { context, reverb } = setup();

		reverb.disconnect();

		for (const node of [...context.gains, context.convolver]) {
			expect(node.disconnect).toHaveBeenCalledTimes(1);
		}
	});
});

describe("extension reverb sound: a lush dark hall", () => {
	// A real sample rate, so the impulse's times and frequencies mean what they say.
	const rate = 48000;
	const context = new MockAudioContext();
	context.sampleRate = rate;
	createReverb(context);
	const impulse = context.convolver.buffer;

	// Root-mean-square frequency over a time window: a simple brightness measure.
	function brightnessHz(samples, from, to) {
		let power = 0;
		let slope = 0;
		for (let i = Math.floor(from * rate); i < Math.floor(to * rate); i++) {
			power += samples[i] ** 2;
			slope += (samples[i] - samples[i - 1]) ** 2;
		}
		return (rate / (2 * Math.PI)) * Math.sqrt(slope / power);
	}

	it("waits about 20 ms before the reverb starts", () => {
		for (const channel of [0, 1]) {
			const samples = impulse.getChannelData(channel);
			const first = samples.findIndex((sample) => sample !== 0);
			expect(first / rate).toBeGreaterThanOrEqual(0.019);
			expect(first / rate).toBeLessThanOrEqual(0.025);
		}
	});

	it("rings for about 2.5 to 3.1 seconds", () => {
		const samples = impulse.getChannelData(0);
		// Schroeder's method: energy still to come, from each moment on.
		const remaining = new Float64Array(samples.length);
		let energy = 0;
		for (let i = samples.length - 1; i >= 0; i--) {
			energy += samples[i] ** 2;
			remaining[i] = energy;
		}
		const timeAt = (db) =>
			remaining.findIndex((value) => 10 * Math.log10(value / energy) <= db) /
			rate;
		// Reverb time from the fall from -5 to -35 dB, extended to 60 dB.
		const reverbTime = 2 * (timeAt(-35) - timeAt(-5));

		expect(reverbTime).toBeGreaterThanOrEqual(2.5);
		expect(reverbTime).toBeLessThanOrEqual(3.1);
	});

	it("darkens as the tail fades", () => {
		for (const channel of [0, 1]) {
			const samples = impulse.getChannelData(channel);
			const early = brightnessHz(samples, 0.05, 0.3);
			const late = brightnessHz(samples, 1.0, 1.5);

			expect(late).toBeLessThan(2000);
			expect(late).toBeLessThan(early * 0.5);
		}
	});
});
