import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockAudioContext } from "./audioMock";

// Runs the real background.js and the real offscreen.js together.
// Only Chrome's APIs, the captured streams and Web Audio are faked.

class StreamAudioContext extends MockAudioContext {
	createMediaStreamSource = vi.fn(() => this.source);
}

let listeners; // every chrome.runtime.onMessage listener, like Chrome's message bus
let offscreenListener; // the listener of the currently open offscreen document
let hasDocument;
let streams;
let badges;
let mediaCalls;
let runCount;

function fakeStream(streamId) {
	const track = {
		readyState: "live",
		onended: null,
		stop: vi.fn(() => {
			track.readyState = "ended";
		}),
	};

	return {
		streamId,
		track,
		get active() {
			return track.readyState === "live";
		},
		getTracks: () => [track],
	};
}

// Deliver a message to every listener, as chrome.runtime.sendMessage does,
// and resolve with the first response.
function sendMessage(message) {
	return new Promise((resolve) => {
		let answered = false;
		let waiting = false;

		const respond = (response) => {
			if (!answered) {
				answered = true;
				resolve(response);
			}
		};

		for (const listener of [...listeners]) {
			if (listener(message, {}, respond) === true) {
				waiting = true;
			}
		}

		if (!waiting) respond(undefined);
	});
}

// What a popup opened on `tabId` would send.
function popup(type, tabId, extra = {}) {
	return sendMessage({ target: "background", type, tabId, ...extra });
}

// The newest captured stream for a tab.
function streamFor(tabId) {
	return streams.findLast((stream) => stream.streamId === `stream-${tabId}`);
}

// Let every pending promise callback finish.
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
	vi.resetModules();
	MockAudioContext.instances.length = 0;

	listeners = [];
	offscreenListener = null;
	hasDocument = false;
	streams = [];
	badges = new Map();
	mediaCalls = [];
	runCount = 0;

	vi.stubGlobal("AudioContext", StreamAudioContext);

	vi.stubGlobal("crypto", {
		randomUUID: () => `run-${++runCount}`,
	});

	vi.stubGlobal("navigator", {
		mediaDevices: {
			getUserMedia: vi.fn(async (constraints) => {
				const stream = fakeStream(
					constraints.audio.mandatory.chromeMediaSourceId,
				);
				streams.push(stream);
				return stream;
			}),
		},
	});

	vi.stubGlobal("chrome", {
		runtime: {
			sendMessage: vi.fn(sendMessage),
			onMessage: {
				addListener: vi.fn((listener) => {
					listeners.push(listener);
				}),
			},
		},

		offscreen: {
			hasDocument: vi.fn(async () => hasDocument),

			// Opening the document loads a fresh offscreen.js, as Chrome would.
			createDocument: vi.fn(async () => {
				hasDocument = true;
				const index = listeners.length;
				vi.resetModules();
				await import("../extension/offscreen.js");
				offscreenListener = listeners[index];
			}),

			closeDocument: vi.fn(async () => {
				hasDocument = false;
				listeners = listeners.filter((fn) => fn !== offscreenListener);
				offscreenListener = null;
			}),
		},

		tabCapture: {
			getMediaStreamId: vi.fn(
				async ({ targetTabId }) => `stream-${targetTabId}`,
			),
		},

		// Stands in for controlMedia running inside each tab.
		scripting: {
			executeScript: vi.fn(async ({ target, args: [sessionId, action] }) => {
				mediaCalls.push({ tabId: target.tabId, sessionId, action });

				return [
					{
						result: {
							ok: true,
							players: [
								{
									id: `tab${target.tabId}-1`,
									label: "Video 1",
									supported: true,
								},
							],
							selectedPlayerId: null,
							speed: 1,
							speedAvailable: false,
							speedMessage: "Choose which player to control.",
						},
					},
				];
			}),
		},

		tabs: {
			get: vi.fn(async (id) => ({ id, title: `Tab ${id} video` })),
			query: vi.fn(async () => [{ id: 1 }]),
		},

		action: {
			setBadgeText: vi.fn(async ({ tabId, text }) => {
				if (tabId !== undefined) badges.set(tabId, text);
			}),
			setTitle: vi.fn(async () => {}),
		},
	});

	await import("../extension/background.js");
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("background with per-tab sessions", () => {
	it("starting B keeps A running with A's own settings", async () => {
		await popup("start", 1);
		await popup("reverb", 1, { value: 60 });
		await popup("start", 2);

		const a = await popup("status", 1);
		const b = await popup("status", 2);

		expect(a.active).toBe(true);
		expect(a.reverb).toBe(60);
		expect(b.active).toBe(true);
		expect(b.reverb).toBe(0);
		expect(a.captureSessionId).not.toBe(b.captureSessionId);

		expect(streamFor(1).active).toBe(true);
		expect(streamFor(2).active).toBe(true);
		expect(badges.get(1)).toBe("ON");
		expect(badges.get(2)).toBe("ON");
		expect(chrome.offscreen.createDocument).toHaveBeenCalledTimes(1);
	});

	it("shows an inactive tab only its own defaults", async () => {
		await popup("start", 1);
		await popup("volume", 1, { volume: 150 });

		const callsBefore = mediaCalls.length;
		const c = await popup("status", 3);

		expect(c.ok).toBe(true);
		expect(c.active).toBe(false);
		expect(c.capturedTabId).toBe(null);
		expect(c.capturedTabTitle).toBe(null);
		expect(c.volume).toBe(100);
		expect(c.players).toEqual([]);
		expect(mediaCalls).toHaveLength(callsBefore);
	});

	it("stopping B restores only B's players and keeps A and the host", async () => {
		await popup("start", 1);
		await popup("start", 2);

		const runB = (await popup("status", 2)).captureSessionId;

		await popup("stop", 2);

		const restores = mediaCalls.filter((call) => call.action === "restore");

		expect(restores).toEqual([
			{ tabId: 2, sessionId: runB, action: "restore" },
		]);
		expect(streamFor(2).active).toBe(false);
		expect(streamFor(1).active).toBe(true);
		expect((await popup("status", 1)).active).toBe(true);
		expect(badges.get(2)).toBe("");
		expect(badges.get(1)).toBe("ON");
		expect(chrome.offscreen.closeDocument).not.toHaveBeenCalled();
	});

	it("closes the shared host when the last tab stops", async () => {
		await popup("start", 1);
		await popup("start", 2);
		await popup("stop", 1);

		expect(chrome.offscreen.closeDocument).not.toHaveBeenCalled();

		await popup("stop", 2);

		expect(chrome.offscreen.closeDocument).toHaveBeenCalledTimes(1);
		expect(hasDocument).toBe(false);
	});

	it("a failed start on B leaves A running", async () => {
		await popup("start", 1);

		chrome.tabCapture.getMediaStreamId.mockRejectedValueOnce(
			new Error("Cannot capture a tab with an active stream."),
		);

		const result = await popup("start", 2);

		expect(result.ok).toBe(false);
		expect(result.error).toContain("Cannot capture");
		expect(streamFor(1).active).toBe(true);
		expect((await popup("status", 1)).active).toBe(true);
		expect((await popup("status", 2)).active).toBe(false);
		expect(chrome.offscreen.closeDocument).not.toHaveBeenCalled();
	});

	it("rejects a command that names no tab, without touching any session", async () => {
		await popup("start", 1);

		const result = await sendMessage({ target: "background", type: "stop" });

		expect(result.ok).toBe(false);
		expect(chrome.tabs.query).not.toHaveBeenCalled();
		expect(streamFor(1).active).toBe(true);
		expect((await popup("status", 1)).active).toBe(true);
	});

	it("a restarted service worker still sees and controls running sessions", async () => {
		await popup("start", 1);
		await popup("reverb", 1, { value: 60 });
		await popup("start", 2);

		// Chrome stops the worker: its listener and memory are gone, while the
		// offscreen document keeps playing. A message then starts a fresh copy.
		const oldWorker = listeners[0];
		listeners = listeners.filter((fn) => fn !== oldWorker);
		vi.resetModules();
		await import("../extension/background.js");

		const a = await popup("status", 1);

		expect(a.active).toBe(true);
		expect(a.reverb).toBe(60);
		expect((await popup("status", 3)).active).toBe(false);

		await popup("stop", 2);

		expect(streamFor(2).active).toBe(false);
		expect(streamFor(1).active).toBe(true);
		expect(chrome.offscreen.createDocument).toHaveBeenCalledTimes(1);
		expect(chrome.offscreen.closeDocument).not.toHaveBeenCalled();
	});

	it("B's capture ending restores B and leaves A running", async () => {
		await popup("start", 1);
		await popup("start", 2);

		const runB = (await popup("status", 2)).captureSessionId;

		// What Chrome does when tab B is closed: B's track ends.
		streamFor(2).track.onended();
		await flush();

		expect(mediaCalls).toContainEqual({
			tabId: 2,
			sessionId: runB,
			action: "restore",
		});
		expect((await popup("status", 2)).active).toBe(false);
		expect((await popup("status", 1)).active).toBe(true);
		expect(badges.get(2)).toBe("");
		expect(badges.get(1)).toBe("ON");
		expect(chrome.offscreen.closeDocument).not.toHaveBeenCalled();
	});
});
