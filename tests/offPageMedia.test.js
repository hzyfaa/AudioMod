import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { controlMedia } from "../extension/mediaController.js";
import { watchDetachedMedia } from "../extension/pageMediaFinder.js";

// Players created by the current test. The finder keeps knowing them, as a
// real page's would, so afterwards they are parked in a separate document:
// a player in any document counts as "on a page" and is no longer reported.
const created = [];
const parking = document.implementation.createHTMLDocument("parked");

// A player the site never adds to the page, like SoundCloud's.
function offPagePlayer() {
	const element = document.createElement("audio");

	element.src = "https://example.com/track.mp3";
	Object.defineProperty(element, "duration", { value: 200, configurable: true });
	element.playbackRate = 1;
	element.preservesPitch = true;

	created.push(element);
	return element;
}

// What a player UI does many times a second.
function pageTouches(element) {
	void element.currentTime;
}

let run = 0;
let sessionId;

beforeAll(() => {
	// Installed once, as in a real page; the hooks stay for the page's life.
	watchDetachedMedia();
});

afterEach(() => {
	controlMedia(sessionId, "restore");
	delete globalThis.__audioModMediaControllerV1;
	parking.body.append(...created.splice(0));
	document.body.innerHTML = "";
});

describe("players the site never added to the page", () => {
	it("finds an off-page player once the page has used it", () => {
		sessionId = `off-page-${++run}`;
		const element = offPagePlayer();

		expect(controlMedia(sessionId, "read").playerCount).toBe(0);

		pageTouches(element);

		expect(controlMedia(sessionId, "read").playerCount).toBe(1);
	});

	it("changes its speed and restores it on Stop", () => {
		sessionId = `off-page-${++run}`;
		const element = offPagePlayer();
		pageTouches(element);

		const result = controlMedia(sessionId, "set", { value: 0.75 });

		expect(result.ok).toBe(true);
		expect(element.playbackRate).toBe(0.75);
		expect(element.preservesPitch).toBe(false);

		controlMedia(sessionId, "restore");

		expect(element.playbackRate).toBe(1);
		expect(element.preservesPitch).toBe(true);
	});

	it("gives a player the page starts later the tab speed straight away", () => {
		sessionId = `off-page-${++run}`;

		controlMedia(sessionId, "set", { value: 0.75 });

		// The site creates and uses its player after the speed was chosen.
		const element = offPagePlayer();
		pageTouches(element);

		expect(element.playbackRate).toBe(0.75);
		expect(element.preservesPitch).toBe(false);
	});

	it("counts an off-page player that was later added to the page once", () => {
		sessionId = `off-page-${++run}`;
		const element = offPagePlayer();
		pageTouches(element);
		document.body.append(element);

		expect(controlMedia(sessionId, "read").playerCount).toBe(1);
	});
});
