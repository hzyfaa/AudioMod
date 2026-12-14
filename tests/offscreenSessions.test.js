import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockAudioContext } from "./audioMock";

class StreamAudioContext extends MockAudioContext {
	createMediaStreamSource = vi.fn(() => this.source);
}

let listener;
let streams;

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

function send(message) {
	return new Promise((resolve) => {
		listener({ target: "audio", ...message }, {}, resolve);
	});
}

beforeEach(async () => {
	vi.resetModules();
	MockAudioContext.instances.length = 0;
	streams = [];

	vi.stubGlobal("AudioContext", StreamAudioContext);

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
			sendMessage: vi.fn(async () => undefined),
			onMessage: {
				addListener: vi.fn((fn) => {
					listener = fn;
				}),
			},
		},
	});

	await import("../extension/offscreen.js");
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("offscreen audio host", () => {
	it("reports the volume it plays at, and Reset returns it to 100%", async () => {
		await send({
			type: "start",
			tabId: 1,
			sessionId: "run-a",
			streamId: "stream-a",
		});
		// gains: the shared reverb's input, output, dry and wet, then the volume.
		const volume = MockAudioContext.instances[0].gains[4].gain;

		const changed = await send({ type: "volume", tabId: 1, volume: 150 });
		expect(changed.volume).toBe(150);
		expect(volume.setTargetAtTime).toHaveBeenLastCalledWith(1.5, 0, 0.015);
		expect((await send({ type: "status", tabId: 1 })).volume).toBe(150);

		const reset = await send({ type: "reset", tabId: 1 });
		expect(reset.volume).toBe(100);
		expect(volume.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, 0.015);
	});

	it("keeps tab A's capture running when tab B starts", async () => {
		const a = await send({
			type: "start",
			tabId: 1,
			sessionId: "run-a",
			streamId: "stream-a",
		});
		const b = await send({
			type: "start",
			tabId: 2,
			sessionId: "run-b",
			streamId: "stream-b",
		});

		expect(a.ok).toBe(true);
		expect(b.ok).toBe(true);

		const [streamA, streamB] = streams;
		const [contextA, contextB] = MockAudioContext.instances;

		expect(streamA.streamId).toBe("stream-a");
		expect(streamA.active).toBe(true);
		expect(contextA.close).not.toHaveBeenCalled();

		expect(streamB.active).toBe(true);
		expect(contextB.close).not.toHaveBeenCalled();
	});
});

// Let pending promise callbacks (cleanup, the "ended" message) finish.
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

it("ignores a late ended event from a replaced run on the same tab", async () => {
	await send({
		type: "start",
		tabId: 1,
		sessionId: "run-1",
		streamId: "stream-1",
	});

	// Keep run 1's handler, as if Chrome had already queued its event.
	const lateEnded = streams[0].track.onended;

	await send({
		type: "start",
		tabId: 1,
		sessionId: "run-2",
		streamId: "stream-2",
	});

	lateEnded();
	await flush();

	const status = await send({ type: "status", tabId: 1 });

	expect(streams[1].active).toBe(true);
	expect(status.sessionId).toBe("run-2");
	expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();
});

it("stops only the ended tab and reports which run ended", async () => {
	await send({
		type: "start",
		tabId: 1,
		sessionId: "run-a",
		streamId: "stream-a",
	});
	await send({
		type: "start",
		tabId: 2,
		sessionId: "run-b",
		streamId: "stream-b",
	});

	streams[1].track.onended();
	await flush();

	expect(streams[0].active).toBe(true);
	expect(streams[1].active).toBe(false);
	expect(chrome.runtime.sendMessage).toHaveBeenCalledExactlyOnceWith({
		target: "background",
		type: "ended",
		tabId: 2,
		sessionId: "run-b",
	});
});
