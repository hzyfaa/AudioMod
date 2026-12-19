import { useRef, type ChangeEvent } from "react";
import { AUDIO_FILE_ACCEPT } from "@/utils/audioFile";

interface UploadButtonProps {
  onUpload: (file: File) => void;
  variant?: "choose" | "change";
}

/** Choose a local file for playback on this device. */
export function UploadButton({
  onUpload,
  variant = "choose",
}: UploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Allow the same file to be selected again.
    event.target.value = "";
    if (file) onUpload(file);
  };

  return (
    <>
      <input
        ref={inputRef}
        aria-label="Choose an audio file"
        className="hidden"
        type="file"
        accept={AUDIO_FILE_ACCEPT}
        onChange={handleChange}
      />
      <button
        type="button"
        className={variant === "choose" ? "choose-button" : "text-button"}
        onClick={() => inputRef.current?.click()}
      >
        {variant === "choose" ? "Choose an audio file" : "Change file"}
      </button>
    </>
  );
}
