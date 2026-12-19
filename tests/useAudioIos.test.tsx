import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAudio } from "../src/hooks/useAudio";

// Changing songs when the new one has to be decoded first, which takes time.

const decodes = vi.hoisted(
  () => [] as { finish: (buffer: AudioBuffer) => void }[],
);
vi.mock("@/utils/probeAudio", () => ({
  probeAudio: (
    _url: string,
    done: (readable: boolean, duration: number | null) => void,
  ) => {
    done(true, 200);
    return () => {};
  },
}));
vi.mock("@/audio/createPlayer", async () => {
  const { createIosPlayer } = await import("../src/audio/iosPlayer");
  return {
    createPlayer: (audio: HTMLAudioElement) =>
      createIosPlayer(
        audio,
        () => new Promise((finish) => decodes.push({ finish })),
      ),
  };
});

let controls: ReturnType<typeof useAudio>;
function Player() {
  controls = useAudio();
  return <audio ref={controls.audioRef} />;
}

const choose = (name: string) =>
  act(() =>
    controls.uploadAudio(new File(["audio"], name, { type: "audio/mpeg" })),
  );
const decoded = (index: number, duration: number) =>
  act(async () => {
    decodes[index].finish({ duration } as AudioBuffer);
  });

beforeEach(() => {
  decodes.length = 0;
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
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  render(<Player />);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a song that is decoded first", () => {
  it("appears once it is decoded, with its length", async () => {
    choose("first.mp3");
    expect(controls.audioFile).toBeNull();
    await decoded(0, 200);
    expect(controls.fileName).toBe("first");
    expect(controls.duration).toBe(200);
    expect(controls.liveSpeed).toBe(true);
  });

  it("leaves the current song in place until the next one is decoded", async () => {
    choose("first.mp3");
    await decoded(0, 200);
    choose("second.mp3");
    expect(controls.fileName).toBe("first");
    expect(controls.duration).toBe(200);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    await decoded(1, 90);
    expect(controls.fileName).toBe("second");
    expect(controls.duration).toBe(90);
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:test-1");
  });

  it("drops a decode that a newer choice has overtaken", async () => {
    choose("slow.mp3");
    choose("quick.mp3");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test-1");
    await decoded(1, 90);
    await decoded(0, 200);
    expect(controls.fileName).toBe("quick");
    expect(controls.duration).toBe(90);
  });

  it("ignores errors from the element while a decoded song is loaded", async () => {
    choose("first.mp3");
    await decoded(0, 200);
    act(() => {
      fireEvent.error(controls.audioRef.current!);
    });
    expect(controls.unreadable).toBe(false);
  });
});
