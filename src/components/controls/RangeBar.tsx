import { useEffect, useRef, type CSSProperties, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

interface RangeBarProps {
  id?: string;
  "aria-label"?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** What a screen reader says, with the unit ("0.85 times", "45%"). */
  valueText: string;
  /** Where the 1 px default mark sits, as a share of the bar (0 to 1). */
  mark?: number;
  /** The 10 px bar (the scrubber) instead of 14 px. */
  slim?: boolean;
  disabled?: boolean;
  onValueChange: (value: number) => void;
  /**
   * The value the slider was let go at (or stepped to with the keyboard), for
   * a setting that shouldn't be applied on every move of a drag.
   */
  onCommit?: (value: number) => void;
}

// A finger has to move this far sideways before a touch counts as a drag.
const DRAG_SLOP_PX = 6;

const decimals = (step: number) => (String(step).split(".")[1] ?? "").length;

/**
 * The popup's slim bar (DESIGN.md "Sliders"): a real range input whose fill
 * is the value, with a 3 px white end mark as the thumb. index.css draws it
 * from --p, the filled share.
 *
 * Touch: iOS Safari moves a range input only when the thumb itself is
 * dragged, and this thumb is 3 px wide. So for touch and pen, a tap anywhere
 * on the bar sets the value when the finger lifts, and a sideways drag
 * follows the finger. A vertical swipe is left to the page (touch-action:
 * pan-y): the browser cancels the pointer and nothing changes. The mouse is
 * left to the browser, which already jumps to the click.
 */
export function RangeBar({
  value,
  min,
  max,
  step,
  valueText,
  mark,
  slim,
  disabled,
  onValueChange,
  onCommit,
  ...labelProps
}: RangeBarProps) {
  const touch = useRef<{
    id: number;
    startX: number;
    dragging: boolean;
    value: number;
  }>(null);

  // React's onChange is the input event, fired all through a drag. The
  // browser's own change event is the one for letting go.
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = inputRef.current;
    if (!input || !onCommit) return;
    const commit = () => onCommit(Number(input.value));
    input.addEventListener("change", commit);
    return () => input.removeEventListener("change", commit);
  }, [onCommit]);

  const valueAt = (input: HTMLInputElement, clientX: number) => {
    const box = input.getBoundingClientRect();
    if (box.width <= 0) return null;
    const share = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    const steps = Math.round((share * (max - min)) / step);
    const stepped = Math.min(max, Math.max(min, min + steps * step));
    return Number(stepped.toFixed(decimals(step)));
  };

  const setFromPointer = (event: PointerEvent<HTMLInputElement>) => {
    const next = valueAt(event.currentTarget, event.clientX);
    if (next === null) return null;
    // A finger moves many times within one step.
    if (next !== touch.current?.value) onValueChange(next);
    if (touch.current) touch.current.value = next;
    return next;
  };

  const onPointerDown = (event: PointerEvent<HTMLInputElement>) => {
    if (event.pointerType === "mouse" || disabled) return;
    touch.current = {
      id: event.pointerId,
      startX: event.clientX,
      dragging: false,
      value,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLInputElement>) => {
    const current = touch.current;
    if (!current || current.id !== event.pointerId) return;
    if (
      !current.dragging &&
      Math.abs(event.clientX - current.startX) < DRAG_SLOP_PX
    ) {
      return;
    }
    current.dragging = true;
    setFromPointer(event);
  };

  const onPointerUp = (event: PointerEvent<HTMLInputElement>) => {
    if (touch.current?.id !== event.pointerId) return;
    const next = setFromPointer(event);
    touch.current = null;
    if (next !== null) onCommit?.(next);
  };

  const onPointerCancel = () => {
    const current = touch.current;
    touch.current = null;
    if (current?.dragging) onCommit?.(current.value);
  };

  const share = max > min ? (value - min) / (max - min) : 0;

  return (
    <div
      className={cn("bar", slim && "slim")}
      data-mark={mark === undefined ? undefined : ""}
      style={mark === undefined ? undefined : ({ "--mark": mark } as CSSProperties)}
    >
      <input
        ref={inputRef}
        {...labelProps}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={valueText}
        style={{ "--p": share } as CSSProperties}
        onChange={(event) => onValueChange(Number(event.target.value))}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      />
    </div>
  );
}
