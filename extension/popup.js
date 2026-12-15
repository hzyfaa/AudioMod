import { EQ_FREQUENCIES } from "./equalizer.js";
import { emptyAudioState, emptyMediaState } from "./emptyState.js";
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
const reverbSlider = document.querySelector("#reverb");
const reverbValue = document.querySelector("#reverb-value");
const resetButton = document.querySelector("#reset");

const speedSlider = document.querySelector("#speed");
const speedValue = document.querySelector("#speed-value");
const speedNote = document.querySelector("#speed-note");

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

const STATUS = {
	off: "AudioMod is off for this tab",
	on: "AudioMod is on for this tab",
	start: "Starting AudioMod on this tab",
	stop: "Stopping AudioMod",
};

function formatGain(value) {
	return `${value > 0 ? "+" : ""}${value} dB`;
}

const bandControls = EQ_FREQUENCIES.map((frequency, index) => {
	const row = document.createElement("p");
	const label = document.createElement("label");
	const slider = document.createElement("input");
	const output = document.createElement("output");

	slider.id = `eq-${index}`;
	slider.type = "range";
	slider.min = "-12";
	slider.max = "12";
	slider.step = "1";
	slider.value = "0";
	slider.setAttribute("aria-valuetext", "0 dB");

	label.htmlFor = slider.id;
	label.textContent =
		frequency >= 1000 ? `${frequency / 1000} kHz` : `${frequency} Hz`;

	output.setAttribute("for", slider.id);
	output.value = "0 dB";

	slider.addEventListener("input", () => {
		const value = Number(slider.value);

		output.value = formatGain(value);
		slider.setAttribute("aria-valuetext", formatGain(value));

		void request("eq", { index, value }).catch((error) => {
			statusText.textContent = error.message;
		});
	});

	row.append(label, document.createElement("br"), slider, output);

	bandsContainer.append(row);

	return { slider, output };
});

function orbState() {
	if (pendingCommand === "start") return "starting";
	if (pendingCommand === "stop") return "stopping";
	return active ? "on" : "off";
}

// The controls show while starting or on, and go away as soon as Stop is
// pressed, together with the orb's dust.
function controlsShown() {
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
	orb.setAttribute(
		"aria-label",
		active ? "Stop AudioMod on this tab" : "Start AudioMod on this tab",
	);
	orb.setAttribute("aria-disabled", String(busy));
	updateOrbDrawing();

	resetButton.disabled = !active;
	resetButton.setAttribute("aria-disabled", String(busy));

	// Off: only the orb. inert takes the hidden parts out of Tab order and
	// away from screen readers; popup.css animates the change.
	const shown = controlsShown();
	popupRoot.dataset.ui = shown ? "on" : "off";
	controls.toggleAttribute("inert", !shown);
	resetButton.toggleAttribute("inert", !shown);

	volumeSlider.disabled = busy || !active;
	reverbSlider.disabled = busy || !active;
	equalizerControls.disabled = busy || !active;

	speedSlider.disabled = busy || !active || !speedAvailable;
}

function render(state) {
	// Only trust a state that is about this popup's own tab.
	active = state.active === true && state.tabId === tabId;

	if (!active) {
		state = { ...state, ...emptyAudioState(), ...emptyMediaState() };
	}

	volumeSlider.value = String(state.volume);
	volumeValue.value = `${state.volume}%`;

	reverbSlider.value = String(state.reverb);
	reverbValue.value = `${state.reverb}%`;

	speedAvailable = state.speedAvailable;

	// A tab whose speed can't change keeps the orb at a calm 1× tempo.
	orbSpeed = speedAvailable ? state.speed : 1;
	orbReverb = state.reverb;

	speedSlider.value = String(state.speed);
	speedValue.value = `${state.speed.toFixed(2)}×`;
	speedNote.textContent = state.speedMessage;

	statusText.textContent = active ? STATUS.on : STATUS.off;

	if (state.warning) {
		statusText.textContent = state.warning;
	}

	bandControls.forEach(({ slider, output }, index) => {
		const value = state.eq[index];

		slider.value = String(value);
		output.value = formatGain(value);
		slider.setAttribute("aria-valuetext", formatGain(value));
	});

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

async function runCommand(type, extra = {}) {
	busy = true;

	if (type === "start" || type === "stop") {
		pendingCommand = type;
		statusText.textContent = STATUS[type];
	}

	updateControls();

	try {
		render(await request(type, extra));
	} catch (error) {
		try {
			render(await request("status"));
		} catch {
			// Keep the last known state if refreshing also fails.
		}

		statusText.textContent = error.message;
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
	orbDrawing.setHover(pointerOver || keyboardFocus);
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
	if (busy) return;

	void runCommand(active ? "stop" : "start");
});

volumeSlider.addEventListener("input", () => {
	const volume = Number(volumeSlider.value);
	volumeValue.value = `${volume}%`;

	void request("volume", { volume }).catch((error) => {
		statusText.textContent = error.message;
	});
});

reverbSlider.addEventListener("input", () => {
	const value = Number(reverbSlider.value);
	reverbValue.value = `${value}%`;
	orbReverb = value;
	updateOrbDrawing();

	void request("reverb", { value }).catch((error) => {
		statusText.textContent = error.message;
	});
});

resetButton.addEventListener("click", () => {
	if (busy) return;

	void runCommand("reset");
});

speedSlider.addEventListener("input", () => {
	speedValue.value = `${Number(speedSlider.value).toFixed(2)}×`;
	orbSpeed = Number(speedSlider.value);
	updateOrbDrawing();
});

speedSlider.addEventListener("change", () => {
	void runCommand("speed", { value: Number(speedSlider.value) });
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
	} catch (error) {
		// Every control stays disabled because busy is still true.
		statusText.textContent = error.message;
		return;
	}

	await runCommand("status");
}

void init();
