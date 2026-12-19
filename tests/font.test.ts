import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Inter is cut down to what the extension and the website use: Latin, and
// weights 400 to 500. Other scripts fall back to the system font.

const at = (path: string) => resolve(__dirname, "..", path);

describe("the Inter file", () => {
  it("is the subset, not the full 350 KB font", () => {
    expect(statSync(at("extension/fonts/InterVariable.woff2")).size).toBeLessThan(
      160 * 1024,
    );
  });

  it.each(["extension/popup.css", "src/index.css"])(
    "%s declares only the weights the file has",
    (path) => {
      const face = readFileSync(at(path), "utf8").match(/@font-face\s*{[^}]*}/)![0];
      expect(face).toMatch(/font-weight:\s*400 500;/);
    },
  );
});
