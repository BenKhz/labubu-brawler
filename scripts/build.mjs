// Bundles packages/game into a single minified ESM file (engine inlined).
//   node scripts/build.mjs          build
//   node scripts/build.mjs --serve  build + watch + serve the demo
import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const pkg = 'packages/game';
const outdir = `${pkg}/dist`;
mkdirSync(outdir, { recursive: true });

const options = {
  entryPoints: {
    'labubu-brawler': `${pkg}/src/index.js`,
    element: `${pkg}/src/element.js`,
  },
  outdir,
  bundle: true,
  format: 'esm',
  minify: true,
  target: 'es2020',
  legalComments: 'none',
  logLevel: 'info',
};

copyFileSync(`${pkg}/src/labubu-brawler.d.ts`, `${outdir}/labubu-brawler.d.ts`);

if (process.argv.includes('--serve')) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: '.', port: 8123 });
  console.log(`\n  Demo: http://localhost:${port}/demo/\n`);
} else {
  await esbuild.build(options);
  for (const f of ['labubu-brawler.js', 'element.js']) {
    const buf = readFileSync(`${outdir}/${f}`);
    console.log(`${f}: ${(buf.length / 1024).toFixed(1)} KB min, ${(gzipSync(buf).length / 1024).toFixed(1)} KB gzip`);
  }
}
