/**
 * Zrzut katalogu pozycji z repo do JSON — wejście dla `manage.py import_poses`.
 *
 * Idzie przez `poseToJSON`, nie przez `poseToSource`: generator kodu pomija
 * zera (ładnie w repo, stratnie w bazie — brak klucza to nie to samo co zero).
 *
 *   node scripts/dump-poses.mjs poses-dump.json
 */
import { writeFileSync } from 'node:fs';
import { POSES } from '../src/poses/index.js';
import { poseToJSON } from '../src/poses/schema.js';

const out = process.argv[2] ?? 'poses-dump.json';
writeFileSync(out, `${JSON.stringify(POSES.map(poseToJSON), null, 2)}\n`);
console.log(`${POSES.length} pozycji -> ${out}`);
