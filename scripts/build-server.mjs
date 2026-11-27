import { build } from 'esbuild';
await build({
  entryPoints: ['server.ts'], outfile: 'build/server.mjs',
  bundle: true, platform: 'node', target: 'node22', format: 'esm',
  packages: 'external', sourcemap: false,
});
