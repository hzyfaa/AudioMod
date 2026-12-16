import { useRef, type ChangeEvent } from "react";
import { cn } from "@/lib/utils";
import { AUDIO_FILE_ACCEPT } from "@/utils/audioFile";

interface UploadButtonProps {
  onUpload: (file: File) => void;
  /** "choose": the first page's one button; "change": the quiet text
      button under the song name. */
  variant?: "choose" | "change";
}

/**
 * Opens the file picker. Nothing is uploaded: the chosen file plays from the
 * device (useAudio), so the button says "Choose audio file" (user,
 * 2026-12-16).
 */
export function UploadButton({
  onUpload,
  variant = "choose",
}: UploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onUpload(file);
  };

  return (
    <>
      <input
        ref={inputRef}
        aria-label="Choose audio file"
        className="hidden"
        type="file"
        accept={AUDIO_FILE_ACCEPT}
        onChange={handleChange}
      />
      <button
        type="button"
        className={cn(variant === "choose" ? "choose-button" : "text-button")}
        onClick={() => inputRef.current?.click()}
      >
        {variant === "choose" ? "Choose audio file" : "Change file"}
      </button>
    </>
  );
}
