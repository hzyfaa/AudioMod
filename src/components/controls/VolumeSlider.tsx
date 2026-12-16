import { EffectSlider } from "@/components/controls/EffectSlider";
import { DEFAULT_VOLUME, MAX_VOLUME } from "@/audio/audioGraph";

interface VolumeSliderProps {
  value: number;
  onChange: (value: number) => void;
}

/** Volume like the extension's: 0% is silent, 100% unchanged, 200% double. */
export function VolumeSlider({ value, onChange }: VolumeSliderProps) {
  return (
    <EffectSlider
      label="Volume"
      slim
      min={0}
      max={MAX_VOLUME}
      step={5}
      value={value}
      display={`${value}%`}
      valueText={`${value}%`}
      mark={DEFAULT_VOLUME / MAX_VOLUME}
      defaultValue={DEFAULT_VOLUME}
      resetLabel="Reset volume to 100%"
      onValueChange={onChange}
    />
  );
}
