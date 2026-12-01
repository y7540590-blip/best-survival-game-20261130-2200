// Embervale — the entry program (Node 22, standard library only).
// It hands the game in: it copies game/ and screenshots/ from beside this file
// into the output directory and writes output/dossier.json with the vendored
// make.fun library, the summary the judge reads.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, from the competition's gate: the text budget shapes
// the dossier's bytes; the rest refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn() {
  if (!existsSync(join(repoRoot, 'game'))) {
    console.error('main.ts: game/ is missing next to main.ts — nothing to hand in.');
    process.exitCode = 1;
    return;
  }
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(join(repoRoot, 'screenshots'))) {
    cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  }
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outDir, caps);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(refusalSummary(outDir, err));
    process.exitCode = 1;
    return;
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`Embervale handed in: ${outDir}/dossier.json written (${dossier.length.toLocaleString('en-US')} bytes).`);
}

handIn();

// ---- What main.ts prints when buildDossier refuses -------------------------
// buildDossier stops at the first problem it meets, so this walker re-checks
// the same caps itself and lists every one, each with the path over it.

import { lstatSync, readdirSync, openSync, readSync, closeSync } from 'node:fs';
import { GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';

function refusalSummary(dir: string, err: Error): string {
  const problems: string[] = [];
  const fmt = (n: number) => n.toLocaleString('en-US');

  const walk = (root: string, rel: string, acc: { entries: number; bytes: number; paths: string[] }) => {
    let items;
    try {
      items = readdirSync(join(root, rel), { withFileTypes: true });
    } catch {
      problems.push(`dossier: ${root}/${rel || ''} cannot be read`);
      return;
    }
    for (const item of items) {
      const p = rel === '' ? item.name : `${rel}/${item.name}`;
      acc.entries++;
      if (Buffer.byteLength(p) > GAME_PATH_MAX_BYTES) acc.paths.push(p);
      const full = join(root, p);
      const st = lstatSync(full);
      if (st.isDirectory()) walk(root, p, acc);
      else if (st.isFile()) acc.bytes += st.size;
      else problems.push(`dossier: ${root}/${p} is a link or special file (plain files only)`);
    }
  };

  const gameAcc = { entries: 0, bytes: 0, paths: [] as string[] };
  if (!existsSync(join(dir, 'game'))) {
    problems.push('dossier: game/ is missing (it holds the static game files)');
  } else {
    walk(join(dir, 'game'), '', gameAcc);
    if (gameAcc.entries > caps.game_max_files) {
      problems.push(`dossier cap: game/ has ${fmt(gameAcc.entries)} files and directories (max ${fmt(caps.game_max_files)})`);
    }
    if (gameAcc.bytes > caps.game_max_bytes) {
      problems.push(`dossier cap: game/ files come to ${fmt(gameAcc.bytes)} bytes (max ${fmt(caps.game_max_bytes)})`);
    }
    for (const p of gameAcc.paths.slice(0, 5)) {
      problems.push(`dossier cap: game/${p} is a path over ${fmt(GAME_PATH_MAX_BYTES)} bytes`);
    }
    const indexSize = existsSync(join(dir, 'game', 'index.html'))
      ? lstatSync(join(dir, 'game', 'index.html')).size
      : -1;
    if (indexSize === -1) problems.push('dossier: game/index.html is missing (the page a browser opens)');
    else if (indexSize > INDEX_HTML_MAX_BYTES) {
      problems.push(`dossier cap: game/index.html is ${fmt(indexSize)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) {
    problems.push('dossier: screenshots/ is missing (it holds the game screenshots)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) {
      problems.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
      }
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > maxShotBytes) {
        problems.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(join(shotsDir, name), 'r');
      try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }

  if (problems.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${problems.length} reason${problems.length === 1 ? '' : 's'}):`,
    ...problems.map((p) => `  ${p}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
