import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const testsDir = path.join(repoRoot, 'tests');

function resolveEsbuild() {
  const req = createRequire(path.join(repoRoot, 'package.json'));
  try {
    return req('esbuild');
  } catch {
    const fallback = path.join(repoRoot, 'node_modules', 'esbuild', 'lib', 'main.js');
    return req(fallback);
  }
}

function collectTestFiles(args) {
  if (args.length > 0) {
    return args.map((arg) => path.resolve(repoRoot, arg));
  }
  if (!fs.existsSync(testsDir)) {
    return [];
  }
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && /\.test\.(ts|mts|js|mjs)$/.test(entry.name)) {
        files.push(fullPath);
      }
    }
  };
  walk(testsDir);
  files.sort();
  return files;
}

async function main() {
  const testFiles = collectTestFiles(process.argv.slice(2));
  if (testFiles.length === 0) {
    console.error('[run-tests] No test files found under tests/');
    process.exit(1);
  }

  const esbuild = resolveEsbuild();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mrw-tests-'));

  try {
    const compiledFiles = [];
    for (const entryFile of testFiles) {
      const rel = path.relative(testsDir, entryFile);
      const safeBase = rel.replace(/[/\\]/g, '__').replace(/\.[^.]+$/, '.mjs');
      const outFile = path.join(tempDir, safeBase);

      await esbuild.build({
        entryPoints: [entryFile],
        outfile: outFile,
        bundle: true,
        platform: 'node',
        format: 'esm',
        target: 'node24',
        sourcemap: 'inline',
        packages: 'external',
        logLevel: 'silent',
        alias: {
          '@mini-realm-wars/core': path.join(repoRoot, 'packages', 'core', 'src', 'index.ts'),
        },
      });
      compiledFiles.push(outFile);
    }

    const res = spawnSync(process.execPath, ['--test', ...compiledFiles], {
      cwd: repoRoot,
      stdio: 'inherit',
      env: {
        ...process.env,
        MRW_REPO_ROOT: repoRoot,
      },
    });

    if (res.error) {
      throw res.error;
    }
    process.exitCode = res.status ?? 1;
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[run-tests] Fatal error:', err);
  process.exit(1);
});
