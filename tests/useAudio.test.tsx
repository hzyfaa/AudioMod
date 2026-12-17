import { StrictMode } from "react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAudio } from "../src/hooks/useAudio";
import { MockAudioContext } from "./audioMock";

// The probe needs a real decoder (tests/probeAudio.test.ts covers it). Here a
// file is readable at once, unless a test takes the answer into its own hands.
const probe = vi.hoisted(() => ({
  answer: null as null | ((readable: boolean, duration: number | null) => void),
  manual: false,
  cancel: vi.fn(),
}));
vi.mock("../src/utils/probeAudio", () => ({
  probeAudio: (
    _url: string,
    done: (readable: boolean, duration: number | null) => void,
  ) => {
    if (probe.manual) probe.answer = done;
    else done(true, null);
    return probe.cancel;
  },
}));

let controls: ReturnType<typeof useAudio>;
function Player() {
  controls = useAudio();
  return <audio ref={controls.audioRef} />;
}

const file = (name = "song.mp3") =>
  new File(["audio"], name, { type: "audio/mpeg" });
const upload = (name?: string) => act(() => controls.uploadAudio(file(name)));

beforeEach(() => {
  MockAudioContext.instances = [];
  probe.answer = null;
  probe.manual = false;
  probe.cancel.mockClear();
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
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    Object.defineProperty(this, "paused", { configurable: true, value: true });
    this.dispatchEvent(new Event("pause"));
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("audio lifecycle", () => {
  it("creates each file URL once under StrictMode and waits for Play to create the graph", async () => {
    render(
      <StrictMode>
        <Player />
      </StrictMode>,
    );
    upload();
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(MockAudioContext.instances).toHaveLength(0);
    await act(() => controls.togglePlayback());
    expect(MockAudioContext.instances).toHaveLength(1);
    expect(controls.isPlaying).toBe(true);
  });

  it("reuses its source and reverb buffer across file changes and preserves settings", async () => {
    render(<Player />);
    upload();
    act(() => {
      controls.updateSpeed(0.8);
      controls.updateReverb(70);
      controls.updateEQ(0, 6);
      controls.updateVolume(50);
    });
    await act(() => controls.togglePlayback());
    const context = MockAudioContext.instances[0];
    // gains: volume, then the shared reverb's input, output, dry and wet.
    expect(context.gains[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(
      0.5,
      0,
      0.015,
    );
    expect(context.filters[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(
      6,
      0,
      0.015,
    );
    const wet = context.gains[4];
    // 70% reverb on the equal-power blend.
    expect(wet.gain.setTargetAtTime).toHaveBeenLastCalledWith(
      Math.sin(0.7 * (Math.PI / 4)),
      0,
      0.015,
    );
    const audio = controls.audioRef.current!;
    Object.defineProperty(audio, "duration", {
      configurable: true,
      value: 120,
    });
    act(() => {
      fireEvent.loadedMetadata(audio);
      audio.currentTime = 50;
      fireEvent.timeUpdate(audio);
    });
    upload("next.mp3");
    expect(controls.progress).toBe(0);
    expect(controls.duration).toBe(0);
    expect(controls.isPlaying).toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test-1");
    await act(() => controls.togglePlayback());
    expect(audio.playbackRate).toBe(0.8);
    expect(MockAudioContext.instances).toHaveLength(1);
    expect(context.createMediaElementSource).toHaveBeenCalledTimes(1);
    expect(context.createBuffer).toHaveBeenCalledTimes(1);
  });

  it("reports a rejected play promise and can retry", async () => {
    render(<Player />);
    upload();
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(
      new Error("Playback blocked"),
    );
    await act(() => controls.togglePlayback());
    expect(controls.error).toBe("Couldn't play this file. Try again");
    expect(controls.isPlaying).toBe(false);
    await act(() => controls.togglePlayback());
    expect(controls.error).toBeNull();
    expect(controls.isPlaying).toBe(true);
  });

  it("derives playback state from media events and handles decoding failures", async () => {
    render(<Player />);
    upload();
    const audio = controls.audioRef.current!;
    await act(() => controls.togglePlayback());
    act(() => fireEvent.pause(audio));
    expect(controls.isPlaying).toBe(false);
    act(() => fireEvent.play(audio));
    expect(controls.isPlaying).toBe(true);
    act(() => fireEvent.ended(audio));
    expect(controls.isPlaying).toBe(false);
    act(() => fireEvent.error(audio));
    expect(controls.error).toBe("Can't read this file. Choose another");
  });

  it("does not leave a new file playing when an older context-resume request completes", async () => {
    render(<Player />);
    upload();
    await act(() => controls.togglePlayback());
    await act(() => controls.togglePlayback());
    const context = MockAudioContext.instances[0];
    context.state = "suspended";
    let resume!: () => void;
    context.resume.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resume = resolve;
        }),
    );
    let pending!: Promise<void>;
    act(() => {
      pending = controls.togglePlayback();
    });
    upload("new.mp3");
    await act(async () => {
      resume();
      await pending;
    });
    expect(controls.audioRef.current!.paused).toBe(true);
    expect(controls.isPlaying).toBe(false);
    expect(controls.error).toBeNull();
  });

  it("ignores an old play rejection after a new file is selected", async () => {
    render(<Player />);
    upload();
    let reject!: (reason: Error) => void;
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementationOnce(
      () =>
        new Promise<void>((_, fail) => {
          reject = fail;
        }),
    );
    let pending!: Promise<void>;
    act(() => {
      pending = controls.togglePlayback();
    });
    upload("new.mp3");
    await act(async () => {
      reject(new Error("Aborted by new source"));
      await pending;
    });
    expect(controls.error).toBeNull();
    expect(controls.isPlaying).toBe(false);
  });

  it("plays with one click after a play that was still starting is cancelled", async () => {
    render(<Player />);
    upload();
    let finish!: () => void;
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    // Play, then click again before playback has started: that cancels it.
    let pending!: Promise<void>;
    act(() => {
      pending = controls.togglePlayback();
    });
    await act(() => controls.togglePlayback());
    await act(async () => {
      finish();
      await pending;
    });
    expect(controls.isPlaying).toBe(false);

    // The next click must start playback, not count as another cancel.
    await act(() => controls.togglePlayback());
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);
    expect(controls.isPlaying).toBe(true);
  });

  it("releases the last URL, audio source, nodes, and context on unmount", async () => {
    const { unmount } = render(<Player />);
    upload();
    await act(() => controls.togglePlayback());
    const context = MockAudioContext.instances[0];
    const audio = controls.audioRef.current!;
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:test-1");
    expect(audio.hasAttribute("src")).toBe(false);
    expect(context.source.disconnect).toHaveBeenCalledTimes(1);
    expect(context.close).toHaveBeenCalledTimes(1);
  });

  it("keeps the current track when an invalid replacement is selected", () => {
    render(<Player />);
    upload();
    act(() =>
      controls.uploadAudio(
        new File(["text"], "notes.txt", { type: "text/plain" }),
      ),
    );
    expect(controls.audioFile).toBe("blob:test-1");
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    expect(controls.error).toMatch(/audio file/);
  });

  it("keeps a playing song going while the next file is checked, and when it can't be read", async () => {
    render(<Player />);
    upload();
    await act(() => controls.togglePlayback());
    probe.manual = true;
    upload("broken.mp3");
    expect(controls.audioFile).toBe("blob:test-1");
    expect(controls.isPlaying).toBe(true);
    act(() => probe.answer!(false, null));
    expect(controls.audioFile).toBe("blob:test-1");
    expect(controls.fileName).toBe("song");
    expect(controls.isPlaying).toBe(true);
    expect(controls.unreadable).toBe(false);
    expect(controls.error).toBe("Can't read this file. Choose another");
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:test-2");
  });

  it("does not load a first file that can't be read", () => {
    render(<Player />);
    probe.manual = true;
    upload("broken.mp3");
    act(() => probe.answer!(false, null));
    expect(controls.audioFile).toBeNull();
    expect(controls.error).toBe("Can't read this file. Choose another");
  });

  it("drops a check that a newer choice has overtaken", () => {
    render(<Player />);
    probe.manual = true;
    upload("slow.mp3");
    const stale = probe.answer!;
    upload("new.mp3");
    expect(probe.cancel).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test-1");
    act(() => stale(true, null));
    expect(controls.audioFile).toBeNull();
    act(() => probe.answer!(true, null));
    expect(controls.fileName).toBe("new");
  });

  it("releases a file that is still being checked on unmount", () => {
    const { unmount } = render(<Player />);
    probe.manual = true;
    upload();
    unmount();
    expect(probe.cancel).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:test-1");
  });

  it("does not try to play a file that became unreadable, and keeps the read message", async () => {
    render(<Player />);
    upload();
    act(() => fireEvent.error(controls.audioRef.current!));
    expect(controls.unreadable).toBe(true);
    await act(() => controls.togglePlayback());
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(controls.error).toBe("Can't read this file. Choose another");
    upload("good.mp3");
    expect(controls.unreadable).toBe(false);
  });

  it("calls an unsupported source unreadable, not worth a retry", async () => {
    render(<Player />);
    upload();
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(
      new DOMException("no decoder", "NotSupportedError"),
    );
    await act(() => controls.togglePlayback());
    expect(controls.error).toBe("Can't read this file. Choose another");
    expect(controls.unreadable).toBe(true);
  });

  it("guards unknown duration and clamps seeks to the track", () => {
    render(<Player />);
    upload();
    const audio = controls.audioRef.current!;
    act(() => controls.seek(5));
    expect(audio.currentTime).toBe(0);
    Object.defineProperty(audio, "duration", { configurable: true, value: 30 });
    act(() => controls.seek(99));
    expect(controls.progress).toBe(30);
    act(() => controls.seek(-1));
    expect(controls.progress).toBe(0);
    act(() => controls.seek(NaN));
    expect(audio.currentTime).toBe(0);
  });
});

// iPhone Safari (the user's device tests, 2026-12-16).
describe("iOS audio session", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "audioSession");
  });

  it("tells iOS the page is a music player, so it plays when locked", async () => {
    const session = { type: "auto" };
    Object.defineProperty(navigator, "audioSession", {
      configurable: true,
      value: session,
    });
    render(<Player />);
    upload();
    expect(session.type).toBe("auto");
    await act(() => controls.togglePlayback());
    expect(session.type).toBe("playback");
  });

  it("plays where there is no audio session to set", async () => {
    expect("audioSession" in navigator).toBe(false);
    render(<Player />);
    upload();
    await act(() => controls.togglePlayback());
    expect(controls.isPlaying).toBe(true);
  });

  it.each(["interrupted", "suspended"])(
    "wakes a context that is %s when Play is pressed",
    async (state) => {
      render(<Player />);
      upload();
      await act(() => controls.togglePlayback());
      await act(() => controls.togglePlayback());
      const context = MockAudioContext.instances[0];
      context.resume.mockClear();
      context.state = state;
      await act(() => controls.togglePlayback());
      expect(context.resume).toHaveBeenCalledTimes(1);
      expect(controls.isPlaying).toBe(true);
    },
  );

  it("asks to play in the tap itself, without waiting for the context to wake", async () => {
    render(<Player />);
    upload();
    await act(() => controls.togglePlayback());
    await act(() => controls.togglePlayback());
    const context = MockAudioContext.instances[0];
    context.state = "interrupted";
    let resume!: () => void;
    context.resume.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resume = resolve;
        }),
    );
    vi.mocked(HTMLMediaElement.prototype.play).mockClear();
    let pending!: Promise<void>;
    act(() => {
      pending = controls.togglePlayback();
    });
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    await act(async () => {
      resume();
      await pending;
    });
  });

  it("does not leave the song running silently if the context won't wake", async () => {
    render(<Player />);
    upload();
    await act(() => controls.togglePlayback());
    await act(() => controls.togglePlayback());
    const context = MockAudioContext.instances[0];
    context.state = "interrupted";
    context.resume.mockRejectedValueOnce(new Error("still interrupted"));
    await act(() => controls.togglePlayback());
    expect(controls.audioRef.current!.paused).toBe(true);
    expect(controls.isPlaying).toBe(false);
    expect(controls.error).toBe("Couldn't play this file. Try again");
  });

  it("pauses the song when iOS interrupts the output, so the button says Play", async () => {
    render(<Player />);
    upload();
    await act(() => controls.togglePlayback());
    const context = MockAudioContext.instances[0];
    act(() => {
      context.state = "interrupted";
      context.onstatechange?.();
    });
    expect(controls.audioRef.current!.paused).toBe(true);
    expect(controls.isPlaying).toBe(false);
  });

  it("keeps playing when the context reports that it is running", async () => {
    render(<Player />);
    upload();
    await act(() => controls.togglePlayback());
    act(() => MockAudioContext.instances[0].onstatechange?.());
    expect(controls.isPlaying).toBe(true);
  });
});
