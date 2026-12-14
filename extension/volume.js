// Volume in percent, shared by the extension and the website: 0% is silent,
// 100% leaves the sound unchanged, 200% doubles it.
export const DEFAULT_VOLUME = 100;
export const MAX_VOLUME = 200;

export function createVolume(context) {
	const gain = context.createGain();
	let volume = DEFAULT_VOLUME;

	gain.gain.value = volume / 100;

	return {
		input: gain,
		output: gain,

		getVolume() {
			return volume;
		},

		setVolume(value) {
			if (!Number.isFinite(value)) {
				throw new Error("Volume must be a finite number.");
			}

			volume = Math.min(MAX_VOLUME, Math.max(0, value));

			gain.gain.cancelScheduledValues(context.currentTime);
			gain.gain.setTargetAtTime(volume / 100, context.currentTime, 0.015);
		},

		disconnect() {
			gain.disconnect();
		},
	};
}
