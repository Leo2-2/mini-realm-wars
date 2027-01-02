import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const sourceSpritesDir = path.join(repoRoot, 'packages', 'assets', 'sprites');
const sourceAudioDir = path.join(repoRoot, 'packages', 'assets', 'audio');

function parseTargets(argv) {
  const targets = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--target' && argv[i + 1]) {
      targets.push(...argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg.startsWith('--target=')) {
      targets.push(...arg.slice('--target='.length).split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg === '--targets' && argv[i + 1]) {
      targets.push(...argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg.startsWith('--targets=')) {
      targets.push(...arg.slice('--targets='.length).split(',').map((s) => s.trim()).filter(Boolean));
    }
  }
  return targets.length > 0 ? [...new Set(targets)] : ['pc', 'mobile'];
}

function walkFiles(dir, baseDir = dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, baseDir, results);
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, fullPath).split(path.sep).join('/');
      results.push({ rel, fullPath });
    }
  }
  return results;
}

function pruneEmptyDirs(dir, isRoot = true) {
  if (!fs.existsSync(dir)) return false;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let hasRemaining = false;
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const childNonEmpty = pruneEmptyDirs(fullPath, false);
      if (childNonEmpty) hasRemaining = true;
    } else {
      hasRemaining = true;
    }
  }
  if (!isRoot && !hasRemaining) {
    fs.rmdirSync(dir);
  }
  return hasRemaining;
}

function syncTargetDirectory(targetName, publicSubdir, sourceFilesMap, allowedExt) {
  const appDir = path.join(repoRoot, 'apps', targetName);
  if (!fs.existsSync(appDir)) {
    return { targetName, skipped: true, copied: 0, pruned: 0, total: 0 };
  }

  const destDir = path.join(appDir, 'public', publicSubdir);
  fs.mkdirSync(destDir, { recursive: true });

  let pruned = 0;
  for (const existing of walkFiles(destDir)) {
    const matchesExt = existing.rel.toLowerCase().endsWith(allowedExt);
    if (!matchesExt || !sourceFilesMap.has(existing.rel)) {
      fs.rmSync(existing.fullPath, { force: true });
      pruned++;
    }
  }
  pruneEmptyDirs(destDir, true);

  let copied = 0;
  for (const [rel, srcInfo] of sourceFilesMap.entries()) {
    const destPath = path.join(destDir, ...rel.split('/'));
    let needsCopy = true;
    if (fs.existsSync(destPath)) {
      const dstStat = fs.statSync(destPath);
      if (
        dstStat.size === srcInfo.stat.size &&
        Math.abs(dstStat.mtimeMs - srcInfo.stat.mtimeMs) <= 10
      ) {
        needsCopy = false;
      }
    }
    if (needsCopy) {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(srcInfo.fullPath, destPath);
      fs.utimesSync(destPath, srcInfo.stat.atime, srcInfo.stat.mtime);
      copied++;
    }
  }

  return { targetName, skipped: false, copied, pruned, total: sourceFilesMap.size };
}

function buildSourceMap(sourceDir, allowedExt, label) {
  const sourceEntries = walkFiles(sourceDir);
  const sourceMap = new Map();
  for (const item of sourceEntries) {
    if (!item.rel.toLowerCase().endsWith(allowedExt)) {
      if (label === 'sprites') {
        console.warn(`[sync-assets] Ignoring non-WebP file in canonical sprites: ${item.rel}`);
      }
      continue;
    }
    sourceMap.set(item.rel, {
      fullPath: item.fullPath,
      stat: fs.statSync(item.fullPath),
    });
  }
  return sourceMap;
}

export function main() {
  if (!fs.existsSync(sourceSpritesDir)) {
    console.error(`[sync-assets] Missing canonical sprites directory: ${sourceSpritesDir}`);
    process.exit(1);
  }

  const spriteMap = buildSourceMap(sourceSpritesDir, '.webp', 'sprites');
  const hasAudioDir = fs.existsSync(sourceAudioDir);
  const audioMap = hasAudioDir ? buildSourceMap(sourceAudioDir, '.mp3', 'audio') : new Map();

  const targets = parseTargets(process.argv.slice(2));
  for (const target of targets) {
    const res = syncTargetDirectory(target, 'sprites', spriteMap, '.webp');
    if (res.skipped) {
      console.log(`[sync-assets] Skipped apps/${res.targetName} (directory does not exist yet).`);
      continue;
    }
    console.log(
      `[sync-assets] apps/${res.targetName}/public/sprites: ${res.total} WebP ready (${res.copied} copied, ${res.pruned} pruned).`
    );

    if (hasAudioDir) {
      const audioRes = syncTargetDirectory(target, 'audio', audioMap, '.mp3');
      console.log(
        `[sync-assets] apps/${audioRes.targetName}/public/audio: ${audioRes.total} MP3 ready (${audioRes.copied} copied, ${audioRes.pruned} pruned).`
      );
    }
  }
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntrypoint) {
  main();
}
