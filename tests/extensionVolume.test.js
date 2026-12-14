import { describe, expect, it } from "vitest";
import { createVolume, DEFAULT_VOLUME, MAX_VOLUME } from "../extension/volume.js";
import { MockAudioContext } from "./audioMock";

function setup() {
	const context = new MockAudioContext();
	const volume = createVolume(context);
	const [gain] = context.gains;

	return { context, volume, gain };
}

describe("shared volume", () => {
	it("starts at 100%, which leaves the sound unchanged", () => {
		const { volume, gain } = setup();

		expect(DEFAULT_VOLUME).toBe(100);
		expect(MAX_VOLUME).toBe(200);
		expect(volume.getVolume()).toBe(100);
		expect(gain.gain.value).toBe(1);
		expect(volume.input).toBe(gain);
		expect(volume.output).toBe(gain);
	});

	it("turns percent into gain, from silent to double, smoothly", () => {
		const { volume, gain } = setup();

		for (const [percent, expected, stored] of [
			[0, 0, 0],
			[50, 0.5, 50],
			[150, 1.5, 150],
			[200, 2, 200],
			[300, 2, 200],
			[-5, 0, 0],
		]) {
			volume.setVolume(percent);
			expect(volume.getVolume()).toBe(stored);
			expect(gain.gain.setTargetAtTime).toHaveBeenLastCalledWith(
				expected,
				0,
				0.015,
			);
		}
	});

	it("rejects a value that is not a number", () => {
		const { volume, gain } = setup();

		expect(() => volume.setVolume(NaN)).toThrow();
		expect(() => volume.setVolume(Infinity)).toThrow();
		expect(volume.getVolume()).toBe(100);
		expect(gain.gain.setTargetAtTime).not.toHaveBeenCalled();
	});

	it("disconnects its node during cleanup", () => {
		const { volume, gain } = setup();

		volume.disconnect();

		expect(gain.disconnect).toHaveBeenCalledTimes(1);
	});
});
