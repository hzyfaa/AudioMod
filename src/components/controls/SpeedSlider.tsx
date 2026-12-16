import { useState } from "react";
import { EffectSlider } from "@/components/controls/EffectSlider";

interface SpeedSliderProps {
  onChange: (value: number) => void;
}

const MIN = 0.5;
const MAX = 2;
const DEFAULT = 1;

/** Speed as a bare number ("0.85", no "×"), like the popup. */
export function SpeedSlider({ onChange }: SpeedSliderProps) {
  const [speed, setSpeed] = useState(DEFAULT);

  const handleChange = (value: number) => {
    setSpeed(value);
    onChange(value);
  };

  return (
    <EffectSlider
      label="Speed"
      min={MIN}
      max={MAX}
      step={0.05}
      value={speed}
      display={speed.toFixed(2)}
      valueText={`${speed.toFixed(2)} times`}
      mark={(DEFAULT - MIN) / (MAX - MIN)}
      onValueChange={handleChange}
    />
  );
}
