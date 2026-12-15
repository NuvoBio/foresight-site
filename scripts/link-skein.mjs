// Point the site at a skein checkout without copying anything.
// Creates static/skein/kg -> <SKEIN_DIR>/data/processed/kg and
//         static/skein/reports -> <SKEIN_DIR>/reports
// so `npm run dev` serves the pipeline's current outputs (refresh after a rerun) and
// `npm run build` ships them as they are. Only those two folders are linked, never the
// skein root (it holds .env and the source stores).
// SKEIN_DIR defaults to ../skein next to this site. Runs before dev and build.
// When skein lacks a folder's key file (kg.sqlite, predictions/), for example in the GitHub Pages build,
// which has no skein checkout, the committed copy in static/skein-snapshot/<name> is linked instead.
import { existsSync, lstatSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPredictionIndex } from './skein-index.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skein = resolve(root, process.env.SKEIN_DIR ?? '../skein');
const links = {
	kg: 'data/processed/kg',
	reports: 'reports'
};

const dest = resolve(root, 'static/skein');
const snapshot = resolve(root, 'static/skein-snapshot');
mkdirSync(dest, { recursive: true });
/** @type {Record<string, string>} */
const used = {};
/** the file each folder must hold to count as present */
const key = { kg: 'kg.sqlite', reports: 'predictions' };
for (const [name, rel] of Object.entries(links)) {
	const link = resolve(dest, name);
	let target = resolve(skein, rel);
	const fallback = resolve(snapshot, name);
	if (!existsSync(resolve(target, key[name])) && existsSync(resolve(fallback, key[name]))) {
		console.warn(`[skein] ${resolve(target, key[name])} not found; using the snapshot in static/skein-snapshot/${name}`);
		target = fallback;
	}
	try {
		if (lstatSync(link)) rmSync(link, { recursive: true, force: true });
	} catch {
		// nothing there yet
	}
	if (!existsSync(target)) {
		console.warn(`[skein] ${target} not found; /kg will have no data (set SKEIN_DIR)`);
		continue;
	}
	symlinkSync(target, link, 'dir');
	used[name] = target;
	console.log(`[skein] static/skein/${name} -> ${target}`);
}

// prediction runs for the explorer (served live by vite.config.ts during dev)
const index = buildPredictionIndex(used.reports ?? resolve(skein, links.reports));
writeFileSync(resolve(dest, 'predictions-index.json'), JSON.stringify(index, null, 1) + '\n');
console.log(`[skein] predictions-index.json: ${index.runs.length} prediction run(s)`);
