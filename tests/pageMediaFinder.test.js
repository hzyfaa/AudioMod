import { describe, expect, it } from "vitest";

import { watchDetachedMedia } from "../extension/pageMediaFinder.js";

// Separate file: each test file gets a fresh page, so this is a first install.
describe("page media finder", () => {
	it("on first install, waits until the page uses an off-page player", async () => {
		const element = document.createElement("audio");
		const started = Date.now();
		const found = watchDetachedMedia(2000);

		setTimeout(() => void element.currentTime, 20);

		expect(await found).toBe(1);
		expect(Date.now() - started).toBeLessThan(1000);

		// Later calls answer at once.
		expect(watchDetachedMedia(2000)).toBe(1);
	});
});
