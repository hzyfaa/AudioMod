import { Slider } from "@/components/ui/slider";
import { useState } from "react";

interface EQSliderProps {
  label: string;
  onChange: (value: number) => void;
}

export function EQSlider({ label, onChange }: EQSliderProps) {
  const [bandValue, setBandValue] = useState([0]);

  const handleChange = (v: number[]) => {
    setBandValue(v);
    onChange(v[0]);
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <Slider
        aria-label={`${label} equalizer gain`}
        orientation="vertical"
        min={-12}
        max={12}
        value={bandValue}
        onValueChange={handleChange}
        className="bg-neutral-700 rounded-full"
      />
      <label className="text-[11px] text-caption-dusk tabular-nums">{label}</label>
    </div>
  );
}
