import { useId } from "react";
import { RangeBar } from "@/components/controls/RangeBar";
import { ResetButton } from "@/components/controls/ResetButton";

interface EffectSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The value as shown: "0.85", "45%". */
  display: string;
  /** The value as a screen reader says it: "0.85 times", "45%". */
  valueText: string;
  mark?: number;
  /** The 10 px bar (volume) instead of 14 px. */
  slim?: boolean;
  defaultValue: number;
  /** The reset arrow's name: "Reset speed to 1.00". */
  resetLabel: string;
  onValueChange: (value: number) => void;
  /** See RangeBar. The reset arrow commits too. */
  onCommit?: (value: number) => void;
}

/** A label and value on one line, the bar below (DESIGN.md "Sliders"). */
export function EffectSlider({
  label,
  display,
  defaultValue,
  resetLabel,
  ...bar
}: EffectSliderProps) {
  const id = useId();

  // The arrow hides once pressed, so the focus moves to its slider.
  const reset = () => {
    document.getElementById(id)?.focus();
    (bar.onCommit ?? bar.onValueChange)(defaultValue);
  };

  return (
    <div className="slider">
      <p className="slider-head">
        <span className="label-start">
          <label htmlFor={id}>{label}</label>
          <ResetButton
            label={resetLabel}
            visible={bar.value !== defaultValue}
            onReset={reset}
          />
        </span>
        {/* For the eyes: the bar's aria-valuetext speaks the value, and an
            output is a live region that would say it again. */}
        <output htmlFor={id} aria-hidden="true">
          {display}
        </output>
      </p>
      <RangeBar id={id} {...bar} />
    </div>
  );
}
