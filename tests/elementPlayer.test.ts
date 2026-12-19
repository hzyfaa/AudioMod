import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElementPlayer } from "../src/audio/elementPlayer";

// The player that plays through an <audio> element, behind the interface
// useAudio talks to.

let audio: HTMLAudioElement;
let player: ReturnType<typeof createElementPlayer>;

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  audio = document.createElement("audio");
  player = createElementPlayer(audio);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("element player", () => {
  it("loads a song into the element", () => {
    player.load({ url: "blob:song" });
    expect(audio.getAttribute("src")).toBe("blob:song");
  });

  it("repeats the song when it ends", () => {
    player.load({ url: "blob:song" });
    expect(audio.loop).toBe(true);
  });

  it("feeds the effects from a source made of the element", () => {
    const node = {};
    const context = { createMediaElementSource: vi.fn(() => node) };
    expect(player.connect(context as unknown as AudioContext)).toBe(node);
    expect(context.createMediaElementSource).toHaveBeenCalledWith(audio);
  });

  it("plays at the chosen speed, with the pitch following it", async () => {
    player.setSpeed(0.8);
    await player.play();
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.playbackRate).toBe(0.8);
    expect(audio.preservesPitch).toBe(false);
  });

  it.each(["loadedmetadata", "durationchange"])(
    "puts the speed back on %s, since a new file resets it",
    (event) => {
      player.subscribe({});
      player.setSpeed(1.5);
      audio.playbackRate = 1;
      audio.dispatchEvent(new Event(event));
      expect(audio.playbackRate).toBe(1.5);
    },
  );

  it("seeks within the song, and not before its length is known", () => {
    expect(player.seek(5)).toBeNull();
    Object.defineProperty(audio, "duration", { configurable: true, value: 30 });
    expect(player.seek(99)).toBe(30);
    expect(player.seek(-1)).toBe(0);
    expect(player.seek(NaN)).toBeNull();
  });

  it("reports an unknown position or length as 0", () => {
    Object.defineProperty(audio, "duration", { configurable: true, value: NaN });
    expect(player.duration).toBe(0);
  });

  it.each([
    ["timeupdate", "time"],
    ["loadedmetadata", "duration"],
    ["durationchange", "duration"],
    ["play", "play"],
    ["pause", "pause"],
    ["ended", "pause"],
    ["error", "error"],
  ] as const)("%s is reported as %s, until unsubscribed", (event, name) => {
    const listener = vi.fn();
    const unsubscribe = player.subscribe({ [name]: listener });
    audio.dispatchEvent(new Event(event));
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    audio.dispatchEvent(new Event(event));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("lets go of the song when disposed", () => {
    player.load({ url: "blob:song" });
    player.dispose();
    expect(audio.pause).toHaveBeenCalled();
    expect(audio.hasAttribute("src")).toBe(false);
  });
});
