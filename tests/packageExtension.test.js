// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
	cpSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { buildZip } from "../scripts/packageExtension.js";

// What gets uploaded to the Chrome Web Store.

const out = mkdtempSync(join(tmpdir(), "audiomod-zip-"));
const zip = buildZip(out);
const manifest = JSON.parse(readFileSync(resolve("extension/manifest.json"), "utf8"));

function entries(archive) {
	return execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" })
		.trim()
		.split("\n")
		.sort();
}

function fixture() {
	const dir = mkdtempSync(join(out, "fixture-"));
	const source = join(dir, "extension");
	cpSync("extension", source, { recursive: true });
	return { dir, source };
}

afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("the extension's zip", () => {
	it("holds exactly the files the extension runs on", () => {
		// A new runtime module needs an entry in the packaging list.
		const runtime = readdirSync("extension").filter((name) =>
			/^[^.].*\.(js|html|css)$/.test(name),
		);
		expect(entries(zip)).toEqual([
			...runtime,
			"manifest.json",
			...Object.values(manifest.icons),
			"fonts/Inter-LICENSE.txt",
			"fonts/InterVariable.woff2",
		].sort());
	});

	it("is named after, and contains, the manifest's version", () => {
		expect(zip).toBe(join(out, `audiomod-${manifest.version}.zip`));
		const packed = execFileSync("unzip", ["-p", zip, "manifest.json"], { encoding: "utf8" });
		expect(JSON.parse(packed)).toEqual(manifest);
	});

	it("ignores scratch scripts and unrelated assets even when packaging directly", () => {
		const { dir, source } = fixture();
		for (const file of ["debug.js", "icons/draft.png", "fonts/notes.txt"]) {
			writeFileSync(join(source, file), "local only");
		}
		const archive = buildZip(dir, source);
		expect(entries(archive)).toEqual(entries(zip));
	});

	it("fails on missing files and preserves the previous archive", () => {
		const { dir, source } = fixture();
		const archive = buildZip(dir, source);
		const before = readFileSync(archive);
		rmSync(join(source, "popup.js"));

		expect(() => buildZip(dir, source)).toThrow();
		expect(readFileSync(archive).equals(before)).toBe(true);
	});
});
