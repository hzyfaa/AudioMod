import html from "../extension/popup.html?raw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";

// The popup's messages include a visually hidden status line for screen
// readers, and one short pill over the part a problem is about (the speed row
// while on, under the orb while off). Mock checks with a stand-in chrome API
// and a stand-in orb drawing.

const TAB_ID = 42;

let state;
let request;

const $ = (selector) => document.querySelector(selector);
const orbMessage = () => $("#orb-message").textContent;
const speedMessage = () => $("#speed-message").textContent;

async function openPopup(tabs = [{ id: TAB_ID }]) {
	vi.resetModules();
	vi.doMock("../extension/orb.js", () => ({
		createOrb: () => ({ update() {}, setHover() {}, destroy() {} }),
	}));

	document.body.innerHTML = new DOMParser().parseFromString(
		html,
		"text/html",
	).body.innerHTML;

	request = vi.fn(async (message) => {
		if (message.type === "speed") state = { ...state, speed: message.value };
		return { ...state };
	});

	vi.stubGlobal("chrome", {
		runtime: { sendMessage: request, onMessage: { addListener: vi.fn() } },
		tabs: { query: vi.fn(async () => tabs) },
	});

	await import("../extension/popup.js");
}

beforeEach(async () => {
	state = {
		ok: true,
		active: true,
		tabId: TAB_ID,
		volume: 100,
		reverb: 0,
		eq: [0, 0, 0, 0, 0, 0],
		playerCount: 1,
		speedAvailable: true,
		speedReason: null,
		speed: 1,
		warning: "",
	};

	vi.spyOn(console, "warn").mockImplementation(() => {});

	await openPopup();
	await waitFor(() => {
		expect($("#orb").dataset.state).toBe("on");
	});
});

afterEach(() => {
	document.body.innerHTML = "";
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

// Re-reads this tab's state, as the popup does when its session ends.
async function refresh(changes) {
	state = { ...state, ...changes };
	chrome.runtime.onMessage.addListener.mock.calls[0][0]({
		target: "background",
		type: "ended",
		tabId: TAB_ID,
	});
	await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("popup status for screen readers", () => {
	it("is a visually hidden status line; the always-on speed note is gone", () => {
		expect($("#status").classList.contains("visually-hidden")).toBe(true);
		expect($("#status").textContent).toBe("AudioMod is on for this tab");
		expect($("#speed-note")).toBeNull();
		expect(orbMessage()).toBe("");
		expect(speedMessage()).toBe("");
	});

	it("says when there is no player yet, without a pill", async () => {
		await refresh({ playerCount: 0 });

		await waitFor(() => {
			expect($("#status").textContent).toBe(
				"No player yet; speed applies when one starts",
			);
		});
		expect(speedMessage()).toBe("");
		expect($("#speed").disabled).toBe(false);
	});

	it("writes the status and the messages only when their text changes", async () => {
		const changes = [];
		const observer = new MutationObserver((records) => changes.push(...records));
		for (const id of ["#status", "#speed-message", "#orb-message"]) {
			observer.observe($(id), { childList: true, characterData: true, subtree: true });
		}

		for (const value of ["0.9", "0.8", "0.7"]) {
			fireEvent.input($("#speed"), { target: { value } });
			await new Promise((resolve) => setTimeout(resolve, 0));
		}

		observer.disconnect();
		expect(changes).toEqual([]);
	});
});

describe("popup message pill over the speed row", () => {
	it("says speed is fixed on live streams; the rest keeps working", async () => {
		await refresh({ speedAvailable: false, speedReason: "live", playerCount: 0 });

		await waitFor(() => {
			expect(speedMessage()).toBe("Speed is fixed on live streams");
		});
		expect($("#speed").disabled).toBe(true);
		expect($("#speed").getAttribute("aria-describedby")).toBe("speed-message");
		expect($(".slider.speed").hasAttribute("data-message")).toBe(true);
		expect($("#volume").disabled).toBe(false);
		expect($("#reverb").disabled).toBe(false);
	});

	it("says speed can't change on this page when its players can't be read", async () => {
		await refresh({ speedAvailable: false, speedReason: "page" });

		await waitFor(() => {
			expect(speedMessage()).toBe("Speed can't change on this page");
		});
	});

	it("asks for a restart when the session can't change speed", async () => {
		request.mockRejectedValueOnce(
			new Error("Stop and restart AudioMod to enable speed control."),
		);

		fireEvent.input($("#speed"), { target: { value: "0.75" } });

		await waitFor(() => {
			expect(speedMessage()).toBe("Restart AudioMod to change speed");
		});
	});

	it("says a speed change didn't apply, until the next speed change", async () => {
		request.mockRejectedValueOnce(
			new Error("A player did not accept the requested speed."),
		);

		fireEvent.input($("#speed"), { target: { value: "0.75" } });

		await waitFor(() => {
			expect(speedMessage()).toBe("Speed couldn't change. Try again");
		});
		// Still usable, so you can try again; the raw error goes to the console.
		expect($("#speed").disabled).toBe(false);
		expect(console.warn).toHaveBeenCalled();

		fireEvent.input($("#speed"), { target: { value: "0.8" } });
		expect(speedMessage()).toBe("");
	});

	it("says when Reset couldn't reset the speed", async () => {
		request.mockResolvedValueOnce({
			...state,
			warning: "Audio effects reset, but speed could not be reset: no player",
		});

		fireEvent.click($("#reset"));

		await waitFor(() => {
			expect(speedMessage()).toBe("Speed couldn't be reset");
		});
		expect($("#status").textContent).toBe("AudioMod is on for this tab");
	});
});

describe("popup message pill under the orb", () => {
	async function showOff() {
		await refresh({ active: false });
		await waitFor(() => {
			expect($("#orb").dataset.state).toBe("off");
		});
	}

	it("knows from the tab's address that AudioMod can't run, before any press", async () => {
		state = { ...state, active: false };
		await openPopup([{ id: TAB_ID, url: "chrome://extensions/" }]);

		await waitFor(() => {
			expect(orbMessage()).toBe("AudioMod can't run on this page");
		});
		expect($("#orb").getAttribute("aria-disabled")).toBe("true");
		expect($("#orb").hasAttribute("data-unavailable")).toBe(true);

		fireEvent.click($("#orb"));
		expect(request.mock.calls.some(([message]) => message.type === "start")).toBe(false);
	});

	it("doesn't guess from an ordinary address", async () => {
		state = { ...state, active: false };
		await openPopup([{ id: TAB_ID, url: "https://www.youtube.com/watch?v=x" }]);

		await waitFor(() => {
			expect($("#orb").getAttribute("aria-disabled")).toBe("false");
		});
		expect(orbMessage()).toBe("");
	});

	it("says AudioMod can't run on this page, under a dim orb that keeps focus", async () => {
		await showOff();
		request.mockRejectedValueOnce(new Error("Chrome pages cannot be captured."));

		$("#orb").focus();
		fireEvent.click($("#orb"));

		await waitFor(() => {
			expect(orbMessage()).toBe("AudioMod can't run on this page");
		});
		// Marked unavailable rather than disabled, so keyboard focus stays put.
		expect($("#orb").disabled).toBe(false);
		expect($("#orb").getAttribute("aria-disabled")).toBe("true");
		expect($("#orb").hasAttribute("data-unavailable")).toBe(true);
		expect(document.activeElement).toBe($("#orb"));

		const sent = request.mock.calls.length;
		fireEvent.click($("#orb"));
		expect(request.mock.calls.length).toBe(sent);
		expect($("#orb").getAttribute("aria-describedby")).toBe("orb-message");
		expect($("#popup").dataset.ui).toBe("off");
		expect($("#status").textContent).toBe("AudioMod is off for this tab");
		expect(console.warn).toHaveBeenCalled();
	});

	it("says the tab is already being captured, until the next press", async () => {
		await showOff();
		request.mockRejectedValueOnce(
			new Error("Cannot capture a tab with an active stream."),
		);

		fireEvent.click($("#orb"));

		await waitFor(() => {
			expect(orbMessage()).toBe("Stop the other capture, then retry");
		});
		expect($("#orb").getAttribute("aria-disabled")).toBe("false");
		expect($("#orb").hasAttribute("data-unavailable")).toBe(false);

		fireEvent.click($("#orb"));
		expect(orbMessage()).toBe("");
	});

	it("says when Stop couldn't put a player's speed back", async () => {
		request.mockResolvedValueOnce({
			...state,
			active: false,
			warning: "Some player settings could not be restored: gone",
		});

		fireEvent.click($("#orb"));

		await waitFor(() => {
			expect(orbMessage()).toBe("Speed couldn't be restored here");
		});
		expect($("#orb").dataset.state).toBe("off");
	});

	it("says AudioMod couldn't load when the popup can't find its tab", async () => {
		await openPopup([]);

		await waitFor(() => {
			expect(orbMessage()).toBe("AudioMod couldn't load. Reopen it");
		});
		expect($("#orb").getAttribute("aria-disabled")).toBe("true");
	});
});

describe("popup commands that overlap or fail", () => {
	const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

	it("ignores a speed response from a session that has ended", async () => {
		const previous = { ...state, speed: 0.75 };
		let finish;
		request.mockImplementationOnce(
			() => new Promise((resolve) => { finish = resolve; }),
		);
		fireEvent.input($("#speed"), { target: { value: "0.75" } });

		await refresh({ active: false });
		finish(previous);
		await settle();
		expect($("#orb").dataset.state).toBe("off");
		expect($("#speed").value).toBe("1");
	});

	it("still applies the latest speed if an earlier step fails", async () => {
		request.mockRejectedValueOnce(new Error("Player was replaced"));
		fireEvent.input($("#speed"), { target: { value: "0.9" } });
		fireEvent.input($("#speed"), { target: { value: "0.75" } });

		await settle();
		expect(state.speed).toBe(0.75);
		expect(speedMessage()).toBe("");
	});

	it("says when Stop didn't work", async () => {
		request.mockRejectedValueOnce(new Error("Something broke"));
		fireEvent.click($("#orb"));

		await waitFor(() => {
			expect(speedMessage()).toBe("AudioMod couldn't stop. Try again");
		});
		expect($("#orb").dataset.state).toBe("on");
	});

	it("says when Reset all didn't work", async () => {
		request.mockRejectedValueOnce(new Error("Something broke"));
		fireEvent.click($("#reset"));

		await waitFor(() => {
			expect(speedMessage()).toBe("Speed couldn't be reset");
		});
	});

	it("drops a speed step that was waiting when Reset all was pressed", async () => {
		let finish;
		request.mockImplementationOnce(
			() => new Promise((resolve) => (finish = () => resolve({ ...state }))),
		);
		fireEvent.input($("#speed"), { target: { value: "0.9" } });
		fireEvent.input($("#speed"), { target: { value: "0.75" } });

		vi.stubGlobal("matchMedia", () => ({ matches: true }));
		fireEvent.click($("#reset"));
		await waitFor(() => {
			expect(request).toHaveBeenCalledWith(expect.objectContaining({ type: "reset" }));
		});

		finish();
		await settle();
		expect(request).not.toHaveBeenCalledWith(
			expect.objectContaining({ type: "speed", value: 0.75 }),
		);
	});

	it("does not show the tab as on again if its session ended during the Reset glide", async () => {
		const frames = [];
		vi.stubGlobal("requestAnimationFrame", (step) => frames.push(step));
		fireEvent.click($("#reset"));
		await waitFor(() => expect(frames.length).toBeGreaterThan(0));

		await refresh({ active: false });
		expect($("#orb").dataset.state).not.toBe("on");

		// Every frame waiting, first at the start of the glide, then past its end.
		for (const now of [0, 1000, 2000]) {
			frames.splice(0).forEach((step) => step(now));
		}
		await settle();
		expect($("#orb").dataset.state).toBe("off");
	});
});

// A tab keeps its session when it moves to a page AudioMod can't run on.
describe("popup on a Chrome page while the tab is still on", () => {
	it("says it can't run there, hides the controls and can still stop", async () => {
		await openPopup([{ id: TAB_ID, url: "chrome://newtab/" }]);
		await waitFor(() => expect($("#orb").dataset.state).toBe("on"));

		expect(orbMessage()).toBe("AudioMod can't run on this page");
		expect($("#popup").dataset.ui).toBe("off");
		expect($("#controls").hasAttribute("inert")).toBe(true);
		expect($("#orb").getAttribute("aria-disabled")).toBe("false");
		expect($("#orb").hasAttribute("data-unavailable")).toBe(false);
		fireEvent.click($("#orb"));

		await waitFor(() => {
			expect(request).toHaveBeenCalledWith(expect.objectContaining({ type: "stop" }));
		});
	});

	// The address isn't always readable there; the background can still tell.
	it("says the same when only the background can tell", async () => {
		state = { ...state, speedAvailable: false, speedReason: "restricted" };
		await openPopup([{ id: TAB_ID }]);

		await waitFor(() => expect(orbMessage()).toBe("AudioMod can't run on this page"));
		expect($("#popup").dataset.ui).toBe("off");
	});

	it("can't start again once off", async () => {
		state = { ...state, active: false };
		await openPopup([{ id: TAB_ID, url: "chrome://newtab/" }]);
		await waitFor(() => expect(orbMessage()).toBe("AudioMod can't run on this page"));

		expect($("#orb").getAttribute("aria-disabled")).toBe("true");
	});
});
