import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');
const coreSrcDir = path.resolve(repoRoot, 'packages/core/src');
function normalizeFsPath(filePath: string): string {
  const posix = filePath.replace(/\\/g, '/');
  return process.platform === 'win32' ? posix.toLowerCase() : posix;
}

const devUiFile = normalizeFsPath(path.resolve(repoRoot, 'src/game/devUI.ts'));

const DEV_UI_CORE_IMPORTS = new Set([
  './affixes',
  './maps',
  './relics',
  './runTypes',
  './spells',
  './types',
]);

function devToolsPlugin(command: 'serve' | 'build'): Plugin {
  const DEV_UI_STUB_ID = '\0mini-realm-wars-empty-dev-ui';
  const DEV_CSS_STUB_ID = '\0mini-realm-wars-empty-dev-css';

  return {
    name: 'mini-realm-wars-devtools-guard',
    enforce: 'pre',
    resolveId(source, importer) {
      const normSource = source.replace(/\\/g, '/');
      if (command === 'build') {
        if (normSource.endsWith('/devUI.ts') || normSource.endsWith('/devUI') || normSource === 'devUI.ts') {
          return DEV_UI_STUB_ID;
        }
        if (normSource.endsWith('/styles/dev.css') || normSource === '@mini-realm-wars/core/styles/dev.css') {
          return DEV_CSS_STUB_ID;
        }
        return null;
      }

      if (importer && normalizeFsPath(importer) === devUiFile && DEV_UI_CORE_IMPORTS.has(source)) {
        return path.resolve(coreSrcDir, `${source.slice(2)}.ts`);
      }
      return null;
    },
    load(id) {
      if (command === 'build') {
        if (id === DEV_UI_STUB_ID || normalizeFsPath(id) === devUiFile) {
          return 'export const DevToolsUI = null;';
        }
        if (id === DEV_CSS_STUB_ID) {
          return '';
        }
      }
      return null;
    },
  };
}

export default defineConfig(({ command }) => ({
  base: process.env.VITE_BASE_PATH || './',
  server: {
    host: true,
    port: 5176,
    strictPort: true,
    fs: {
      allow: [repoRoot],
    },
  },
  resolve: {
    alias: [
      {
        find: /^@mini-realm-wars\/core\/styles\/(.*)$/,
        replacement: `${path.resolve(coreSrcDir, 'styles').replace(/\\/g, '/')}/$1`,
      },
      {
        find: /^@mini-realm-wars\/core\/(.*)$/,
        replacement: `${coreSrcDir.replace(/\\/g, '/')}/$1`,
      },
      {
        find: '@mini-realm-wars/core',
        replacement: path.resolve(coreSrcDir, 'index.ts'),
      },
    ],
  },
  plugins: [devToolsPlugin(command)],
}));
