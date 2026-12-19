import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockAudioContext } from "./audioMock";

// The website's orb is a picture, not a button (user, 2026-12-15): condensed
// with no file or while paused, open while playing; its tempo follows the
// speed and its spread the reverb, never the music. The drawing itself is
// extension/orb.js (tests/orb.test.js); here it is replaced by a recorder.

const orb = { update: vi.fn(), destroy: vi.fn() };
const createOrb = vi.fn<
	(canvas: HTMLCanvasElement, options: unknown) => typeof orb
>(() => orb);
vi.mock("../extension/orb.js", () => ({
	ORB_CANVAS_SIZE: 170,
	createOrb: (canvas: HTMLCanvasElement, options: unknown) =>
		createOrb(canvas, options),
}));

const { OrbPicture } = await import("../src/components/audio/OrbPicture");
// Every file here is readable; tests/useAudio.test.tsx covers the check.
vi.mock("../src/utils/probeAudio", () => ({
	probeAudio: (
		_url: string,
		done: (readable: boolean, duration: number | null) => void,
	) => {
		done(true, null);
		return () => {};
	},
}));

const { AudioPlayer } = await import("../src/components/audio/AudioPlayer");

beforeEach(() => {
	orb.update.mockClear();
	orb.destroy.mockClear();
	createOrb.mockClear();
});

describe("orb picture", () => {
	it("is a hidden drawing, condensed to start", () => {
		const { container } = render(
			<OrbPicture playing={false} speed={1} reverb={0} />,
		);

		const canvas = container.querySelector("canvas")!;
		expect(canvas.getAttribute("aria-hidden")).toBe("true");
		expect(createOrb).toHaveBeenCalledWith(canvas, expect.anything());
		expect(orb.update).toHaveBeenLastCalledWith({
			on: false,
			speed: 1,
			reverb: 0,
		});
		expect(screen.queryByRole("button")).toBeNull();
	});

	it("opens while playing and follows speed and reverb", () => {
		const view = render(<OrbPicture playing={false} speed={1} reverb={0} />);

		view.rerender(<OrbPicture playing speed={0.85} reverb={45} />);

		expect(orb.update).toHaveBeenLastCalledWith({
			on: true,
			speed: 0.85,
			reverb: 45,
		});
	});

	it("draws at the size the page gives it, and stops when it goes", () => {
		const view = render(<OrbPicture playing={false} speed={1} reverb={0} />);
		const canvas = view.container.querySelector("canvas")!;
		Object.defineProperty(canvas, "clientWidth", { value: 255 });

		const { scale } = createOrb.mock.calls[0][1] as { scale: () => number };
		expect(scale()).toBe(1.5);

		view.unmount();
		expect(orb.destroy).toHaveBeenCalled();
	});
});

describe("orb in the player", () => {
	beforeEach(() => {
		MockAudioContext.instances = [];
		vi.stubGlobal("AudioContext", MockAudioContext);
		Object.defineProperty(URL, "createObjectURL", {
			configurable: true,
			value: vi.fn(() => "blob:test"),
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

	it("has no orb before a file; condensed once a file is in, open on Play, following Speed and Reverb", async () => {
		// The first page is just the upload (user, 2026-12-16).
		const { container } = render(<AudioPlayer />);
		expect(container.querySelector("canvas")).toBeNull();
		expect(createOrb).not.toHaveBeenCalled();

		fireEvent.change(screen.getByLabelText("Choose an audio file"), {
			target: {
				files: [new File(["audio"], "song.mp3", { type: "audio/mpeg" })],
			},
		});
		expect(container.querySelector("canvas")).not.toBeNull();
		expect(orb.update).toHaveBeenLastCalledWith({
			on: false,
			speed: 1,
			reverb: 0,
		});

		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "Play" }));
		});
		fireEvent.change(screen.getByRole("slider", { name: "Speed" }), {
			target: { value: "0.85" },
		});
		fireEvent.change(screen.getByRole("slider", { name: "Reverb" }), {
			target: { value: "45" },
		});

		expect(orb.update).toHaveBeenLastCalledWith({
			on: true,
			speed: 0.85,
			reverb: 45,
		});
	});
});
