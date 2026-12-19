import { describe, expect, it } from "vitest";
import {
	MESSAGES,
	pageCantRun,
	speedConditionMessage,
	speedFailureMessage,
	startFailureMessage,
} from "../extension/messages.js";

// The popup's plain messages (DESIGN.md "Message pill", approved wording in
// docs/DESIGN_PLAN.md, 2026-12-15). Chrome's own error text is mapped to one
// short sentence; the original goes to the console.

describe("popup messages", () => {
	it("are one short line each, with no warning words", () => {
		for (const text of Object.values(MESSAGES)) {
			expect(text.length).toBeLessThanOrEqual(36);
			expect(text).not.toMatch(/error|warning|failed|!/i);
		}
	});

	it("says AudioMod can't run on Chrome's own pages and the Web Store", () => {
		for (const raw of [
			"Chrome pages cannot be captured.",
			"Extension has not been invoked for the current page (see activeTab permission). Chrome pages cannot be captured.",
			"Cannot access a chrome:// URL",
			"The extensions gallery cannot be scripted.",
		]) {
			expect(startFailureMessage(raw)).toBe(MESSAGES.cantRun);
		}
	});

	it("recognises the pages Chrome never lets AudioMod run on (F7)", () => {
		for (const url of [
			"chrome://extensions/",
			"chrome-extension://abc/popup.html",
			"https://chromewebstore.google.com/detail/x",
			"https://chrome.google.com/webstore/category/extensions",
			"view-source:https://example.com",
			"devtools://devtools/bundled/inspector.html",
			"edge://settings",
			"about:blank",
		]) {
			expect(pageCantRun(url), url).toBe(true);
		}
		for (const url of ["https://www.youtube.com/", "http://localhost:5173/", "file:///a.html", undefined, ""]) {
			expect(pageCantRun(url), String(url)).toBe(false);
		}
	});

	it("says when the tab is already being captured", () => {
		expect(
			startFailureMessage("Cannot capture a tab with an active stream."),
		).toBe(MESSAGES.alreadyCaptured);
	});

	it("says AudioMod couldn't load when nothing answers", () => {
		expect(startFailureMessage("AudioMod did not respond.")).toBe(
			MESSAGES.cantLoad,
		);
	});

	it("falls back to a plain sentence for any other start failure", () => {
		expect(startFailureMessage("Error starting tab capture")).toBe(
			MESSAGES.cantStart,
		);
		expect(startFailureMessage(undefined)).toBe(MESSAGES.cantStart);
	});

	it("says what to do next when Start fails (critique F9, F10)", () => {
		expect(MESSAGES.alreadyCaptured).toBe("Stop the other capture, then retry");
		expect(MESSAGES.cantStart).toBe("AudioMod couldn't start. Try again");
	});

	it("asks for a restart, not a retry, when only a restart can fix speed (F13)", () => {
		expect(
			speedFailureMessage("Stop and restart AudioMod to enable speed control."),
		).toBe("Restart AudioMod to change speed");
		expect(speedFailureMessage("A player did not accept the requested speed.")).toBe(
			MESSAGES.speedFailed,
		);
		expect(speedFailureMessage(undefined)).toBe(MESSAGES.speedFailed);
	});

	it("explains why speed can't change on this tab", () => {
		expect(speedConditionMessage("live")).toBe("Speed is fixed on live streams");
		expect(speedConditionMessage("page")).toBe("Speed can't change on this page");
		expect(speedConditionMessage(null)).toBe("");
	});
});
