import { useAudio } from "@/hooks/useAudio";
import { UploadButton } from "@/components/audio/UploadButton";
import { SpeedSlider } from "@/components/controls/SpeedSlider";
import { ProgressBar } from "@/components/controls/ProgressBar";
import { ReverbSlider } from "@/components/controls/ReverbSlider";
import { Button } from "@/components/ui/button";
import { Play, Pause } from "lucide-react";
import { VolumeBooster } from "@/components/controls/VolumeBooster";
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
    updateVolumeBoost,
    updateEQ,
  } = useAudio();

  return (
    <div className="flex flex-col items-center justify-center space-y-6">
      <UploadButton onUpload={uploadAudio} />
      <audio preload="metadata" ref={audioRef} src={audioFile ?? undefined} />
      {error && (
        <p role="alert" className="text-sm text-destructive max-w-sm">
          {error}
        </p>
      )}
      {/* The controls appear once a file is uploaded. */}
      {audioFile && (
        <>
          {/* Song title */}
          <p className="text-base font-semibold py-5">{fileName}</p>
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
          <SpeedSlider onChange={updateSpeed} />
          <ReverbSlider onChange={updateReverb} />
          <VolumeBooster onChange={updateVolumeBoost} />
          <Equalizer onChange={updateEQ} />
        </>
      )}
    </div>
  );
}
