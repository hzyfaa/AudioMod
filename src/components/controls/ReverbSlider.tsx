import { EffectSlider } from "@/components/controls/EffectSlider";

interface ReverbSliderProps {
  value: number;
  onChange: (value: number) => void;
}

export function ReverbSlider({ value, onChange }: ReverbSliderProps) {
  return (
    <EffectSlider
      label="Reverb"
      min={0}
      max={100}
      step={5}
      value={value}
      display={`${value}%`}
      valueText={`${value}%`}
      defaultValue={0}
      resetLabel="Reset reverb to 0%"
      onValueChange={onChange}
    />
  );
}
