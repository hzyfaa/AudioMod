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

const { AudioPlayer } = await import("../src/components/audio/AudioPlayer");

const audioFile = (name: string) =>
  new File(["audio"], name, { type: "audio/mpeg" });

function choose(file: File) {
  fireEvent.change(screen.getByLabelText("Choose audio file"), {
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
  it("is one button, Choose audio file, and nothing else to operate", () => {
    render(<AudioPlayer />);

    expect(
      screen.getAllByRole("button").map((button) => button.textContent),
    ).toEqual(["Choose audio file"]);
    expect(screen.queryByText(/upload/i)).toBeNull();
    expect(screen.queryByRole("slider")).toBeNull();
  });

  it("opens the file picker", () => {
    const click = vi.spyOn(HTMLInputElement.prototype, "click");
    render(<AudioPlayer />);

    fireEvent.click(screen.getByRole("button", { name: "Choose audio file" }));

    expect(click).toHaveBeenCalled();
    expect((click.mock.contexts[0] as HTMLInputElement).type).toBe("file");
  });
});

describe("with a file", () => {
  it("shows the song name with Change file, instead of the big button", () => {
    render(<AudioPlayer />);
    choose(audioFile("Night Drive.mp3"));

    expect(screen.getByText("Night Drive")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Choose audio file" })).toBeNull();
    expect(screen.getByRole("button", { name: "Change file" })).toBeTruthy();
  });

  it("moves the focus to Play when the first file is in (the button it was on is gone)", () => {
    render(<AudioPlayer />);
    screen.getByRole("button", { name: "Choose audio file" }).focus();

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

  it("tells a wrong file in the quiet pill and keeps the loaded song", () => {
    render(<AudioPlayer />);
    choose(audioFile("Night Drive.mp3"));

    choose(new File(["x"], "notes.txt", { type: "text/plain" }));

    expect(screen.getByRole("alert").textContent).toBe("Upload audio files only");
    expect(screen.getByText("Night Drive")).toBeTruthy();
  });
});
