// Ember Canyon — Sunset Ring Race: dossier builder.
// Copies the playable game and its screenshots into the output directory and
// writes dossier.json beside them with the vendored make.fun library, so the
// dossier the gate rebuilds matches this one byte for byte.
// Run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { copyFileSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || join(root, 'out');

function walk(dir: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) found.push(...walk(full));
    else found.push(full);
  }
  return found;
}

function copyTree(from: string, to: string): number {
  let copied = 0;
  for (const file of walk(from)) {
    const dest = join(to, relative(from, file));
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(file, dest);
    copied++;
  }
  return copied;
}

mkdirSync(outDir, { recursive: true });
const gameCount = copyTree(join(root, 'game'), join(outDir, 'game'));
const shotCount = copyTree(join(root, 'screenshots'), join(outDir, 'screenshots'));
if (shotCount < 3 || shotCount > 4) throw new Error(`need 3-4 screenshots, found ${shotCount}`);

// The competition's dossier caps: four screenshots, each at most 256 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
console.log(`Ember Canyon: ${gameCount} game files, ${shotCount} screenshots, ` +
            `dossier.json written to ${outDir}`);
