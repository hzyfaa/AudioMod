import { EQ_FREQUENCIES } from "./equalizer.js";
import { DEFAULT_VOLUME } from "./volume.js";

// What a tab without a running session shows. The audio host, the background
// worker and the popup all use these, so every place agrees on the defaults.

export function emptyAudioState() {
	return {
		active: false,
		tabId: null,
		sessionId: null,
		volume: DEFAULT_VOLUME,
		eq: EQ_FREQUENCIES.map(() => 0),
		reverb: 0,
	};
}

// speedReason says why speed can't change while a tab is on: "live" (every
// player is a live stream) or "page" (the page's players can't be read).
export function emptyMediaState(
	message = "Start AudioMod to change this tab's playback speed.",
	speedReason = null,
) {
	return {
		playerCount: 0,
		speed: 1,
		speedAvailable: false,
		speedReason,
		speedMessage: message,
	};
}
