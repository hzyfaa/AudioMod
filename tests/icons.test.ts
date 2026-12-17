import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The sphere icon, everywhere it is used: the extension, the browser tab, the
// iPhone home screen and the system's media controls.

const read = (path: string) => readFileSync(resolve(__dirname, "..", path));
/** Width and height from a PNG's header. */
function pngSize(path: string) {
  const file = read(path);
  expect(file.subarray(1, 4).toString()).toBe("PNG");
  return [file.readUInt32BE(16), file.readUInt32BE(20)];
}

describe("extension icons", () => {
  const manifest = JSON.parse(read("extension/manifest.json").toString());

  it.each([16, 32, 48, 128])("has a %i px icon of that size", (size) => {
    const path = manifest.icons?.[size];
    expect(path).toBe(`icons/icon-${size}.png`);
    expect(pngSize(`extension/${path}`)).toEqual([size, size]);
  });

  it.each([16, 32])("shows the %i px icon in the toolbar", (size) => {
    expect(manifest.action.default_icon?.[size]).toBe(`icons/icon-${size}.png`);
  });
});

describe("website icons", () => {
  const html = read("index.html").toString();

  it("has a favicon, and no longer asks for Vite's", () => {
    expect(html).toContain('href="/favicon-32.png"');
    expect(html).not.toContain("vite.svg");
    expect(pngSize("public/favicon-32.png")).toEqual([32, 32]);
  });

  it("has a home-screen icon for iPhone", () => {
    expect(html).toContain('rel="apple-touch-icon" href="/apple-touch-icon.png"');
    expect(pngSize("public/apple-touch-icon.png")).toEqual([180, 180]);
  });

  it("has the picture for the media controls", () => {
    expect(pngSize("public/artwork-512.png")).toEqual([512, 512]);
  });
});
