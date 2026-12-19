import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The popup's look comes from one plain stylesheet, extension/popup.css,
// whose values are the design tokens in the root DESIGN.md. These checks read
// the files as text; they cannot see how Chrome draws the popup.

// A string, not new URL(): jsdom replaces the URL class, which node:url rejects.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "/");
const read = (path) => readFileSync(`${root}${path}`, "utf8");

const css = read("extension/popup.css");

function popupDocument() {
	return new DOMParser().parseFromString(
		read("extension/popup.html"),
		"text/html",
	);
}

// The "colors:" block of DESIGN.md's front matter, as { name: "#hex" }.
function designColors() {
	const block = read("DESIGN.md").match(/^colors:\n((?: {2}.+\n)+)/m)[1];

	return Object.fromEntries(
		[...block.matchAll(/^ {2}([\w-]+): "(#[0-9a-f]{6})"$/gim)].map(
			([, name, hex]) => [name, hex.toLowerCase()],
		),
	);
}

describe("popup stylesheet", () => {
	it("is linked from the popup page", () => {
		const links = [
			...popupDocument().querySelectorAll('link[rel="stylesheet"]'),
		];

		expect(links.map((link) => link.getAttribute("href"))).toEqual([
			"popup.css",
		]);
	});

	it("loads Inter from a font file inside the extension", () => {
		const fontFaces = css.match(/@font-face\s*{[^}]*}/g) ?? [];

		expect(fontFaces).toHaveLength(1);
		expect(fontFaces[0]).toMatch(/font-family:\s*"Inter"/);

		const [, file] = fontFaces[0].match(/url\("([^"]+)"\)/);

		expect(file).toBe("fonts/InterVariable.woff2");
		expect(existsSync(`${root}extension/${file}`)).toBe(true);
		// The font's licence ships with it (SIL Open Font License).
		expect(existsSync(`${root}extension/fonts/Inter-LICENSE.txt`)).toBe(true);
	});

	it("loads nothing from the internet", () => {
		expect(css).not.toMatch(/@import/);
		expect(css).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//);

		const page = popupDocument();
		const remote = [...page.querySelectorAll("[href], [src]")]
			.map((element) => element.getAttribute("href") ?? element.getAttribute("src"))
			.filter((address) => /^(?:https?:)?\/\//.test(address));

		expect(remote).toEqual([]);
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

	it("writes colours only through the tokens declared in :root", () => {
		// Everything after the :root block: no hex, rgb() or hsl() literals.
		const rules = css.slice(css.indexOf("}", css.indexOf(":root")) + 1);
		const literals = rules
			.replace(/\/\*[\s\S]*?\*\//g, "")
			.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/gi);

		expect(literals).toBeNull();
		// The EQ fill's gradient takes its colour from the stylesheet too.
		expect(read("extension/popup.html")).not.toMatch(/stop-color=/);
	});

	it("gives each control group an edgeless pool of light", () => {
		const group = css.match(/(?:^|\n)\.group\s*{([^}]*)}/)?.[1] ?? "";

		expect(group).toMatch(/radial-gradient\(\s*ellipse 62% 64%/);
		expect(group).toMatch(/var\(--pool-indigo\) 22%/);
		expect(group).not.toMatch(/border(?!-radius:\s*0)|box-shadow|backdrop-filter/);
	});

	it("turns the reveal into 0.15 s fades under reduced motion", () => {
		// The @media block, up to the next top-level comment or block.
		const start = css.indexOf("@media (prefers-reduced-motion: reduce)");
		expect(start).toBeGreaterThan(-1);
		const block = css.slice(start, css.indexOf("\n}\n", start));

		// The orb doesn't rise or sink; the groups only fade.
		expect(block).toMatch(/\.orb-row[^{]*{[^}]*transition:\s*none/);
		const groups = block.match(/\.controls \.group\s*{([^}]*)}/)?.[1] ?? "";
		expect(groups).toMatch(/transition:\s*opacity 0\.15s/);
		expect(groups).not.toMatch(/filter|transform 0|cubic-bezier/);
		const offGroups =
			block.match(/data-ui="off"\] \.controls \.group\s*{([^}]*)}/)?.[1] ?? "";
		expect(offGroups).toMatch(/filter:\s*none/);
		expect(offGroups).toMatch(/transform:\s*none/);
	});

	it("drops the one-after-another delays under reduced motion", () => {
		// Each group's delay is set by .controls .group:nth-child(n), which
		// outranks a plain .controls .group; the reduced-motion rule has to
		// match at least that closely and come later to win.
		const start = css.indexOf("@media (prefers-reduced-motion: reduce)");
		const block = css.slice(start, css.indexOf("\n}\n", start));

		expect(block).toMatch(
			/\.controls \.group:nth-child\(n\)\s*{[^}]*transition-delay:\s*0s/,
		);
	});

	it("keeps the speed row sharp while its slider has keyboard focus", () => {
		// A message about a failed step leaves the slider usable; blurring it
		// would blur the focus ring too.
		expect(css).toMatch(/\.slider\.speed\[data-message\]:not\(:focus-within\) > \.bar/);
	});

	it("keeps the off popup within 600 px", () => {
		// The pill under the orb takes no room in the layout, and the hidden
		// groups' 14 px drift can't stretch the page while off.
		const message = css.match(/(?:^|\n)#orb-message\s*{([^}]*)}/)?.[1] ?? "";
		expect(message).toMatch(/position:\s*absolute/);

		const offControls =
			css.match(/#popup\[data-ui="off"\] \.controls\s*{([^}]*)}/)?.[1] ?? "";
		expect(offControls).toMatch(/overflow:\s*clip/);
	});

	it("keeps the off-state orb in view when Chrome zoom makes the popup short", () => {
		const start = css.indexOf("@media (max-height:");
		expect(start).toBeGreaterThan(-1);
		const block = css.slice(start, css.indexOf("\n}\n", start));

		// Centred in the visible height instead of 220 px down.
		expect(block).toMatch(
			/data-ui="off"\] \.orb-row\s*{[^}]*translateY\(max\(0px, calc\(50vh - 80px\)\)\)/,
		);
	});

	it("dims the unavailable orb without disabling it", () => {
		expect(css).toMatch(/#orb\[data-unavailable\] #orb-canvas\s*{[^}]*opacity:\s*0\.35/);
		expect(css).not.toMatch(/#orb:disabled/);
	});

	it("spaces the message pill from tokens", () => {
		const spacing = read("DESIGN.md").match(/^spacing:\n((?: {2}.+\n)+)/m)[1];
		expect(spacing).toMatch(/^ {2}pill-gap: "8px"$/m);
		expect(spacing).toMatch(/^ {2}message-gap: "22px"$/m);
		expect(css).toMatch(/--space-pill-gap:\s*8px;/);
		expect(css).toMatch(/--space-message:\s*22px;/);
		expect(css).toMatch(/--pill-padding:\s*8px 14px;/);

		const pill = css.match(/(?:^|\n)\.pill\s*{([^}]*)}/)[1];
		expect(pill).toMatch(/gap:\s*var\(--space-pill-gap\)/);
		expect(pill).toMatch(/padding:\s*var\(--pill-padding\)/);
		const message = css.match(/(?:^|\n)#orb-message\s*{([^}]*)}/)[1];
		expect(message).toMatch(/top:\s*calc\(100% \+ var\(--space-message\)\)/);
	});

	it("rounds the slider bars' focus ring like every other ring", () => {
		const range = css.match(/(?:^|\n)\.bar input\[type="range"\]\s*{([^}]*)}/)[1];
		expect(range).toMatch(/border-radius:\s*var\(--radius-focus\)/);
	});

	it("draws the empty part of a bar at white 16% (critique F14)", () => {
		expect(css).toMatch(/--track:\s*rgb\(255 255 255 \/ 0\.16\)/);
		expect(read("DESIGN.md")).toMatch(/\*\*Track\*\* \(white at 16%\)/);
	});

	it("names both EQ units once, in the note at the top right (critique F15)", () => {
		// The band labels stay bare numbers; the note says what the axes are.
		const labels = [...popupDocument().querySelectorAll(".eq-scale span")];
		expect(labels.map((label) => label.textContent)).toEqual([
			"60", "150", "400", "1k", "2.4k", "15k",
		]);
		expect(popupDocument().querySelector(".eq-range").textContent).toBe("Hz · ±12 dB");
	});

	it("fades the EQ fill from the curve's extremes to the 0 dB line (F16)", () => {
		const gradient = popupDocument().querySelector("#eq-fill-gradient");
		expect(gradient.getAttribute("gradientUnits")).toBe("userSpaceOnUse");
		// From +12 dB (y 12) to −12 dB (y 128), clear at 0 dB (y 70).
		expect([gradient.getAttribute("y1"), gradient.getAttribute("y2")]).toEqual(["12", "128"]);
		expect(
			[...gradient.querySelectorAll("stop")].map((stop) => [
				stop.getAttribute("offset"),
				stop.getAttribute("stop-opacity"),
			]),
		).toEqual([["0", "0.55"], ["0.5", "0"], ["1", "0.55"]]);
	});

	it("draws each control's reset as a small grey arrow (per-control reset)", () => {
		const reset = css.match(/(?:^|\n)\.control-reset\s*{([^}]*)}/)?.[1] ?? "";
		expect(reset).toMatch(/color:\s*var\(--caption-dusk\)/);
		expect(reset).toMatch(/width:\s*16px/);
		const icon = css.match(/(?:^|\n)\.control-reset svg\s*{([^}]*)}/)?.[1] ?? "";
		expect(icon).toMatch(/width:\s*10px/);
		// Hidden by visibility, not display: showing or hiding a display:none
		// box inside the EQ fieldset rebuilt the EQ sliders' layout in Chrome,
		// which ends a slider drag (it froze at ±1 dB and at each 0 crossing).
		const hidden = css.match(/(?:^|\n)\.control-reset\[hidden\]\s*{([^}]*)}/)?.[1] ?? "";
		expect(hidden).toMatch(/visibility:\s*hidden/);
		expect(hidden).not.toMatch(/display:\s*none/);
	});

	it("puts the EQ reset right after the Equalizer title, outside the legend", () => {
		const doc = popupDocument();
		const reset = doc.querySelector("#eq-reset");
		// Outside the legend, so the group's name stays "Equalizer".
		expect(reset.closest("legend")).toBeNull();
		expect(reset.previousElementSibling.tagName).toBe("LEGEND");
		expect(doc.querySelector("legend").textContent.trim()).toBe("Equalizer");
	});

	it("puts the speed, reverb and volume resets right after their labels", () => {
		const doc = popupDocument();
		for (const name of ["speed", "reverb", "volume"]) {
			const reset = doc.querySelector(`#${name}-reset`);
			expect(reset.parentElement.classList.contains("label-start"), name).toBe(true);
			expect(reset.previousElementSibling.getAttribute("for"), name).toBe(name);
		}
		// Volume's label cell is wide enough for "Volume" and its arrow.
		expect(css).toMatch(/grid-template-columns:\s*68px 1fr 38px/);
	});

	it("sits each arrow's base on its label's baseline", () => {
		const start = css.match(/(?:^|\n)\.label-start\s*{([^}]*)}/)?.[1] ?? "";
		expect(start).toMatch(/align-items:\s*baseline/);
		const reset = css.match(/(?:^|\n)\.control-reset\s*{([^}]*)}/)?.[1] ?? "";
		expect(reset).toMatch(/align-items:\s*flex-end/);
		// The icon's box ends where the drawing ends, so its base is the arrow's.
		const icon = popupDocument().querySelector("#speed-reset svg");
		expect(icon.getAttribute("viewBox")).toBe("0 0 16 14.5");
	});

	it("sizes the popup to a fixed 360 × 600 px", () => {
		const body = css.match(/(?:^|\n)body\s*{([^}]*)}/)?.[1] ?? "";

		expect(body).toMatch(/(?:^|;|\s)width:\s*360px/);
		expect(body).toMatch(/(?:^|;|\s)height:\s*600px/);
	});
});
