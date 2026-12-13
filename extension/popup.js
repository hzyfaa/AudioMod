import { EQ_FREQUENCIES } from "./equalizer.js";
import { emptyMediaState } from "./mediaState.js";

const startButton = document.querySelector("#start");
const stopButton = document.querySelector("#stop");
const volumeSlider = document.querySelector("#volume");
const volumeValue = document.querySelector("#volume-value");
const statusText = document.querySelector("#status");
const equalizerControls = document.querySelector("#equalizer");
const bandsContainer = document.querySelector("#eq-bands");
const reverbSlider = document.querySelector("#reverb");
const reverbValue = document.querySelector("#reverb-value");
const resetButton = document.querySelector("#reset");

const playerSelect = document.querySelector("#player");
const refreshPlayersButton = document.querySelector("#refresh-players");

const speedSlider = document.querySelector("#speed");
const speedValue = document.querySelector("#speed-value");
const speedNote = document.querySelector("#speed-note");

// The tab this popup was opened on. Read once, then sent with every request.
let tabId = null;
let speedAvailable = false;
let selectedPlayerId = null;
let hasPlayers = false;
let active = false;
let busy = true;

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

function updateControls() {
	startButton.disabled = busy || active;
	stopButton.disabled = busy || !active;
	resetButton.disabled = busy || !active;

	volumeSlider.disabled = busy || !active;
	reverbSlider.disabled = busy || !active;
	equalizerControls.disabled = busy || !active;

	playerSelect.disabled = busy || !active || !hasPlayers;
	refreshPlayersButton.disabled = busy || !active;
	speedSlider.disabled = busy || !active || !speedAvailable;
}

function render(state) {
	// Only trust a state that is about this popup's own tab.
	active = state.active === true && state.capturedTabId === tabId;

	if (!active) {
		state = {
			...state,
			...emptyMediaState(),
			volume: 100,
			reverb: 0,
			eq: EQ_FREQUENCIES.map(() => 0),
		};
	}

	volumeSlider.value = String(state.volume);
	volumeValue.value = `${state.volume}%`;

	reverbSlider.value = String(state.reverb);
	reverbValue.value = `${state.reverb}%`;

	speedAvailable = state.speedAvailable;
	selectedPlayerId = state.selectedPlayerId;
	hasPlayers = state.players.some((player) => player.supported);

	speedSlider.value = String(state.speed);
	speedValue.value = `${state.speed.toFixed(2)}×`;
	speedNote.textContent = state.speedMessage;

	const placeholder = document.createElement("option");
	placeholder.value = "";
	placeholder.textContent = "Choose a player";
	placeholder.disabled = true;

	playerSelect.replaceChildren(placeholder);

	for (const player of state.players) {
		const option = document.createElement("option");

		option.value = player.id;
		option.textContent = player.label;
		option.disabled = !player.supported;

		playerSelect.append(option);
	}

	playerSelect.value = selectedPlayerId ?? "";

	statusText.textContent = active
		? `Processing this tab: ${state.capturedTabTitle ?? "Untitled"}`
		: "Ready. Start on a tab that is playing audio.";

	if (state.warning) {
		statusText.textContent = state.warning;
	}

	bandControls.forEach(({ slider, output }, index) => {
		const value = state.eq[index];

		slider.value = String(value);
		output.value = formatGain(value);
		slider.setAttribute("aria-valuetext", formatGain(value));
	});

	updateControls();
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
		updateControls();
	}
}

startButton.addEventListener("click", () => {
	void runCommand("start");
});

stopButton.addEventListener("click", () => {
	void runCommand("stop");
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

	void request("reverb", { value }).catch((error) => {
		statusText.textContent = error.message;
	});
});

resetButton.addEventListener("click", () => {
	void runCommand("reset");
});

playerSelect.addEventListener("change", () => {
	void runCommand("player", {
		id: playerSelect.value,
	});
});

refreshPlayersButton.addEventListener("click", () => {
	void runCommand("status");
});

speedSlider.addEventListener("input", () => {
	speedValue.value = `${Number(speedSlider.value).toFixed(2)}×`;
});

speedSlider.addEventListener("change", () => {
	void runCommand("speed", {
		value: Number(speedSlider.value),
		playerId: selectedPlayerId,
	});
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
