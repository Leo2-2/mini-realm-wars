import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  base: process.env.VITE_BASE_PATH ?? (command === 'build' ? './' : '/'),
  server: {
    host: true,
    port: 5175,
    strictPort: true,
  },
}));
