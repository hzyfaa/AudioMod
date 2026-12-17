import { useState, type ComponentType } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SpeedSlider } from "../src/components/controls/SpeedSlider";
import { ReverbSlider } from "../src/components/controls/ReverbSlider";
import { VolumeSlider } from "../src/components/controls/VolumeSlider";
import { ProgressBar } from "../src/components/controls/ProgressBar";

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

// The sliders are controlled by the player; this holds the value for them.
function Held({
  of: Slider,
  initial,
  onChange,
}: {
  of: ComponentType<{ value: number; onChange: (value: number) => void }>;
  initial: number;
  onChange: (value: number) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Slider
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

const slider = (name: string) =>
  screen.getByRole("slider", { name }) as HTMLInputElement;

// The filled share of the bar, which the stylesheet draws (0 to 1).
const filled = (input: HTMLInputElement) =>
  Number(input.style.getPropertyValue("--p"));

// jsdom lays nothing out: give the bar a 200 px box starting at x = 100.
function placeBar(input: HTMLInputElement) {
  input.getBoundingClientRect = () =>
    ({ left: 100, width: 200, right: 300, top: 0, bottom: 24 }) as DOMRect;
}

describe("effect sliders (the popup's slim bars, as native range inputs)", () => {
  it("speed: 0.5–2 in steps of 0.05, starting at 1.00, read as times", () => {
    const onChange = vi.fn();
    render(<Held of={SpeedSlider} initial={1} onChange={onChange} />);

    const speed = slider("Speed");
    expect(speed.type).toBe("range");
    expect([speed.min, speed.max, speed.step, speed.value]).toEqual([
      "0.5",
      "2",
      "0.05",
      "1",
    ]);
    expect(speed.getAttribute("aria-valuetext")).toBe("1.00 times");
    expect(screen.getByText("1.00")).toBeTruthy();
    expect(filled(speed)).toBeCloseTo(1 / 3, 3);

    fireEvent.change(speed, { target: { value: "0.85" } });

    expect(onChange).toHaveBeenLastCalledWith(0.85);
    expect(speed.getAttribute("aria-valuetext")).toBe("0.85 times");
    expect(screen.getByText("0.85")).toBeTruthy();
  });

  it("reverb: 0–100% in steps of 5, starting at 0%", () => {
    const onChange = vi.fn();
    render(<Held of={ReverbSlider} initial={0} onChange={onChange} />);

    const reverb = slider("Reverb");
    expect([reverb.min, reverb.max, reverb.step, reverb.value]).toEqual([
      "0",
      "100",
      "5",
      "0",
    ]);
    expect(reverb.getAttribute("aria-valuetext")).toBe("0%");

    fireEvent.change(reverb, { target: { value: "45" } });

    expect(onChange).toHaveBeenLastCalledWith(45);
    expect(reverb.getAttribute("aria-valuetext")).toBe("45%");
    expect(screen.getByText("45%")).toBeTruthy();
    expect(filled(reverb)).toBeCloseTo(0.45, 3);
  });

  it("volume: like the extension, 0–200% starting at 100%, in steps of 5", () => {
    const onChange = vi.fn();
    render(<Held of={VolumeSlider} initial={100} onChange={onChange} />);

    const volume = slider("Volume");
    expect([volume.min, volume.max, volume.step, volume.value]).toEqual([
      "0",
      "200",
      "5",
      "100",
    ]);
    expect(volume.getAttribute("aria-valuetext")).toBe("100%");
    expect(screen.getByText("100%")).toBeTruthy();

    fireEvent.change(volume, { target: { value: "120" } });

    expect(onChange).toHaveBeenLastCalledWith(120);
    expect(screen.getByText("120%")).toBeTruthy();
  });

  it("hides the printed value from screen readers: the bar already says it", () => {
    render(<Held of={SpeedSlider} initial={1} onChange={vi.fn()} />);

    expect(screen.getByText("1.00").getAttribute("aria-hidden")).toBe("true");
  });

  it("volume is the 10 px slim bar, speed and reverb the 14 px one", () => {
    render(
      <>
        <Held of={SpeedSlider} initial={1} onChange={vi.fn()} />
        <Held of={ReverbSlider} initial={0} onChange={vi.fn()} />
        <Held of={VolumeSlider} initial={100} onChange={vi.fn()} />
      </>,
    );

    const slim = (name: string) =>
      slider(name).parentElement!.classList.contains("slim");
    expect([slim("Speed"), slim("Reverb"), slim("Volume")]).toEqual([
      false,
      false,
      true,
    ]);
  });

  it("marks the default on speed (1.00) and volume (100%), not on reverb", () => {
    render(
      <>
        <Held of={SpeedSlider} initial={1} onChange={vi.fn()} />
        <Held of={ReverbSlider} initial={0} onChange={vi.fn()} />
        <Held of={VolumeSlider} initial={100} onChange={vi.fn()} />
      </>,
    );

    const mark = (name: string) =>
      slider(name).parentElement!.style.getPropertyValue("--mark");
    expect(Number(mark("Speed"))).toBeCloseTo(1 / 3, 3);
    expect(Number(mark("Volume"))).toBe(0.5);
    expect(mark("Reverb")).toBe("");
  });
});

describe("touch: a tap or sideways drag anywhere on the bar sets the value", () => {
  // iOS Safari moves a range input only when the thumb itself is dragged,
  // and the thumb is a 3 px mark.
  it("sets the value where a tap lifts, rounded to the step", () => {
    const onChange = vi.fn();
    render(<Held of={SpeedSlider} initial={1} onChange={onChange} />);
    const speed = slider("Speed");
    placeBar(speed);

    fireEvent.pointerDown(speed, { pointerType: "touch", clientX: 161 });
    expect(onChange).not.toHaveBeenCalled();

    // 0.5 + 1.5 × (161 − 100) / 200 = 0.9575, rounded to the 0.05 step.
    fireEvent.pointerUp(speed, { pointerType: "touch", clientX: 161 });
    expect(onChange).toHaveBeenLastCalledWith(0.95);
  });

  it("follows a sideways drag and stops at the ends", () => {
    const onChange = vi.fn();
    render(<Held of={SpeedSlider} initial={1} onChange={onChange} />);
    const speed = slider("Speed");
    placeBar(speed);

    fireEvent.pointerDown(speed, { pointerType: "touch", clientX: 161 });
    fireEvent.pointerMove(speed, { pointerType: "touch", clientX: 300 });
    expect(onChange).toHaveBeenLastCalledWith(2);

    fireEvent.pointerMove(speed, { pointerType: "touch", clientX: 20 });
    expect(onChange).toHaveBeenLastCalledWith(0.5);

    fireEvent.pointerUp(speed, { pointerType: "touch", clientX: 20 });
    onChange.mockClear();
    fireEvent.pointerMove(speed, { pointerType: "touch", clientX: 200 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("changes nothing when the page takes the touch to scroll", () => {
    const onChange = vi.fn();
    render(<Held of={VolumeSlider} initial={100} onChange={onChange} />);
    const volume = slider("Volume");
    placeBar(volume);

    fireEvent.pointerDown(volume, { pointerType: "touch", clientX: 250 });
    // A few pixels of wobble before the browser decides it's a scroll.
    fireEvent.pointerMove(volume, { pointerType: "touch", clientX: 253 });
    fireEvent.pointerCancel(volume, { pointerType: "touch" });
    fireEvent.pointerUp(volume, { pointerType: "touch", clientX: 253 });

    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves the mouse to the browser", () => {
    const onChange = vi.fn();
    render(<Held of={ReverbSlider} initial={0} onChange={onChange} />);
    const reverb = slider("Reverb");
    placeBar(reverb);

    fireEvent.pointerDown(reverb, { pointerType: "mouse", clientX: 200 });

    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("scrubber", () => {
  it("reads the position as time of length and seeks on change", () => {
    const onSeek = vi.fn();
    render(<ProgressBar currentTime={42} duration={190} onSeek={onSeek} />);

    const position = slider("Playback position");
    expect(position.disabled).toBe(false);
    expect(position.getAttribute("aria-valuetext")).toBe("0:42 of 3:10");
    expect(screen.getByText("0:42")).toBeTruthy();
    expect(screen.getByText("3:10")).toBeTruthy();
    expect(filled(position)).toBeCloseTo(42 / 190, 3);

    fireEvent.change(position, { target: { value: "60" } });

    expect(onSeek).toHaveBeenLastCalledWith(60);
  });

  // Seeking on every move makes the audio choppy (iPhone test, 2026-12-16).
  describe("dragging", () => {
    function setup() {
      const onSeek = vi.fn();
      const view = render(
        <ProgressBar currentTime={42} duration={200} onSeek={onSeek} />,
      );
      const position = slider("Playback position");
      placeBar(position);
      return { onSeek, view, position };
    }
    const touch = (clientX: number) => ({
      pointerType: "touch",
      pointerId: 1,
      clientX,
    });

    it("mouse: the bar and the time follow, the song seeks on release", () => {
      const { onSeek, position } = setup();

      fireEvent.input(position, { target: { value: "90" } });
      fireEvent.input(position, { target: { value: "125" } });
      expect(onSeek).not.toHaveBeenCalled();
      expect(position.value).toBe("125");
      expect(screen.getByText("2:05")).toBeTruthy();

      fireEvent.change(position);
      expect(onSeek).toHaveBeenCalledExactlyOnceWith(125);
    });

    it("touch: the bar follows the finger, the song seeks when it lifts", () => {
      const { onSeek, position } = setup();

      fireEvent.pointerDown(position, touch(150));
      fireEvent.pointerMove(position, touch(200));
      expect(onSeek).not.toHaveBeenCalled();
      expect(position.value).toBe("100");

      fireEvent.pointerUp(position, touch(200));
      expect(onSeek).toHaveBeenCalledExactlyOnceWith(100);
    });

    it("the song playing on doesn't pull the bar from under the finger", () => {
      const { onSeek, view, position } = setup();

      fireEvent.pointerDown(position, touch(150));
      fireEvent.pointerMove(position, touch(200));
      view.rerender(
        <ProgressBar currentTime={43} duration={200} onSeek={onSeek} />,
      );

      expect(position.value).toBe("100");
    });

    it("after letting go, the bar follows the song again", () => {
      const { onSeek, view, position } = setup();

      fireEvent.pointerDown(position, touch(150));
      fireEvent.pointerMove(position, touch(200));
      fireEvent.pointerUp(position, touch(200));
      view.rerender(
        <ProgressBar currentTime={101} duration={200} onSeek={onSeek} />,
      );

      expect(position.value).toBe("101");
    });
  });

  it("is disabled until the length is known", () => {
    render(<ProgressBar currentTime={0} duration={NaN} onSeek={vi.fn()} />);

    expect(slider("Playback position").disabled).toBe(true);
  });
});
