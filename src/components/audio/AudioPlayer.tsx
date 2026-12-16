import { useAudio } from "@/hooks/useAudio";
import { UploadButton } from "@/components/audio/UploadButton";
import { SpeedSlider } from "@/components/controls/SpeedSlider";
import { ProgressBar } from "@/components/controls/ProgressBar";
import { ReverbSlider } from "@/components/controls/ReverbSlider";
import { Button } from "@/components/ui/button";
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
    uploadAudio,
    togglePlayback,
    updateSpeed,
    seek,
    updateReverb,
    updateVolume,
    updateEQ,
  } = useAudio();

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
        <UploadButton onUpload={uploadAudio} />
        <audio preload="metadata" ref={audioRef} src={audioFile ?? undefined} />
        {error && (
          <p
            role="alert"
            className="flex max-w-full items-center gap-2 rounded-full border border-hairline bg-pill-ink/82 px-3.5 py-2 text-[13px] text-text-moon"
          >
            <Info
              aria-hidden="true"
              className="size-3.5 shrink-0 text-eq-line"
            />
            {error}
          </p>
        )}
        {audioFile && (
          <>
            {/* Song title: long names wrap, even mid-word, instead of
                widening the page. */}
            <p className="w-full text-center text-lg font-medium text-balance text-text-moon [overflow-wrap:anywhere]">
              {fileName}
            </p>
            <Button
              aria-label={isPlaying ? "Pause" : "Play"}
              size="icon"
              className="rounded-full cursor-pointer hover:scale-105 transition-transform"
              onClick={togglePlayback}
            >
              {isPlaying ? <Pause size={36} /> : <Play size={36} />}
            </Button>
            <ProgressBar
              currentTime={progress}
              duration={duration}
              onSeek={seek}
            />
          </>
        )}
      </section>
      {/* The effects appear once a file is uploaded. */}
      {audioFile && (
        <section
          aria-label="Effects"
          className="flex min-w-0 flex-col gap-2"
        >
          <div role="group" aria-label="Slowed and reverb" className="pool">
            <SpeedSlider onChange={updateSpeed} />
            <ReverbSlider onChange={updateReverb} />
          </div>
          <div role="group" aria-label="Volume" className="pool">
            <VolumeSlider onChange={updateVolume} />
          </div>
          <Equalizer onChange={updateEQ} />
        </section>
      )}
    </div>
  );
}
