// Refreshes hunger/ and remnant2/ from the original projects next to this folder. Usage: node sync.mjs
// The originals are only read. index.html (the start page) is edited here by hand.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const here = import.meta.dirname;
const HUNGER = path.join(here, '../hunger-guide');
const REMNANT = path.join(here, '../remnant2-guide');
const read = (p) => fs.readFileSync(p, 'utf8');
const put = (p, data) => { const f = path.join(here, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
// Replaces text that must be there exactly once, so a change in an original can't slip by unnoticed.
const swap = (text, find, to) => {
  if (text.split(find).length !== 2) throw new Error(`Expected exactly once: ${find}`);
  return text.replace(find, () => to);
};
for (const d of ['hunger', 'remnant2']) fs.rmSync(path.join(here, d), { recursive: true, force: true });

// Hunger: the same app, saving in the browser because a plain website has no save server.
const pub = path.join(HUNGER, 'public');
for (const f of fs.readdirSync(path.join(pub, 'js')).filter((x) => x.endsWith('.js'))) {
  let js = read(path.join(pub, 'js', f));
  if (f === 'store.js') {
    js = swap(js, "export const STANDALONE = !!document.getElementById('hg-guide');",
      "const WEB = !!document.querySelector('meta[name=\"hg-web\"]'); // a plain website: data in files, progress in the browser\nexport const STANDALONE = WEB || !!document.getElementById('hg-guide');");
    js = swap(js, "  if (STANDALONE) {\n    G = await unpack(", "  if (STANDALONE && !WEB) {\n    G = await unpack(");
  }
  if (f === 'views-news.js') js = swap(js, 'This copy doesn’t update itself: ask for a newer file to get newer news.', 'Newer news shows up when this site is updated.');
  if (f === 'main.js') js = swap(js, "'<p>Start the app with <code>./start.sh</code> in the hunger-guide folder.</p>'", "'<p>Reload the page to try again.</p>'");
  put(`hunger/js/${f}`, js);
}
let html = read(path.join(pub, 'index.html'));
html = swap(html, '<title>Hunger Guide</title>', '<title>Hunger Guide</title>\n  <meta name="hg-web" content="1">');
html = swap(html, '<div class="sidebar-foot" id="save-status">', '<a class="sidebar-foot" href="../index.html">All guides</a>\n      <div class="sidebar-foot" id="save-status">');
put('hunger/index.html', html);
for (const f of ['styles.css', 'icon.svg', 'data/guide.json', 'data/news.json']) put(`hunger/${f}`, fs.readFileSync(path.join(pub, f)));
const { shownImages } = createRequire(import.meta.url)(path.join(HUNGER, 'tools/shown-images.js'));
const { keep } = shownImages(pub, { previewMaps: true });
for (const p of new Set([...keep, 'img/brand/logo.webp'])) put(`hunger/${p}`, fs.readFileSync(path.join(pub, p)));

// Remnant 2: link to the practice page in this folder and back to the start page.
let r2 = read(path.join(REMNANT, 'index.html'));
r2 = swap(r2, '<header class="p top"><div class="in">', '<header class="p top"><div class="in"><a href="../index.html" style="padding:10px 0">All guides</a>');
put('remnant2/index.html', r2);
for (const f of fs.readdirSync(path.join(REMNANT, 'img'))) put(`remnant2/img/${f}`, fs.readFileSync(path.join(REMNANT, 'img', f)));
for (const f of ['pics.js', 'losomn.js', 'nerud.js']) put(`remnant2/${f}`, read(path.join(REMNANT, f)));
put('remnant2/labyrinth.js', swap(read(path.join(REMNANT, 'labyrinth.js')), 'https://claude.ai/artifact/MZBQn6r4BcKLLiQvxp4siH', 'sentinel.html'));
const sentinel = read(path.join(REMNANT, 'site/sentinel.html'));
if (sentinel.includes('claude.ai')) throw new Error('sentinel.html still links to claude.ai');
put('remnant2/sentinel.html', sentinel);
console.log(`Synced both guides, ${keep.size} Hunger pictures.`);
