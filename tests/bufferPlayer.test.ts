import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBufferPlayer } from "../src/audio/bufferPlayer";

// The player that plays a decoded song from memory (iPhone and iPad, where an
// <audio> element drops audio on every speed change).

function fakeSource() {
  return {
    buffer: null as AudioBuffer | null,
    playbackRate: { value: 1, setValueAtTime: vi.fn() },
    loop: false,
    connect: vi.fn(),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
}

let sources: ReturnType<typeof fakeSource>[];
let context: { currentTime: number; createGain: () => unknown; createBufferSource: () => unknown };
let player: ReturnType<typeof createBufferPlayer>;
let events: string[];
const song = { duration: 100 } as AudioBuffer;
const source = () => sources[sources.length - 1];

beforeEach(() => {
  vi.useFakeTimers();
  sources = [];
  context = {
    currentTime: 0,
    createGain: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
    createBufferSource: () => {
      sources.push(fakeSource());
      return source();
    },
  };
  player = createBufferPlayer();
  player.connect(context as unknown as AudioContext);
  events = [];
  player.subscribe({
    time: () => events.push("time"),
    duration: () => events.push("duration"),
    play: () => events.push("play"),
    pause: () => events.push("pause"),
  });
  player.load(song);
});

afterEach(() => {
  vi.useRealTimers();
});

const after = (seconds: number) => {
  context.currentTime += seconds;
};

describe("buffer player", () => {
  it("is loaded paused at the start, and reports its length", () => {
    expect(player.paused).toBe(true);
    expect(player.currentTime).toBe(0);
    expect(player.duration).toBe(100);
    expect(events).toContain("duration");
  });

  it("plays the song and moves with the clock", async () => {
    await player.play();
    expect(source().buffer).toBe(song);
    expect(source().start).toHaveBeenCalledWith(0, 0);
    after(12);
    expect(player.currentTime).toBeCloseTo(12);
    expect(player.paused).toBe(false);
    expect(events).toContain("play");
  });

  it("changes speed in the running source, without starting another", async () => {
    await player.play();
    after(10);
    player.setSpeed(0.5);
    expect(sources).toHaveLength(1);
    expect(source().playbackRate.setValueAtTime).toHaveBeenLastCalledWith(0.5, 10);
    after(10);
    expect(player.currentTime).toBeCloseTo(15);
  });

  it("starts at the speed chosen before Play", async () => {
    player.setSpeed(1.5);
    await player.play();
    expect(source().playbackRate.value).toBe(1.5);
  });

  it("holds its place while paused and carries on from there", async () => {
    await player.play();
    after(20);
    player.pause();
    after(50);
    expect(player.currentTime).toBeCloseTo(20);
    expect(source().stop).toHaveBeenCalled();
    await player.play();
    expect(source().start).toHaveBeenCalledWith(0, 20);
  });

  it("seeks while paused without making a sound", () => {
    expect(player.seek(40)).toBe(40);
    expect(player.currentTime).toBe(40);
    expect(sources).toHaveLength(0);
  });

  it("seeks while playing by starting again from there, still playing", async () => {
    await player.play();
    const first = source();
    player.seek(70);
    expect(first.stop).toHaveBeenCalled();
    expect(source().start).toHaveBeenCalledWith(0, 70);
    expect(player.paused).toBe(false);
  });

  it("keeps a seek inside the song", () => {
    expect(player.seek(999)).toBe(100);
    expect(player.seek(-5)).toBe(0);
    expect(player.seek(NaN)).toBeNull();
  });

  it("repeats the song when it ends, without stopping", async () => {
    await player.play();
    expect(source().loop).toBe(true);
    events = [];
    after(130);
    expect(player.currentTime).toBeCloseTo(30);
    expect(player.paused).toBe(false);
    expect(sources).toHaveLength(1);
    expect(events).not.toContain("pause");
  });

  it("keeps its place through a speed change on a later time round", async () => {
    await player.play();
    after(130);
    player.setSpeed(0.5);
    after(10);
    expect(player.currentTime).toBeCloseTo(35);
  });

  it("starts from the beginning when played or sought to the very end", async () => {
    player.seek(100);
    await player.play();
    expect(source().start).toHaveBeenCalledWith(0, 0);
    player.seek(100);
    expect(source().start).toHaveBeenLastCalledWith(0, 0);
  });

  it("does not take its own pause for the end of the song", async () => {
    await player.play();
    after(5);
    player.pause();
    expect(player.currentTime).toBeCloseTo(5);
  });

  it("reports the position a few times a second, only while playing", async () => {
    await player.play();
    events = [];
    vi.advanceTimersByTime(1000);
    expect(events.filter((e) => e === "time")).toHaveLength(4);
    player.pause();
    events = [];
    vi.advanceTimersByTime(1000);
    expect(events).toEqual([]);
  });

  it("a new song stops the old one and starts from the beginning", async () => {
    await player.play();
    after(30);
    const first = source();
    const next = { duration: 50 } as AudioBuffer;
    player.load(next);
    expect(first.stop).toHaveBeenCalled();
    expect(player.paused).toBe(true);
    expect(player.currentTime).toBe(0);
    expect(player.duration).toBe(50);
  });

  it("refuses to play with no song", async () => {
    player.load(null);
    await expect(player.play()).rejects.toThrow();
  });

  it("stops and lets go of the song when disposed", async () => {
    await player.play();
    player.dispose();
    expect(source().stop).toHaveBeenCalled();
    expect(player.duration).toBe(0);
  });
});
