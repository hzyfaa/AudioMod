import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockAudioContext } from "./audioMock";

// The website's first page, file row and transport (DESIGN_PLAN.md "Step 10
// pieces", piece 5; user, 2026-12-16): the first page is one button, "Choose
// audio file" (nothing is uploaded: the file plays locally); once a file is
// in, its name with a "Change file" button, and one Playback row with the
// play/pause button beside the scrubber. No drag and drop for now.

// The orb's drawing needs a real canvas; tests/orb*.test.* cover it.
vi.mock("../extension/orb.js", () => ({
	ORB_CANVAS_SIZE: 170,
	createOrb: () => ({ update: vi.fn(), destroy: vi.fn() }),
}));

// Every file here is readable; tests/useAudio.test.tsx covers the check.
vi.mock("../src/utils/probeAudio", () => ({
	probeAudio: (_url: string, done: (readable: boolean) => void) => {
		done(true);
		return () => {};
	},
}));

const { AudioPlayer } = await import("../src/components/audio/AudioPlayer");

const audioFile = (name: string) =>
	new File(["audio"], name, { type: "audio/mpeg" });

function choose(file: File) {
	fireEvent.change(screen.getByLabelText("Choose an audio file"), {
		target: { files: [file] },
	});
}

beforeEach(() => {
	MockAudioContext.instances = [];
	vi.stubGlobal("AudioContext", MockAudioContext);
	let count = 0;
	Object.defineProperty(URL, "createObjectURL", {
		configurable: true,
		value: vi.fn(() => `blob:test-${++count}`),
	});
	Object.defineProperty(URL, "revokeObjectURL", {
		configurable: true,
		value: vi.fn(),
	});
	vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
	vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(
		async function (this: HTMLMediaElement) {
			Object.defineProperty(this, "paused", {
				configurable: true,
				value: false,
			});
			this.dispatchEvent(new Event("play"));
		},
	);
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe("first page", () => {
	it("is one button, Choose an audio file, and nothing else to operate", () => {
		render(<AudioPlayer />);

		expect(
			screen.getAllByRole("button").map((button) => button.textContent),
		).toEqual(["Choose an audio file"]);
		expect(screen.queryByText(/upload/i)).toBeNull();
		expect(screen.queryByRole("slider")).toBeNull();
	});

	it("opens the file picker", () => {
		const click = vi.spyOn(HTMLInputElement.prototype, "click");
		render(<AudioPlayer />);

		fireEvent.click(
			screen.getByRole("button", { name: "Choose an audio file" }),
		);

		expect(click).toHaveBeenCalled();
		expect((click.mock.contexts[0] as HTMLInputElement).type).toBe("file");
	});
});

describe("the tab's title", () => {
	it("is AudioMod until a file is in, then the song and AudioMod", () => {
		document.title = "AudioMod";
		const { unmount } = render(<AudioPlayer />);
		expect(document.title).toBe("AudioMod");

		choose(audioFile("Night Drive.mp3"));
		expect(document.title).toBe("Night Drive · AudioMod");

		choose(audioFile("Slow Rain.mp3"));
		expect(document.title).toBe("Slow Rain · AudioMod");

		choose(new File(["x"], "notes.txt", { type: "text/plain" }));
		expect(document.title).toBe("Slow Rain · AudioMod");

		unmount();
		expect(document.title).toBe("AudioMod");
	});
});

describe("a file dropped on the page", () => {
	// Without this the browser opens the file in place of the player.
	const drag = (type: string, types: string[]) => {
		const event = new Event(type, { bubbles: true, cancelable: true });
		Object.defineProperty(event, "dataTransfer", {
			value: { types, dropEffect: "copy" },
		});
		window.dispatchEvent(event);
		return event;
	};

	it.each(["dragover", "drop"])("%s is stopped", (type) => {
		render(<AudioPlayer />);
		expect(drag(type, ["Files"]).defaultPrevented).toBe(true);
	});

	it("does not load it (no drop-to-load)", () => {
		render(<AudioPlayer />);
		drag("drop", ["Files"]);
		expect(URL.createObjectURL).not.toHaveBeenCalled();
	});

	it("leaves other drags alone", () => {
		render(<AudioPlayer />);
		expect(drag("dragover", ["text/plain"]).defaultPrevented).toBe(false);
	});

	it("stops listening when the player is gone", () => {
		const { unmount } = render(<AudioPlayer />);
		unmount();
		expect(drag("drop", ["Files"]).defaultPrevented).toBe(false);
	});
});

describe("with a file", () => {
	it("shows the song name with Change file, instead of the big button", () => {
		render(<AudioPlayer />);
		choose(audioFile("Night Drive.mp3"));

		expect(screen.getByText("Night Drive")).toBeTruthy();
		expect(
			screen.queryByRole("button", { name: "Choose an audio file" }),
		).toBeNull();
		expect(screen.getByRole("button", { name: "Change file" })).toBeTruthy();
	});

	it("moves the focus to Play when the first file is in (the button it was on is gone)", () => {
		render(<AudioPlayer />);
		screen.getByRole("button", { name: "Choose an audio file" }).focus();

		choose(audioFile("Night Drive.mp3"));

		expect(document.activeElement).toBe(
			screen.getByRole("button", { name: "Play" }),
		);
	});

	it("Change file opens the picker, and the next file replaces the first", () => {
		const click = vi.spyOn(HTMLInputElement.prototype, "click");
		render(<AudioPlayer />);
		choose(audioFile("Night Drive.mp3"));

		fireEvent.click(screen.getByRole("button", { name: "Change file" }));
		expect(click).toHaveBeenCalled();

		choose(audioFile("Slow Rain.mp3"));
		expect(screen.getByText("Slow Rain")).toBeTruthy();
		expect(screen.queryByText("Night Drive")).toBeNull();
	});

	it("has one Playback row: the play/pause button beside the scrubber", async () => {
		render(<AudioPlayer />);
		choose(audioFile("Night Drive.mp3"));

		const playback = screen.getByRole("group", { name: "Playback" });
		const play = within(playback).getByRole("button", { name: "Play" });
		within(playback).getByRole("slider", { name: "Playback position" });

		await act(async () => {
			fireEvent.click(play);
		});

		expect(within(playback).getByRole("button", { name: "Pause" })).toBe(play);
	});

	it("disables Play while the file can't be read", () => {
		const { container } = render(<AudioPlayer />);
		choose(audioFile("Night Drive.mp3"));

		fireEvent.error(container.querySelector("audio")!);

		expect(
			screen.getByRole<HTMLButtonElement>("button", { name: "Play" }).disabled,
		).toBe(true);
	});

	it("names the song in a heading, and Play is described by it", () => {
		render(<AudioPlayer />);
		choose(audioFile("Night Drive.mp3"));

		const heading = screen.getByRole("heading", {
			level: 2,
			name: "Night Drive",
		});
		expect(
			screen.getByRole("button", { name: "Play" }).getAttribute("aria-describedby"),
		).toBe(heading.id);
		expect(heading.id).not.toBe("");
	});

	it("tells a wrong file in the quiet pill and keeps the loaded song", () => {
		render(<AudioPlayer />);
		choose(audioFile("Night Drive.mp3"));

		choose(new File(["x"], "notes.txt", { type: "text/plain" }));

		expect(screen.getByRole("alert").textContent).toBe(
			"Not an audio file. Choose another",
		);
		expect(screen.getByText("Night Drive")).toBeTruthy();
	});
});

describe("per-control reset (DESIGN.md \"Per-control reset\")", () => {
	const slider = (name: string) =>
		screen.getByRole<HTMLInputElement>("slider", { name });
	const set = (name: string, value: number) =>
		fireEvent.change(slider(name), { target: { value: String(value) } });

	function load() {
		const view = render(<AudioPlayer />);
		choose(audioFile("Night Drive.mp3"));
		return view;
	}

	it("shows no arrow while everything is at its default", () => {
		load();
		expect(screen.queryAllByRole("button", { name: /^Reset/ })).toEqual([]);
	});

	it.each([
		["Speed", 0.8, "Reset speed to 1.00", "1"],
		["Reverb", 45, "Reset reverb to 0%", "0"],
		["Volume", 150, "Reset volume to 100%", "100"],
	])("%s: the arrow resets it, hides and hands the focus to the slider", (name, value, label, initial) => {
		load();
		set(name, value);

		fireEvent.click(screen.getByRole("button", { name: label }));

		expect(slider(name).value).toBe(initial);
		expect(document.activeElement).toBe(slider(name));
		expect(screen.queryByRole("button", { name: label })).toBeNull();
	});

	it("resetting one control leaves the others alone", () => {
		load();
		set("Speed", 0.8);
		set("Reverb", 45);

		fireEvent.click(screen.getByRole("button", { name: "Reset speed to 1.00" }));

		expect(slider("Reverb").value).toBe("45");
	});

	it("reaches the audio, not only the display", async () => {
		const { container } = load();
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "Play" }));
		});
		const audio = container.querySelector("audio")!;
		const context = MockAudioContext.instances[0];
		set("Speed", 0.8);
		expect(audio.playbackRate).toBe(0.8);
		set("Volume", 150);
		set("2.4 kHz", 6);

		fireEvent.click(screen.getByRole("button", { name: "Reset speed to 1.00" }));
		fireEvent.click(screen.getByRole("button", { name: "Reset volume to 100%" }));
		fireEvent.click(screen.getByRole("button", { name: "Reset equalizer to flat" }));

		expect(audio.playbackRate).toBe(1);
		expect(context.gains[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, 0.015);
		expect(context.filters[4].gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.015);
	});

	it("one arrow flattens the whole equalizer and focuses the first band that moved", () => {
		load();
		set("150 Hz", -4);
		set("2.4 kHz", 6);

		fireEvent.click(screen.getByRole("button", { name: "Reset equalizer to flat" }));

		expect(slider("150 Hz").value).toBe("0");
		expect(slider("2.4 kHz").value).toBe("0");
		expect(document.activeElement).toBe(slider("150 Hz"));
		expect(screen.queryByRole("button", { name: "Reset equalizer to flat" })).toBeNull();
	});
});
