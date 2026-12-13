import { afterEach, beforeEach, describe, expect, it } from "vitest";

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

	it("rejects invalid speeds without changing the player", () => {
		const video = createMedia();

		for (const value of [NaN, Infinity, 0, -1, 3]) {
			expect(setSpeed(value).ok).toBe(false);
		}

		expect(video.playbackRate).toBe(1.25);
		expect(video.preservesPitch).toBe(true);
	});
});
