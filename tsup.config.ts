import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs'],
  target: 'node18',
  outDir: 'dist',
  clean: true,
  minify: false,
  sourcemap: true,
  dts: false,
  bundle: true,
  splitting: false,
  banner: {
    js: '#!/usr/bin/env node\n',
  },
  onSuccess: 'chmod +x dist/index.js',
  noExternal: [
    // Bundle all dependencies for a clean single-file CLI
    'chalk',
    'commander',
    'execa', 
    'inquirer',
    'ora'
  ],
});
