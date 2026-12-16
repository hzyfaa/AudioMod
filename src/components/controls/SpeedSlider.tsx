import { EffectSlider } from "@/components/controls/EffectSlider";

interface SpeedSliderProps {
  value: number;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
}

const MIN = 0.5;
const MAX = 2;
const DEFAULT = 1;

/** Speed as a bare number ("0.85", no "×"), like the popup. */
export function SpeedSlider({ value, onChange, onCommit }: SpeedSliderProps) {
  return (
    <EffectSlider
      label="Speed"
      min={MIN}
      max={MAX}
      step={0.05}
      value={value}
      display={value.toFixed(2)}
      valueText={`${value.toFixed(2)} times`}
      mark={(DEFAULT - MIN) / (MAX - MIN)}
      defaultValue={DEFAULT}
      resetLabel="Reset speed to 1.00"
      onValueChange={onChange}
      onCommit={onCommit}
    />
  );
}
