import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { probeAudio } from "../src/utils/probeAudio";

let element: HTMLAudioElement;

beforeEach(() => {
  vi.useFakeTimers();
  element = document.createElement("audio");
  vi.spyOn(document, "createElement").mockReturnValue(element);
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("probeAudio", () => {
  it("says readable once the metadata loads, and lets go of the file", () => {
    const done = vi.fn();
    probeAudio("blob:a", done);
    expect(element.getAttribute("src")).toBe("blob:a");
    expect(done).not.toHaveBeenCalled();
    element.dispatchEvent(new Event("loadedmetadata"));
    expect(done).toHaveBeenCalledExactlyOnceWith(true, null);
    expect(element.hasAttribute("src")).toBe(false);
  });

  it("passes on how long the song is", () => {
    const done = vi.fn();
    probeAudio("blob:a", done);
    Object.defineProperty(element, "duration", { configurable: true, value: 253 });
    element.dispatchEvent(new Event("loadedmetadata"));
    expect(done).toHaveBeenCalledExactlyOnceWith(true, 253);
  });

  it("says unreadable on an error, once", () => {
    const done = vi.fn();
    probeAudio("blob:a", done);
    element.dispatchEvent(new Event("error"));
    element.dispatchEvent(new Event("loadedmetadata"));
    expect(done).toHaveBeenCalledExactlyOnceWith(false, null);
  });

  it("lets the file through if the browser says nothing for 4 s", () => {
    const done = vi.fn();
    probeAudio("blob:a", done);
    vi.advanceTimersByTime(4000);
    expect(done).toHaveBeenCalledExactlyOnceWith(true, null);
  });

  it("says nothing after it is cancelled", () => {
    const done = vi.fn();
    const cancel = probeAudio("blob:a", done);
    cancel();
    element.dispatchEvent(new Event("error"));
    vi.advanceTimersByTime(10000);
    expect(done).not.toHaveBeenCalled();
  });
});
