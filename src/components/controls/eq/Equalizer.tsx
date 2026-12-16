import { EQ_FREQUENCIES } from "@/audio/audioGraph";
import { EQSlider } from "@/components/controls/eq/EQSlider";

// 60 -> "60Hz", 2400 -> "2.4KHz"
function formatFrequency(frequency: number) {
  return frequency >= 1000 ? `${frequency / 1000}KHz` : `${frequency}Hz`;
}

interface EqualizerProps {
  onChange: (index: number, value: number) => void;
}

export function Equalizer({ onChange }: EqualizerProps) {
  return (
    <div className="w-full max-w-md">
      <div className="flex justify-between gap-1">
        {EQ_FREQUENCIES.map((frequency, i) => {
          const label = formatFrequency(frequency);
          return (
            <EQSlider
              key={label}
              label={label}
              onChange={(v) => onChange(i, v)}
            />
          );
        })}
      </div>
    </div>
  );
}
