// Builds the website into dist/. Usage: node build.mjs (Netlify runs this on every push)
// Both guides keep their sections behind "#" addresses, which search engines ignore. This runs the guides' own code
// and saves each section as a page with its own address, then writes the sitemap. The source folders are only read.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SITE = 'https://breezlebubs-guide.netlify.app';
const here = import.meta.dirname;
const out = path.join(here, 'dist');
const read = (p) => fs.readFileSync(path.join(here, p), 'utf8');
const put = (p, data) => { const f = path.join(out, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const swap = (text, find, to) => {
  if (text.split(find).length !== 2) throw new Error(`Expected exactly once: ${find}`);
  return text.replace(find, () => to);
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const words = (h) => h.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
const clip = (s, n = 155) => {
  s = String(s).replace(/\s+/g, ' ').trim();
  return s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '').replace(/[,;:.\s]+$/, '')}…`;
};

fs.rmSync(out, { recursive: true, force: true });
for (const f of ['index.html', 'favicon.svg', 'img', 'hunger', 'remnant2']) fs.cpSync(path.join(here, f), path.join(out, f), { recursive: true });

const pages = []; // { url, title, desc, lastmod }
function head({ url, title, desc, image, crumbs = [], lastmod, extra = [] }) {
  if (pages.some((p) => p.url === url || p.title === title || p.desc === desc)) throw new Error(`Repeated address, title or description: ${url}`);
  pages.push({ url, title, desc, lastmod });
  const ld = [...extra];
  if (crumbs.length) {
    ld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [["Breezlebub's Guide", '/'], ...crumbs, [title.split(' | ')[0], url]].map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + u })) });
  }
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${url}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<meta property="og:type" content="website"><meta property="og:site_name" content="Breezlebub's Guide">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${url}"><meta property="og:image" content="${SITE}/img/${image}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">${ld.map((x) => `\n<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('')}`;
}
const linkList = (title, links, style = '') => `<nav aria-label="${esc(title)}"${style}><h2>${esc(title)}</h2><ul>${links.map(([t, u]) => `<li><a href="${u}">${esc(t)}</a></li>`).join('')}</ul></nav>`;

/* ---------------- a stand-in for the browser, enough for the guides to render ---------------- */
const els = new Map();
const element = () => ({ innerHTML: '', textContent: '', value: '', dataset: {}, attrs: {}, style: { setProperty() {} }, hidden: false,
  classList: { add() {}, remove() {}, toggle() {} }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener() {}, append() {}, focus() {},
  querySelector: () => null, querySelectorAll: () => [] });
const el = (id) => { if (!els.has(id)) els.set(id, element()); return els.get(id); };
const fakeDocument = {
  title: '', body: element(), documentElement: element(), createElement: element, addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [],
  getElementById: (id) => (id.startsWith('hg-') ? null : el(id)),
  querySelector: (s) => (s === 'meta[name="hg-web"]' || s === '.nav-scrim' || s === '.menu-btn' || s === '.tabs' || (/^#[\w-]+$/.test(s) && s !== '#switcher') ? el(s.replace('#', '')) : null),
};
Object.assign(globalThis, {
  window: globalThis, document: fakeDocument, location: { hash: '', replace() {} }, localStorage: { getItem: () => null, setItem() {} },
  addEventListener() {}, removeEventListener() {}, scrollY: 0,
  fetch: async (p) => ({ ok: true, json: async () => JSON.parse(read(`hunger/${p}`)) }),
});

/* ---------------- Hunger ---------------- */
const mod = (f) => import(pathToFileURL(path.join(here, 'hunger/js', f)));
await mod('main.js');
const [{ hooks }, { G, living, profs }] = [await mod('util.js'), await mod('store.js')];
for (let i = 0; !el('nav').innerHTML || !el('view').innerHTML; i++) {
  if (i > 200) throw new Error('The Hunger guide did not start');
  await new Promise((r) => { setTimeout(r, 25); });
}
const render = (route) => { location.hash = `#/${route}`; hooks.render(); return el('view').innerHTML; };

const H = [ // [route, title, description, breadcrumb parent]
  ['living', 'HUNGER Characters: All 6 Living Compared', 'Meet all six playable Living in HUNGER: Eva, Gabriel, Hugo, Marie, Otto and Serine. See their roles, abilities and which one suits how you play.'],
  ['compare', 'HUNGER Character Comparison Tool', 'Put two of the Living in HUNGER side by side and compare their abilities, strengths, weaknesses and best maps.', 'living'],
  ['masteries/guide', 'HUNGER Masteries and Perks Guide', 'How masteries work in HUNGER: the five trees, when you earn points, and which perks are worth taking first.'],
  ['professions', 'HUNGER Professions Guide: All 9 Explained', 'All nine HUNGER professions: what each one makes, who trains it, what it costs, and which gathering and crafting jobs go together.'],
  ['calc', 'HUNGER Crafting Materials Calculator', 'Pick a HUNGER recipe and a quantity to get the full list of raw materials you need to gather or loot.', 'professions'],
  ['hunger', 'HUNGER Enemies: Every Infected Type and How to Kill It', 'Every type of infected in HUNGER, from Dregs and Shamblers to the Brute and Pale Lady, with their weak points, attacks and damage numbers.'],
  ['combat', 'HUNGER Combat Guide: Health, Armour and Status Effects', 'How combat works in HUNGER: healing, armour, stamina, melee, firearms, status effects, traps, extraction and what you lose when you die.'],
  ['tips', 'HUNGER Tips and Tricks for Beginners', 'Beginner tips for HUNGER: what to do before you leave the Château, how to survive an expedition, and how to get out with your loot.'],
  ['progression', 'HUNGER Levels, XP and Prestige Guide', 'How to level up in HUNGER: where XP comes from, solo and group bonuses, reputation, and what prestige at level 100 gives you.'],
  ['people', 'HUNGER NPCs: Traders, Trainers and Quest Givers', 'Who is who in the Château in HUNGER: where to find every trader, trainer and quest giver, and what each of them offers.'],
  ['world', 'HUNGER World Guide: The Château and Its Districts', 'The districts of the Château in HUNGER, how to unlock them, who lives there, and how expeditions to the three maps work.'],
  ['maps/compare', 'HUNGER Maps Compared: Which One to Run', 'Sarlat Farm, Jacques Bridge and Sombre Forest side by side: the best HUNGER map for coin, weapons, armour, medicine and quests.', 'world'],
  ['quests', 'HUNGER Quests: Full List and Walkthroughs', `All ${G.quests.length} HUNGER quests in order, grouped by quest giver, with objectives, locations, requirements and rewards.`],
];
for (const l of G.living) {
  H.push([`living/${l.id}`, `${l.name} Guide: Abilities, Weapons and Tips | HUNGER`, clip(`How to play ${l.name} in HUNGER. ${l.summary}`), 'living']);
  H.push([`living/${l.id}/builds`, `Best ${l.name} Build and Masteries | HUNGER`, clip(`The best ${l.name} build in HUNGER: masteries, weapons and how to play the ${l.role.toLowerCase()}, step by step.`), `living/${l.id}`]);
}
for (const p of G.professions) H.push([`prof/${p.id}`, `${p.name} Guide: Recipes and Leveling | HUNGER`, clip(`${p.name} profession in HUNGER: ${p.summary}`), 'professions']);
for (const p of G.professions.filter((x) => x.type === 'Crafting')) H.push([`chains/${p.id}`, `${p.name} Crafting Chains: Every Recipe | HUNGER`, `Every ${p.name} recipe in HUNGER traced back to its raw materials, so you know what to gather before you craft.`, `prof/${p.id}`]);
const GEAR = { weapons: 'Weapons', armour: 'Armour', armour_plates: 'Armour Plates', medicine: 'Medicine', food: 'Food', drink: 'Drinks', tools: 'Tools', bags: 'Bags', keys: 'Keys' };
for (const [id, name] of Object.entries(GEAR)) H.push([`gear/${id}`, `HUNGER ${name} List: Stats and Where to Get Them`, `Every entry for ${name.toLowerCase()} in HUNGER with stats, rarity and value, plus the recipe or loot source for each one.`]);
for (const m of G.mapGuides) {
  H.push([`maps/${m.id}`, `${m.name} Map Guide: Loot, Routes and Exits | HUNGER`, clip(`${m.name} in HUNGER. ${m.tagline} Loot spots, routes, enemies, the dungeon and extraction.`), 'world']);
  H.push([`atlas/${m.id}`, `${m.name} Interactive Loot Map | HUNGER`, `Interactive ${m.name} map for HUNGER. Filter chests, gathering spots, quest locations and extraction points, and see what each one can drop.`, `maps/${m.id}`]);
}
for (const q of G.quests) {
  H.push([`quests/${q.id}`, `${q.name} Quest Walkthrough | HUNGER`, clip(`How to complete ${q.name} in HUNGER${q.giver ? `, a quest from ${q.giver}` : ''}: objectives, where to go, what it requires and the rewards.`), 'quests']);
}
const MIN_ITEM = 120; // words: shorter item pages say too little to be worth a search result
for (const it of G.items) {
  if (words(render(`item/${it.id}`)) < MIN_ITEM) continue;
  const kind = [it.rarity, it.category?.toLowerCase()].filter(Boolean).join(' ');
  const how = it.ingredients ? `the ${profs.get(it.profession)?.name || ''} recipe, materials and level needed` : 'where to find it and what it is used for';
  H.push([`item/${it.id}`, `${it.name}: ${it.ingredients ? 'Recipe and Materials' : 'Where to Find It'} | HUNGER`, clip(`${it.name} in HUNGER${kind ? ` (${kind})` : ''}: ${how}. ${it.stat || it.flavour || ''}`), it.gear && GEAR[it.gear] ? `gear/${it.gear}` : 'professions']);
}
const MIN_QUEST = 100;
const hunger = H.filter(([r]) => !r.startsWith('quests/') || words(render(r)) >= MIN_QUEST);
const urls = Object.fromEntries(hunger.map(([r]) => [r, `/hunger/${r}/`]));
Object.assign(urls, { gear: urls['gear/weapons'], chains: urls['chains/artificer'], maps: `/hunger/maps/${G.mapGuides[0].id}/`, atlas: `/hunger/atlas/${G.mapGuides[0].id}/`, '': '/hunger/' });
const relink = (h) => h.replace(/href="#\/([^"]*)"/g, (all, r) => (r in urls ? `href="${urls[r]}"` : all));
const names = new Map(hunger.map(([r, title]) => [r, title.split(' | ')[0]]));
const parentOf = new Map(hunger.map(([r, , , p]) => [r, p]));
const shell = swap(read('hunger/index.html'), '<title>Hunger Guide</title>', '<!--head-->');
const fill = (html, { hd, view, route }) => {
  let h = swap(html, '<!--head-->', `<base href="/hunger/">\n${hd}${route ? `\n<script>window.hgPath=${JSON.stringify(`#/${route}`)}</script>` : ''}`);
  if (route) h = swap(h, '<body class="booting">', '<body>');
  h = swap(h, 'aria-label="Guide sections"></nav>', `aria-label="Guide sections">${relink(el('nav').innerHTML)}</nav>`);
  return swap(h, '<main id="view" tabindex="-1"></main>', `<main id="view" tabindex="-1">${relink(view)}</main>`);
};
for (const [route, title, desc] of hunger) {
  const crumbs = [];
  for (let p = parentOf.get(route); p; p = parentOf.get(p)) crumbs.unshift([names.get(p), urls[p]]);
  crumbs.unshift(['HUNGER Guide', '/hunger/']);
  const view = render(route);
  if (words(view) < 60) throw new Error(`Almost empty page: ${route}`);
  put(`hunger/${route}/index.html`, fill(shell, { route, view, hd: head({ url: urls[route], title, desc, image: 'share-hunger.jpg', crumbs, lastmod: G.meta.dataGathered }) }));
}

// The Hunger start page: a visitor without a character sees what the guide covers.
const pick = (rs) => rs.map((r) => [names.get(r), urls[r]]);
const intro = `<div class="page"><h1>HUNGER guide</h1>
<p class="lede">An unofficial guide to HUNGER, the extraction RPG by Good Fun Corp: characters and builds, all nine professions, every quest, and interactive loot maps.</p>
<p><button class="btn primary" data-act="open-select">Choose your Living</button></p>
${linkList('Characters and builds', pick(['living', ...G.living.flatMap((l) => [`living/${l.id}`, `living/${l.id}/builds`]), 'masteries/guide']))}
${linkList('Maps', pick([...G.mapGuides.flatMap((m) => [`maps/${m.id}`, `atlas/${m.id}`]), 'maps/compare', 'world']))}
${linkList('Quests, combat and progress', pick(['quests', 'people', 'hunger', 'combat', 'progression', 'tips']))}
${linkList('Professions and gear', pick(['professions', ...G.professions.map((p) => `prof/${p.id}`), 'calc', ...Object.keys(GEAR).map((g) => `gear/${g}`)]))}</div>`;
const root = fill(shell, { view: intro, hd: head({ url: '/hunger/', title: 'HUNGER Game Guide: Builds, Quests, Maps and Professions', image: 'share-hunger.jpg', lastmod: G.meta.dataGathered,
  desc: 'Unofficial HUNGER guide: builds for all six Living, walkthroughs for every quest, interactive loot maps, crafting recipes and enemy weak points.' }) });
put('hunger/index.html', swap(root, '</body>', `<template id="hg-intro">${intro}</template>\n</body>`));

// The app opens the section a page was made for, and only asks new visitors to pick a character on the start page.
let js = read('hunger/js/main.js');
js = swap(js, 'function parse() {', `const landing = () => !!window.hgPath && !location.hash; // opened from a search result: /hunger/quests/…/
const firstTitle = document.title;
const links = (h) => (landing() ? h.replace(/href="#\\/([^"]*)"/g, (all, r) => (r in PAGES ? \`href="\${PAGES[r]}"\` : all)) : h);

function parse() {`);
js = swap(js, "decodeURIComponent(location.hash.replace(", "decodeURIComponent((location.hash || window.hgPath || '').replace(");
js = swap(js, "viewHome(), '');\n    case 'living'", "L ? viewHome() : document.getElementById('hg-intro')?.innerHTML || viewHome(), '');\n    case 'living'");
js = swap(js, 'const main = $(\'#view\');\n  main.innerHTML = r.html;\n  document.title = `${r.title} — Hunger Guide`;',
  "if (location.hash && location.pathname !== '/hunger/') history.replaceState(null, '', `/hunger/${location.hash}`);\n  const main = $('#view');\n  main.innerHTML = links(r.html);\n  const nav = $('#nav');\n  if (landing()) nav.innerHTML = links(nav.innerHTML);\n  document.title = landing() ? firstTitle : `${r.title} — Hunger Guide`;");
js = swap(js, 'if (state.askOnBoot || !state.activeLiving) openSelect();', 'if (!landing() && (state.askOnBoot || !state.activeLiving)) openSelect();');
// Going back to such a page changes more than the "#" part, so the browser sends no hashchange.
js = swap(js, "window.addEventListener('hashchange', () => { setNav(false); render(); });", "window.addEventListener('hashchange', () => { setNav(false); render(); });\n  if (window.hgPath) window.addEventListener('popstate', () => { setNav(false); render(); });");
put('hunger/js/main.js', `import PAGES from './pages.js';\n${js}`);
put('hunger/js/pages.js', `// Made by build.mjs: sections that have their own address.\nexport default ${JSON.stringify(urls)};\n`);
put('hunger/js/views-living.js', swap(read('hunger/js/views-living.js'), "= location.hash.split('/');", "= (location.hash || window.hgPath || '').split('/');"));

/* ---------------- Remnant 2 ---------------- */
els.clear();
fakeDocument.title = '';
location.hash = '';
const r2 = read('remnant2/index.html');
for (const f of ['pics', 'losomn', 'nerud', 'labyrinth']) new Function(read(`remnant2/${f}.js`))();
let onHash;
globalThis.addEventListener = (type, fn) => { if (type === 'hashchange') onHash = fn; };
new Function(r2.match(/<script>\n(\{[\s\S]*?)<\/script><\/body>/)[1])();

const R = { // titles and descriptions per world and section
  losomn: { next: ['Losomn Guide: Route to the One True King', 'Remnant 2 Losomn walkthrough: the route from the Forlorn Coast to the One True King, every Nimue choice and its reward, and what is easy to miss.'],
    bosses: ['Losomn Bosses: Attacks, Counters and Alternate Kills', 'Every Losomn boss in Remnant 2, including the One True King, Red Prince and Nightweaver: attack tells, weak spots and alternate kill rewards.'],
    enemies: ['Losomn Enemies: Weak Spots and Counters', 'Fae and Dran enemies in Losomn, Remnant 2: where to shoot them, which attacks to watch for and how to counter each one.'],
    items: ['Losomn Items: All Secrets and How to Get Them', 'A checklist of rings, amulets, weapons and quest items in Losomn, Remnant 2, with steps for each one, including the Magic Quill and Jester’s Bell.'] },
  nerud: { next: ["N'Erud Guide: Storylines, Custodian and Choices", "Remnant 2 N'Erud walkthrough: where to go next, what to do with the Custodian and Shining Essence Echo, and the boss choices that change your loot."],
    bosses: ["N'Erud Bosses: Tal'Ratha, Sha'Hala and More", "Every N'Erud boss in Remnant 2: Tal'Ratha's two fights, Sha'Hala, Alepsis-Taura and the rest, with attack tells, weak spots and alternate rewards."],
    enemies: ["N'Erud Enemies: Weak Spots and Counters", "Robots and other enemies in N'Erud, Remnant 2: where to shoot them, which attacks to watch for and how to counter each one."],
    items: ["N'Erud Items: All Secrets and How to Get Them", "A checklist of rings, amulets, weapons and quest items in N'Erud, Remnant 2, with the steps to get each one."] },
  labyrinth: { next: ['Labyrinth Guide: Master Portal Key and Exits', 'Remnant 2 Labyrinth walkthrough: find the shifting portal, get the Master Portal Key, beat the Sentinel and open the next world.'],
    bosses: ['Labyrinth Bosses: Sentinel, Elite Golem and Bastion', 'How to beat the Labyrinth Sentinel, Elite Golem and Bastion in Remnant 2: attack tells, weak spots and loot.'],
    enemies: ['Labyrinth Enemies: Golem Weak Spots', 'Golems and other Labyrinth enemies in Remnant 2: where to shoot them and how to counter their attacks.'],
    items: ['Labyrinth Items: Secrets and How to Get Them', 'Every collectible item in the Labyrinth in Remnant 2, with the steps to get each one.'] },
};
const r2urls = {};
for (const w in R) for (const v in R[w]) r2urls[`${w}-${v}`] = `/remnant2/${w}/${v === 'next' ? '' : `${v}/`}`;
const r2link = (h) => h.replace(/href="#([a-z]+-[a-z]+)"/g, (all, k) => (k in r2urls ? `href="${r2urls[k]}"` : all));
const SENTINEL = '/remnant2/sentinel';
const more = linkList('More Remnant 2 guides', [...Object.entries(R).flatMap(([w, vs]) => Object.entries(vs).map(([v, [t]]) => [t, r2urls[`${w}-${v}`]])), ['Labyrinth Sentinel: Survivor guide and practice', SENTINEL]], ' class="p more"');
// Patched here as well as in the pages: the script also has to know which section a page was made for.
let base = r2.replace(/<title>.*?<\/title>/, () => '<!--head-->');
base = swap(base, 'function route(){const m=location.hash.slice(1)', "function route(){const m=(location.hash||window.rgPath||'').slice(1)");
base = swap(base, 'a.hash===location.hash', 'a.href===location.href');
base = swap(base, "$('view').innerHTML=q?search(q):views[v](d);", `$('view').innerHTML=q?search(q):views[v](d);
  if(window.rgPath&&!location.hash)for(const a of document.querySelectorAll('#worlds a,#tabs a')){const u=window.rgUrls[a.hash.slice(1)];if(u)a.href=u}`);
base = swap(base, '</style>', '.more{padding-block:0 48px}.more ul{columns:3 280px;padding-left:20px}.more h2{font-size:29px}.more a{display:inline-block;padding:6px 0}\n</style>');
base = swap(base, '<script src="pics.js">', `${more}\n<script src="pics.js">`);
const r2page = (key, meta) => {
  location.hash = `#${key}`; onHash();
  let h = swap(base, '<!--head-->', `<base href="/remnant2/">\n${head({ image: 'share-remnant2.jpg', ...meta })}\n<link rel="icon" href="/favicon.svg" type="image/svg+xml">`
    + (meta.root ? '' : `\n<script>window.rgPath="#${key}";window.rgUrls=${JSON.stringify(r2urls)}</script>`));
  h = swap(h, 'data-w="losomn"', `data-w="${key.split('-')[0]}"`).replace('<html lang="en">', `<html lang="en" data-w="${key.split('-')[0]}">`);
  h = swap(h, 'aria-label="Worlds"></nav>', `aria-label="Worlds">${r2link(el('worlds').innerHTML)}</nav>`);
  h = swap(h, 'role="img"></svg>', `role="img" aria-label="${esc(el('art').attrs['aria-label'])}">${el('art').innerHTML}</svg>`);
  h = swap(h, '<h1 id="h"></h1><p id="lead"></p>', `<h1 id="h">${esc(el('h').textContent)}</h1><p id="lead">${esc(el('lead').textContent)}</p>`);
  h = swap(h, 'id="tabs"></div>', `id="tabs">${r2link(el('tabs').innerHTML)}</div>`);
  h = swap(h, 'Loading the guide', el('view').innerHTML);
  put(`${meta.url.slice(1)}index.html`, h);
};
r2page('losomn-next', { root: true, url: '/remnant2/', title: "Remnant 2 Guide: Losomn, N'Erud and the Labyrinth", crumbs: [],
  desc: "Unofficial Remnant 2 guide to Losomn, N'Erud and the Labyrinth: boss tells and alternate kills, enemy weak spots and a checklist of secret items." });
for (const w in R) {
  for (const v in R[w]) {
    const [t, desc] = R[w][v];
    const crumbs = [['Remnant 2 Guide', '/remnant2/']];
    if (v !== 'next') crumbs.push([R[w].next[0], r2urls[`${w}-next`]]);
    r2page(`${w}-${v}`, { url: r2urls[`${w}-${v}`], title: `${t} | Remnant 2`, desc, crumbs });
  }
}
put('remnant2/sentinel.html', swap(read('remnant2/sentinel.html'), '<title>Labyrinth Sentinel guide</title>', head({ url: SENTINEL, image: 'share-remnant2.jpg',
  title: 'How to Beat the Labyrinth Sentinel on Survivor | Remnant 2', crumbs: [['Remnant 2 Guide', '/remnant2/'], [R.labyrinth.next[0], r2urls['labyrinth-next']]],
  desc: 'Beat the Labyrinth Sentinel cube boss in Remnant 2: a step-by-step plan for Survivor, plus a playable trainer for hiding inside the rolling cubes.' })));

/* ---------------- start page, sitemap, robots ---------------- */
const homeDesc = 'Unofficial guides for HUNGER and Remnant 2: character builds, quest walkthroughs, interactive loot maps, boss tells and secret items.';
let home = read('index.html').replace(/<title>.*?<\/title>\n<meta name="description"[^>]*>/, () => head({ url: '/', image: 'share-home.jpg',
  title: "Breezlebub's Guide: HUNGER and Remnant 2 Guides", desc: homeDesc,
  extra: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: "Breezlebub's Guide", url: `${SITE}/`, description: homeDesc }] }));
home = swap(home, '<!--guides-->', linkList('Popular HUNGER guides', pick(['living', 'quests', 'professions', ...G.mapGuides.map((m) => `atlas/${m.id}`), 'hunger', 'tips', 'gear/weapons']))
  + linkList('Popular Remnant 2 guides', [...Object.keys(R).flatMap((w) => ['next', 'bosses', 'items'].map((v) => [R[w][v][0], r2urls[`${w}-${v}`]])), ['How to beat the Labyrinth Sentinel', SENTINEL]]));
home = home.replaceAll('href="hunger/index.html"', 'href="/hunger/"').replaceAll('href="remnant2/index.html"', 'href="/remnant2/"');
if (!home.includes('rel="canonical"')) throw new Error('The start page lost its title');
put('index.html', home);
put('404.html', `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found | Breezlebub's Guide</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-content:center;padding:24px;background:#0b0909;color:#f4ebdd;font:17px/1.6 system-ui,sans-serif}a{color:#f0b13c}</style></head>
<body><h1>Page not found</h1><p>Try the <a href="/hunger/">HUNGER guide</a>, the <a href="/remnant2/">Remnant 2 guide</a> or the <a href="/">start page</a>.</p></body></html>`);
put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>${SITE}${p.url}</loc>${p.lastmod ? `<lastmod>${p.lastmod}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
put('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
// Only the live site belongs in search results, not the staging and croixdev copies.
if (process.env.CONTEXT !== 'production') put('_headers', '/*\n  X-Robots-Tag: noindex\n');
console.log(`Built ${pages.length} pages into dist/ (${hunger.length + 1} Hunger, ${G.items.length - hunger.filter(([r]) => r.startsWith('item/')).length} short item pages left out)`);
process.exit(0);
