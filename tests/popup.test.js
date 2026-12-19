import html from "../extension/popup.html?raw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";
import { eqCurve } from "../extension/eqCurve.js";

const TAB_ID = 42;

let state;
let request;
// What the popup asked the orb drawing to show, in order.
let orbUpdates;

beforeEach(async () => {
	vi.resetModules();

	// The orb's own drawing is covered by orb.test.js; here a stand-in
	// records what the popup asks it to show.
	orbUpdates = [];
	vi.doMock("../extension/orb.js", () => ({
		createOrb: () => ({
			update: (settings) => orbUpdates.push(settings),
			setHover: () => {},
			destroy: () => {},
		}),
	}));

	state = {
		ok: true,
		active: true,
		volume: 100,
		reverb: 0,
		eq: [0, 0, 0, 0, 0, 0],
		playerCount: 2,
		speedAvailable: true,
		speed: 1.25,
		speedReason: null,
		tabId: TAB_ID,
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
	vi.restoreAllMocks();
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
		const warn = vi.spyOn(console, "warn").mockImplementationOnce(() => {});

		request.mockRejectedValueOnce(new Error("Player was replaced"));

		fireEvent.input(slider, {
			target: { value: "0.75" },
		});

		fireEvent.change(slider, {
			target: { value: "0.75" },
		});

		// A plain message over the speed row; Chrome's text goes to the console.
		await waitFor(() => {
			expect(document.querySelector("#speed-message").textContent).toBe(
				"Speed couldn't change. Try again",
			);
		});

		expect(warn).toHaveBeenCalledWith("AudioMod:", "Player was replaced");
		expect(slider.value).toBe("1.25");
	});

	it("never shows another tab's session, and starts only its own tab", async () => {
		// A response describing some other tab must be treated as inactive.
		state = {
			...state,
			tabId: 99,
		};

		// Its own tab's "ended" notice makes the popup ask for status again.
		const onMessage = chrome.runtime.onMessage.addListener.mock.calls[0][0];
		onMessage({ target: "background", type: "ended", tabId: TAB_ID });

		const orb = document.querySelector("#orb");

		await waitFor(() => {
			expect(orb.dataset.state).toBe("off");
		});

		expect(orb.getAttribute("aria-label")).toBe("Start AudioMod on this tab");
		expect(orb.getAttribute("aria-disabled")).toBe("false");
		expect(orb.title).toBe("Start AudioMod on this tab");
		expect(document.querySelector("#volume").disabled).toBe(true);
		expect(document.querySelector("#speed").disabled).toBe(true);
		expect(document.querySelector("#status").textContent).toBe(
			"AudioMod is off for this tab",
		);

		fireEvent.click(orb);

		await waitFor(() => {
			expect(request).toHaveBeenCalledWith({
				target: "background",
				type: "start",
				tabId: TAB_ID,
			});
		});
	});

	it("shows default settings, not another tab's, when inactive", async () => {
		// Another tab's session with every setting changed.
		state = {
			...state,
			tabId: 99,
			volume: 150,
			reverb: 60,
			eq: [3, 3, 3, 3, 3, 3],
			speed: 0.75,
			speedReason: "live",
		};

		const onMessage = chrome.runtime.onMessage.addListener.mock.calls[0][0];
		onMessage({ target: "background", type: "ended", tabId: TAB_ID });

		// The orb shows "off" once the popup has rendered the inactive state.
		await waitFor(() => {
			expect(document.querySelector("#orb").dataset.state).toBe("off");
		});

		const value = (selector) => document.querySelector(selector).value;

		expect(value("#volume")).toBe("100");
		expect(value("#volume-value")).toBe("100%");
		expect(value("#reverb")).toBe("0");
		expect(value("#reverb-value")).toBe("0%");
		expect(value("#eq-0")).toBe("0");
		expect(value("#eq-5")).toBe("0");
		expect(value("#speed")).toBe("1");
		expect(value("#speed-value")).toBe("1.00");
		expect(document.querySelector("#speed-message").textContent).toBe("");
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

// A response the test hands back later, to look at the popup mid-command.
function deferredResponse() {
	let finish;

	request.mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			}),
	);

	return (response) => finish({ ...response });
}

function requestsOfType(type) {
	return request.mock.calls.filter(([message]) => message.type === type);
}

async function showInactiveTab() {
	state = { ...state, active: false };

	const onMessage = chrome.runtime.onMessage.addListener.mock.calls[0][0];
	onMessage({ target: "background", type: "ended", tabId: TAB_ID });

	await waitFor(() => {
		expect(document.querySelector("#orb").dataset.state).toBe("off");
	});
}

describe("popup orb button", () => {
	it("is the only Start/Stop button, named for what a press will do", async () => {
		const orb = document.querySelector("#orb");

		expect(document.querySelector("#start")).toBeNull();
		expect(document.querySelector("#stop")).toBeNull();
		expect(orb.tagName).toBe("BUTTON");
		expect(orb.dataset.state).toBe("on");
		expect(orb.getAttribute("aria-label")).toBe("Stop AudioMod on this tab");
		expect(document.querySelector("#status").textContent).toBe(
			"AudioMod is on for this tab",
		);
		// A hover tooltip with the same words (critique F5), no visible text.
		expect(orb.title).toBe("Stop AudioMod on this tab");

		fireEvent.click(orb);

		await waitFor(() => {
			expect(request).toHaveBeenCalledWith({
				target: "background",
				type: "stop",
				tabId: TAB_ID,
			});
		});
	});

	it("shows that it is starting, and ignores more presses until done", async () => {
		await showInactiveTab();

		const orb = document.querySelector("#orb");
		const finish = deferredResponse();

		fireEvent.click(orb);

		expect(orb.dataset.state).toBe("starting");
		expect(orb.getAttribute("aria-disabled")).toBe("true");
		expect(document.querySelector("#status").textContent).toBe(
			"Starting AudioMod on this tab",
		);

		fireEvent.click(orb);
		expect(requestsOfType("start")).toHaveLength(1);

		finish({ ...state, active: true });

		await waitFor(() => {
			expect(orb.dataset.state).toBe("on");
		});

		expect(orb.getAttribute("aria-disabled")).toBe("false");
		expect(orb.getAttribute("aria-label")).toBe("Stop AudioMod on this tab");
		expect(document.querySelector("#status").textContent).toBe(
			"AudioMod is on for this tab",
		);
	});

	it("shows that it is stopping, then shows off", async () => {
		const orb = document.querySelector("#orb");
		const finish = deferredResponse();

		fireEvent.click(orb);

		expect(orb.dataset.state).toBe("stopping");
		expect(document.querySelector("#status").textContent).toBe(
			"Stopping AudioMod",
		);

		finish({ ...state, active: false });

		await waitFor(() => {
			expect(orb.dataset.state).toBe("off");
		});

		expect(orb.getAttribute("aria-label")).toBe("Start AudioMod on this tab");
	});

	it("keeps keyboard focus on the orb through Start and Stop", async () => {
		const orb = document.querySelector("#orb");
		orb.focus();

		const finish = deferredResponse();
		fireEvent.click(orb);

		// Busy, but never disabled: a disabled button would drop the focus.
		expect(orb.disabled).toBe(false);
		expect(document.activeElement).toBe(orb);

		finish({ ...state, active: false });

		await waitFor(() => {
			expect(orb.dataset.state).toBe("off");
		});

		expect(document.activeElement).toBe(orb);
	});

	it("keeps keyboard focus on Reset while it resets", async () => {
		const reset = document.querySelector("#reset");
		reset.focus();

		const finish = deferredResponse();
		fireEvent.click(reset);

		expect(reset.disabled).toBe(false);
		expect(reset.getAttribute("aria-disabled")).toBe("true");
		expect(document.activeElement).toBe(reset);

		fireEvent.click(reset);
		expect(requestsOfType("reset")).toHaveLength(1);

		finish(state);

		await waitFor(() => {
			expect(reset.getAttribute("aria-disabled")).toBe("false");
		});

		expect(document.activeElement).toBe(reset);
	});
});

describe("popup orb drawing", () => {
	const lastOrbUpdate = () => orbUpdates.at(-1);

	it("draws the dust in the orb on a canvas hidden from screen readers", () => {
		const canvas = document.querySelector("#orb canvas");

		expect(canvas).not.toBeNull();
		expect(canvas.getAttribute("aria-hidden")).toBe("true");
	});

	it("opens already on, with no Start animation, when the tab is running", () => {
		const firstOn = orbUpdates.find((update) => update.on);

		expect(firstOn).toEqual({ on: true, speed: 1.25, reverb: 0, instant: true });
	});

	it("follows this tab's speed and reverb as the sliders move", () => {
		fireEvent.input(document.querySelector("#reverb"), {
			target: { value: "45" },
		});
		expect(lastOrbUpdate()).toEqual({
			on: true,
			speed: 1.25,
			reverb: 45,
			instant: false,
		});

		fireEvent.input(document.querySelector("#speed"), {
			target: { value: "0.75" },
		});
		expect(lastOrbUpdate()).toMatchObject({ speed: 0.75, reverb: 45 });
	});

	it("keeps a calm tempo when speed can't change on this tab", async () => {
		state = { ...state, speedAvailable: false, speed: 0.75 };

		const onMessage = chrome.runtime.onMessage.addListener.mock.calls[0][0];
		onMessage({ target: "background", type: "ended", tabId: TAB_ID });

		await waitFor(() => {
			expect(document.querySelector("#speed").disabled).toBe(true);
		});

		expect(lastOrbUpdate()).toMatchObject({ on: true, speed: 1 });
	});

	it("gathers the dust from the moment Stop is pressed", () => {
		const finish = deferredResponse();

		fireEvent.click(document.querySelector("#orb"));

		expect(lastOrbUpdate()).toMatchObject({ on: false, instant: false });

		finish({ ...state, active: false });
	});
});

describe("popup orb-first layout", () => {
	const popup = () => document.querySelector("#popup");
	const controls = () => document.querySelector("#controls");
	const reset = () => document.querySelector("#reset");

	it("has no wordmark, and groups the controls under the orb", () => {
		expect(document.querySelector("h1")).toBeNull();
		expect(controls().querySelector("#speed")).not.toBeNull();
		expect(controls().querySelector("#reverb")).not.toBeNull();
		expect(controls().querySelector("#volume")).not.toBeNull();
		expect(controls().querySelector("#equalizer")).not.toBeNull();
		expect(reset().textContent).toBe("Reset all");
	});

	it("shows everything at once when reopened on a running tab", () => {
		expect(popup().dataset.ui).toBe("on");
		expect(controls().hasAttribute("inert")).toBe(false);
		expect(reset().hasAttribute("inert")).toBe(false);
	});

	it("shows only the orb on an inactive tab; the rest is hidden from keyboard and screen readers", async () => {
		await showInactiveTab();

		expect(popup().dataset.ui).toBe("off");
		expect(controls().hasAttribute("inert")).toBe(true);
		expect(reset().hasAttribute("inert")).toBe(true);
		expect(document.querySelector("#orb").hasAttribute("inert")).toBe(false);
	});

	it("brings the controls in from the moment Start is pressed", async () => {
		await showInactiveTab();
		const finish = deferredResponse();

		fireEvent.click(document.querySelector("#orb"));

		expect(popup().dataset.ui).toBe("on");
		expect(controls().hasAttribute("inert")).toBe(false);

		finish({ ...state, active: true });
		await waitFor(() => {
			expect(document.querySelector("#orb").dataset.state).toBe("on");
		});
	});

	it("takes the controls away from the moment Stop is pressed", async () => {
		const finish = deferredResponse();

		fireEvent.click(document.querySelector("#orb"));

		expect(popup().dataset.ui).toBe("off");
		expect(controls().hasAttribute("inert")).toBe(true);

		finish({ ...state, active: false });
		await waitFor(() => {
			expect(document.querySelector("#orb").dataset.state).toBe("off");
		});
	});

	it("goes back to only the orb if Start fails", async () => {
		await showInactiveTab();
		const warn = vi.spyOn(console, "warn").mockImplementationOnce(() => {});
		request.mockRejectedValueOnce(new Error("Error starting tab capture"));

		fireEvent.click(document.querySelector("#orb"));

		// A plain message under the orb; Chrome's text goes to the console.
		await waitFor(() => {
			expect(document.querySelector("#orb-message").textContent).toBe(
				"AudioMod couldn't start. Try again",
			);
		});

		expect(warn).toHaveBeenCalledWith("AudioMod:", "Error starting tab capture");
		expect(popup().dataset.ui).toBe("off");
		expect(controls().hasAttribute("inert")).toBe(true);
	});
});

describe("popup sliders", () => {
	const slider = (id) => document.querySelector(`#${id}`);
	const valueText = (id) => slider(id).getAttribute("aria-valuetext");
	const fill = (id) => slider(id).style.getPropertyValue("--p");

	it("tells screen readers each value with its unit, and shows speed without ×", () => {
		expect(valueText("speed")).toBe("1.25 times");
		expect(valueText("reverb")).toBe("0%");
		expect(valueText("volume")).toBe("100%");
		expect(document.querySelector("#speed-value").value).toBe("1.25");

		fireEvent.input(slider("reverb"), { target: { value: "45" } });
		fireEvent.input(slider("volume"), { target: { value: "150" } });
		fireEvent.input(slider("speed"), { target: { value: "0.75" } });

		expect(valueText("reverb")).toBe("45%");
		expect(valueText("volume")).toBe("150%");
		expect(valueText("speed")).toBe("0.75 times");
		expect(document.querySelector("#speed-value").value).toBe("0.75");
	});

	it("draws each bar filled up to its value", () => {
		// --p is the filled share of the bar, from 0 to 1.
		expect(fill("speed")).toBe("0.5");
		expect(fill("reverb")).toBe("0");
		expect(fill("volume")).toBe("0.5");

		fireEvent.input(slider("reverb"), { target: { value: "45" } });
		expect(fill("reverb")).toBe("0.45");
	});

	it("applies speed while dragging, without locking the other sliders or losing focus", async () => {
		const speed = slider("speed");
		speed.focus();

		const finish = deferredResponse();
		fireEvent.input(speed, { target: { value: "0.9" } });

		expect(requestsOfType("speed").at(-1)[0].value).toBe(0.9);
		expect(speed.disabled).toBe(false);
		expect(slider("volume").disabled).toBe(false);
		expect(slider("reverb").disabled).toBe(false);
		expect(document.activeElement).toBe(speed);

		// Further steps while one is applying: only the latest is sent next.
		fireEvent.input(speed, { target: { value: "0.8" } });
		fireEvent.input(speed, { target: { value: "0.7" } });
		expect(requestsOfType("speed")).toHaveLength(1);

		finish({ ...state, speed: 0.9 });

		await waitFor(() => {
			expect(requestsOfType("speed")).toHaveLength(2);
		});
		expect(requestsOfType("speed")[1][0].value).toBe(0.7);

		await waitFor(() => {
			expect(speed.value).toBe("0.7");
		});
		expect(document.activeElement).toBe(speed);
	});

	it("keeps newer effect edits when a speed response arrives", async () => {
		const finish = deferredResponse();
		fireEvent.input(slider("speed"), { target: { value: "0.9" } });
		fireEvent.input(slider("volume"), { target: { value: "150" } });
		fireEvent.input(slider("reverb"), { target: { value: "40" } });
		fireEvent.input(slider("eq-0"), { target: { value: "3" } });

		finish({ ...state, speed: 0.9, playerCount: 0 });
		await waitFor(() => {
			expect(document.querySelector("#status").textContent).toContain("No player yet");
		});
		expect(slider("volume").value).toBe("150");
		expect(slider("reverb").value).toBe("40");
		expect(slider("eq-0").value).toBe("3");
	});

	it("moves focus to the orb when the controls go away with focus inside them", async () => {
		slider("volume").focus();

		await showInactiveTab();

		expect(document.activeElement).toBe(document.querySelector("#orb"));
	});
});

describe("popup equalizer curve", () => {
	const BANDS = ["60 Hz", "150 Hz", "400 Hz", "1 kHz", "2.4 kHz", "15 kHz"];
	const line = () => document.querySelector("#eq-line").getAttribute("d");
	const fillArea = () => document.querySelector("#eq-fill").getAttribute("d");
	const points = () => [...document.querySelectorAll("#eq-curve .eq-point")];

	it("makes each point a real slider named by its band, with no value bubble", () => {
		BANDS.forEach((band, index) => {
			const point = document.querySelector(`#eq-${index}`);

			expect(point.type).toBe("range");
			expect([point.min, point.max, point.step]).toEqual(["-12", "12", "1"]);
			expect(point.getAttribute("aria-label")).toBe(band);
			expect(point.getAttribute("aria-valuetext")).toBe(`${band}, 0 dB`);
			// Turned on its side: screen readers announce it as up and down.
			expect(point.getAttribute("aria-orientation")).toBe("vertical");
		});

		expect(document.querySelectorAll("#equalizer output")).toHaveLength(0);
		expect(points()).toHaveLength(6);
	});

	it("draws this tab's EQ when the popup shows it", async () => {
		state = { ...state, eq: [3, 1, 0, -1, 2, 4] };

		const onMessage = chrome.runtime.onMessage.addListener.mock.calls[0][0];
		onMessage({ target: "background", type: "ended", tabId: TAB_ID });

		const expected = eqCurve([3, 1, 0, -1, 2, 4]);

		await waitFor(() => {
			expect(line()).toBe(expected.line);
		});
		expect(fillArea()).toBe(expected.fill);
		expect(document.querySelector("#eq-0").getAttribute("aria-valuetext")).toBe(
			"60 Hz, +3 dB",
		);
	});

	it("moves the point and redraws the curve while a point is dragged", async () => {
		fireEvent.input(document.querySelector("#eq-4"), {
			target: { value: "2" },
		});

		const expected = eqCurve([0, 0, 0, 0, 2, 0]);

		expect(line()).toBe(expected.line);
		expect(points()[4].getAttribute("cy")).toBe(String(expected.points[4].y));
		expect(document.querySelector("#eq-4").getAttribute("aria-valuetext")).toBe(
			"2.4 kHz, +2 dB",
		);

		await waitFor(() => {
			expect(request).toHaveBeenCalledWith({
				target: "background",
				type: "eq",
				tabId: TAB_ID,
				index: 4,
				value: 2,
			});
		});
	});
});

describe("popup Reset all glide", () => {
	const value = (selector) => document.querySelector(selector).value;
	const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

	// Moves three controls away from their defaults, as a listener would.
	function changeSettings() {
		fireEvent.input(document.querySelector("#reverb"), { target: { value: "60" } });
		fireEvent.input(document.querySelector("#volume"), { target: { value: "150" } });
		fireEvent.input(document.querySelector("#eq-0"), { target: { value: "6" } });
		request.mockResolvedValueOnce({
			...state,
			reverb: 0,
			volume: 100,
			speed: 1,
			eq: [0, 0, 0, 0, 0, 0],
		});
	}

	it("glides every value back to its default in about 0.25 s", async () => {
		changeSettings();
		fireEvent.click(document.querySelector("#reset"));

		// Part way: between the old value and the default, still busy.
		await wait(90);
		const reverb = Number(value("#reverb-value").replace("%", ""));
		expect(reverb).toBeGreaterThan(0);
		expect(reverb).toBeLessThan(60);
		expect(document.querySelector("#reset").getAttribute("aria-disabled")).toBe("true");

		// Landed: no longer busy, every value exactly at its default.
		await waitFor(() => {
			expect(document.querySelector("#reset").getAttribute("aria-disabled")).toBe("false");
		});
		expect(value("#reverb-value")).toBe("0%");
		expect(value("#volume-value")).toBe("100%");
		expect(value("#speed-value")).toBe("1.00");
		expect(value("#eq-0")).toBe("0");
		expect(document.querySelector("#eq-line").getAttribute("d")).toBe(
			eqCurve([0, 0, 0, 0, 0, 0]).line,
		);
	});

	it("tells screen readers the settings were reset, until the next Start or Stop", async () => {
		const status = () => document.querySelector("#status").textContent;
		await waitFor(() => {
			expect(status()).toBe("AudioMod is on for this tab");
		});

		changeSettings();
		fireEvent.click(document.querySelector("#reset"));

		await waitFor(() => {
			expect(status()).toBe("Settings reset to defaults");
		});

		// A volume change afterwards keeps it (nothing new to announce).
		fireEvent.input(document.querySelector("#volume"), { target: { value: "90" } });
		await wait(30);
		expect(status()).toBe("Settings reset to defaults");

		request.mockResolvedValueOnce({ ...state, active: false });
		fireEvent.click(document.querySelector("#orb"));
		await waitFor(() => {
			expect(status()).toBe("AudioMod is off for this tab");
		});

		// Started again: the old reset is not said again.
		request.mockResolvedValueOnce({ ...state, active: true });
		fireEvent.click(document.querySelector("#orb"));
		await waitFor(() => {
			expect(status()).toBe("AudioMod is on for this tab");
		});
	});

	it("jumps straight to the defaults when the system asks for reduced motion", async () => {
		vi.stubGlobal("matchMedia", (query) => ({
			matches: query.includes("reduce"),
		}));
		changeSettings();
		fireEvent.click(document.querySelector("#reset"));

		await wait(30);
		expect(value("#reverb-value")).toBe("0%");
		expect(value("#volume-value")).toBe("100%");
	});
});

describe("popup per-control reset", () => {
	const $ = (selector) => document.querySelector(selector);
	const resets = ["#speed-reset", "#reverb-reset", "#volume-reset", "#eq-reset"];
	const sent = (type) => request.mock.calls.map(([message]) => message).filter((message) => message.type === type);

	async function ready() {
		await waitFor(() => {
			expect($("#reverb").disabled).toBe(false);
		});
	}

	it("shows nothing while every control is at its default", async () => {
		state = { ...state, speed: 1 };
		chrome.runtime.onMessage.addListener.mock.calls[0][0]({ target: "background", type: "ended", tabId: TAB_ID });
		await waitFor(() => {
			expect($("#speed").value).toBe("1");
		});
		for (const selector of resets) {
			expect($(selector).hidden, selector).toBe(true);
		}
	});

	it("names each reset for its default", () => {
		expect($("#speed-reset").getAttribute("aria-label")).toBe("Reset speed to 1.00");
		expect($("#reverb-reset").getAttribute("aria-label")).toBe("Reset reverb to 0%");
		expect($("#volume-reset").getAttribute("aria-label")).toBe("Reset volume to 100%");
		expect($("#eq-reset").getAttribute("aria-label")).toBe("Reset equalizer to flat");
	});

	it("appears once reverb changes, and puts it back to 0% with focus on the slider", async () => {
		await ready();
		fireEvent.input($("#reverb"), { target: { value: "30" } });
		expect($("#reverb-reset").hidden).toBe(false);
		expect($("#volume-reset").hidden).toBe(true);

		$("#reverb-reset").focus();
		fireEvent.click($("#reverb-reset"));

		expect($("#reverb").value).toBe("0");
		expect($("#reverb-value").value).toBe("0%");
		expect(sent("reverb").at(-1).value).toBe(0);
		expect($("#reverb-reset").hidden).toBe(true);
		expect(document.activeElement).toBe($("#reverb"));
	});

	it("resets volume and speed the same way", async () => {
		await ready();
		fireEvent.input($("#volume"), { target: { value: "60" } });
		fireEvent.click($("#volume-reset"));
		expect($("#volume").value).toBe("100");
		expect(sent("volume").at(-1).volume).toBe(100);

		fireEvent.input($("#speed"), { target: { value: "1.25" } });
		expect($("#speed-reset").hidden).toBe(false);
		fireEvent.click($("#speed-reset"));
		expect($("#speed").value).toBe("1");
		await waitFor(() => {
			expect(sent("speed").at(-1).value).toBe(1);
		});
	});

	it("flattens the whole EQ with one reset", async () => {
		await ready();
		fireEvent.input($("#eq-2"), { target: { value: "4" } });
		fireEvent.input($("#eq-5"), { target: { value: "-3" } });
		expect($("#eq-reset").hidden).toBe(false);

		fireEvent.click($("#eq-reset"));

		for (let index = 0; index < 6; index += 1) {
			expect($(`#eq-${index}`).value).toBe("0");
		}
		const last = sent("eq").slice(-2).map(({ index, value }) => [index, value]);
		expect(last).toEqual([[2, 0], [5, 0]]);
		expect($("#eq-line").getAttribute("d")).toBe(eqCurve([0, 0, 0, 0, 0, 0]).line);
		expect($("#eq-reset").hidden).toBe(true);
		expect(document.activeElement).toBe($("#eq-2"));
	});

	it("shows the resets for a tab reopened with changed settings", async () => {
		state = { ...state, reverb: 40, eq: [0, 3, 0, 0, 0, 0] };
		chrome.runtime.onMessage.addListener.mock.calls[0][0]({ target: "background", type: "ended", tabId: TAB_ID });

		await waitFor(() => {
			expect($("#reverb-reset").hidden).toBe(false);
		});
		expect($("#eq-reset").hidden).toBe(false);
		expect($("#volume-reset").hidden).toBe(true);
	});

	it("hides the speed reset while speed can't change on this tab", async () => {
		state = { ...state, speed: 1.5, speedAvailable: false, speedReason: "live" };
		chrome.runtime.onMessage.addListener.mock.calls[0][0]({ target: "background", type: "ended", tabId: TAB_ID });

		await waitFor(() => {
			expect($("#speed").disabled).toBe(true);
		});
		expect($("#speed-reset").hidden).toBe(true);
	});
});
