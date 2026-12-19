import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { EQ_FREQUENCIES } from "@/audio/audioGraph";
import { ResetButton } from "@/components/controls/ResetButton";
import {
  EQ_CURVE_HEIGHT,
  EQ_CURVE_WIDTH,
  EQ_POINT_X,
  eqCurve,
  pointY,
} from "../../../../extension/eqCurve.js";

const MAX_GAIN = 12;

// "60 Hz", "2.4 kHz": the band names screen readers hear, as in the popup.
const bandName = (f: number) => (f >= 1000 ? `${f / 1000} kHz` : `${f} Hz`);
// "60", "2.4k": the scale under the curve.
const scaleLabel = (f: number) => (f >= 1000 ? `${f / 1000}k` : `${f}`);
const formatGain = (gain: number) => `${gain > 0 ? "+" : ""}${gain} dB`;
// Across the stretched curve, as a share of its width.
const across = (index: number) => `${(EQ_POINT_X[index] / EQ_CURVE_WIDTH) * 100}%`;

// The curve is 140 px tall at every width: 0 dB at y 70, ±12 dB at y 12 and
// 128. This turns a height back into a whole-dB gain.
const ZERO_Y = pointY(0);
const gainAtY = (y: number) => {
  const gain = Math.round(((ZERO_Y - y) / (ZERO_Y - pointY(MAX_GAIN))) * MAX_GAIN);
  return Math.min(MAX_GAIN, Math.max(-MAX_GAIN, gain)) + 0; // + 0: no -0
};

interface EqualizerProps {
  /** One gain in dB per band, held by the player. */
  gains: number[];
  onChange: (index: number, value: number) => void;
}

/**
 * The popup's EQ curve (DESIGN.md "Equalizer curve"), stretched to the width
 * of its column and kept 140 px tall. Stretching only the width gives the
 * same monotone curve as drawing it at that width, so the shared
 * extension/eqCurve.js is used unchanged; lines keep their width
 * (non-scaling stroke) and the points are HTML dots, so they stay round.
 *
 * Each band is a real range input for the keyboard and screen readers
 * ("2.4 kHz, +2 dB"). The pointer goes to an overlay instead, the same in
 * every browser: in a band's column a mouse click sets the band at once and
 * a tap sets it when the finger lifts, while a vertical swipe still scrolls
 * the page; the 44 px handle on each point takes a drag in any direction
 * (touch-action: none) for mouse, pen and touch.
 */
export function Equalizer({ gains, onChange }: EqualizerProps) {
  const [active, setActive] = useState<number | null>(null);
  // Pointer moves can come faster than renders; this is what was last sent.
  const gainsRef = useRef(gains);
  useEffect(() => {
    gainsRef.current = gains;
  }, [gains]);
  const areaRef = useRef<HTMLDivElement>(null);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const pointer = useRef<{ id: number; index: number; drag: boolean }>(null);
  const gradientId = `eq-fill-${useId()}`;

  const setBand = (index: number, value: number) => {
    if (gainsRef.current[index] === value) return;
    const next = gainsRef.current.map((gain, i) => (i === index ? value : gain));
    gainsRef.current = next;
    onChange(index, value);
  };

  // One arrow for all six. It hides once pressed, so the focus moves to the
  // first band that had moved.
  const reset = () => {
    const moved = gains.flatMap((gain, index) => (gain !== 0 ? [index] : []));
    inputsRef.current[moved[0]]?.focus({ preventScroll: true });
    moved.forEach((index) => setBand(index, 0));
  };

  const setFromPointer = (index: number, clientY: number) => {
    const box = areaRef.current?.getBoundingClientRect();
    if (!box || box.height <= 0) return;
    setBand(index, gainAtY(((clientY - box.top) / box.height) * EQ_CURVE_HEIGHT));
  };

  const onPointerDown = (index: number, event: PointerEvent<HTMLDivElement>) => {
    const onHandle = (event.target as Element).closest(".eq-handle") !== null;
    const drag = onHandle || event.pointerType === "mouse";
    pointer.current = { id: event.pointerId, index, drag };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    // Arrow keys carry on from the band just touched.
    inputsRef.current[index]?.focus({ preventScroll: true });
    if (drag) setActive(index);
    if (event.pointerType === "mouse" && !onHandle) {
      setFromPointer(index, event.clientY);
    }
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = pointer.current;
    if (current?.id !== event.pointerId || !current.drag) return;
    setFromPointer(current.index, event.clientY);
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const current = pointer.current;
    if (current?.id !== event.pointerId) return;
    pointer.current = null;
    setActive(null);
    // A tap (no drag): the band goes to where the finger lifted.
    if (!current.drag) setFromPointer(current.index, event.clientY);
  };

  const onPointerCancel = () => {
    pointer.current = null;
    setActive(null);
  };

  const curve = eqCurve(gains);

  return (
    <fieldset className="pool eq">
      <legend>Equalizer</legend>
      <ResetButton
        label="Reset equalizer to flat"
        visible={gains.some((gain) => gain !== 0)}
        onReset={reset}
      />
      <span className="eq-note" aria-hidden="true">
        Hz · ±12 dB
      </span>

      <div className="eq-area" ref={areaRef}>
        <svg
          className="eq-curve"
          viewBox={`0 0 ${EQ_CURVE_WIDTH} ${EQ_CURVE_HEIGHT}`}
          preserveAspectRatio="none"
          width="100%"
          height={EQ_CURVE_HEIGHT}
          aria-hidden="true"
        >
          <defs>
            {/* Strongest at ±12 dB, clear at the 0 dB line (y 70). */}
            <linearGradient
              id={gradientId}
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="12"
              x2="0"
              y2="128"
            >
              <stop offset="0" stopOpacity="0.55" />
              <stop offset="0.5" stopOpacity="0" />
              <stop offset="1" stopOpacity="0.55" />
            </linearGradient>
          </defs>
          {EQ_POINT_X.map((x) => (
            <line
              key={x}
              className="eq-band-line"
              x1={x}
              y1="6"
              x2={x}
              y2="134"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path className="eq-fill" d={curve.fill} fill={`url(#${gradientId})`} />
          <path
            className="eq-line"
            d={curve.line}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="eq-zero" aria-hidden="true" />

        {curve.points.map((point, index) => (
          <span
            key={EQ_FREQUENCIES[index]}
            className="eq-point"
            data-active={active === index ? "" : undefined}
            style={{ left: across(index), top: `${point.y}px` }}
            aria-hidden="true"
          />
        ))}

        {EQ_FREQUENCIES.map((frequency, index) => {
          const name = bandName(frequency);
          return (
            <input
              key={frequency}
              ref={(input) => {
                inputsRef.current[index] = input;
              }}
              className="eq-slider"
              type="range"
              min={-MAX_GAIN}
              max={MAX_GAIN}
              step={1}
              value={gains[index]}
              aria-label={name}
              // Drawn on its side (index.css), so announced as vertical.
              aria-orientation="vertical"
              aria-valuetext={`${name}, ${formatGain(gains[index])}`}
              style={{ left: across(index) }}
              onChange={(event) => setBand(index, Number(event.target.value))}
            />
          );
        })}

        {/* The pointer overlay: for the eyes and hands only. */}
        {curve.points.map((point, index) => (
          <div
            key={EQ_FREQUENCIES[index]}
            className="eq-column"
            style={{ left: across(index) }}
            aria-hidden="true"
            onPointerDown={(event) => onPointerDown(index, event)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            // The browser would move the focus from the band slider (set in
            // onPointerDown) to the page; keep it on the band.
            onMouseDown={(event) => event.preventDefault()}
          >
            <div className="eq-handle" style={{ top: `${point.y}px` }} />
          </div>
        ))}
      </div>

      <div className="eq-scale" aria-hidden="true">
        {EQ_FREQUENCIES.map((frequency, index) => (
          <span key={frequency} style={{ left: across(index) }}>
            {scaleLabel(frequency)}
          </span>
        ))}
      </div>
    </fieldset>
  );
}
