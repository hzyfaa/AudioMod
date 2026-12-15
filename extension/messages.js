// The popup's plain messages (DESIGN.md "Message pill"; wording approved by
// the user on 2026-12-15, recorded in docs/DESIGN_PLAN.md). Each is one line
// of at most 36 characters, shown only when something needs the user.
// Chrome's own error text is mapped to one of these; popup.js sends the
// original to the console for debugging.

export const MESSAGES = {
	cantRun: "AudioMod can't run on this page",
	alreadyCaptured: "This tab is already being captured",
	cantStart: "AudioMod couldn't start here",
	speedLive: "Speed is fixed on live streams",
	speedPage: "Speed can't change on this page",
	speedFailed: "Speed couldn't change. Try again",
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

// The message for a Start that failed with this error text.
export function startFailureMessage(raw = "") {
	const text = String(raw ?? "");

	if (/active stream/i.test(text)) return MESSAGES.alreadyCaptured;
	if (CANT_RUN.some((pattern) => pattern.test(text))) return MESSAGES.cantRun;
	if (/did not respond/i.test(text)) return MESSAGES.cantLoad;

	return MESSAGES.cantStart;
}

// The message for a tab whose speed can't change, from the reason the page
// script or the background worker gives ("live" or "page").
export function speedConditionMessage(reason) {
	if (reason === "live") return MESSAGES.speedLive;
	if (reason === "page") return MESSAGES.speedPage;
	return "";
}
