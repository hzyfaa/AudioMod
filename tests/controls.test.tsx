import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SpeedSlider } from "../src/components/controls/SpeedSlider";
import { EQSlider } from "../src/components/controls/eq/EQSlider";
import { VolumeSlider } from "../src/components/controls/VolumeSlider";

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("slider accessibility", () => {
  it("names the playback speed slider", () => {
    render(<SpeedSlider onChange={vi.fn()} />);

    expect(screen.getByRole("slider", { name: "Playback speed" })).toBeTruthy();
  });

  it("shows volume like the extension: 0–200%, starting at 100%", () => {
    render(<VolumeSlider onChange={vi.fn()} />);

    const slider = screen.getByRole("slider", { name: "Volume" });
    expect(slider.getAttribute("aria-valuemin")).toBe("0");
    expect(slider.getAttribute("aria-valuemax")).toBe("200");
    expect(slider.getAttribute("aria-valuenow")).toBe("100");
    expect(screen.getByText("Volume: 100%")).toBeTruthy();
  });

  it("names the equalizer slider by its frequency band", () => {
    render(<EQSlider label="60Hz" onChange={vi.fn()} />);

    expect(
      screen.getByRole("slider", { name: "60Hz equalizer gain" }),
    ).toBeTruthy();
  });
});
