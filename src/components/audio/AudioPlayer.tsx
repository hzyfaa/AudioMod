import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useAudio } from "@/hooks/useAudio";
import { DEFAULT_VOLUME, EQ_FREQUENCIES } from "@/audio/audioGraph";
import { OrbPicture } from "@/components/audio/OrbPicture";
import { UploadButton } from "@/components/audio/UploadButton";
import { SpeedSlider } from "@/components/controls/SpeedSlider";
import { ProgressBar } from "@/components/controls/ProgressBar";
import { ReverbSlider } from "@/components/controls/ReverbSlider";
import { Info, Play, Pause } from "lucide-react";
import { cn } from "@/lib/utils";
import { VolumeSlider } from "@/components/controls/VolumeSlider";
import { Equalizer } from "@/components/controls/eq/Equalizer";

export function AudioPlayer() {
  const {
    audioRef,
    audioFile,
    fileName,
    progress,
    duration,
    isPlaying,
    error,
    unreadable,
    liveSpeed,
    uploadAudio,
    togglePlayback,
    updateSpeed,
    seek,
    updateReverb,
    updateVolume,
    updateEQ,
  } = useAudio();

  // The player holds every setting: the controls and their reset arrows show
  // them, the orb follows speed and reverb, and each change goes to the audio.
  const [speed, setSpeed] = useState(1);
  const [reverb, setReverb] = useState(0);
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const [gains, setGains] = useState(() => EQ_FREQUENCIES.map(() => 0));
  const changeVolume = (value: number) => {
    setVolume(value);
    updateVolume(value);
  };
  const changeGain = (index: number, value: number) => {
    setGains((current) =>
      current.map((gain, i) => (i === index ? value : gain)),
    );
    updateEQ(index, value);
  };
  const titleId = useId();
  // Speed changes as the slider moves, except for a song that drops audio on
  // every change (iOS, too long to decode): that one changes when the slider
  // is let go. The number and the orb follow the drag either way.
  const commitSpeed = useCallback(
    (value: number) => {
      setSpeed(value);
      updateSpeed(value);
    },
    [updateSpeed],
  );
  const changeReverb = (value: number) => {
    setReverb(value);
    updateReverb(value);
  };

  // When the first file is in, the button the focus was on is gone; Play
  // is the next step. (A file changed with "Change file" keeps the focus
  // there.)
  const playRef = useRef<HTMLButtonElement>(null);
  const hasFile = audioFile !== null;
  useEffect(() => {
    if (hasFile && document.activeElement === document.body) {
      playRef.current?.focus();
    }
  }, [hasFile]);

  // The song in the tab's title, so its tab is easy to find among others.
  useEffect(() => {
    if (!fileName) return;
    document.title = `${fileName} · AudioMod`;
    return () => {
      document.title = "AudioMod";
    };
  }, [fileName]);

  // A file dropped on the page would open in place of the player, losing the
  // song and its settings. Stopped only: there is no drop-to-load.
  useEffect(() => {
    const refuseFiles = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", refuseFiles);
    window.addEventListener("drop", refuseFiles);
    return () => {
      window.removeEventListener("dragover", refuseFiles);
      window.removeEventListener("drop", refuseFiles);
    };
  }, []);

  // The quiet pill (DESIGN.md "Message pill"). Messages fit one line at
  // 320 px; if one ever wraps (a larger font, zoom), the lines balance and
  // the 18 px corners keep it a soft box rather than a stretched capsule.
  const errorPill = error && (
    <p
      role="alert"
      className="flex max-w-full items-center gap-2 rounded-[18px] border border-hairline bg-pill-ink/82 px-3.5 py-2 text-[13px] text-balance text-text-moon"
    >
      <Info aria-hidden="true" className="size-3.5 shrink-0 text-eq-line" />
      {error}
    </p>
  );

  // One column on phones; from 768 px, once a file is loaded, the player
  // sits on the left and the effects on the right. min-w-0 lets each column
  // shrink below its content's natural width, so nothing pushes the page
  // wider than the window.
  return (
    <div
      className={cn(
        "grid gap-10",
        audioFile && "md:grid-cols-2 md:items-center md:gap-12",
      )}
    >
      <section
        aria-label="Player"
        className="flex min-w-0 flex-col items-center gap-6"
      >
        <audio preload="metadata" ref={audioRef} />
        {audioFile ? (
          <>
            {/* The orb belongs to a loaded file: the first page is just the
                button (user, 2026-12-16). */}
            <OrbPicture playing={isPlaying} speed={speed} reverb={reverb} />
            <div className="flex w-full flex-col items-center gap-1">
              {/* Song title: long names wrap, even mid-word, instead of
                  widening the page. */}
              <h2
                id={titleId}
                className="w-full text-center text-lg font-medium text-balance text-text-moon [overflow-wrap:anywhere]"
              >
                {fileName}
              </h2>
              <UploadButton variant="change" onUpload={uploadAudio} />
            </div>
            {errorPill}
            <ProgressBar
              currentTime={progress}
              duration={duration}
              onSeek={seek}
              before={
                <button
                  ref={playRef}
                  type="button"
                  className="play-button"
                  disabled={unreadable}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  aria-describedby={titleId}
                  onClick={togglePlayback}
                >
                  {isPlaying ? (
                    <Pause aria-hidden="true" fill="currentColor" />
                  ) : (
                    <Play aria-hidden="true" fill="currentColor" />
                  )}
                </button>
              }
            />
          </>
        ) : (
          <>
            <UploadButton onUpload={uploadAudio} />
            {errorPill}
          </>
        )}
      </section>
      {/* The effects appear once a file is chosen. */}
      {audioFile && (
        <section
          aria-label="Effects"
          className="flex min-w-0 flex-col gap-2"
        >
          <div role="group" aria-label="Slowed and reverb" className="pool">
            <SpeedSlider
              value={speed}
              onChange={liveSpeed ? commitSpeed : setSpeed}
              onCommit={commitSpeed}
            />
            <ReverbSlider value={reverb} onChange={changeReverb} />
          </div>
          <div role="group" aria-label="Volume" className="pool">
            <VolumeSlider value={volume} onChange={changeVolume} />
          </div>
          <Equalizer gains={gains} onChange={changeGain} />
        </section>
      )}
    </div>
  );
}
