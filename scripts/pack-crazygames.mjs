// Strips the web-only files out of dist-crazygames/ before it's zipped for
// upload: the admin panel, Pages routing, SEO and Search Console files mean
// nothing inside CrazyGames' iframe and count toward their file limit.
import { rmSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { loadEnv } from 'vite';

const out = 'dist-crazygames';
const drop = [
  'admin', '_routes.json', 'robots.txt', 'sitemap.xml', 'manifest.webmanifest',
  // Search landing pages: they link to the website, which CrazyGames treats
  // as cross-promotion.
  'content', 'sudoku.html', 'sudoku-rules.html', 'sudoku-tips.html', 'daily-sudoku.html',
  'sudoku-difficulty-levels.html', 'advanced-sudoku-techniques.html',
  // Same reason; the game shows both texts in its own Settings screens.
  'privacy.html', 'terms.html',
];

for (const name of drop) rmSync(path.join(out, name), { recursive: true, force: true });
for (const name of readdirSync(out)) {
  if (/^google.*\.html$/.test(name)) rmSync(path.join(out, name));
}

let files = 0;
let bytes = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (name === '.DS_Store') rmSync(p);
    else { files++; bytes += st.size; }
  }
};
walk(out);
process.stdout.write(`${out}: ${files} files, ${(bytes / 1024 / 1024).toFixed(1)} MB (CrazyGames limit: 1500 files, 250 MB)\n`);

// Without the keys the app falls back to an offline demo that shows
// "Supabase not configured" in the Shop — never something to upload.
const bundle = readdirSync(path.join(out, 'assets')).filter((n) => n.endsWith('.js'))
  .map((n) => readFileSync(path.join(out, 'assets', n), 'utf8')).join('\n');
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = loadEnv('crazygames', process.cwd());
const project = url?.match(/^https:\/\/([a-z]{20})\.supabase\.co$/)?.[1];
function publicClientKey() {
  if (/^sb_publishable_[\w-]+$/.test(key)) return true;
  if (!/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) return false;
  try {
    const claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString());
    return claims.role === 'anon' && claims.ref === project;
  } catch { return false; }
}
if (!project || !publicClientKey() || !bundle.includes(url) || !bundle.includes(key)) {
  process.stderr.write('NOT READY TO UPLOAD: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.crazygames.local, then build again.\n');
  process.exit(1);
}
