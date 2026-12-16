import { RangeBar } from "@/components/controls/RangeBar";


interface ProgressBarProps {
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
}

// Format seconds as M:SS, for example 3:07.
const formatTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${mins}:${secs}`;
};

export function ProgressBar({
  currentTime,
  duration,
  onSeek,
}: ProgressBarProps) {
  const canSeek = Number.isFinite(duration) && duration > 0;
  const safeTime = Number.isFinite(currentTime)
    ? Math.max(0, Math.min(currentTime, canSeek ? duration : 0))
    : 0;
  return (
    <div className="w-full max-w-sm">
      <RangeBar
        aria-label="Playback position"
        slim
        disabled={!canSeek}
        min={0}
        max={canSeek ? duration : 1}
        step={0.1}
        value={safeTime}
        valueText={`${formatTime(safeTime)} of ${formatTime(duration)}`}
        onValueChange={onSeek}
      />
      <div className="mt-1.5 flex justify-between text-xs text-caption-dusk tabular-nums">
        <span>{formatTime(currentTime)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
}
