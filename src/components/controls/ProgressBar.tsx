import { useState, type ReactNode } from "react";
import { RangeBar } from "@/components/controls/RangeBar";

interface ProgressBarProps {
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
  /** The play/pause button, on the left of the bar in the same row. */
  before?: ReactNode;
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

/**
 * The Playback row: the play/pause button (passed in as `before`) beside the
 * scrubber, the times under the bar. One group, so a screen reader hears
 * the button and the position together.
 */
export function ProgressBar({
  currentTime,
  duration,
  onSeek,
  before,
}: ProgressBarProps) {
  // Where the bar is being dragged to. The song seeks there only when it is
  // let go: seeking on every move makes the audio choppy.
  const [scrub, setScrub] = useState<number | null>(null);
  const seekTo = (time: number) => {
    setScrub(null);
    onSeek(time);
  };

  const canSeek = Number.isFinite(duration) && duration > 0;
  const shownTime = scrub ?? currentTime;
  const safeTime = Number.isFinite(shownTime)
    ? Math.max(0, Math.min(shownTime, canSeek ? duration : 0))
    : 0;
  return (
    <div role="group" aria-label="Playback" className="transport">
      <div className="transport-row">
        {before}
        <div className="transport-bar">
          <RangeBar
            aria-label="Playback position"
            slim
            disabled={!canSeek}
            min={0}
            max={canSeek ? duration : 1}
            step={0.1}
            value={safeTime}
            valueText={`${formatTime(safeTime)} of ${formatTime(duration)}`}
            onValueChange={setScrub}
            onCommit={seekTo}
          />
          <div className="transport-times">
            <span>{formatTime(shownTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
