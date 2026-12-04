// Hand-in script for this make.fun browser-game entry (Node 22, stdlib only).
// It stages the playable game/ and screenshots/ folders into the output directory,
// then generates dossier.json using the vendored make.fun dossier builder.
//
// The game itself lives under game/ as static files (open via a static server).
// Screenshots live under screenshots/ (first by name is the cover).
//
// Local run (outside the grader container):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve locally:
//   node serve.ts  (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const baseDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(baseDir, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(baseDir, 'screenshots'))) {
  cpSync(join(baseDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// Scorer gate caps (reference/gate.json). Only text_max_bytes affects dossier content;
// the rest mirror limits the scorer enforces so we fail locally with a clear report.
const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossierBytes = buildDossier(outputDir, dossierCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at the first refusal; enumerate all refusals for a helpful local report.
  console.error(formatRefusalReport(outputDir, 'game', dossierCaps, err));
  process.exitCode = 1;
}

// ---- refusal reporting helpers (same contract as the kit's main.ts) ----

/**
 * Collect every refusal buildDossier would make for `dir` under `caps`.
 * buildDossier stops at the first issue; this walks the same inputs to report them all.
 * `rootName` is the handed-in content root ("game" or "app").
 */
function collectDossierRefusals(dir: string, rootName: 'game' | 'app', caps: DossierCaps): string[] {
  const issues: string[] = [];
  const fmt = (value: number): string => value.toLocaleString('en-US');

  const capValue = (kind: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${rootName}_${kind}`];

  const isDir = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };

  const safeReadDir = (path: string, label: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      issues.push(`dossier: ${label} cannot be read`);
      return [];
    }
  };

  // Walk the handed-in tree like buildDossier does: count every entry, sum file bytes.
  const rootPath = join(dir, rootName);
  const maxEntries = capValue('max_files') ?? Infinity;
  const maxTotalBytes = capValue('max_bytes') ?? Infinity;
  const maxPathBytes = capValue('path_max_bytes') ?? GAME_PATH_MAX_BYTES;

  if (!isDir(rootPath)) {
    issues.push(`dossier: ${rootName}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  } else {
    const files: { relPath: string; bytes: number }[] = [];
    const dirs: string[] = [];
    const overlongPaths: string[] = [];
    const topLevelCounts = new Map<string, number>();
    let entryCount = 0;
    const pending: string[] = [''];

    while (pending.length > 0) {
      const relDir = pending.pop()!;
      const absDir = relDir === '' ? rootPath : join(rootPath, relDir);
      const label = relDir === '' ? `${rootName}/` : `${rootName}/${relDir}/`;

      for (const entry of safeReadDir(absDir, label)) {
        const relPath = relDir === '' ? entry.name : `${relDir}/${entry.name}`;
        const pathBytes = Buffer.byteLength(relPath);

        if (pathBytes > maxPathBytes) {
          overlongPaths.push(`dossier cap: ${rootName}/${relPath} is a path of ${fmt(pathBytes)} bytes (max ${fmt(maxPathBytes)})`);
        }

        entryCount++;
        const topName = relPath.split('/')[0]!;
        const stat = lstatSync(join(rootPath, relPath));

        if (stat.isDirectory()) {
          dirs.push(relPath);
          pending.push(relPath);
        } else if (stat.isFile()) {
          files.push({ relPath, bytes: stat.size });
        } else {
          issues.push(`dossier: ${rootName}/${relPath} is a symbolic link or special file (${rootName}/ holds plain files and directories only)`);
        }

        if (relDir !== '') {
          topLevelCounts.set(topName, (topLevelCounts.get(topName) ?? 0) + 1);
        }
      }
    }

    issues.push(...overlongPaths.slice(0, 5));
    if (overlongPaths.length > 5) {
      issues.push(`dossier cap: ... and ${fmt(overlongPaths.length - 5)} more paths under ${rootName}/ over ${fmt(maxPathBytes)} bytes`);
    }

    if (entryCount > maxEntries) {
      const busiest = [...topLevelCounts]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name, count]) => `${rootName}/${name}/ (${fmt(count)})`);
      const detail = busiest.length > 0 ? `; the most in ${busiest.join(', ')}` : '';
      issues.push(`dossier cap: ${rootName}/ has ${fmt(entryCount)} files and directories (max ${fmt(maxEntries)})${detail}`);
    }

    const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
    if (totalBytes > maxTotalBytes) {
      const largest = [...files]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((file) => `${rootName}/${file.relPath} (${fmt(file.bytes)} bytes)`);
      issues.push(`dossier cap: ${rootName}/'s files come to ${fmt(totalBytes)} bytes (max ${fmt(maxTotalBytes)}); the largest: ${largest.join(', ')}`);
    }

    const indexEntry = files.find((file) => file.relPath === 'index.html');
    if (dirs.includes('index.html')) {
      issues.push(`dossier: ${rootName}/index.html is a directory, not the page`);
    } else if (indexEntry === undefined) {
      issues.push(`dossier: ${rootName}/index.html is missing (the page a browser opens, at ${rootName}/'s root)`);
    } else if (indexEntry.bytes > INDEX_HTML_MAX_BYTES) {
      issues.push(`dossier cap: ${rootName}/index.html is ${fmt(indexEntry.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  // Validate screenshots/ (plain image files, sorted by name, as buildDossier reads them).
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);

  if (!isDir(shotsDir)) {
    issues.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shotNames = safeReadDir(shotsDir, 'screenshots/')
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();

    if (shotNames.length === 0) {
      issues.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    }
    if (shotNames.length > maxShots) {
      issues.push(`dossier cap: screenshots/ has ${fmt(shotNames.length)} files (max ${fmt(maxShots)}): ${shotNames.join(', ')}`);
    }

    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shotNames) {
      const shotPath = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        issues.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }

      const size = lstatSync(shotPath).size;
      if (size > maxShotBytes) {
        issues.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
      }

      const header = Buffer.alloc(8);
      const fd = openSync(shotPath, 'r');
      try {
        readSync(fd, header, 0, 8, 0);
      } finally {
        closeSync(fd);
      }

      const isPng = header.equals(pngMagic);
      const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
      if (!isPng && !isJpeg) {
        issues.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }

  return issues;
}

/** Format the stderr report printed when buildDossier refuses the entry. */
function formatRefusalReport(dir: string, rootName: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let reasons: string[] = [];
  try {
    reasons = collectDossierRefusals(dir, rootName, caps);
  } catch {
    // If the tree changed mid-walk, fall back to buildDossier's own error below.
  }

  if (reasons.length === 0) {
    return `main.ts: no dossier.json written: ${err.message}`;
  }

  const countLabel = reasons.length === 1 ? '1 reason' : `${reasons.length} reasons`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${countLabel}):`,
    ...reasons.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
