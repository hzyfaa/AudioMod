import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createIosPlayer, isIos } from "../src/audio/iosPlayer";
import type { Song } from "../src/audio/player";

// Which way a song is played on iPhone and iPad: decoded into memory, or with
// the <audio> element when it is too long or won't decode.

const file = (bytes = 1000) =>
  new File([new Uint8Array(bytes)], "song.mp3", { type: "audio/mpeg" });
const decoded = { duration: 200 } as AudioBuffer;

let audio: HTMLAudioElement;
let decode: ReturnType<typeof vi.fn<(file: File) => Promise<AudioBuffer>>>;
let player: ReturnType<typeof createIosPlayer>;

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  audio = document.createElement("audio");
  decode = vi.fn(async () => decoded);
  player = createIosPlayer(audio, decode);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const prepare = (duration: number | null, song = file()) =>
  new Promise<Song>((ready) => player.prepare("blob:song", song, duration, ready));

describe("choosing how to play a song", () => {
  it("decodes a song of normal length", async () => {
    expect(await prepare(253)).toEqual({ url: "blob:song", decoded });
  });

  it("leaves a song over 11 minutes to the element, without decoding it", async () => {
    expect(await prepare(661)).toEqual({ url: "blob:song" });
    expect(decode).not.toHaveBeenCalled();
  });

  it("leaves a song that won't decode to the element", async () => {
    decode.mockRejectedValue(new Error("EncodingError"));
    expect(await prepare(253)).toEqual({ url: "blob:song" });
  });

  it("goes by file size when iOS didn't say how long the song is", async () => {
    expect((await prepare(null, file(5_000_000))).decoded).toBe(decoded);
    expect(await prepare(null, file(11_000_000))).toEqual({ url: "blob:song" });
  });

  it("says nothing about a song whose turn was cancelled while it decoded", async () => {
    let finish!: (buffer: AudioBuffer) => void;
    decode.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const ready = vi.fn();
    const cancel = player.prepare("blob:song", file(), 253, ready);
    cancel();
    finish(decoded);
    await new Promise((resolve) => setTimeout(resolve));
    expect(ready).not.toHaveBeenCalled();
  });
});

describe("playing it", () => {
  const source = {
    playbackRate: { value: 1, setValueAtTime: vi.fn() },
    connect: vi.fn(),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
  const gain = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  const context = {
    currentTime: 0,
    createGain: vi.fn(gain),
    createMediaElementSource: vi.fn(gain),
    createBufferSource: vi.fn(() => source),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    player.connect(context as unknown as AudioContext);
  });

  it("a decoded song plays from memory, with the element left empty", async () => {
    audio.src = "blob:older";
    player.load({ url: "blob:song", decoded });
    expect(audio.hasAttribute("src")).toBe(false);
    await player.play();
    expect(source.start).toHaveBeenCalled();
    expect(audio.play).not.toHaveBeenCalled();
    expect(player.duration).toBe(200);
    player.pause();
  });

  it("a song left to the element plays through the element", async () => {
    player.load({ url: "blob:long" });
    expect(audio.getAttribute("src")).toBe("blob:long");
    await player.play();
    expect(audio.play).toHaveBeenCalled();
    expect(source.start).not.toHaveBeenCalled();
  });

  it("changing from a decoded song to a long one stops the decoded one", async () => {
    player.load({ url: "blob:song", decoded });
    await player.play();
    player.load({ url: "blob:long" });
    expect(source.stop).toHaveBeenCalled();
  });

  it("speed can change live on a decoded song, not on the element", () => {
    player.load({ url: "blob:song", decoded });
    expect(player.liveSpeed).toBe(true);
    player.load({ url: "blob:long" });
    expect(player.liveSpeed).toBe(false);
  });

  it("only reports events from the player in use", () => {
    const events = { play: vi.fn(), error: vi.fn() };
    player.subscribe(events);
    player.load({ url: "blob:song", decoded });
    audio.dispatchEvent(new Event("error"));
    expect(events.error).not.toHaveBeenCalled();
    player.load({ url: "blob:long" });
    audio.dispatchEvent(new Event("error"));
    expect(events.error).toHaveBeenCalledTimes(1);
  });
});

describe("isIos", () => {
  it.each([
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)", "iPhone", 5, true],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", "MacIntel", 5, true],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", "MacIntel", 0, false],
    ["Mozilla/5.0 (Linux; Android 14)", "Linux armv8l", 5, false],
  ])("%s with %s touch points %i: %s", (userAgent, platform, maxTouchPoints, expected) => {
    expect(isIos({ userAgent, platform, maxTouchPoints })).toBe(expected);
  });
});
