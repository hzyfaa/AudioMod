import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The website shares the popup's colours and type (root DESIGN.md), not its
// layout. These checks read the files as text; the layout at 320 px and up is
// checked in the browser (docs/TESTING.md).

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const css = read("src/index.css");
const html = read("index.html");

// The "colors:" block of DESIGN.md's front matter, as { name: "#hex" }.
function designColors(): Record<string, string> {
  const block = read("DESIGN.md").match(/^colors:\n((?: {2}.+\n)+)/m)![1];
  return Object.fromEntries(
    [...block.matchAll(/^ {2}([\w-]+): "(#[0-9a-f]{6})"$/gim)].map(
      ([, name, hex]) => [name, hex.toLowerCase()],
    ),
  );
}

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(root, path)).isDirectory()
      ? sourceFiles(path)
      : /\.(ts|tsx)$/.test(name)
        ? [path]
        : [];
  });
}

describe("website stylesheet", () => {
  it("loads Inter from the extension's own font file", () => {
    const fontFaces = css.match(/@font-face\s*{[^}]*}/g) ?? [];
    const [fontFace = ""] = fontFaces;

    expect(fontFaces).toHaveLength(1);
    expect(fontFace).toMatch(/font-family:\s*"Inter"/);

    const [, file] = fontFace.match(/url\("([^"]+)"\)/)!;
    const fontPath = resolve(root, "src", file);

    expect(fontPath).toBe(join(root, "extension/fonts/InterVariable.woff2"));
    expect(existsSync(fontPath)).toBe(true);
  });

  it("loads nothing from the internet", () => {
    const imports = [...css.matchAll(/@import\s+"([^"]+)"/g)].map((m) => m[1]);

    expect(imports).toEqual(["tailwindcss"]);
    expect(css).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//);
    expect(html).not.toMatch(/(?:href|src)="(?:https?:)?\/\//);
  });

  it("defines every DESIGN.md colour as a CSS variable with the same value", () => {
    const colors = designColors();

    expect(Object.keys(colors).length).toBeGreaterThan(10);
    for (const [name, hex] of Object.entries(colors)) {
      const declared = css.match(
        new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`),
      );
      expect(declared?.[1].toLowerCase(), `--${name}`).toBe(hex);
    }
  });

  it("has no leftover shadcn theme: only the night palette", () => {
    expect(css).not.toMatch(
      /--(?:color-)?(?:background|foreground|primary|secondary|accent|muted|border|input|ring)\b|--radius|border-border/,
    );
  });

  it("has no warning colour (DESIGN.md: The No Warning Colour Rule)", () => {
    expect(css).not.toMatch(/--destructive/);
    for (const file of sourceFiles("src")) {
      expect(read(file), file).not.toMatch(/destructive/);
    }
  });
});

describe("website sliders (DESIGN.md \"Sliders\")", () => {
  it("draws the bar in every engine: Chromium and Safari, and Firefox", () => {
    for (const part of [
      "::-webkit-slider-runnable-track",
      "::-webkit-slider-thumb",
      "::-moz-range-track",
      "::-moz-range-thumb",
    ]) {
      expect(css, part).toContain(`.bar input[type="range"]${part}`);
    }
  });

  it("is easy to touch: 44 px tall on touch screens, and vertical swipes scroll", () => {
    // Every touch-screen block, wherever it is in the file.
    const coarse = [
      ...css.matchAll(/@media \(pointer: coarse\)\s*{([\s\S]*?)\n {2}}/g),
    ]
      .map((block) => block[1])
      .join("\n");

    expect(coarse).toMatch(/\.bar input\[type="range"\]\s*{[^}]*height:\s*44px/);
    expect(css).toMatch(/\.bar input\[type="range"\]\s*{[^}]*touch-action:\s*pan-y/);
  });
});

describe("website page", () => {
  it("has no pull-to-refresh", () => {
    expect(css).toMatch(/\n {2}html,\n {2}body\s*{[^}]*overscroll-behavior-y:\s*none/);
  });

  it("doesn't scroll while it is just the Choose button; pinch zoom still works", () => {
    const [, rule = ""] =
      css.match(/html:has\(\.choose-button\)[^{]*{([^}]*)}/) ?? [];

    expect(rule).toMatch(/overflow:\s*hidden/);
    expect(rule).toMatch(/touch-action:\s*pinch-zoom/);
  });

  it("reaches the screen edges on notched phones and colours the browser bar", () => {
    expect(html).toMatch(
      /<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/,
    );
    expect(html).toMatch(/<meta name="theme-color" content="#05050c"/);
  });
});
