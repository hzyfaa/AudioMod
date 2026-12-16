import { useState } from "react";
import { EffectSlider } from "@/components/controls/EffectSlider";
import { DEFAULT_VOLUME, MAX_VOLUME } from "@/audio/audioGraph";

interface VolumeSliderProps {
  onChange: (value: number) => void;
}

/** Volume like the extension's: 0% is silent, 100% unchanged, 200% double. */
export function VolumeSlider({ onChange }: VolumeSliderProps) {
  const [volume, setVolume] = useState(DEFAULT_VOLUME);

  const handleChange = (value: number) => {
    setVolume(value);
    onChange(value);
  };

  return (
    <EffectSlider
      label="Volume"
      min={0}
      max={MAX_VOLUME}
      step={5}
      value={volume}
      display={`${volume}%`}
      valueText={`${volume}%`}
      mark={DEFAULT_VOLUME / MAX_VOLUME}
      onValueChange={handleChange}
    />
  );
}
