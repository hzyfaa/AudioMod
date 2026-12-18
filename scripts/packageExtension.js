// Builds the zip that is uploaded to the Chrome Web Store:
//   npm run package:extension  ->  release/audiomod-<version>.zip
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "extension");

// An allowlist, so nothing else in the folder can end up in the store.
function packagedFiles() {
	const top = readdirSync(source).filter(
		(name) => name === "manifest.json" || /^[^.].*\.(js|html|css)$/.test(name),
	);
	const inFolders = ["fonts", "icons"].flatMap((folder) =>
		readdirSync(join(source, folder))
			.filter((name) => !name.startsWith("."))
			.map((name) => `${folder}/${name}`),
	);
	return [...top, ...inFolders].sort();
}

export function buildZip(outDir = join(root, "release")) {
	const { version } = JSON.parse(readFileSync(join(source, "manifest.json"), "utf8"));
	const zip = join(outDir, `audiomod-${version}.zip`);
	mkdirSync(outDir, { recursive: true });
	// zip adds to an existing archive, so start from none.
	rmSync(zip, { force: true });
	// -X leaves out macOS file attributes.
	execFileSync("zip", ["-X", "-q", zip, ...packagedFiles()], { cwd: source });
	return zip;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	console.log(buildZip());
}
