import html from "../extension/popup.html?raw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";

const TAB_ID = 42;

let state;
let request;

beforeEach(async () => {
	vi.resetModules();

	state = {
		ok: true,
		active: true,
		volume: 100,
		reverb: 0,
		eq: [0, 0, 0, 0, 0, 0],
		playerCount: 2,
		speedAvailable: true,
		speed: 1.25,
		speedMessage: "Speed applies to every player on this tab.",
		capturedTabId: TAB_ID,
		capturedTabTitle: "This tab's video",
	};

	document.body.innerHTML = new DOMParser().parseFromString(
		html,
		"text/html",
	).body.innerHTML;

	request = vi.fn(async (message) => {
		if (message.type === "speed") {
			state = {
				...state,
				speed: message.value,
			};
		}

		return { ...state };
	});

	vi.stubGlobal("chrome", {
		runtime: {
			sendMessage: request,
			onMessage: {
				addListener: vi.fn(),
			},
		},
		tabs: {
			query: vi.fn(async () => [{ id: TAB_ID }]),
		},
	});

	await import("../extension/popup.js");

	await waitFor(() => {
		expect(document.querySelector("#speed").disabled).toBe(false);
	});
});

afterEach(() => {
	document.body.innerHTML = "";
	vi.unstubAllGlobals();
});

describe("popup playback controls", () => {
	it("asks for its own tab's state when it opens", () => {
		expect(chrome.tabs.query).toHaveBeenCalledWith({
			active: true,
			currentWindow: true,
		});

		expect(request).toHaveBeenCalledWith({
			target: "background",
			type: "status",
			tabId: TAB_ID,
		});
	});

	it("has no player picker, and sends speed changes for its own tab", async () => {
		const slider = document.querySelector("#speed");

		expect(document.querySelector("#player")).toBeNull();
		expect(document.querySelector("#refresh-players")).toBeNull();
		expect(slider.value).toBe("1.25");

		fireEvent.input(slider, {
			target: { value: "0.75" },
		});

		fireEvent.change(slider, {
			target: { value: "0.75" },
		});

		await waitFor(() => {
			expect(request).toHaveBeenCalledWith({
				target: "background",
				type: "speed",
				tabId: TAB_ID,
				value: 0.75,
			});
		});
	});

	it("refreshes the displayed speed after a rejected command", async () => {
		const slider = document.querySelector("#speed");

		request.mockRejectedValueOnce(new Error("Player was replaced"));

		fireEvent.input(slider, {
			target: { value: "0.75" },
		});

		fireEvent.change(slider, {
			target: { value: "0.75" },
		});

		await waitFor(() => {
			expect(document.querySelector("#status").textContent).toBe(
				"Player was replaced",
			);
		});

		expect(slider.value).toBe("1.25");
	});

	it("never shows another tab's session, and starts only its own tab", async () => {
		// A response describing some other tab must be treated as inactive.
		state = {
			...state,
			capturedTabId: 99,
			capturedTabTitle: "Other tab's video",
		};

		// Its own tab's "ended" notice makes the popup ask for status again.
		const onMessage = chrome.runtime.onMessage.addListener.mock.calls[0][0];
		onMessage({ target: "background", type: "ended", tabId: TAB_ID });

		const start = document.querySelector("#start");

		await waitFor(() => {
			expect(start.disabled).toBe(false);
		});

		expect(start.textContent).toBe("Start on this tab");
		expect(document.querySelector("#volume").disabled).toBe(true);
		expect(document.querySelector("#stop").disabled).toBe(true);
		expect(document.querySelector("#speed").disabled).toBe(true);
		expect(document.querySelector("#status").textContent).toBe(
			"Ready. Start on a tab that is playing audio.",
		);

		fireEvent.click(start);

		await waitFor(() => {
			expect(request).toHaveBeenCalledWith({
				target: "background",
				type: "start",
				tabId: TAB_ID,
			});
		});
	});

	it("refreshes only when its own tab's session ends", async () => {
		const onMessage = chrome.runtime.onMessage.addListener.mock.calls[0][0];
		const callsBefore = request.mock.calls.length;

		onMessage({ target: "background", type: "ended", tabId: 99 });
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(request).toHaveBeenCalledTimes(callsBefore);

		onMessage({ target: "background", type: "ended", tabId: TAB_ID });

		await waitFor(() => {
			expect(request).toHaveBeenCalledTimes(callsBefore + 1);
		});
	});
});
