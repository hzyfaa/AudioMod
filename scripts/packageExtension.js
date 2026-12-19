// Builds the zip that is uploaded to the Chrome Web Store:
//   npm run package:extension  ->  release/audiomod-<version>.zip
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const extension = join(root, "extension");

// Only these files ship, even if the working directory contains drafts.
const files = [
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
];

export function buildZip(outDir = join(root, "release"), source = extension) {
	const { version } = JSON.parse(readFileSync(join(source, "manifest.json"), "utf8"));
	const archive = resolve(outDir, `audiomod-${version}.zip`);
	mkdirSync(outDir, { recursive: true });

	// zip updates existing archives in place. Build a fresh one and only
	// replace the previous release after every required file was included.
	const temp = mkdtempSync(resolve(outDir, ".audiomod-"));
	try {
		const draft = join(temp, "extension.zip");
		// -X omits extra file attributes. -MM fails on missing or unreadable files.
		execFileSync("zip", ["-X", "-q", "-MM", draft, ...files], { cwd: source });
		renameSync(draft, archive);
		return archive;
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	console.log(buildZip());
}
