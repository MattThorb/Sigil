// Launcher for scripts/food-tool.ts: bundles it (and the app's food code) with esbuild, then runs it.
// Usage: node scripts/food-tool.mjs <command> [args]   (see food-tool.ts for the commands)
import { buildSync } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'node_modules', '.cache', 'sigil-food-tool.cjs');
mkdirSync(dirname(out), { recursive: true });
buildSync({
  entryPoints: [join(here, 'food-tool.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: out,
  logLevel: 'error',
});
const r = spawnSync(process.execPath, [out, ...process.argv.slice(2)], { stdio: 'inherit', cwd: join(here, '..') });
process.exit(r.status ?? 1);
