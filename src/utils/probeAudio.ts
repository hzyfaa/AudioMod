// How long a browser may stay silent about a file before it is let through.
// Some (iOS Safari) can hold back loading; the player's own error handling
// still catches a bad file then.
const SILENT_LIMIT_MS = 4000;

/**
 * Asks the browser whether it can read the audio at `url`, in an element of
 * its own, so a song that is playing is not touched. Calls `done` once, with
 * the length in seconds if the browser gave one, and returns a function that cancels the question.
 */
export function probeAudio(
  url: string,
  done: (readable: boolean, duration: number | null) => void,
): () => void {
  const audio = document.createElement("audio");
  const cancel = () => {
    clearTimeout(timer);
    audio.removeEventListener("loadedmetadata", onReadable);
    audio.removeEventListener("error", onUnreadable);
    audio.removeAttribute("src");
    audio.load();
  };
  const answer = (readable: boolean) => {
    // Read before cancel() lets go of the file.
    const { duration } = audio;
    cancel();
    done(readable, Number.isFinite(duration) && duration > 0 ? duration : null);
  };
  const onReadable = () => answer(true);
  const onUnreadable = () => answer(false);
  const timer = setTimeout(onReadable, SILENT_LIMIT_MS);
  audio.addEventListener("loadedmetadata", onReadable);
  audio.addEventListener("error", onUnreadable);
  audio.preload = "metadata";
  audio.src = url;
  return cancel;
}
