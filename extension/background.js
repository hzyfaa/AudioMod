import { emptyAudioState, emptyMediaState } from "./emptyState.js";
import { controlMedia } from "./mediaController.js";
import { watchDetachedMedia } from "./pageMediaFinder.js";
import { MESSAGES, startFailureMessage } from "./messages.js";

// How long the first injection of the page helper waits for a playing site to
// touch an off-page player, so the first speed command already includes it.
const FINDER_WAIT_MS = 300;

let pending = Promise.resolve();

// The toolbar badge and title belong to one tab. Other tabs keep theirs.
async function showTabBadge(active, tabId) {
	if (!Number.isInteger(tabId)) return;

	try {
		await chrome.action.setBadgeText({
			tabId,
			text: active ? "ON" : "",
		});

		await chrome.action.setTitle({
			tabId,
			title: active ? "AudioMod is active on this tab" : "Open AudioMod",
		});
	} catch (error) {
		try {
			await chrome.tabs.get(tabId);
		} catch {
			// The tab was closed, so it has no badge to update.
			return;
		}
		throw error;
	}
}

async function sendToAudio(type, extra = {}) {
	const response = await chrome.runtime.sendMessage({
		target: "audio",
		type,
		...extra,
	});

	if (!response?.ok) {
		throw new Error(response?.error ?? "AudioMod did not respond.");
	}

	return response;
}

// Every command must name its tab. Nothing guesses "the active tab".
function requireTabId(message) {
	if (!Number.isInteger(message.tabId)) {
		throw new Error("AudioMod needs to know which tab this command is for.");
	}

	return message.tabId;
}

// A command for one tab's running session. With no audio host open, no tab
// is running, so answer the way the host would instead of "did not respond".
async function sendToSession(type, extra, action) {
	if (!(await chrome.offscreen.hasDocument())) {
		throw new Error(`Start audio processing before ${action}.`);
	}

	return sendToAudio(type, extra);
}

// One tab's audio state. A tab without a session gets defaults.
async function getAudioState(tabId) {
	if (!(await chrome.offscreen.hasDocument())) {
		return { ok: true, ...emptyAudioState(), sessionCount: 0 };
	}

	return sendToAudio("status", { tabId });
}

// Everything the popup shows for one tab: audio settings plus its speed.
async function getState(tabId, media) {
	const audio = await getAudioState(tabId);

	// A speed change or reset already returned the updated player state.
	// Check capture again in case the stream ended during the page command.
	if (!audio.active) return { ...audio, ...emptyMediaState() };
	if (!media) {
		try {
			media = await runMediaCommand(tabId, audio.sessionId, "read");
		} catch (error) {
			const reason =
				startFailureMessage(error.message) === MESSAGES.cantRun
					? "restricted"
					: "page";
			media = emptyMediaState(reason);
		}
	}

	return {
		...audio,
		...media,
	};
}

async function runMediaCommand(tabId, sessionId, action, payload = {}) {
	if (!Number.isInteger(tabId) || !sessionId) {
		throw new Error("Stop and restart AudioMod to enable speed control.");
	}

	// Let the controller see players the site never added to the page.
	// Restoring doesn't need it: saved players are already remembered.
	if (action !== "restore") {
		try {
			await chrome.scripting.executeScript({
				target: { tabId },
				world: "MAIN",
				func: watchDetachedMedia,
				args: [FINDER_WAIT_MS],
			});
		} catch (error) {
			console.warn("AudioMod could not watch for off-page players:", error);
		}
	}

	const results = await chrome.scripting.executeScript({
		target: { tabId },
		world: "ISOLATED",
		func: controlMedia,
		args: [sessionId, action, payload],
	});

	const result = results[0]?.result;

	if (!result?.ok) {
		throw new Error(result?.error ?? "Could not inspect this page's players.");
	}

	return result;
}

// Run a speed command for this tab, using this tab's current run ID.
async function commandTabSpeed(tabId, action, payload = {}) {
	const audio = await getAudioState(tabId);

	if (!audio.active) {
		throw new Error("Start audio processing first.");
	}

	return runMediaCommand(tabId, audio.sessionId, action, payload);
}

async function restorePlayers(tabId, sessionId) {
	if (!Number.isInteger(tabId) || !sessionId) {
		return "";
	}

	try {
		await runMediaCommand(tabId, sessionId, "restore");

		return "";
	} catch (error) {
		try {
			await chrome.tabs.get(tabId);
		} catch {
			// A closed tab no longer has a player to restore.
			return "";
		}

		console.warn("AudioMod could not restore player settings:", error);

		return (
			"Some player settings could not be restored. " +
			"Check the website's playback speed."
		);
	}
}

// Close the shared audio host only when no tab is using it.
async function closeHostIfIdle() {
	if (!(await chrome.offscreen.hasDocument())) return;

	const { sessionCount } = await sendToAudio("status");

	if (sessionCount === 0) {
		await chrome.offscreen.closeDocument();
	}
}

// Stop one tab. Other tabs keep running.
async function stopCapture(tabId) {
	let warning = "";

	try {
		const state = await getAudioState(tabId);
		warning = await restorePlayers(tabId, state.sessionId);
	} catch (error) {
		warning = "Could not read this tab's session: " + error.message;
	}

	try {
		if (await chrome.offscreen.hasDocument()) {
			await sendToAudio("stop", { tabId });
			await closeHostIfIdle();
		}
	} finally {
		await showTabBadge(false, tabId);
	}

	return warning;
}

// Start one tab. Sessions on other tabs are left alone.
async function startCapture(tabId) {
	const state = await getAudioState(tabId);

	if (state.active) return;

	try {
		if (!(await chrome.offscreen.hasDocument())) {
			await chrome.offscreen.createDocument({
				url: "offscreen.html",
				reasons: ["USER_MEDIA"],
				justification: "Process and play audio captured from browser tabs.",
			});
		}

		const streamId = await chrome.tabCapture.getMediaStreamId({
			targetTabId: tabId,
		});

		await sendToAudio("start", {
			streamId,
			tabId,
			sessionId: crypto.randomUUID(),
		});
	} catch (error) {
		// Clean up only this tab's partial start.
		try {
			await stopCapture(tabId);
		} catch (cleanupError) {
			console.error("AudioMod cleanup failed:", cleanupError);
		}

		throw error;
	}
}

async function handleCommand(message) {
	const tabId = requireTabId(message);
	let warning = "";
	let media;

	switch (message.type) {
		case "start":
			await startCapture(tabId);
			break;

		case "stop":
			warning = await stopCapture(tabId);
			break;

		case "volume":
			return sendToSession(
				"volume",
				{ tabId, volume: message.volume },
				"changing volume",
			);

		case "eq":
			return sendToSession(
				"eq",
				{ tabId, index: message.index, value: message.value },
				"changing the equalizer",
			);

		case "reverb":
			return sendToSession(
				"reverb",
				{ tabId, value: message.value },
				"changing reverb",
			);

		case "speed":
			media = await commandTabSpeed(tabId, "set", { value: message.value });
			break;

		case "reset":
			await sendToSession("reset", { tabId }, "resetting effects");

			try {
				media = await commandTabSpeed(tabId, "reset");
			} catch (error) {
				warning =
					"Audio effects reset, but speed could not be reset: " + error.message;
			}

			break;

		case "ended":
			// The audio host already stopped this run. Restore its players
			// (the media controller ignores an old run ID) and close the
			// host if no tab is using it any more.
			warning = await restorePlayers(tabId, message.sessionId);
			await closeHostIfIdle();
			break;

		case "status":
			break;

		default:
			throw new Error("Unknown AudioMod command.");
	}

	const state = await getState(tabId, media);
	await showTabBadge(state.active, tabId);

	return {
		...state,
		warning,
	};
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
	if (message.target !== "background") return;

	const result = pending.then(() => handleCommand(message));

	// a failed command should not block later commands
	pending = result.catch(() => undefined);

	result.then(sendResponse, (error) =>
		sendResponse({
			ok: false,
			error: error instanceof Error ? error.message : String(error),
		}),
	);

	return true;
});
