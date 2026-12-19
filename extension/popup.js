import { EQ_FREQUENCIES } from "./equalizer.js";
import { emptyAudioState, emptyMediaState } from "./emptyState.js";
import { EQ_POINT_X, eqCurve } from "./eqCurve.js";
import {
	MESSAGES,
	pageCantRun,
	speedConditionMessage,
	speedFailureMessage,
	startFailureMessage,
} from "./messages.js";
import { createOrb } from "./orb.js";

const popupRoot = document.querySelector("#popup");
const controls = document.querySelector("#controls");
const orb = document.querySelector("#orb");
const orbDrawing = createOrb(document.querySelector("#orb-canvas"));
const volumeSlider = document.querySelector("#volume");
const volumeValue = document.querySelector("#volume-value");
const statusText = document.querySelector("#status");
const equalizerControls = document.querySelector("#equalizer");
const bandsContainer = document.querySelector("#eq-bands");
const eqLine = document.querySelector("#eq-line");
const eqFill = document.querySelector("#eq-fill");
const eqPoints = [...document.querySelectorAll("#eq-curve .eq-point")];
const reverbSlider = document.querySelector("#reverb");
const reverbValue = document.querySelector("#reverb-value");
const resetButton = document.querySelector("#reset");

const speedSlider = document.querySelector("#speed");
const speedReset = document.querySelector("#speed-reset");
const reverbReset = document.querySelector("#reverb-reset");
const volumeReset = document.querySelector("#volume-reset");
const eqReset = document.querySelector("#eq-reset");
const speedValue = document.querySelector("#speed-value");
const speedRow = document.querySelector(".slider.speed");
const speedMessage = document.querySelector("#speed-message");
const orbMessage = document.querySelector("#orb-message");

// The tab this popup was opened on. Read once, then sent with every request.
let tabId = null;
let speedAvailable = false;
let active = false;
let busy = true;
// The start or stop command in flight, if any: the orb shows it.
let pendingCommand = null;
// What the orb's dust follows: this tab's speed (tempo) and reverb (spread).
let orbSpeed = 1;
let orbReverb = 0;
// The first state the popup shows is drawn at once, with no Start animation.
let firstRender = true;
let playerCount = 0;
// Counts states shown, so an animation can tell that a newer one arrived.
let renderCount = 0;

// Messages (piece 8; wording in messages.js). A condition message stays while
// it is true; a message about a failed action stays until the next action on
// the same part.
let cantRun = false; // Chrome won't let AudioMod run on this page
let speedCondition = ""; // why speed can't change on this tab, if it can't
let speedProblem = ""; // the last speed action that didn't work
let orbProblem = ""; // the last Start/Stop (or loading) that didn't work
let resetDone = false; // Reset all worked: said once, until the next Start/Stop

// This tab's state for screen readers, in the visually hidden status line.
const STATUS = {
	off: "AudioMod is off for this tab",
	on: "AudioMod is on for this tab",
	noPlayer: "No player yet; speed applies when one starts",
	start: "Starting AudioMod on this tab",
	stop: "Stopping AudioMod",
	// Reset all changes no text on screen, so it is said here (critique F4).
	// It stays until the next Start or Stop rather than going back on a
	// timer: putting the old text back would be announced too.
	reset: "Settings reset to defaults",
};

// Writes text only when it changes, so screen readers don't hear the same
// status again on every speed step (F10).
function setText(element, text) {
	if (element.textContent !== text) element.textContent = text;
}

// Shows one message as the pill in a spot, or empties the spot. The spot is
// the live region; the pill (an info icon and the text) is added inside it.
function showMessage(spot, text) {
	if (spot.textContent === text) return;

	spot.replaceChildren();
	if (!text) return;

	const pill = document.createElement("span");
	pill.className = "pill";
	pill.innerHTML =
		'<svg class="pill-icon" viewBox="0 0 14 14" aria-hidden="true">' +
		'<circle cx="7" cy="7" r="6" /><path d="M7 6.2v3.6M7 4.2v.1" /></svg>';
	pill.append(text);
	spot.append(pill);
}

function updateStatus() {
	// Until the first state arrives, the status keeps saying "Loading…".
	if (firstRender && !pendingCommand) return;

	let text = STATUS.off;

	if (pendingCommand === "start") text = STATUS.start;
	else if (pendingCommand === "stop") text = STATUS.stop;
	else if (active && resetDone) text = STATUS.reset;
	else if (active) {
		text = playerCount === 0 && speedAvailable ? STATUS.noPlayer : STATUS.on;
	}

	setText(statusText, text);
}

// Over the speed row while on; under the orb while off.
function updateMessages() {
	const shown = controlsShown();
	const underOrb = shown ? "" : cantRun ? MESSAGES.cantRun : orbProblem;
	const onSpeed = shown && active ? speedCondition || speedProblem : "";

	showMessage(orbMessage, underOrb);
	showMessage(speedMessage, onSpeed);
	speedRow.toggleAttribute("data-message", Boolean(onSpeed));
}

// The original error, kept for debugging; the popup shows a plain message.
function logProblem(error) {
	console.warn("AudioMod:", error?.message ?? error);
}

function formatGain(value) {
	return `${value > 0 ? "+" : ""}${value} dB`;
}

// Shows a slider's value: the number beside it, the same with its unit for
// screen readers (aria-valuetext), and the bar's fill (--p, 0 to 1, read by
// popup.css).
// value: what to show, normally the slider's own value; during the Reset
// glide a value between two steps, so the fill moves smoothly.
function showValue(slider, output, text, spokenText, value = Number(slider.value)) {
	const min = Number(slider.min);
	const share = (value - min) / (Number(slider.max) - min);

	output.value = text;
	slider.setAttribute("aria-valuetext", spokenText);
	slider.style.setProperty("--p", String(Number(share.toFixed(4))));
}

function showPercent(slider, output, value = Number(slider.value)) {
	const text = `${Math.round(value)}%`;
	showValue(slider, output, text, text, value);
}

// Speed shows a bare number ("0.85", no "×"); screen readers hear "0.85 times".
function showSpeed(value = Number(speedSlider.value)) {
	const text = value.toFixed(2);
	showValue(speedSlider, speedValue, text, `${text} times`, value);
}

// Each EQ point is a real range input over its column of the curve, so the
// keyboard and screen readers work ("2.4 kHz, +2 dB"). popup.css turns it on
// its side and hides all of it except the thumb, which sits on the drawn
// point; there is no value bubble.
const bandControls = EQ_FREQUENCIES.map((frequency, index) => {
	const slider = document.createElement("input");
	const name =
		frequency >= 1000 ? `${frequency / 1000} kHz` : `${frequency} Hz`;

	slider.id = `eq-${index}`;
	slider.type = "range";
	slider.min = "-12";
	slider.max = "12";
	slider.step = "1";
	slider.value = "0";
	slider.className = "eq-slider";
	slider.style.left = `${EQ_POINT_X[index]}px`;
	slider.setAttribute("aria-label", name);
	// It is drawn on its side (popup.css), so it is announced as vertical.
	slider.setAttribute("aria-orientation", "vertical");

	slider.addEventListener("input", () => {
		const value = Number(slider.value);

		showBand(index);
		drawEqCurve();

		void request("eq", { index, value }).catch(refreshAfterError);
		updateResets();
	});

	bandsContainer.append(slider);

	return { slider, name };
});

function showBand(index) {
	const { slider, name } = bandControls[index];
	slider.setAttribute("aria-valuetext", `${name}, ${formatGain(Number(slider.value))}`);
}

// Redraws the curve, its fill and the six points from the sliders' values
// (or, during the Reset glide, from gains between two steps).
function drawEqCurve(
	gains = bandControls.map(({ slider }) => Number(slider.value)),
) {
	const curve = eqCurve(gains);

	eqLine.setAttribute("d", curve.line);
	eqFill.setAttribute("d", curve.fill);
	curve.points.forEach((point, index) => {
		eqPoints[index].setAttribute("cy", String(point.y));
	});
}

bandControls.forEach((_, index) => showBand(index));
drawEqCurve();

// A tab that is already on keeps its session on any page, so it can be stopped.
function unavailable() {
	return cantRun && !active;
}

function orbState() {
	if (pendingCommand === "start") return "starting";
	if (pendingCommand === "stop") return "stopping";
	return active ? "on" : "off";
}

// The controls show while starting or on, and go away as soon as Stop is
// pressed, together with the orb's dust. On a page AudioMod can't run on there
// is nothing to control, even while the tab is still on.
function controlsShown() {
	if (cantRun) return false;

	const state = orbState();
	return state === "starting" || state === "on";
}

function updateOrbDrawing() {
	orbDrawing.update({
		on: controlsShown(),
		speed: orbSpeed,
		reverb: orbReverb,
		instant: firstRender,
	});
}

function updateControls() {
	// The buttons are never disabled while busy, only marked busy
	// (aria-disabled) and their presses ignored: disabling the focused button
	// would drop the keyboard focus.
	orb.dataset.state = orbState();
	const orbName = active ? "Stop AudioMod on this tab" : "Start AudioMod on this tab";
	orb.setAttribute("aria-label", orbName);
	// The same words as a hover tooltip, so the orb says it is the Start/Stop
	// button without any text on it (critique F5). Identical to the name, so
	// screen readers don't read it twice.
	orb.title = orbName;
	// Can't run on this page: the orb is dim and its presses ignored, but it
	// stays focusable so keyboard and screen-reader users keep their place
	// (its pill, via aria-describedby, says why).
	orb.setAttribute("aria-disabled", String(busy || unavailable()));
	orb.toggleAttribute("data-unavailable", unavailable());
	updateOrbDrawing();

	resetButton.disabled = !active;
	resetButton.setAttribute("aria-disabled", String(busy));

	// Off: only the orb. inert takes the hidden parts out of Tab order and
	// away from screen readers; popup.css animates the change. If the keyboard
	// focus is in a part about to be hidden, it moves to the orb first, so it
	// doesn't fall back to the page.
	const shown = controlsShown();
	const focused = document.activeElement;

	if (!shown && (controls.contains(focused) || focused === resetButton)) {
		orb.focus();
	}

	popupRoot.dataset.ui = shown ? "on" : "off";
	controls.toggleAttribute("inert", !shown);
	resetButton.toggleAttribute("inert", !shown);

	volumeSlider.disabled = busy || !active;
	reverbSlider.disabled = busy || !active;
	equalizerControls.disabled = busy || !active;

	speedSlider.disabled = busy || !active || !speedAvailable;

	updateStatus();
	updateMessages();
	updateResets();
}

// Per-control reset (DESIGN.md "Per-control reset"): each arrow shows only
// while its control is away from its default, so a fresh popup has none.
// Hidden buttons are out of the Tab order too.
function updateResets() {
	speedReset.hidden = !(active && speedAvailable && Number(speedSlider.value) !== 1);
	reverbReset.hidden = !(active && Number(reverbSlider.value) !== 0);
	volumeReset.hidden = !(active && Number(volumeSlider.value) !== 100);
	eqReset.hidden = !(active && bandControls.some(({ slider }) => Number(slider.value) !== 0));
}

// Puts sliders back to their defaults through their own input handlers, so
// the number, the sound and the orb follow exactly as if they had been
// dragged. The arrow then hides, so the focus moves to the (first) slider
// instead of dropping to the page.
function resetSliders(pairs) {
	if (busy || !active || pairs.length === 0) return;

	for (const [slider, value] of pairs) {
		slider.value = String(value);
		slider.dispatchEvent(new Event("input", { bubbles: true }));
	}
	pairs[0][0].focus();
}

speedReset.addEventListener("click", () => resetSliders([[speedSlider, 1]]));
reverbReset.addEventListener("click", () => resetSliders([[reverbSlider, 0]]));
volumeReset.addEventListener("click", () => resetSliders([[volumeSlider, 100]]));
// One arrow for the whole EQ: every raised or lowered point goes back to 0 dB.
eqReset.addEventListener("click", () =>
	resetSliders(
		bandControls
			.filter(({ slider }) => Number(slider.value) !== 0)
			.map(({ slider }) => [slider, 0]),
	),
);

function render(state) {
	renderCount += 1;
	// Only trust a state that is about this popup's own tab.
	active = state.active === true && state.tabId === tabId;

	if (!active) {
		state = { ...state, ...emptyAudioState(), ...emptyMediaState() };
	}

	volumeSlider.value = String(state.volume);
	showPercent(volumeSlider, volumeValue);

	reverbSlider.value = String(state.reverb);
	showPercent(reverbSlider, reverbValue);

	speedAvailable = state.speedAvailable;
	playerCount = state.playerCount ?? 0;
	speedCondition = active ? speedConditionMessage(state.speedReason) : "";
	// A Chrome page, told by the background when the address isn't readable.
	if (active && state.speedReason === "restricted") cantRun = true;

	// A tab whose speed can't change keeps the orb at a calm 1× tempo.
	orbSpeed = speedAvailable ? state.speed : 1;
	orbReverb = state.reverb;

	speedSlider.value = String(state.speed);
	showSpeed();

	bandControls.forEach(({ slider }, index) => {
		slider.value = String(state.eq[index]);
		showBand(index);
	});
	drawEqCurve();

	if (firstRender) {
		// The first state shows at once: a popup reopened on a running tab
		// gets no Start animation. popup.css turns transitions off while
		// "instant" is set; it is removed once that state has been drawn.
		popupRoot.classList.add("instant");
		globalThis.requestAnimationFrame?.(() => {
			requestAnimationFrame(() => popupRoot.classList.remove("instant"));
		});
	}

	updateControls();
	firstRender = false;
}

async function request(type, extra = {}) {
	const response = await chrome.runtime.sendMessage({
		target: "background",
		type,
		tabId,
		...extra,
	});
	if (!response?.ok) {
		throw new Error(response?.error ?? "AudioMod did not respond.");
	}

	return response;
}

// Reset all (DESIGN.md "Motion"): the shown values glide from where they are
// to the tab's new values in 0.25 s, easing out (fast, then settling), and
// then the real state is shown. Under "reduce motion" they jump at once.
const RESET_GLIDE_MS = 250;

function reducedMotion() {
	return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

function glideTo(state) {
	const target = state.active === true && state.tabId === tabId;

	if (!target || reducedMotion() || !globalThis.requestAnimationFrame) {
		render(state);
		return Promise.resolve();
	}

	const from = {
		speed: Number(speedSlider.value),
		reverb: Number(reverbSlider.value),
		volume: Number(volumeSlider.value),
		eq: bandControls.map(({ slider }) => Number(slider.value)),
	};
	// Timed from the first frame's own timestamp, so the clock always matches.
	let started = null;
	const shownBefore = renderCount;

	return new Promise((resolve) => {
		const step = (now) => {
			started ??= now;
			const progress = Math.min(1, (now - started) / RESET_GLIDE_MS);
			const eased = 1 - (1 - progress) ** 3;
			const between = (a, b) => a + (b - a) * eased;

			// A newer state was shown meanwhile (the session ended): keep it.
			if (renderCount !== shownBefore) {
				resolve();
				return;
			}

			if (progress >= 1) {
				render(state);
				resolve();
				return;
			}

			// The sliders snap to their steps; the bars, numbers and curve
			// show the exact value in between.
			const volume = between(from.volume, state.volume);
			volumeSlider.value = String(Math.round(volume));
			showPercent(volumeSlider, volumeValue, volume);

			const reverb = between(from.reverb, state.reverb);
			reverbSlider.value = String(Math.round(reverb));
			showPercent(reverbSlider, reverbValue, reverb);

			const speed = between(from.speed, state.speed);
			speedSlider.value = String(speed);
			showSpeed(speed);

			drawEqCurve(from.eq.map((gain, index) => between(gain, state.eq[index])));

			requestAnimationFrame(step);
		};

		requestAnimationFrame(step);
	});
}

async function runCommand(type, extra = {}) {
	busy = true;

	// A new press clears the old message about that part.
	if (type === "start" || type === "stop") {
		pendingCommand = type;
		orbProblem = "";
		resetDone = false;
	}
	if (type === "reset") speedProblem = "";
	// A speed step still waiting its turn must not land after this command.
	if (type !== "status") nextSpeed = null;

	updateControls();

	try {
		const state = await request(type, extra);

		// Reset glides there; busy stays on until it lands.
		if (type === "reset") {
			await glideTo(state);
			// Not when the speed stayed: its pill says so instead.
			resetDone = !state.warning;
		} else render(state);

		// Stop or Reset worked, but a player's speed didn't follow.
		if (state.warning) {
			logProblem(state.warning);
			if (type === "reset") speedProblem = MESSAGES.speedNotReset;
			if (type === "stop") orbProblem = MESSAGES.speedNotRestored;
		}
	} catch (error) {
		logProblem(error);

		try {
			render(await request("status"));
		} catch {
			// Keep the last known state if refreshing also fails.
		}

		const message = startFailureMessage(error?.message);

		if (type === "start" && message === MESSAGES.cantRun) {
			cantRun = true;
		} else if (type === "start" || message === MESSAGES.cantLoad) {
			orbProblem = message;
		} else if (type === "stop") {
			// Still on, so the message goes where messages show while on.
			speedProblem = MESSAGES.cantStop;
		} else if (type === "reset") {
			speedProblem = MESSAGES.speedNotReset;
		}
	} finally {
		busy = false;
		pendingCommand = null;
		updateControls();
	}
}

// The dust grows a little on hover and on keyboard focus (not mouse focus).
let pointerOver = false;
let keyboardFocus = false;

function updateOrbHover() {
	// An unavailable orb (can't run on this page) doesn't respond to hover.
	orbDrawing.setHover(!unavailable() && (pointerOver || keyboardFocus));
}

orb.addEventListener("pointerenter", () => {
	pointerOver = true;
	updateOrbHover();
});
orb.addEventListener("pointerleave", () => {
	pointerOver = false;
	updateOrbHover();
});
orb.addEventListener("focus", () => {
	keyboardFocus = orb.matches(":focus-visible");
	updateOrbHover();
});
orb.addEventListener("blur", () => {
	keyboardFocus = false;
	updateOrbHover();
});

orb.addEventListener("click", () => {
	if (busy || unavailable()) return;

	void runCommand(active ? "stop" : "start");
});

// An effect change that fails usually means the session ended: log it and
// show this tab's real state, without locking anything.
async function refreshAfterError(error) {
	logProblem(error);

	try {
		render(await request("status"));
	} catch (refreshError) {
		logProblem(refreshError);
		orbProblem = MESSAGES.cantLoad;
		updateControls();
	}
}

volumeSlider.addEventListener("input", () => {
	const volume = Number(volumeSlider.value);
	showPercent(volumeSlider, volumeValue);

	void request("volume", { volume }).catch(refreshAfterError);
	updateResets();
});

reverbSlider.addEventListener("input", () => {
	const value = Number(reverbSlider.value);
	showPercent(reverbSlider, reverbValue);
	orbReverb = value;
	updateOrbDrawing();

	void request("reverb", { value }).catch(refreshAfterError);
	updateResets();
});

resetButton.addEventListener("click", () => {
	if (busy) return;

	void runCommand("reset");
});

// Speed applies while dragging (F8). It is not a locking command: the other
// sliders keep working and the focus stays. One speed request at a time; steps
// made while one is applying are folded into the latest, sent next.
let speedSending = false;
let nextSpeed = null;

async function sendSpeed(value) {
	if (speedSending) {
		nextSpeed = value;
		return;
	}

	speedSending = true;

	try {
		const state = await request("speed", { value });

		// A newer step is waiting: show the page's state after that one.
		if (nextSpeed === null) render(state);
	} catch (error) {
		nextSpeed = null;
		logProblem(error);
		speedProblem = speedFailureMessage(error?.message);

		try {
			render(await request("status"));
		} catch {
			// Keep the last known state if refreshing also fails.
			updateControls();
		}
	} finally {
		speedSending = false;

		if (nextSpeed !== null) {
			const value = nextSpeed;
			nextSpeed = null;
			void sendSpeed(value);
		}
	}
}

speedSlider.addEventListener("input", () => {
	// A new speed step clears the message about the last one.
	speedProblem = "";
	updateMessages();
	showSpeed();
	orbSpeed = Number(speedSlider.value);
	updateOrbDrawing();
	void sendSpeed(Number(speedSlider.value));
	updateResets();
});

// Refresh only when this popup's own tab's session ends.
chrome.runtime.onMessage.addListener((message) => {
	if (
		message.target === "background" &&
		message.type === "ended" &&
		message.tabId === tabId
	) {
		void runCommand("status");
	}
});

async function init() {
	try {
		const [tab] = await chrome.tabs.query({
			active: true,
			currentWindow: true,
		});

		if (!Number.isInteger(tab?.id)) {
			throw new Error("AudioMod cannot find the tab for this popup.");
		}

		tabId = tab.id;
		// Chrome's own pages: dim the orb now rather than after a press.
		cantRun = pageCantRun(tab.url);
	} catch (error) {
		// Every control stays disabled because busy is still true.
		logProblem(error);
		orbProblem = MESSAGES.cantLoad;
		updateControls();
		return;
	}

	await runCommand("status");
}

void init();
