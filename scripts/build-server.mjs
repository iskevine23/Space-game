/**
 * Bundles the pure game core into an ES module the Node server can import,
 * so team play runs exactly the same rules as solo play.
 */
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

await build({
  entryPoints: [path.join(root, 'src/core/index.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  outfile: path.join(root, 'server/game.bundle.mjs'),
  logLevel: 'info',
});
