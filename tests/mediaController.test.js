import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { controlMedia } from "../extension/mediaController.js";

const sessionId = "test-session";

function createMedia(kind = "video", parent = document.body) {
	const element = parent.ownerDocument.createElement(kind);

	element.src = `https://example.com/${kind}.mp4`;

	Object.defineProperty(element, "duration", {
		value: 120,
		configurable: true,
	});

	element.playbackRate = 1.25;
	element.preservesPitch = true;

	parent.append(element);
	return element;
}

function readState() {
	return controlMedia(sessionId, "read");
}

function setSpeed(value, playerId = readState().selectedPlayerId) {
	return controlMedia(sessionId, "set", {
		value,
		playerId,
	});
}

beforeEach(() => {
	document.body.innerHTML = "";
});

afterEach(() => {
	controlMedia(sessionId, "restore");
	delete globalThis.__audioModMediaControllerV1;
	document.body.innerHTML = "";
});

describe("general media controller", () => {
	it("finds a standard audio player without website-specific selectors", () => {
		createMedia("audio");

		expect(readState()).toMatchObject({
			ok: true,
			speedAvailable: true,
			speed: 1.25,
		});
	});

	it("changes speed, resets to 1x, and restores original settings", () => {
		const video = createMedia();

		expect(setSpeed(0.75).ok).toBe(true);
		expect(video.playbackRate).toBe(0.75);
		expect(video.preservesPitch).toBe(false);

		controlMedia(sessionId, "reset");
		expect(video.playbackRate).toBe(1);

		controlMedia(sessionId, "restore");
		expect(video.playbackRate).toBe(1.25);
		expect(video.preservesPitch).toBe(true);
	});

	it("requires a choice between multiple paused players", () => {
		const first = createMedia("video");
		const second = createMedia("audio");
		const state = readState();

		expect(state.speedAvailable).toBe(false);
		expect(state.players).toHaveLength(2);

		const playerId = state.players[1].id;

		controlMedia(sessionId, "select", { id: playerId });
		setSpeed(0.75, playerId);

		expect(first.playbackRate).toBe(1.25);
		expect(second.playbackRate).toBe(0.75);
	});

	it("finds media in accessible frames and open shadow DOM", () => {
		const iframe = document.createElement("iframe");
		document.body.append(iframe);
		createMedia("video", iframe.contentDocument.body);

		const host = document.createElement("div");
		document.body.append(host);

		const shadow = host.attachShadow({ mode: "open" });
		createMedia("audio", shadow);

		expect(readState().players).toHaveLength(2);
	});

	it("rejects a stale command after a player is replaced", () => {
		const previous = createMedia();
		const previousId = readState().selectedPlayerId;

		setSpeed(0.75, previousId);
		previous.remove();

		const replacement = createMedia();
		const state = readState();

		expect(state.selectedPlayerId).not.toBe(previousId);
		expect(previous.playbackRate).toBe(1.25);

		expect(setSpeed(0.5, previousId).ok).toBe(false);
		expect(replacement.playbackRate).toBe(1.25);
	});

	it("keeps the chosen speed and player when the same player loads a new video", () => {
		const video = createMedia();
		const playerId = readState().selectedPlayerId;

		setSpeed(0.75, playerId);

		// What YouTube does for the next video: same element, new source,
		// and the site puts the speed back to 1.
		video.src = "https://example.com/next-video.mp4";
		video.dispatchEvent(new Event("loadstart"));
		video.playbackRate = 1;
		video.dispatchEvent(new Event("ratechange"));

		expect(video.playbackRate).toBe(0.75);
		expect(video.preservesPitch).toBe(false);

		// Opening the popup reads the page; that must not undo the speed.
		const state = readState();

		expect(state.selectedPlayerId).toBe(playerId);
		expect(state.speed).toBe(0.75);
		expect(video.playbackRate).toBe(0.75);

		// Stop still restores the settings from before AudioMod.
		controlMedia(sessionId, "restore");

		expect(video.playbackRate).toBe(1.25);
		expect(video.preservesPitch).toBe(true);
	});

	it("leaves later speed changes by the site alone", () => {
		vi.useFakeTimers();

		try {
			const video = createMedia();

			setSpeed(0.75);
			video.dispatchEvent(new Event("loadstart"));

			// Well after the new video loaded, the user picks a speed in the
			// site's own menu.
			vi.advanceTimersByTime(6000);
			video.playbackRate = 1.5;
			video.dispatchEvent(new Event("ratechange"));

			expect(video.playbackRate).toBe(1.5);

			// Pausing and playing again does not bring AudioMod's speed back.
			video.dispatchEvent(new Event("playing"));

			expect(video.playbackRate).toBe(1.5);
		} finally {
			vi.useRealTimers();
		}
	});

	it("carries the site's later speed choice over to the next video", () => {
		vi.useFakeTimers();

		try {
			const video = createMedia();

			setSpeed(0.75);

			// The user picks 1.5 in the site's own speed menu.
			video.playbackRate = 1.5;
			video.dispatchEvent(new Event("ratechange"));
			vi.advanceTimersByTime(1500);

			expect(readState().speed).toBe(1.5);

			// Next video: the site resets the speed to 1 while it loads.
			video.dispatchEvent(new Event("loadstart"));
			video.playbackRate = 1;
			video.dispatchEvent(new Event("ratechange"));

			expect(video.playbackRate).toBe(1.5);
		} finally {
			vi.useRealTimers();
		}
	});

	it("ignores a site reset that comes just before the next video loads", () => {
		vi.useFakeTimers();

		try {
			const video = createMedia();

			setSpeed(0.75);

			// The site resets the speed, then starts loading the next video.
			video.playbackRate = 1;
			video.dispatchEvent(new Event("ratechange"));
			vi.advanceTimersByTime(200);
			video.dispatchEvent(new Event("loadstart"));

			expect(video.playbackRate).toBe(0.75);

			// The video after that still gets 0.75.
			vi.advanceTimersByTime(10000);
			video.dispatchEvent(new Event("loadstart"));
			video.playbackRate = 1;
			video.dispatchEvent(new Event("ratechange"));

			expect(video.playbackRate).toBe(0.75);
		} finally {
			vi.useRealTimers();
		}
	});

	it("rejects invalid speeds without changing the player", () => {
		const video = createMedia();

		for (const value of [NaN, Infinity, 0, -1, 3]) {
			expect(setSpeed(value).ok).toBe(false);
		}

		expect(video.playbackRate).toBe(1.25);
		expect(video.preservesPitch).toBe(true);
	});
});
