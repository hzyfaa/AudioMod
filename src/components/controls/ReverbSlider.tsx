import { useState } from "react";
import { EffectSlider } from "@/components/controls/EffectSlider";

interface ReverbSliderProps {
  onChange: (value: number) => void;
}

export function ReverbSlider({ onChange }: ReverbSliderProps) {
  const [reverb, setReverb] = useState(0);

  const handleChange = (value: number) => {
    setReverb(value);
    onChange(value);
  };

  return (
    <EffectSlider
      label="Reverb"
      min={0}
      max={100}
      step={5}
      value={reverb}
      display={`${reverb}%`}
      valueText={`${reverb}%`}
      onValueChange={handleChange}
    />
  );
}
