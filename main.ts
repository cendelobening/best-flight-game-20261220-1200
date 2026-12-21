// Ember Canyon — Sunset Ring Race: dossier builder.
// Copies the playable game and its screenshots into the output directory and
// writes dossier.json (cover, images, source outline) beside them.
// Run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync,
         statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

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

function copyTree(from: string, to: string): string[] {
  const copied: string[] = [];
  for (const file of walk(from)) {
    const dest = join(to, relative(from, file));
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(file, dest);
    copied.push(file);
  }
  return copied;
}

mkdirSync(outDir, { recursive: true });
const gameFiles = copyTree(join(root, 'game'), join(outDir, 'game'));
const shotFiles = copyTree(join(root, 'screenshots'), join(outDir, 'screenshots')).sort();

const images = shotFiles
  .filter(f => ['.jpg', '.jpeg', '.png'].includes(extname(f).toLowerCase()))
  .map(file => {
    const bytes = readFileSync(file);
    return {
      base64: bytes.toString('base64'),
      media_type: extname(file).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg',
      name: relative(join(root, 'screenshots'), file),
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
  });

const sourceBytes = gameFiles.reduce((sum, f) => sum + statSync(f).size, 0);
const lines: string[] = [
  '## Game',
  '',
  'Ember Canyon — Sunset Ring Race. Chase a rival ghost plane through twelve',
  'glowing rings and cyan boost gates down a strata canyon at dusk, past a',
  'stone arch and waterfall, then land on lit runway 07. Chase and cockpit',
  'cameras, lit instruments, big HUD (altitude, speed, heading, compass,',
  'score, combo, timer, throttle, hull), course minimap, stall warning,',
  'wall-strike damage with respawn, particles, speed lines, synthesised audio.',
  'Keyboard and mouse, static files, no network requests.',
  '',
  `Source files: ${gameFiles.length} (${sourceBytes} bytes)`,
  'Vendored files: 0 (0 bytes)',
  'Assets: none',
  `Totals: ${gameFiles.length + 1} files and directories (${sourceBytes} bytes)`,
  '',
  '## Sources',
  '',
];
for (const file of gameFiles) {
  const rel = relative(root, file);
  const text = readFileSync(file, 'utf8');
  const lang = extname(file) === '.html' ? 'html' : 'javascript';
  lines.push(`### ${rel} (${text.split('\n').length} lines, ${statSync(file).size} bytes)`);
  lines.push('', '```' + lang, text, '```', '');
}
if (existsSync(join(root, 'README.md'))) {
  lines.push('## README', '', readFileSync(join(root, 'README.md'), 'utf8'));
}

const dossier = { cover: 0, images, schema: 'makefun/dossier/v1', text: lines.join('\n') };
writeFileSync(join(outDir, 'dossier.json'), JSON.stringify(dossier));
console.log(`Ember Canyon: game/, screenshots/ and dossier.json written to ${outDir}`);
