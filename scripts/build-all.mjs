import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function runStep(args, extraEnv = {}) {
  const res = spawnSync(npmCmd, args, {
    cwd: repoRoot,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      ...extraEnv,
    },
  });
  if (res.error) {
    console.error(`[build-all] Failed to run ${npmCmd} ${args.join(' ')}:`, res.error);
    process.exit(1);
  }
  if (typeof res.status === 'number' && res.status !== 0) {
    process.exit(res.status);
  }
}

function normalizeTrailingSlash(value) {
  return value.endsWith('/') ? value : `${value}/`;
}

export function main() {
  const rawBase = process.env.VITE_BASE_PATH?.trim() || '';
  const isRelativeRoot = !rawBase || rawBase === '.' || rawBase === './';
  const pcBase = isRelativeRoot ? './' : normalizeTrailingSlash(rawBase);
  const mobileBase = isRelativeRoot ? './' : `${normalizeTrailingSlash(rawBase)}mobile/`;

  console.log(`[build-all] Building PC app (VITE_BASE_PATH=${pcBase})...`);
  runStep(['--workspace=@mini-realm-wars/pc', 'run', 'build'], {
    VITE_BASE_PATH: pcBase,
  });

  console.log(`[build-all] Building Mobile app (VITE_BASE_PATH=${mobileBase})...`);
  runStep(['--workspace=@mini-realm-wars/mobile', 'run', 'build'], {
    VITE_BASE_PATH: mobileBase,
  });

  const pcDist = path.join(repoRoot, 'apps', 'pc', 'dist');
  const mobileDist = path.join(repoRoot, 'apps', 'mobile', 'dist');
  const rootDist = path.join(repoRoot, 'dist');

  if (!fs.existsSync(pcDist)) {
    console.error(`[build-all] Missing PC build output: ${pcDist}`);
    process.exit(1);
  }
  if (!fs.existsSync(mobileDist)) {
    console.error(`[build-all] Missing Mobile build output: ${mobileDist}`);
    process.exit(1);
  }

  fs.rmSync(rootDist, { recursive: true, force: true });
  fs.cpSync(pcDist, rootDist, { recursive: true });
  fs.cpSync(mobileDist, path.join(rootDist, 'mobile'), { recursive: true });

  console.log('[build-all] Assembled ./dist/ (PC at ./dist/, Mobile at ./dist/mobile/).');
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntrypoint) {
  main();
}
