import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAudio } from "../src/hooks/useAudio";
import { MockAudioContext } from "./audioMock";

// Lock-screen controls on a phone, and the media keys and media control on a
// desktop.

vi.mock("@/utils/probeAudio", () => ({
  probeAudio: (
    _url: string,
    done: (readable: boolean, duration: number | null) => void,
  ) => {
    done(true, null);
    return () => {};
  },
}));

type Handler = () => void;
let handlers: Map<string, Handler>;
let session: {
  metadata: { title: string; artist: string } | null;
  playbackState: string;
  setActionHandler: ReturnType<typeof vi.fn>;
  setPositionState: ReturnType<typeof vi.fn>;
};

let controls: ReturnType<typeof useAudio>;
function Player() {
  controls = useAudio();
  return <audio ref={controls.audioRef} />;
}

const upload = (name = "Night Drive.mp3") =>
  act(() =>
    controls.uploadAudio(new File(["audio"], name, { type: "audio/mpeg" })),
  );
const toggle = () => act(() => controls.togglePlayback());
const press = (action: string) => act(async () => handlers.get(action)!());
const audio = () => controls.audioRef.current!;
const knowLength = (seconds: number) =>
  act(() => {
    Object.defineProperty(audio(), "duration", {
      configurable: true,
      value: seconds,
    });
    fireEvent.durationChange(audio());
  });
const lastPosition = () => session.setPositionState.mock.lastCall?.[0];

beforeEach(() => {
  handlers = new Map();
  session = {
    metadata: null,
    playbackState: "none",
    setActionHandler: vi.fn((action: string, handler: Handler | null) => {
      if (handler) handlers.set(action, handler);
      else handlers.delete(action);
    }),
    setPositionState: vi.fn(),
  };
  Object.defineProperty(navigator, "mediaSession", {
    configurable: true,
    value: session,
  });
  vi.stubGlobal(
    "MediaMetadata",
    class {
      constructor(init: object) {
        Object.assign(this, init);
      }
    },
  );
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
      Object.defineProperty(this, "paused", { configurable: true, value: false });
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
  Reflect.deleteProperty(navigator, "mediaSession");
});

describe("media session", () => {
  beforeEach(() => {
    render(<Player />);
  });

  it("shows nothing before a song is chosen", () => {
    expect(session.metadata).toBeNull();
    expect(session.playbackState).toBe("none");
  });

  it("shows the song's name, and the next one's when it changes", () => {
    upload();
    expect(session.metadata).toMatchObject({
      title: "Night Drive",
      artist: "AudioMod",
    });
    upload("Slow Rain.mp3");
    expect(session.metadata?.title).toBe("Slow Rain");
  });

  it("gives the system AudioMod's picture for the song", () => {
    upload();
    expect(session.metadata).toMatchObject({
      artwork: [
        { src: "/artwork-512.png", sizes: "512x512", type: "image/png" },
      ],
    });
  });

  it("follows playing and paused", async () => {
    upload();
    expect(session.playbackState).toBe("paused");
    await toggle();
    expect(session.playbackState).toBe("playing");
    await toggle();
    expect(session.playbackState).toBe("paused");
  });

  it("is paused again when a new song replaces a playing one", async () => {
    upload();
    await toggle();
    upload("Slow Rain.mp3");
    expect(session.playbackState).toBe("paused");
  });

  it("play and pause work the page's own Play button", async () => {
    upload();
    await press("play");
    expect(controls.isPlaying).toBe(true);
    await press("pause");
    expect(controls.isPlaying).toBe(false);
  });

  it("play while playing, or pause while paused, changes nothing", async () => {
    upload();
    await press("pause");
    expect(controls.isPlaying).toBe(false);
    await press("play");
    await press("play");
    expect(controls.isPlaying).toBe(true);
  });

  it("pause cancels a play that hasn't started yet", async () => {
    upload();
    let start!: () => void;
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementationOnce(
      () => new Promise<void>((resolve) => (start = resolve)),
    );
    let playing!: Promise<void>;
    act(() => {
      playing = controls.togglePlayback();
    });
    await press("pause");
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    start();
    await act(() => playing);
    expect(controls.isPlaying).toBe(false);
  });

  // iOS doesn't act on skips or scrubbing for Web Audio (iPhone, 2026-12-17).
  it("offers play and pause, and no seeking of any kind", () => {
    expect([...handlers.keys()].sort()).toEqual(["pause", "play"]);
  });

  it("reports no position until the length is known", () => {
    upload();
    expect(session.setPositionState).not.toHaveBeenCalledWith(
      expect.objectContaining({ duration: expect.any(Number) }),
    );
    knowLength(120);
    expect(lastPosition()).toEqual({
      duration: 120,
      position: 0,
      playbackRate: 1,
    });
  });

  it("reports the position on play, pause, seek and a speed change", async () => {
    upload();
    knowLength(120);
    audio().currentTime = 10;
    await toggle();
    expect(lastPosition().position).toBe(10);
    audio().currentTime = 20;
    await toggle();
    expect(lastPosition().position).toBe(20);
    act(() => controls.seek(70));
    expect(lastPosition().position).toBe(70);
    act(() => controls.updateSpeed(0.8));
    expect(lastPosition().playbackRate).toBe(0.8);
  });

  it("reports the position again when the song comes round to the start", async () => {
    upload();
    knowLength(120);
    await toggle();
    act(() => {
      audio().currentTime = 119.8;
      fireEvent.timeUpdate(audio());
    });
    session.setPositionState.mockClear();
    act(() => {
      audio().currentTime = 0.1;
      fireEvent.timeUpdate(audio());
    });
    expect(lastPosition()?.position).toBeCloseTo(0.1);
  });

  it("clears everything when the player goes away", () => {
    upload();
    cleanup();
    expect(handlers.size).toBe(0);
    expect(session.metadata).toBeNull();
    expect(session.playbackState).toBe("none");
  });
});

describe("browsers with less support", () => {
  it("plays as usual with no media session at all", async () => {
    Reflect.deleteProperty(navigator, "mediaSession");
    render(<Player />);
    upload();
    await toggle();
    expect(controls.isPlaying).toBe(true);
  });

  it("keeps the other controls when one action isn't supported", () => {
    session.setActionHandler.mockImplementation(
      (action: string, handler: Handler | null) => {
        if (action === "play") throw new TypeError("not supported");
        if (handler) handlers.set(action, handler);
      },
    );
    render(<Player />);
    expect([...handlers.keys()].sort()).toEqual(["pause"]);
  });

  it("keeps playing if the browser rejects a position", () => {
    session.setPositionState.mockImplementation(() => {
      throw new TypeError("bad position");
    });
    render(<Player />);
    upload();
    knowLength(120);
    expect(controls.duration).toBe(120);
  });
});
