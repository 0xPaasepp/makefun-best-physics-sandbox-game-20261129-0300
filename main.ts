// TUMBLEWORKS — hand-in program.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json there with buildDossier, the kit's
// library. It runs twice in the grader and both runs must write the same
// bytes, so the copy is done in sorted order and nothing about the run
// (time, random values, environment) leaks into the output.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { buildDossier } from './vendor/makefun-game.ts';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The repository root: the directory this file lives in. The grader runs
// it from the repo root, but resolving from the file itself also works
// when it is run from anywhere else.
const REPO_ROOT = dirname(fileURLToPath(import.meta.url));

// The output directory: MAKEFUN_OUTPUT_DIR outside the grader, /output
// inside it.
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The dossier caps the gate uses for this bounty.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

// Copy a directory tree into the output, entries in sorted order so the
// result does not depend on the filesystem's listing order.
function copyTreeSorted(source, target) {
  mkdirSync(target, { recursive: true });
  const entries = readdirSync(source, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    const from = join(source, entry.name);
    const to = join(target, entry.name);
    if (entry.isDirectory()) {
      copyTreeSorted(from, to);
    } else if (entry.isFile()) {
      cpSync(from, to);
    } else {
      throw new Error(`refusing to copy a non-file entry: ${from}`);
    }
  }
}

function main() {
  const gameDir = join(REPO_ROOT, 'game');
  const shotsDir = join(REPO_ROOT, 'screenshots');
  if (!existsSync(gameDir)) {
    throw new Error(`game/ not found next to main.ts in ${REPO_ROOT}`);
  }
  if (!existsSync(shotsDir)) {
    throw new Error(`screenshots/ not found next to main.ts in ${REPO_ROOT}`);
  }
  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyTreeSorted(gameDir, join(OUTPUT_DIR, 'game'));
  copyTreeSorted(shotsDir, join(OUTPUT_DIR, 'screenshots'));
  const dossier = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);
  console.log(`wrote ${OUTPUT_DIR} (dossier ${dossier.length} bytes)`);
}

main();
