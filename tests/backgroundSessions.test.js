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
let scriptCalls; // every injection, in order: "page:<tab>" or "<action>:<tab>"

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
	scriptCalls = [];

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
			executeScript: vi.fn(async ({ target, world, args }) => {
				// The page-world helper that finds off-page players.
				if (world === "MAIN") {
					scriptCalls.push(`page:${target.tabId}`);
					return [{ result: 0 }];
				}

				const [sessionId, action, payload] = args;
				scriptCalls.push(`${action}:${target.tabId}`);
				mediaCalls.push({ tabId: target.tabId, sessionId, action });

				return [
					{
						result: {
							ok: true,
							playerCount: 1,
							speed: action === "set" ? payload.value : 1,
							speedAvailable: true,
							speedReason: null,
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
	// The privacy policy says the only thing read from a tab is its address.
	it("does not read the tab's title", async () => {
		await popup("start", 1);
		chrome.tabs.get.mockClear();

		const state = await popup("status", 1);

		expect(state.active).toBe(true);
		expect(state).not.toHaveProperty("tabTitle");
		expect(chrome.tabs.get).not.toHaveBeenCalled();
	});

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
		expect(a.sessionId).not.toBe(b.sessionId);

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
		expect(c.tabId).toBe(null);
		expect(c.volume).toBe(100);
		expect(c.playerCount).toBe(0);
		expect(c.speedAvailable).toBe(false);
		expect(mediaCalls).toHaveLength(callsBefore);
	});

	it("shows defaults without opening the audio host when no tab is running", async () => {
		const state = await popup("status", 5);

		expect(state).toMatchObject({
			ok: true,
			active: false,
			tabId: null,
			sessionId: null,
			volume: 100,
			eq: [0, 0, 0, 0, 0, 0],
			reverb: 0,
			sessionCount: 0,
			speed: 1,
			speedAvailable: false,
		});
		expect(chrome.offscreen.createDocument).not.toHaveBeenCalled();
		expect(scriptCalls).toEqual([]);
	});

	it("reports a tab whose players can't be read as speed unavailable on this page", async () => {
		await popup("start", 1);

		const original = chrome.scripting.executeScript.getMockImplementation();
		chrome.scripting.executeScript.mockImplementation(async (details) => {
			if (details.args?.[1] === "read") {
				throw new Error("Cannot access contents of the page.");
			}
			return original(details);
		});

		const state = await popup("status", 1);

		expect(state).toMatchObject({
			active: true,
			speedAvailable: false,
			speedReason: "page",
		});
	});

	it("says when a tab has moved to a page Chrome keeps extensions out of", async () => {
		await popup("start", 1);

		const original = chrome.scripting.executeScript.getMockImplementation();
		chrome.scripting.executeScript.mockImplementation(async (details) => {
			if (details.args?.[1] === "read") {
				throw new Error("Cannot access a chrome:// URL");
			}
			return original(details);
		});

		expect(await popup("status", 1)).toMatchObject({
			active: true,
			speedReason: "restricted",
		});
	});

	it("stopping B restores only B's players and keeps A and the host", async () => {
		await popup("start", 1);
		await popup("start", 2);

		const runB = (await popup("status", 2)).sessionId;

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

	it("rapid overlapping clicks on two tabs end in each tab's last command", async () => {
		// Fire 40 commands without waiting, like fast clicking and slider
		// dragging in two popups. A fixed seed keeps the order repeatable.
		let seed = 7;
		const random = (n) => {
			seed = (seed * 1103515245 + 12345) % 2147483648;
			return Math.floor(seed / 65536) % n;
		};

		const types = ["start", "stop", "volume", "reverb", "speed", "status"];
		const lastStartOrStop = new Map();
		const replies = [];

		for (let i = 0; i < 40; i++) {
			const tabId = 1 + random(2);
			const type = types[random(types.length)];

			if (type === "start" || type === "stop") {
				lastStartOrStop.set(tabId, type);
			}

			replies.push(
				popup(type, tabId, { volume: 150, value: type === "speed" ? 0.8 : 40 }),
			);
		}

		const results = await Promise.all(replies);

		// Every command got an answer; failures are only "not running" ones.
		for (const result of results) {
			expect(result).toBeDefined();
			if (!result.ok) expect(result.error).toMatch(/^Start audio processing/);
		}

		for (const tabId of [1, 2]) {
			const expected = lastStartOrStop.get(tabId) === "start";
			const live = streams.filter(
				(stream) => stream.streamId === `stream-${tabId}` && stream.active,
			);

			expect((await popup("status", tabId)).active).toBe(expected);
			expect(live).toHaveLength(expected ? 1 : 0);
			expect(badges.get(tabId) ?? "").toBe(expected ? "ON" : "");
		}

		expect(hasDocument).toBe(
			[1, 2].some((tabId) => lastStartOrStop.get(tabId) === "start"),
		);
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

	it("uses the speed and reset results without scanning the page again", async () => {
		await popup("start", 1);
		await popup("volume", 1, { volume: 150 });
		scriptCalls.length = 0;

		expect(await popup("speed", 1, { value: 0.75 })).toMatchObject({
			active: true,
			tabId: 1,
			speed: 0.75,
			volume: 150,
		});
		expect(await popup("reset", 1)).toMatchObject({
			active: true,
			tabId: 1,
			speed: 1,
			volume: 100,
			warning: "",
		});
		expect(scriptCalls).toEqual(["page:1", "set:1", "page:1", "reset:1"]);
	});

	it("reads the actual speed after a partial reset", async () => {
		await popup("start", 1);
		await popup("volume", 1, { volume: 150 });
		const execute = chrome.scripting.executeScript.getMockImplementation();
		chrome.scripting.executeScript.mockImplementation(async (details) => {
			if (details.args[1] === "reset") throw new Error("Player was replaced");
			const results = await execute(details);
			if (details.args[1] === "read") results[0].result.speed = 1.25;
			return results;
		});

		expect(await popup("reset", 1)).toMatchObject({
			active: true,
			speed: 1.25,
			volume: 100,
			warning: expect.stringContaining("Player was replaced"),
		});
	});

	it("lets the page helper run before player commands, but not before restore", async () => {
		await popup("start", 1);
		scriptCalls.length = 0;

		await popup("status", 1);

		expect(scriptCalls).toEqual(["page:1", "read:1"]);

		scriptCalls.length = 0;
		await popup("stop", 1);

		expect(scriptCalls).toEqual(["restore:1"]);
	});

	it("B's capture ending restores B and leaves A running", async () => {
		await popup("start", 1);
		await popup("start", 2);

		const runB = (await popup("status", 2)).sessionId;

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
