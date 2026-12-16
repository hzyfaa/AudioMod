import { useId } from "react";
import { RangeBar } from "@/components/controls/RangeBar";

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
  onValueChange: (value: number) => void;
}

/** A label and value on one line, the bar below (DESIGN.md "Sliders"). */
export function EffectSlider({
  label,
  display,
  ...bar
}: EffectSliderProps) {
  const id = useId();

  return (
    <div className="slider">
      <p className="slider-head">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{display}</output>
      </p>
      <RangeBar id={id} {...bar} />
    </div>
  );
}
