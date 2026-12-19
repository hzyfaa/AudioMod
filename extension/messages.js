// Keep each popup message on one line (36 characters at most).
// popup.js logs the original browser error for debugging.

export const MESSAGES = {
	cantRun: "AudioMod can't run on this page",
	alreadyCaptured: "Stop the other capture, then retry",
	cantStart: "AudioMod couldn't start. Try again",
	cantStop: "AudioMod couldn't stop. Try again",
	speedLive: "Speed is fixed on live streams",
	speedPage: "Speed can't change on this page",
	speedFailed: "Speed couldn't change. Try again",
	speedRestart: "Restart AudioMod to change speed",
	speedNotReset: "Speed couldn't be reset",
	speedNotRestored: "Speed couldn't be restored here",
	cantLoad: "AudioMod couldn't load. Reopen it",
};

// Chrome refuses to capture or script its own pages (chrome://, the Web
// Store, other extensions' pages). These are the phrases its errors use.
const CANT_RUN = [
	/chrome pages cannot be captured/i,
	/has not been invoked for the current page/i,
	/cannot access a chrome/i,
	/extensions gallery cannot be scripted/i,
	/cannot (?:be )?script/i,
];

// activeTab may give the popup an address before Start. If the address
// is missing, let Chrome decide when the user tries to capture the tab.
const CANT_RUN_ADDRESS = [
	/^(?:chrome|chrome-extension|edge|devtools|view-source|about):/i,
	/^https:\/\/chromewebstore\.google\.com\//i,
	/^https:\/\/chrome\.google\.com\/webstore/i,
];

export function pageCantRun(url = "") {
	const address = String(url ?? "");
	return CANT_RUN_ADDRESS.some((pattern) => pattern.test(address));
}

// The message for a Start that failed with this error text.
export function startFailureMessage(raw = "") {
	const text = String(raw ?? "");

	if (/active stream/i.test(text)) return MESSAGES.alreadyCaptured;
	if (CANT_RUN.some((pattern) => pattern.test(text))) return MESSAGES.cantRun;
	if (/did not respond/i.test(text)) return MESSAGES.cantLoad;

	return MESSAGES.cantStart;
}

// The message for a speed change that failed. A session started before
// AudioMod could control speed (no session id) needs a restart: trying the
// slider again would only fail again.
export function speedFailureMessage(raw = "") {
	if (/restart AudioMod/i.test(String(raw ?? ""))) return MESSAGES.speedRestart;
	return MESSAGES.speedFailed;
}

// The message for a tab whose speed can't change, from the reason the page
// script or the background worker gives ("live" or "page").
export function speedConditionMessage(reason) {
	if (reason === "live") return MESSAGES.speedLive;
	if (reason === "page") return MESSAGES.speedPage;
	return "";
}
