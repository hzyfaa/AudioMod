import { Slider } from "@/components/ui/slider";
import { useState } from "react";
import { DEFAULT_VOLUME, MAX_VOLUME } from "@/audio/audioGraph";

interface VolumeSliderProps {
  onChange: (value: number) => void;
}

/** Volume like the extension's: 0% is silent, 100% unchanged, 200% double. */
export function VolumeSlider({ onChange }: VolumeSliderProps) {
  const [volume, setVolume] = useState<number[]>([DEFAULT_VOLUME]);

  const handleChange = (v: number[]) => {
    setVolume(v);
    onChange(v[0]);
  };

  return (
    <div className="flex flex-col items-center space-y-2 w-full max-w-md">
      <label className="text-sm font-medium">Volume: {volume[0]}%</label>
      <Slider
        aria-label="Volume"
        min={0}
        max={MAX_VOLUME}
        step={5}
        value={volume}
        onValueChange={handleChange}
      />
    </div>
  );
}
