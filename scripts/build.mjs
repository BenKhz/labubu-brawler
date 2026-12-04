// Bundles each game package into minified ESM files (engine inlined).
//   node scripts/build.mjs          build every game
//   node scripts/build.mjs --serve  build + watch + serve the demos
import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

// One entry per game package: `name` is the main bundle / .d.ts file name.
const GAMES = [
  { pkg: 'packages/game', name: 'labubu-brawler' },
  // splitting: online play (Trystero) is a lazy chunk, only fetched when someone goes online
  { pkg: 'packages/snowed-earth', name: 'snowed-earth', splitting: true },
];

const configs = GAMES.map(({ pkg, name, splitting = false }) => {
  const outdir = `${pkg}/dist`;
  rmSync(`${outdir}/chunks`, { recursive: true, force: true }); // chunk names are content-hashed
  mkdirSync(outdir, { recursive: true });
  copyFileSync(`${pkg}/src/${name}.d.ts`, `${outdir}/${name}.d.ts`);
  return {
    name,
    outdir,
    options: {
      entryPoints: { [name]: `${pkg}/src/index.js`, element: `${pkg}/src/element.js` },
      outdir,
      bundle: true,
      splitting,
      chunkNames: 'chunks/[name]-[hash]',
      format: 'esm',
      minify: true,
      target: 'es2020',
      legalComments: 'none',
      // e.g. __SNOWED_VERSION__ for snowed-earth: the package.json version, shown in-game
      define: { [`__${name.split('-')[0].toUpperCase()}_VERSION__`]: JSON.stringify(JSON.parse(readFileSync(`${pkg}/package.json`, 'utf8')).version) },
      logLevel: 'info',
    },
  };
});

if (process.argv.includes('--serve')) {
  const contexts = await Promise.all(configs.map((c) => esbuild.context(c.options)));
  await Promise.all(contexts.map((c) => c.watch()));
  const { port } = await contexts[0].serve({ servedir: '.', port: 8123 });
  console.log(`\n  Labubu Brawler: http://localhost:${port}/demo/`);
  console.log(`  SnowedEarth:    http://localhost:${port}/demo/snowed-earth.html\n`);
} else {
  for (const c of configs) {
    await esbuild.build(c.options);
    const chunks = c.options.splitting ? readdirSync(`${c.outdir}/chunks`).map((f) => `chunks/${f}`) : [];
    for (const f of [`${c.name}.js`, 'element.js', ...chunks]) {
      const buf = readFileSync(`${c.outdir}/${f}`);
      console.log(`${c.name}/${f}: ${(buf.length / 1024).toFixed(1)} KB min, ${(gzipSync(buf).length / 1024).toFixed(1)} KB gzip`);
    }
  }
}
