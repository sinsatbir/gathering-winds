import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, existsSync } from 'node:fs';

// a short mark of each picture's contents, added to its address (see src/teximg.js)
const texv = {};
for (const c of readdirSync('public/data')) {
  const d = `public/data/${c}/textures`; if (!existsSync(d)) continue;
  for (const f of readdirSync(d)) if (/\.(jpg|png|webp)$/.test(f)) texv[`data/${c}/textures/${f}`] = createHash('sha256').update(readFileSync(`${d}/${f}`)).digest('hex').slice(0, 10);
}
export default defineConfig({
  base: './',
  define: { __TEXV__: JSON.stringify(texv) },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  server: { host: true },
});
