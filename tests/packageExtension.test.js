// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { buildZip } from "../scripts/packageExtension.js";

// What gets uploaded to the Chrome Web Store.

const out = mkdtempSync(join(tmpdir(), "audiomod-zip-"));
const zip = buildZip(out);
const files = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" })
	.split("\n")
	.filter((name) => name && !name.endsWith("/"))
	.sort();
const manifest = JSON.parse(readFileSync(resolve("extension/manifest.json"), "utf8"));

afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("the extension's zip", () => {
	it("holds exactly the files the extension runs on", () => {
		expect(files).toEqual(
			[
				"background.js",
				"emptyState.js",
				"eqCurve.js",
				"equalizer.js",
				"fonts/Inter-LICENSE.txt",
				"fonts/InterVariable.woff2",
				"icons/icon-128.png",
				"icons/icon-16.png",
				"icons/icon-32.png",
				"icons/icon-48.png",
				"manifest.json",
				"mediaController.js",
				"messages.js",
				"offscreen.html",
				"offscreen.js",
				"orb.js",
				"pageMediaFinder.js",
				"popup.css",
				"popup.html",
				"popup.js",
				"reverb.js",
				"volume.js",
			].sort(),
		);
	});

	it("is named after, and contains, the manifest's version", () => {
		expect(zip).toBe(join(out, `audiomod-${manifest.version}.zip`));
		const packed = execFileSync("unzip", ["-p", zip, "manifest.json"], { encoding: "utf8" });
		expect(JSON.parse(packed).version).toBe(manifest.version);
	});
});
