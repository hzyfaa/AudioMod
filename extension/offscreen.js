import { emptyAudioState } from "./emptyState.js";
import { createEqualizer, EQ_FREQUENCIES } from "./equalizer.js";
import { createReverb } from "./reverb.js";

// One entry per captured tab. The key (tab ID) says whose session it is;
// session.sessionId says which Start created it.
const sessions = new Map();

// Stop and disconnect everything one session owns. Safe on a half-built
// session, because any field may still be null.
async function releaseSession(session) {
	if (session.stream) {
		for (const track of session.stream.getTracks()) {
			track.onended = null;
			track.stop();
		}
	}

	session.source?.disconnect();
	session.gain?.disconnect();
	session.equalizer?.disconnect();
	session.reverb?.disconnect();

	if (session.context && session.context.state !== "closed") {
		await session.context.close();
	}
}

// Stop one tab's session. Does nothing if that tab has none,
// so calling it twice is harmless.
async function stopSession(tabId) {
	const session = sessions.get(tabId);

	if (!session) return;

	// Remove it first, so late callbacks can see it is no longer current.
	sessions.delete(tabId);
	await releaseSession(session);
}

async function startSession(streamId, tabId, sessionId) {
	if (!Number.isInteger(tabId) || !sessionId) {
		throw new Error("Starting audio needs a tab and a session.");
	}

	// Replace only this tab's previous run. Other tabs are untouched.
	await stopSession(tabId);

	const session = {
		sessionId,
		stream: null,
		context: null,
		source: null,
		gain: null,
		volume: 100,
		equalizer: null,
		reverb: null,
	};

	sessions.set(tabId, session);

	try {
		session.stream = await navigator.mediaDevices.getUserMedia({
			audio: {
				mandatory: {
					chromeMediaSource: "tab",
					chromeMediaSourceId: streamId,
				},
			},
			video: false,
		});

		const context = new AudioContext();
		session.context = context;
		session.source = context.createMediaStreamSource(session.stream);
		session.gain = context.createGain();
		session.gain.gain.value = session.volume / 100;

		session.equalizer = createEqualizer(context);
		session.reverb = createReverb(context);

		session.source.connect(session.equalizer.input);
		session.equalizer.output.connect(session.reverb.input);
		session.reverb.output.connect(session.gain);
		session.gain.connect(context.destination);

		await context.resume();

		for (const track of session.stream.getTracks()) {
			track.onended = () => {
				// Ignore a late event from a run that has already been replaced or stopped.
				if (sessions.get(tabId) !== session) return;

				void stopSession(tabId)
					.then(() =>
						chrome.runtime.sendMessage({
							target: "background",
							type: "ended",
							tabId,
							sessionId,
						}),
					)
					.catch(console.error);
			};
		}
	} catch (error) {
		if (sessions.get(tabId) === session) {
			sessions.delete(tabId);
		}

		await releaseSession(session);
		throw error;
	}
}

// Find the tab's live session, or explain why the command cannot run.
function activeSession(tabId, action) {
	const session = sessions.get(tabId);

	if (!session?.stream?.active || !session.context) {
		throw new Error(`Start audio processing before ${action}.`);
	}

	return session;
}

function setVolume(session, value) {
	if (!Number.isFinite(value)) {
		throw new Error("Volume must be a finite number.");
	}

	session.volume = Math.min(200, Math.max(0, value));

	const { gain, context } = session;

	gain.gain.cancelScheduledValues(context.currentTime);
	gain.gain.setTargetAtTime(session.volume / 100, context.currentTime, 0.015);
}

// Report one tab's state. A tab without a session reports defaults,
// never another tab's values.
function describeSession(tabId) {
	const session = sessions.get(tabId);
	const state = { ok: true, ...emptyAudioState(), sessionCount: sessions.size };

	if (!session) return state;

	// A session that is still starting may not have its effects yet.
	return {
		...state,
		active: session.stream?.active ?? false,
		tabId,
		sessionId: session.sessionId,
		volume: session.volume,
		eq: session.equalizer?.getGains() ?? state.eq,
		reverb: session.reverb?.getAmount() ?? state.reverb,
	};
}

async function handleMessage(message) {
	const { tabId } = message;

	switch (message.type) {
		case "start":
			await startSession(message.streamId, tabId, message.sessionId);
			break;

		case "stop":
			await stopSession(tabId);
			break;

		case "volume":
			setVolume(activeSession(tabId, "changing volume"), message.volume);
			break;

		case "eq":
			activeSession(tabId, "changing the equalizer").equalizer.setBand(
				message.index,
				message.value,
			);
			break;

		case "reverb":
			activeSession(tabId, "changing reverb").reverb.setAmount(message.value);
			break;

		case "reset": {
			const session = activeSession(tabId, "resetting effects");

			setVolume(session, 100);

			EQ_FREQUENCIES.forEach((_, index) => {
				session.equalizer.setBand(index, 0);
			});

			session.reverb.setAmount(0);
			break;
		}

		case "status":
			break;

		default:
			throw new Error("Unknown audio command.");
	}

	return describeSession(tabId);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
	if (message.target !== "audio") return;

	handleMessage(message).then(sendResponse, (error) =>
		sendResponse({
			ok: false,
			error: error instanceof Error ? error.message : String(error),
		}),
	);

	// keep the response channel open while asynchronous work finishes
	return true;
});
