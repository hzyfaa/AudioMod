import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Equalizer } from "../src/components/controls/eq/Equalizer";
import { eqCurve } from "../extension/eqCurve.js";

// The website's EQ is the popup's curve (DESIGN.md "Equalizer curve"),
// stretched to the width of its column. The drawing is for the eyes; each
// band is a real range input for the keyboard and screen readers, and the
// pointer is handled by an overlay (a column per band and a handle on each
// point), so touch works the same in every browser.

const NAMES = ["60 Hz", "150 Hz", "400 Hz", "1 kHz", "2.4 kHz", "15 kHz"];

// The gains are held by the player; this holds them for the tests.
function Held({ onChange }: { onChange: (index: number, value: number) => void }) {
  const [gains, setGains] = useState([0, 0, 0, 0, 0, 0]);
  return (
    <Equalizer
      gains={gains}
      onChange={(index, value) => {
        setGains((current) =>
          current.map((gain, i) => (i === index ? value : gain)),
        );
        onChange(index, value);
      }}
    />
  );
}

function setup() {
  const onChange = vi.fn();
  const view = render(<Held onChange={onChange} />);
  // jsdom lays nothing out: the curve's area is 140 px tall from y = 0.
  const area = view.container.querySelector(".eq-area") as HTMLElement;
  area.getBoundingClientRect = () =>
    ({ top: 0, bottom: 140, height: 140, left: 0, width: 288 }) as DOMRect;
  const columns = [...view.container.querySelectorAll(".eq-column")];
  const handles = [...view.container.querySelectorAll(".eq-handle")];
  return { onChange, view, columns, handles };
}

const band = (name: string) =>
  screen.getByRole("slider", { name }) as HTMLInputElement;

describe("website equalizer", () => {
  it("has six vertical band sliders, ±12 dB, flat to start, in an Equalizer group", () => {
    setup();

    const group = screen.getByRole("group", { name: "Equalizer" });
    const sliders = within(group).getAllByRole("slider") as HTMLInputElement[];

    expect(sliders.map((s) => s.getAttribute("aria-label"))).toEqual(NAMES);
    for (const slider of sliders) {
      expect([slider.min, slider.max, slider.step, slider.value]).toEqual([
        "-12",
        "12",
        "1",
        "0",
      ]);
      expect(slider.getAttribute("aria-orientation")).toBe("vertical");
    }
    expect(band("60 Hz").getAttribute("aria-valuetext")).toBe("60 Hz, 0 dB");
  });

  it("shows the frequency scale and the units note", () => {
    const { view } = setup();

    const scale = view.container.querySelector(".eq-scale")!;
    expect([...scale.children].map((span) => span.textContent)).toEqual([
      "60",
      "150",
      "400",
      "1k",
      "2.4k",
      "15k",
    ]);
    expect(screen.getByText("Hz · ±12 dB")).toBeTruthy();
  });

  it("redraws the curve and moves the point when a band changes", () => {
    const { onChange, view } = setup();

    fireEvent.change(band("2.4 kHz"), { target: { value: "2" } });

    expect(onChange).toHaveBeenLastCalledWith(4, 2);
    expect(band("2.4 kHz").getAttribute("aria-valuetext")).toBe(
      "2.4 kHz, +2 dB",
    );
    const expected = eqCurve([0, 0, 0, 0, 2, 0]);
    expect(view.container.querySelector(".eq-line")!.getAttribute("d")).toBe(
      expected.line,
    );
    expect(view.container.querySelector(".eq-fill")!.getAttribute("d")).toBe(
      expected.fill,
    );
    const point = view.container.querySelectorAll<HTMLElement>(".eq-point")[4];
    expect(point.style.top).toBe(`${expected.points[4].y}px`);

    fireEvent.change(band("60 Hz"), { target: { value: "-3" } });
    expect(band("60 Hz").getAttribute("aria-valuetext")).toBe("60 Hz, -3 dB");
  });

  it("mouse: a click in a column sets that band at once", () => {
    const { onChange, columns } = setup();

    // y 41 is (70 − 41) × 12 / 58 = +6 dB.
    fireEvent.pointerDown(columns[1], { pointerType: "mouse", clientY: 41 });

    expect(onChange).toHaveBeenLastCalledWith(1, 6);
  });

  it("mouse: keeps the keyboard on the band just clicked", () => {
    const { columns } = setup();

    fireEvent.pointerDown(columns[5], { pointerType: "mouse", clientY: 100 });
    // The browser's own mousedown would move the focus to the page; it is
    // cancelled, so the arrow keys carry on from this band.
    const mouseDownAllowed = fireEvent.mouseDown(columns[5]);

    expect(document.activeElement).toBe(band("15 kHz"));
    expect(mouseDownAllowed).toBe(false);
  });

  it("touch: a tap in a column sets the band when the finger lifts", () => {
    const { onChange, columns } = setup();

    fireEvent.pointerDown(columns[1], { pointerType: "touch", clientY: 41 });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.pointerUp(columns[1], { pointerType: "touch", clientY: 41 });
    expect(onChange).toHaveBeenLastCalledWith(1, 6);
  });

  it("touch: a swipe the page takes for scrolling changes nothing", () => {
    const { onChange, columns } = setup();

    fireEvent.pointerDown(columns[2], { pointerType: "touch", clientY: 41 });
    fireEvent.pointerCancel(columns[2], { pointerType: "touch" });
    fireEvent.pointerUp(columns[2], { pointerType: "touch", clientY: 90 });

    expect(onChange).not.toHaveBeenCalled();
  });

  it("dragging a point's handle follows the pointer and stops at ±12 dB", () => {
    const { onChange, handles } = setup();

    fireEvent.pointerDown(handles[3], { pointerType: "touch", clientY: 70 });
    fireEvent.pointerMove(handles[3], { pointerType: "touch", clientY: 12 });
    expect(onChange).toHaveBeenLastCalledWith(3, 12);

    fireEvent.pointerMove(handles[3], { pointerType: "touch", clientY: 400 });
    expect(onChange).toHaveBeenLastCalledWith(3, -12);

    fireEvent.pointerUp(handles[3], { pointerType: "touch", clientY: 400 });
    onChange.mockClear();
    fireEvent.pointerMove(handles[3], { pointerType: "touch", clientY: 70 });
    expect(onChange).not.toHaveBeenCalled();
  });
});
