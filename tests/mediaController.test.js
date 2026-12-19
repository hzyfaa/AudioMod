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

function setSpeed(value) {
	return controlMedia(sessionId, "set", { value });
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

	it("applies the speed to every player in the tab, and Stop restores each", () => {
		const first = createMedia("video");
		const second = createMedia("audio");
		second.playbackRate = 0.9;

		expect(readState()).toMatchObject({ speedAvailable: true, playerCount: 2 });

		setSpeed(0.75);

		expect([first.playbackRate, second.playbackRate]).toEqual([0.75, 0.75]);
		expect([first.preservesPitch, second.preservesPitch]).toEqual([false, false]);

		controlMedia(sessionId, "restore");

		expect([first.playbackRate, second.playbackRate]).toEqual([1.25, 0.9]);
		expect([first.preservesPitch, second.preservesPitch]).toEqual([true, true]);
	});

	it("finds media in accessible frames and open shadow DOM", () => {
		const iframe = document.createElement("iframe");
		document.body.append(iframe);
		const inFrame = createMedia("video", iframe.contentDocument.body);

		const host = document.createElement("div");
		document.body.append(host);

		const shadow = host.attachShadow({ mode: "open" });
		const inShadow = createMedia("audio", shadow);

		expect(readState().playerCount).toBe(2);

		setSpeed(0.75);

		expect([inFrame.playbackRate, inShadow.playbackRate]).toEqual([0.75, 0.75]);
	});

	it("gives a player that appears later the tab speed, and restores a removed one", () => {
		const previous = createMedia();

		setSpeed(0.75);
		previous.remove();

		// A new player starts loading: it gets the tab speed straight away.
		const replacement = createMedia();
		replacement.dispatchEvent(new Event("loadstart"));

		expect(replacement.playbackRate).toBe(0.75);
		expect(replacement.preservesPitch).toBe(false);

		// The next read notices the old player left and gives it its settings back.
		readState();

		expect(previous.playbackRate).toBe(1.25);
		expect(previous.preservesPitch).toBe(true);

		controlMedia(sessionId, "restore");

		expect(replacement.playbackRate).toBe(1.25);
	});

	it("allows a speed before any player exists, and applies it when one starts", () => {
		const state = setSpeed(0.75);

		expect(state).toMatchObject({ ok: true, speed: 0.75, playerCount: 0 });

		const audio = createMedia("audio");
		audio.dispatchEvent(new Event("play"));

		expect(audio.playbackRate).toBe(0.75);
	});

	it("leaves live streams alone", () => {
		const live = createMedia("video");
		Object.defineProperty(live, "duration", { value: Infinity });
		const normal = createMedia("audio");

		const state = setSpeed(0.75);

		expect(state.playerCount).toBe(1);
		expect(live.playbackRate).toBe(1.25);
		expect(normal.playbackRate).toBe(0.75);
	});

	// Kick keeps spare players with nothing loaded beside its live one.
	it("ignores empty players when the only loaded one is live", () => {
		const live = createMedia("video");
		Object.defineProperty(live, "duration", { value: Infinity });
		const spare = document.createElement("video");
		document.body.append(spare);

		expect(setSpeed(1.5)).toMatchObject({
			speedAvailable: false,
			speedReason: "live",
		});

		// It still follows the tab's speed if something loads into it later.
		expect(spare.playbackRate).toBe(1.5);
	});

	it("reports speed as unavailable when every player is live", () => {
		const live = createMedia("video");
		Object.defineProperty(live, "duration", { value: Infinity });

		expect(readState()).toMatchObject({
			speedAvailable: false,
			speedReason: "live",
			playerCount: 0,
		});
	});

	it("keeps speed available with no player yet, and with a changeable player", () => {
		expect(readState()).toMatchObject({ speedAvailable: true, speedReason: null });

		createMedia("audio");
		expect(readState()).toMatchObject({ speedAvailable: true, speedReason: null });
	});

	it("leaves a site speed alone on Reset if AudioMod never changed it", () => {
		const video = createMedia();

		controlMedia(sessionId, "reset");

		expect(video.playbackRate).toBe(1.25);
		expect(video.preservesPitch).toBe(true);
	});

	it("stops following new players after Stop", () => {
		setSpeed(0.75);
		controlMedia(sessionId, "restore");

		const later = createMedia();
		later.dispatchEvent(new Event("loadstart"));

		expect(later.playbackRate).toBe(1.25);
	});

	it("keeps the chosen speed when the same player loads a new video", () => {
		const video = createMedia();

		setSpeed(0.75);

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
