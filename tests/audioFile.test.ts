import { describe, expect, it } from "vitest";
import { getAudioFileError, MAX_AUDIO_BYTES } from "../src/utils/audioFile";

describe("audio file validation", () => {
  it("accepts audio MIME variants and a known extension when MIME is missing", () => {
    expect(
      getAudioFileError(
        new File(["audio"], "song.wav", { type: "audio/x-wav" }),
      ),
    ).toBeNull();
    expect(getAudioFileError(new File(["audio"], "song.M4A"))).toBeNull();
  });
  it("reject non-audio/unknown or empty files", () => {
    expect(
      getAudioFileError(new File(["text"], "song.mp3", { type: "text/plain" })),
    ).toBe("Not an audio file. Choose another");
    expect(getAudioFileError(new File(["text"], "unknown"))).toBe(
      "Not an audio file. Choose another",
    );
    expect(
      getAudioFileError(new File([], "song.mp3", { type: "audio/mpeg" })),
    ).toBe("That file is empty. Choose another");
  });
  // The website's messages follow the popup's style (DESIGN.md "Message
  // pill"): what is wrong and what to do, short, nothing about uploading
  // (the file stays on the device).
  it("test file size, 20 MB", () => {
    const file = new File(["audio"], "song.mp3", { type: "audio/mpeg" });
    Object.defineProperty(file, "size", {
      value: MAX_AUDIO_BYTES,
      configurable: true,
    });
    expect(getAudioFileError(file)).toBeNull();
    Object.defineProperty(file, "size", { value: MAX_AUDIO_BYTES + 1 });
    expect(getAudioFileError(file)).toBe(
      "Choose an audio file of 20 MB or less",
    );
  });
});
