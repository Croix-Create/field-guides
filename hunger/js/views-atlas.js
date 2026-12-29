// Interactive maps (#/atlas/<map>): the three expedition maps with every place, balloon site, player spawn,
// miniboss, wagon, gathering node, container, loose pickup, key spawn, locked door and quest spot that
// hunger-codex.com publishes (G.atlas, made by tools/maps/import-maps.js). Each kind of pin is a layer you
// switch on in the side panel. Drag to move, scroll or pinch to zoom, double-click to zoom in, click a pin.
// Spots are "u,v" in ten-thousandths of the map picture, so they work at any picture size.

import { $, $$, esc, img, norm, clamp, ext, rarityTag, onClick, onChange, onInput } from './util.js';
import { G, state, save, charState, lvl, item as itemOf, anyProf, quest, isDone, isOpen } from './store.js';

const SIZE = 1600; // the map is laid out 1600 px square (the pictures' own size) and scaled to fit
const MAX_ZOOM = 5; // at most 5 screen pixels per map pixel
const PALETTE = ['#d1495b', '#2e86ab', '#e69f00', '#3b9c4a', '#8e44ad', '#c75d00', '#00897b', '#5c6bc0', '#b8860b', '#ad1457', '#546e7a', '#6d4c41'];
const GROUP_COLOR = {
  weapons: '#c0392b', armour: '#3f51b5', medicine: '#1e9e6a', valuables: '#d4a017', crafting: '#8d6e63',
  food: '#e67e22', general: '#5f7482', remains: '#6d4c41', unique: '#8e44ad',
};
const PROFS = ['conservator', 'naturalist', 'scavenger'];
const PROF_SHAPE = { conservator: 'sq', naturalist: 'ci', scavenger: 'di' };
const RISK = { high: 'High risk', medium: 'Medium risk', low: 'Low risk', unknown: 'Risk unknown' };
const QUEST_ORDER = ['Story', 'Daily', 'Weekly', 'Monthly'];
const lockColor = (needs) => (/bronze/i.test(needs) ? '#a8662c' : /silver/i.test(needs) ? '#7d8d9b' : /gold/i.test(needs) ? '#c99a0e' : '#7b2d8e');

export const atlasMaps = () => (G.atlas ? G.mapGuides.filter((m) => G.atlas.maps[m.id]) : []);
const guideOf = (id) => G.mapGuides.find((m) => m.id === id);
const pct = (n) => `${n}%`;
const parsed = new Map();
const pts = (s) => {
  if (!parsed.has(s)) parsed.set(s, s ? s.split(' ').map((p) => p.split(',').map((x) => Number(x) / 10000)) : []);
  return parsed.get(s);
};

/** Each place's address on its map ("garniers-windmill"; a second place with the same name gets "-2"). */
const slugCache = new Map();
export function placeSlugs(id) {
  if (!slugCache.has(id)) {
    const seen = {};
    slugCache.set(id, G.atlas.maps[id].places.map(([name]) => {
      const s = norm(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      seen[s] = (seen[s] || 0) + 1;
      return seen[s] > 1 ? `${s}-${seen[s]}` : s;
    }));
  }
  return slugCache.get(id);
}

// Which way (du, dv) points on the map: north is up.
const WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
export const wayTo = (du, dv) => WAYS[(Math.round(Math.atan2(dv, du) / (Math.PI / 4)) + 8) % 8];

/** Where a spot (0–1) is, in words: "west of Overrun Rearguard and south-east of Southern Bluff Watchtower". */
export function whereIs(id, u, v, most = 2) {
  const places = G.atlas?.maps[id]?.places;
  if (!places) return '';
  const near = places.filter(([name]) => name !== 'Barrel Cart') // these look alike all over the maps
    .map(([name, pu, pv]) => { const du = u - pu / 1e4; const dv = v - pv / 1e4; return { name, du, dv, d: Math.hypot(du, dv) }; })
    .filter((p) => p.d < 0.16).sort((a, b) => a.d - b.d);
  if (!near.length) return '';
  if (near[0].d < 0.022) return `at ${near[0].name}`;
  const [a, ...rest] = near;
  // A second place only helps when it's on another side.
  const b = most > 1 && rest.find((p) => p.name !== a.name && (a.du * p.du + a.dv * p.dv) / (a.d * p.d) < 0.6);
  const say = (p) => `${p.d < 0.05 ? 'just ' : ''}${wayTo(p.du, p.dv)} of ${p.name}`;
  return say(a) + (b ? ` and ${say(b)}` : '');
}

/** What to do about a spot that's underground: the pin is no use from above, the entrance is. */
export function caveText(id, cave, pin) {
  const at = whereIs(id, cave.u, cave.v);
  const side = pin && Math.hypot(cave.u - pin.u, cave.v - pin.v) > 0.004 ? `, ${wayTo(cave.u - pin.u, cave.v - pin.v)} of the numbered pin` : '';
  return `This is underground, so you won’t see it from above. Go in at the cave entrance, the black triangle${side}${at ? `. It’s ${at}` : ''}.`;
}

/* ------------------------------------------------------------ saved settings */

function settings() {
  if (!state.atlas) {
    const on = { places: true, balloons: true, spawns: true, boss: true, dboss: true };
    const mine = charState().gathering;
    if (PROFS.includes(mine)) {
      for (const m of Object.values(G.atlas.maps)) for (const g of m.gather) if (g.prof === mine) on[`g:${g.name}`] = true;
    }
    state.atlas = { on, open: { [`g:${mine}`]: true }, quest: {} };
  }
  const S = state.atlas;
  S.on ||= {}; S.open ||= {}; S.quest ||= {};
  return S;
}

/* ------------------------------------------------------------ layers */

const layerCache = new Map();
function layersFor(id) {
  if (layerCache.has(id)) return layerCache.get(id);
  const a = G.atlas.maps[id];
  const guide = guideOf(id);
  const L = [];
  const add = (o) => { L.push({ z: 1, ...o }); };
  const at = (s, extra = {}) => pts(s).map(([u, v]) => ({ u, v, ...extra }));
  const slugs = placeSlugs(id);

  add({
    key: 'places', sec: 'basics', label: 'Named places', cls: 'place', color: '#2b1b10', z: 8,
    pins: a.places.map(([name, u, v, gi], i) => ({ u: u / 1e4, v: v / 1e4, name, gi, slug: slugs[i], title: name, inner: `<b>${esc(name)}</b>` })),
    pop: (p) => popPlace(id, p),
  });
  add({ key: 'balloons', sec: 'basics', label: 'Balloon sites (extraction)', glyph: 'balloon', color: '#13856b', z: 6, title: 'Balloon site', pins: at(a.balloons), pop: (p) => popBalloon(id, p) });
  add({ key: 'spawns', sec: 'basics', label: 'Player spawns', glyph: 'flag', color: '#2f66c9', z: 6, title: 'Player spawn', pins: at(a.spawns), pop: () => popSpawn(id) });
  for (const b of a.minibosses) {
    add({
      key: b.dungeon ? 'dboss' : 'boss', sec: 'basics', label: b.dungeon ? `Minibosses in ${guide.dungeon.name}` : 'Miniboss spawns',
      glyph: 'skull', color: b.dungeon ? '#5b1a6e' : '#b3121b', z: 6, title: b.dungeon ? 'Dungeon miniboss' : 'Miniboss', pins: at(b.spots), pop: () => popBoss(id, b),
    });
  }
  if (a.wagons.length) {
    add({
      key: 'wagons', sec: 'basics', label: 'Wagons & carts', glyph: 'cart', color: '#7a5230', z: 5,
      pins: a.wagons.flatMap((w) => at(w.spots, { w, title: w.name })), pop: (p) => popWagon(p.w),
    });
  }

  for (const prof of PROFS) {
    a.gather.filter((m) => m.prof === prof).forEach((m, i) => add({
      key: `g:${m.name}`, sec: 'gather', group: prof, label: m.name, cls: `node ${PROF_SHAPE[prof]}`, color: PALETTE[i % PALETTE.length], z: 2,
      level: m.nodes[0].level, prof, nodeNames: m.nodes.map((nd) => nd.name),
      pins: m.nodes.flatMap((nd) => at(nd.spots, { nd, title: `${m.name} · ${nd.name}` })), pop: (p) => popNode(m, p.nd),
    }));
  }

  for (const c of a.containers) {
    add({
      key: `c:${c.name}`, sec: 'box', group: c.group, label: c.name, cls: 'box', color: GROUP_COLOR[c.group] || '#5f7482', title: c.name,
      pins: c.sets.flatMap(([ref, s]) => at(s, { ref })), pop: (p) => popContainer(c.name, p.ref, id, p),
    });
  }

  a.loose.forEach((l, i) => add({
    key: `l:${l.name}`, sec: 'loose', label: l.name, cls: 'loose', color: PALETTE[(i + 3) % PALETTE.length], z: 3, title: `Loose pickup: ${l.name.toLowerCase()}`,
    pins: l.sets.flatMap(([holds, s]) => at(s, { holds })), pop: (p) => popLoose(l.name, p.holds),
  }));

  for (const k of a.keys) {
    add({ key: `k:${k.name}`, sec: 'keys', label: `Key spawns: ${k.name.toLowerCase()}`, glyph: 'key', color: '#b8860b', z: 6, title: k.name, pins: at(k.spots), pop: () => popKey(k) });
  }
  const byKey = new Map();
  for (const l of a.locks) { if (!byKey.has(l.needs)) byKey.set(l.needs, []); byKey.get(l.needs).push(l); }
  for (const [needs, locks] of byKey) {
    add({
      key: `x:${needs}`, sec: 'keys', label: `Opens with a ${needs}`, glyph: 'lock', color: lockColor(needs), z: 5,
      pins: locks.flatMap((l) => at(l.spots, { lock: l, title: `${l.name} (needs a ${needs})` })), pop: (p) => popLock(p.lock),
    });
  }
  layerCache.set(id, L);
  return L;
}

function questsOf(id) {
  const a = G.atlas.maps[id];
  // Story quests you can do now come first, ticked ones last.
  const rank = ({ q }) => (openNow(q) ? 0 : q.quest && isDone(quest(q.quest)) ? 2 : 1);
  return a.quests.map((q, i) => ({ q, i })).sort((x, y) => rank(x) - rank(y) || QUEST_ORDER.indexOf(x.q.type) - QUEST_ORDER.indexOf(y.q.type) || x.i - y.i);
}

function questLayers(id) {
  const S = settings();
  const sel = S.quest[id];
  const shown = G.atlas.maps[id].quests.map((q, qi) => ({ q, qi })).filter(({ q }) => questShown(q, S, sel));
  const many = shown.length > 1;
  return shown.map(({ q, qi }) => ({
    key: `quest:${qi}`, z: q.name === sel ? 10 : 9, cls: `quest${sel && q.name !== sel ? ' faded' : ''}`, color: q.name === sel || !many ? '#c4161f' : questColor(qi),
    pins: q.markers.map(([n, u, v, text, label, random]) => {
      const cave = label === 'Cave Entrance';
      return {
        u: u / 1e4, v: v / 1e4, n, text, label, random, cave, attrs: cave ? '' : ` data-n="${n}"`, cls: cave ? ' cave' : random ? ' random' : '',
        title: `${q.name}: ${cave ? `cave entrance for step ${n}` : `step ${n}${label ? ` · ${label}` : ''}`}`,
        inner: cave ? '<b>Cave entrance</b>' : '',
      };
    }),
    pop: (p) => popQuest(id, q, p),
  }));
}
const questColor = (i) => PALETTE[i % PALETTE.length];
const openNow = (q) => !!q.quest && isOpen(quest(q.quest));
const questShown = (q, S, sel) => S.on.qall || q.name === sel || (S.on.qopen && openNow(q));

/* ------------------------------------------------------------ what a pin says when clicked */

// A quest of the guide's opens in the quest window (views-quests.js handles data-act="quest-open").
const questLink = (q, label = q.name) => (q.quest ? `<a href="#/quests/${esc(q.quest)}" data-act="quest-open" data-id="${esc(q.quest)}">${esc(label)}</a>` : ext(label, q.href));
const itemLabel = (name, id, withIcon = true) => {
  const it = id && itemOf(id);
  if (!it) return esc(name);
  return `<a href="#/item/${esc(id)}" class="ap-item">${withIcon ? img(it.icon, '', 'ap-icon') : ''}${esc(name)}</a>`;
};

function popPlace(id, p) {
  const guide = guideOf(id);
  const gp = p.gi != null ? guide.places[p.gi] : null;
  const qs = G.atlas.maps[id].quests.filter((q) => q.markers.some((k) => k[4] === p.name));
  return `<h4>${esc(p.name)}</h4>
    ${gp ? `<div class="ap-sub"><span class="risk ${esc(gp.risk)}">${esc(RISK[gp.risk] || gp.risk)}</span></div>
      <p>${esc(gp.where)}</p><p class="small">${esc(gp.loot)}</p>${gp.riskNote ? `<p class="small muted">${esc(gp.riskNote)}</p>` : ''}` : ''}
    ${p.name === guide.dungeon.name ? '<p class="small">Dungeon entrance. You need a dungeon key to get in.</p>' : ''}
    ${qs.length ? `<div class="ap-h">Quests here</div><ul class="ap-list">${qs.map((q) => `<li>${questLink(q)} <span class="muted small">${esc(q.type)}</span></li>`).join('')}</ul>` : ''}
    <p class="small ap-more"><a href="#/maps/${esc(id)}">${esc(guide.name)} map guide →</a></p>`;
}

function popBalloon(id, p) {
  const guide = guideOf(id);
  const st = guide.stats.find((s) => /balloon/i.test(s.label));
  const n = pts(G.atlas.maps[id].balloons).length;
  return `<h4>Balloon site</h4><div class="ap-sub">Extraction${whereIs(id, p.u, p.v) ? ` · ${esc(whereIs(id, p.u, p.v))}` : ''}</div>
    <p class="small">One of ${n} balloon sites on this map${st?.note ? ` (${esc(st.note.toLowerCase())})` : ''}. Only some are active each run: look for the smoke.</p>
    ${guide.extraction.rules.length ? `<p class="small muted">${esc(guide.extraction.rules[0])}</p>` : ''}
    <p class="small ap-more"><a href="#/maps/${esc(id)}">Getting out of ${esc(guide.name)} →</a></p>`;
}

function popSpawn(id) {
  const n = pts(G.atlas.maps[id].spawns).length;
  return `<h4>Player spawn</h4><p class="small">One of ${n} places a party can start this map. Other parties start at the others.</p>`;
}

function popBoss(id, b) {
  const guide = guideOf(id);
  return `<h4>${b.dungeon ? `Miniboss in ${esc(guide.dungeon.name)}` : 'Miniboss spawn'}</h4>
    <div class="ap-sub">${b.dungeon ? 'Inside the dungeon, below this part of the map' : 'One of these can be here'}</div>
    <ul class="ap-list">${b.spawns.map(([name, chance, hid]) => `<li>${hid ? `<a href="#/hunger/${esc(hid)}">${esc(name)}</a>` : esc(name)} <span class="muted">${pct(chance)}</span></li>`).join('')}</ul>
    <p class="small ap-more"><a href="#/hunger">How to fight each Hunger →</a></p>`;
}

function popWagon(w) {
  return `<h4>${esc(w.name)}</h4><p class="small">Containers that can be with it: ${w.beside.map(esc).join(', ')}.</p>`;
}

function popNode(m, nd) {
  const P = anyProf(m.prof);
  const it = m.item && itemOf(m.item);
  const mine = charState().gathering === m.prof;
  const have = mine ? lvl(m.prof) : null;
  return `<div class="ap-title">${it ? img(it.icon, '', 'ap-big-icon') : ''}<div>
      <h4>${it ? `<a href="#/item/${esc(it.id)}">${esc(m.name)}</a>` : esc(m.name)}</h4>
      <div class="ap-sub">${esc(P?.name || m.prof)} ${rarityTag(m.rarity)}</div></div></div>
    <dl class="ap-kv">
      <dt>Gather from</dt><dd>${esc(nd.name)}</dd>
      <dt>Needs</dt><dd>${esc(P?.name || m.prof)} ${nd.level} (${esc(nd.band)})</dd>
      <dt>Gives</dt><dd>${esc(nd.qty)}</dd>
      <dt>Spawns</dt><dd>${pct(nd.chance)} of runs</dd>
    </dl>
    ${mine && have < nd.level ? `<p class="ap-warn small">You’re ${esc(P.name)} ${have}: you can’t gather this until ${nd.level}.</p>` : ''}
    ${!mine ? `<p class="small muted">Only a ${esc(P?.name || m.prof)} can gather this.</p>` : ''}`;
}

// Where a letter in the game says to look (Fargot's: as reworded in build 52195).
const LETTER = {
  'FargothStump.FargotsHidingPlace': 'A hollow stump, easy to miss. Fargot’s letter: go south on the Annecy road, turn east before the ravine to a watchtower, then look in the small wood north of it, by the bluff above Aumont Lake.',
};

function popContainer(name, ref, id, p) {
  const c = G.atlas.containers[ref];
  if (!c) return `<h4>${esc(name)}</h4>`;
  const facts = [`${c.rolls === '1' ? '1 item roll' : `${c.rolls} item rolls`}`];
  if (c.spawn) facts.push(`there ${c.spawn.map(pct).join(' or ')} of the time`);
  return `<h4>${esc(name)}</h4><div class="ap-sub">${esc(facts.join(' · '))}</div>
    ${LETTER[ref] ? `<p class="small">${esc(LETTER[ref])}${whereIs(id, p.u, p.v) ? ` That’s ${esc(whereIs(id, p.u, p.v))}.` : ''}</p>` : ''}
    <div class="ap-h">Most likely finds <span class="muted">(chance per ${esc(name.toLowerCase())})</span></div>
    <ul class="ap-list">${c.holds.map(([n, p, id]) => `<li>${itemLabel(n, id)} <span class="muted">${pct(p)}</span></li>`).join('')}</ul>
    ${c.more ? `<p class="small muted">…and ${c.more} rarer finds.</p>` : ''}
    ${c.href ? `<p class="small ap-more">${ext('Full loot table (hunger-codex)', c.href)}</p>` : ''}`;
}

function popLoose(kind, holds) {
  return `<h4>Loose ${esc(kind.toLowerCase())}</h4><div class="ap-sub">Lying in the open, not in a container</div>
    ${holds ? `<div class="ap-h">Can be</div><p class="small">${esc(holds)}</p>` : ''}`;
}

function popKey(k) {
  return `<h4>${esc(k.name)}</h4><div class="ap-sub">Key spawn</div><div class="ap-h">Can be</div><p class="small">${esc(k.holds)}</p>`;
}

function popLock(l) {
  return `<h4>${esc(l.name)}</h4><div class="ap-sub">Locked</div>
    <p class="small">Needs a ${itemLabel(l.needs, l.key)}.</p>
    ${l.from.length ? `<div class="ap-h">Where that key turns up</div><ul class="ap-list">${l.from.map(([n, c]) => `<li>${esc(n)} <span class="muted">${pct(c)}</span></li>`).join('')}</ul>` : ''}`;
}

function popQuest(id, q, p) {
  const mark = (k) => ({ u: k[1] / 1e4, v: k[2] / 1e4 });
  const cave = q.markers.find((k) => k[0] === p.n && k[4] === 'Cave Entrance');
  const inside = q.markers.find((k) => k[0] === p.n && k[4] !== 'Cave Entrance');
  const at = whereIs(id, p.u, p.v);
  return `<div class="ap-sub">${esc(q.type)} quest · ${esc(q.giver)}${q.difficulty ? ` · ${esc(q.difficulty)}` : ''}</div>
    <h4>${questLink(q)}</h4>
    <p class="small"><b>${p.cave ? `Cave entrance for step ${p.n}.` : `Step ${p.n}.`}</b> ${esc(p.text)}</p>
    ${p.label && !p.cave ? `<p class="small">${esc(p.label)}</p>` : ''}
    ${p.cave ? `<p class="small">Go in here${at ? `, ${esc(at)}` : ''}.</p>` : cave ? `<p class="ap-warn small">${esc(caveText(id, mark(cave), mark(inside)))}</p>` : at ? `<p class="small muted">${esc(at[0].toUpperCase() + at.slice(1))}.</p>` : ''}
    ${p.random ? '<p class="small muted">A possible spot: it’s at one of the dashed pins.</p>' : ''}
    ${q.quest ? `<p class="small ap-more"><a href="#/quests/${esc(q.quest)}" data-act="quest-open" data-id="${esc(q.quest)}">How to do this quest →</a></p>` : ''}`;
}

/* ------------------------------------------------------------ the page */

export function viewAtlas(id, kind, key) {
  const maps = atlasMaps();
  if (!maps.length) return '<div class="page"><h1>Interactive maps</h1><p>No map data in this copy of the guide.</p></div>';
  const m = maps.find((x) => x.id === id) || maps[0];
  const S = settings();
  S.map = m.id;
  return `
  <div class="atlas" data-map="${esc(m.id)}"${kind && key ? ` data-focus="${esc(kind)}" data-focus-id="${esc(key)}"` : ''}>
    <aside class="atlas-side">
      <div class="atlas-top">
        <div class="eyebrow">Interactive map</div>
        <nav class="atlas-tabs" aria-label="Maps">${maps.map((x) => `<a href="#/atlas/${esc(x.id)}" class="${x.id === m.id ? 'active' : ''}"${x.id === m.id ? ' aria-current="page"' : ''}>${esc(x.name)}</a>`).join('')}</nav>
        <div class="atlas-find">
          <input type="search" class="plain" data-input="atlas-find" placeholder="Find a place, material, chest, item…" autocomplete="off" spellcheck="false" aria-label="Find on this map">
          <div class="atlas-hits" hidden></div>
        </div>
      </div>
      <div class="atlas-layers">${panelHtml(m.id)}</div>
      <div class="atlas-foot">
        <button type="button" class="btn small" data-act="atlas-clear">Hide all pins</button>
        <button type="button" class="btn small" data-act="atlas-defaults">Defaults</button>
        <a class="small" href="#/maps/${esc(m.id)}">Map guide</a>
      </div>
    </aside>
    <div class="atlas-stage" tabindex="0" aria-label="${esc(m.name)} map. Drag to move, scroll to zoom, plus and minus keys zoom, arrow keys move.">
      <div class="atlas-world">${img(m.art || m.artSmall, `${m.name} map`, 'atlas-img', 'draggable="false"')}<div class="atlas-pins"></div></div>
      <div class="atlas-ctrl">
        <button type="button" data-act="atlas-zoom" data-z="in" title="Zoom in (+)" aria-label="Zoom in">+</button>
        <button type="button" data-act="atlas-zoom" data-z="out" title="Zoom out (−)" aria-label="Zoom out">−</button>
        <button type="button" data-act="atlas-zoom" data-z="fit" title="Show the whole map (0)" aria-label="Show the whole map"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z"/></svg></button>
      </div>
      <div class="atlas-pop" role="dialog" aria-live="polite" hidden></div>
      <div class="atlas-hint">Drag to move · scroll to zoom · click a pin · data from hunger-codex.com (${esc(G.atlas.gathered)})</div>
    </div>
  </div>`;
}

function swatch(l) {
  return l.glyph
    ? `<span class="al-sw glyph g-${l.glyph}" style="--c:${l.color}"></span>`
    : `<span class="al-sw ${l.cls}" style="--c:${l.color}"></span>`;
}

function panelHtml(id) {
  const S = settings();
  const Ls = layersFor(id);
  const count = (ls) => ls.reduce((n, l) => n + l.pins.length, 0);
  const mineProf = charState().gathering;
  const row = (l) => {
    const over = l.prof && l.prof === mineProf && lvl(l.prof) < l.level;
    return `<label class="al-row${over ? ' over' : ''}"><input type="checkbox" data-change="atlas-layer" data-key="${esc(l.key)}" ${S.on[l.key] ? 'checked' : ''}>${swatch(l)}<span class="al-name">${esc(l.label)}</span>${l.level ? `<span class="al-lv" title="${esc(anyProf(l.prof)?.name)} level needed">${l.level}</span>` : ''}<span class="al-count">${l.pins.length}</span></label>`;
  };
  const group = (sec, name, ls, extra = '') => {
    if (!ls.length) return '';
    const on = ls.filter((l) => S.on[l.key]).length;
    const open = !!S.open[sec];
    return `<div class="al-group${open ? ' open' : ''}">
      <div class="al-ghead"><input type="checkbox" data-change="atlas-group" data-keys="${esc(ls.map((l) => l.key).join('|'))}" ${on === ls.length ? 'checked' : ''}${on && on < ls.length ? ' data-mixed="1"' : ''} aria-label="Show every ${esc(name)} pin">
        <button type="button" class="al-gname" data-act="atlas-open" data-sec="${esc(sec)}" aria-expanded="${open}"><span>${esc(name)}</span>${extra}<span class="al-count">${count(ls)}</span><span class="al-caret" aria-hidden="true"></span></button></div>
      ${open ? `<div class="al-gbody">${ls.map(row).join('')}</div>` : ''}
    </div>`;
  };
  const sec = (s) => Ls.filter((l) => l.sec === s);
  const profs = [...PROFS].sort((a, b) => (b === mineProf) - (a === mineProf));
  return `
    <section class="al-sec"><h4>On the map</h4>${sec('basics').map(row).join('')}</section>
    <section class="al-sec">${questPanel(id)}</section>
    <section class="al-sec"><h4>Gathering</h4>
      ${profs.map((p) => group(`g:${p}`, anyProf(p)?.name || p, sec('gather').filter((l) => l.group === p), p === mineProf ? '<span class="tag ok">Yours</span>' : '')).join('')}
    </section>
    <section class="al-sec"><h4>Containers</h4>
      ${G.atlas.groups.map(([gid, name]) => group(`c:${gid}`, name, sec('box').filter((l) => l.group === gid))).join('')}
    </section>
    <section class="al-sec"><h4>Loot & keys</h4>
      ${group('loose', 'Loose pickups', sec('loose'))}
      ${group('keys', 'Keys & locked doors', sec('keys'))}
    </section>`;
}

function questPanel(id) {
  const S = settings();
  const sel = S.quest[id];
  const list = questsOf(id);
  const open = !!S.open.quests;
  return `<div class="al-group${open ? ' open' : ''}">
    <div class="al-ghead"><input type="checkbox" data-change="atlas-layer" data-key="qall" ${S.on.qall ? 'checked' : ''} aria-label="Show every quest’s spots" title="Show every quest’s spots">
      <button type="button" class="al-gname" data-act="atlas-open" data-sec="quests" aria-expanded="${open}"><span>Quests</span><span class="al-count">${list.length}</span><span class="al-caret" aria-hidden="true"></span></button></div>
    <label class="al-row al-mine"><input type="checkbox" data-change="atlas-layer" data-key="qopen" ${S.on.qopen ? 'checked' : ''}><span class="al-name">My open quests</span><span class="al-count">${list.filter(({ q }) => openNow(q)).length}</span></label>
    ${open ? `<div class="al-gbody">
      <p class="al-help">Pick a quest to pin its steps. Tick the box above to show every quest’s spots.</p>
      ${list.map(({ q, i }) => {
        const on = q.name === sel;
        const done = q.quest && state.quests[q.quest];
        const lit = !on && questShown(q, S, sel);
        const steps = [...new Map(q.markers.map((k) => [k[0], k[3]])).entries()].sort((a, b) => a[0] - b[0]);
        return `<button type="button" class="al-quest${on ? ' sel' : ''}${done ? ' done' : ''}" data-act="atlas-quest" data-i="${i}" aria-pressed="${on}">
            <span class="al-qname">${lit ? `<span class="al-dot" style="--c:${questColor(i)}"></span>` : ''}${esc(q.name)}${openNow(q) ? ' <span class="tag ok">Open</span>' : ''}${done ? ' <span class="al-done" title="Done">✓</span>' : ''}</span>
            <span class="al-qmeta">${esc(q.type)} · ${esc(q.giver)} · ${((n) => (n === 1 ? '1 spot' : `${n} spots`))(q.markers.filter((k) => k[4] !== 'Cave Entrance').length)}</span></button>
          ${on ? `<ol class="al-steps">${steps.map(([n, text]) => `<li><button type="button" class="obj-n" data-act="atlas-step" data-n="${n}" title="Show step ${n}">${n}</button><span>${esc(text)}</span></li>`).join('')}</ol>
            <p class="al-qlink small">${questLink(q, q.quest ? 'Open the quest page →' : 'Quest on hunger-codex')}</p>` : ''}`;
      }).join('')}
    </div>` : ''}
  </div>`;
}

/* ------------------------------------------------------------ the live map: pan, zoom, pins, popup */

let cur = null; // the map on screen
const views = new Map(); // map id -> { k, x, y, fitted }, so the view survives re-renders

/** Called by main.js after the page is in the document. `fresh` is false when the same page is re-rendered. */
export function mountAtlas(root, fresh) {
  if (cur?.ro) cur.ro.disconnect();
  const id = root.dataset.map;
  const stage = $('.atlas-stage', root);
  cur = { id, root, stage, world: $('.atlas-world', root), pinsEl: $('.atlas-pins', root), pop: $('.atlas-pop', root), drawn: [], popAt: null, k: 1, x: 0, y: 0 };
  syncMixed();
  measure();
  drawPins();
  const saved = views.get(id);
  if (saved) { Object.assign(cur, saved); if (cur.fitted) fit(); else { clampPan(); apply(); } } else fit();
  bindStage(cur);
  cur.ro = new ResizeObserver(() => {
    if (!cur || cur.stage !== stage || !stage.isConnected) return;
    measure();
    if (cur.fitted) fit(); else { clampPan(); apply(); }
  });
  cur.ro.observe(stage);
  const input = $('.atlas-find input', root);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); $('.atlas-hits button', root)?.click(); }
    if (e.key === 'Escape' && input.value) { e.stopPropagation(); input.value = ''; showHits(''); }
  });
  input.addEventListener('focus', () => { if (input.value) showHits(input.value); });
  root.addEventListener('pointerdown', (e) => { if (!e.target.closest('.atlas-find')) $('.atlas-hits', root).hidden = true; });
  if (fresh && root.dataset.focus) focusOn(root.dataset.focus, root.dataset.focusId);
}

function measure() {
  const c = cur;
  c.w = c.stage.clientWidth || 800;
  c.h = c.stage.clientHeight || 600;
  c.fitK = Math.min(c.w, c.h) / SIZE;
  c.minK = c.fitK * 0.8;
  c.maxK = Math.max(MAX_ZOOM, c.fitK * 4);
}

function apply() {
  const c = cur;
  c.world.style.transform = `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px) scale(${c.k.toFixed(5)})`;
  c.world.style.setProperty('--inv', (1 / c.k).toFixed(5));
  views.set(c.id, { k: c.k, x: c.x, y: c.y, fitted: c.fitted });
  if (c.labelK !== c.k) declutter();
  placePop();
}

// Place names that would overlap one already shown are hidden (they show on hover, or when you zoom in).
// The map guide's own loot places get first pick. Labels keep their screen size, so only zooming changes this.
function declutter() {
  const c = cur;
  c.labelK = c.k;
  const shown = [];
  for (const L of c.labels || []) {
    if (!L.w) { L.w = L.b.offsetWidth; L.h = L.b.offsetHeight; }
    const x = L.p.u * SIZE * c.k; const y = L.p.v * SIZE * c.k;
    const box = [x - 7, y - L.h / 2, x + 13 + L.w, y + L.h / 2];
    const hit = shown.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]);
    L.el.classList.toggle('nolabel', hit);
    if (!hit) shown.push(box);
  }
}

function clampPan() {
  const c = cur;
  const s = SIZE * c.k;
  const mx = c.w * 0.5; const my = c.h * 0.5; // the map can go half a screen past each edge
  c.x = s + 2 * mx <= c.w ? (c.w - s) / 2 : clamp(c.x, c.w - s - mx, mx);
  c.y = s + 2 * my <= c.h ? (c.h - s) / 2 : clamp(c.y, c.h - s - my, my);
}

function fit() {
  const c = cur;
  c.k = c.fitK;
  c.x = (c.w - SIZE * c.k) / 2;
  c.y = (c.h - SIZE * c.k) / 2;
  c.fitted = true;
  apply();
}

function glide() {
  cur.world.classList.add('glide');
  clearTimeout(cur.glideT);
  cur.glideT = setTimeout(() => cur?.world.classList.remove('glide'), 320);
}

function zoomAt(k, sx, sy) {
  const c = cur;
  k = clamp(k, c.minK, c.maxK);
  c.x = sx - (sx - c.x) * (k / c.k);
  c.y = sy - (sy - c.y) * (k / c.k);
  c.k = k;
  c.fitted = false;
  clampPan();
  apply();
}

/** Show these spots ([u, v] pairs) as large as fits, up to `most` times the whole-map zoom. */
function fitTo(list, most = 3) {
  const c = cur;
  if (!list.length) return;
  const us = list.map((p) => p[0]); const vs = list.map((p) => p[1]);
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  const pad = 70;
  const k = clamp(Math.min((c.w - 2 * pad) / Math.max(1, (u1 - u0) * SIZE), (c.h - 2 * pad) / Math.max(1, (v1 - v0) * SIZE)), c.fitK, c.fitK * most);
  c.k = clamp(k, c.minK, c.maxK);
  c.x = c.w / 2 - ((u0 + u1) / 2) * SIZE * c.k;
  c.y = c.h / 2 - ((v0 + v1) / 2) * SIZE * c.k;
  c.fitted = false;
  glide();
  clampPan();
  apply();
}

function bindStage(c) {
  const st = c.stage;
  const down = new Map(); // pointer id -> [x, y]
  let drag = null;
  const local = (x, y) => { const r = st.getBoundingClientRect(); return [x - r.left, y - r.top]; };
  const pinch = () => {
    const [[x1, y1], [x2, y2]] = [...down.values()];
    return { d: Math.hypot(x2 - x1, y2 - y1), mid: local((x1 + x2) / 2, (y1 + y2) / 2), k: c.k };
  };
  st.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.atlas-pop, .atlas-ctrl')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    st.focus({ preventScroll: true });
    down.set(e.pointerId, [e.clientX, e.clientY]);
    try { st.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    if (down.size === 1) drag = { x: e.clientX, y: e.clientY, ox: c.x, oy: c.y, moved: false, pin: e.target.closest('.ap') };
    else if (down.size === 2) drag = { moved: true, pinch: pinch() };
  });
  st.addEventListener('pointermove', (e) => {
    if (!down.has(e.pointerId) || !drag) return;
    down.set(e.pointerId, [e.clientX, e.clientY]);
    if (down.size === 2 && drag.pinch) {
      const now = pinch();
      const [mx, my] = drag.pinch.mid;
      zoomAt(drag.pinch.k * (now.d / Math.max(1, drag.pinch.d)), mx, my);
      c.x += now.mid[0] - mx; c.y += now.mid[1] - my;
      drag.pinch.mid = now.mid; drag.pinch.k = c.k; drag.pinch.d = now.d;
      clampPan(); apply();
      return;
    }
    const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    st.classList.add('dragging');
    c.x = drag.ox + dx; c.y = drag.oy + dy; c.fitted = false;
    clampPan(); apply();
  });
  const end = (e) => {
    if (!down.has(e.pointerId)) return;
    down.delete(e.pointerId);
    if (down.size) { // one finger still down after a pinch: carry on as a drag from here
      const [x, y] = [...down.values()][0];
      drag = { x, y, ox: c.x, oy: c.y, moved: true };
      return;
    }
    st.classList.remove('dragging');
    if (drag && !drag.moved && e.type === 'pointerup') {
      if (drag.pin) openPop(Number(drag.pin.dataset.p)); else closePop();
    }
    drag = null;
  };
  st.addEventListener('pointerup', end);
  st.addEventListener('pointercancel', end);
  st.addEventListener('wheel', (e) => {
    if (e.target.closest('.atlas-pop')) return; // let a long popup scroll
    e.preventDefault();
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    const [sx, sy] = local(e.clientX, e.clientY);
    zoomAt(c.k * Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018)), sx, sy); // ctrlKey: a touchpad pinch
  }, { passive: false });
  st.addEventListener('dblclick', (e) => {
    if (e.target.closest('.atlas-pop, .atlas-ctrl, .ap')) return;
    const [sx, sy] = local(e.clientX, e.clientY);
    glide();
    zoomAt(c.k * 2, sx, sy);
  });
  st.addEventListener('keydown', (e) => {
    if (e.target !== st) return;
    const step = 90;
    const keys = {
      '+': () => zoomAt(c.k * 1.4, c.w / 2, c.h / 2), '=': () => zoomAt(c.k * 1.4, c.w / 2, c.h / 2),
      '-': () => zoomAt(c.k / 1.4, c.w / 2, c.h / 2), _: () => zoomAt(c.k / 1.4, c.w / 2, c.h / 2), 0: fit,
      ArrowLeft: () => { c.x += step; }, ArrowRight: () => { c.x -= step; }, ArrowUp: () => { c.y += step; }, ArrowDown: () => { c.y -= step; },
      Escape: closePop,
    };
    const fn = keys[e.key];
    if (!fn || (e.key === 'Escape' && !c.popAt)) return;
    e.preventDefault();
    if (e.key === 'Escape') e.stopPropagation();
    fn();
    if (e.key.startsWith('Arrow')) { c.fitted = false; glide(); clampPan(); apply(); }
  });
}

function drawPins() {
  const c = cur;
  const S = settings();
  const layers = [...layersFor(c.id).filter((l) => S.on[l.key]), ...questLayers(c.id)].sort((a, b) => a.z - b.z);
  const html = [];
  const mine = charState().gathering;
  const have = PROFS.includes(mine) ? lvl(mine) : 0;
  c.drawn = [];
  for (const l of layers) {
    const over = l.prof === mine && have < l.level;
    for (const p of l.pins) {
      const i = c.drawn.push({ l, p }) - 1;
      html.push(`<i class="ap ${l.glyph ? `glyph g-${l.glyph}` : l.cls}${p.cls || ''}${over ? ' over' : ''}" style="left:${(p.u * 100).toFixed(2)}%;top:${(p.v * 100).toFixed(2)}%;--c:${l.color}" data-p="${i}"${p.attrs || ''} title="${esc(p.title || l.title || l.label)}">${p.inner || ''}</i>`);
    }
  }
  c.pinsEl.innerHTML = html.join('');
  c.labels = $$('.ap.place', c.pinsEl).map((el) => ({ el, b: el.firstElementChild, p: c.drawn[el.dataset.p].p, w: 0, h: 0 }))
    .sort((a, b) => (a.p.gi ?? 99) - (b.p.gi ?? 99)); // the map guide's order: its dungeon and best places first
  c.labelK = null;
  closePop();
}

function openPop(i) {
  const c = cur;
  const d = c.drawn[i];
  if (!d) return;
  $$('.ap.sel', c.pinsEl).forEach((el) => el.classList.remove('sel'));
  $(`.ap[data-p="${i}"]`, c.pinsEl)?.classList.add('sel');
  c.pop.innerHTML = `<button type="button" class="ap-close" data-act="atlas-pop-close" aria-label="Close">×</button>${d.l.pop(d.p)}`;
  c.pop.hidden = false;
  c.popAt = [d.p.u, d.p.v];
  placePop();
}

function closePop() {
  const c = cur;
  if (!c) return;
  c.popAt = null;
  c.pop.hidden = true;
  $$('.ap.sel', c.pinsEl).forEach((el) => el.classList.remove('sel'));
}

function placePop() {
  const c = cur;
  if (!c.popAt) return;
  const sx = c.x + c.popAt[0] * SIZE * c.k;
  const sy = c.y + c.popAt[1] * SIZE * c.k;
  const pw = c.pop.offsetWidth; const ph = c.pop.offsetHeight;
  const left = clamp(sx - pw / 2, 8, Math.max(8, c.w - pw - 8));
  let top = sy - ph - 18;
  if (top < 8) top = sy + 18;
  top = clamp(top, 8, Math.max(8, c.h - ph - 8));
  c.pop.style.transform = `translate(${left.toFixed(0)}px, ${top.toFixed(0)}px)`;
  c.pop.classList.toggle('off', sx < -20 || sy < -20 || sx > c.w + 20 || sy > c.h + 20);
}

function syncMixed() {
  for (const el of $$('[data-mixed="1"]', cur.root)) el.indeterminate = true;
}

function refreshPanel() {
  const box = $('.atlas-layers', cur.root);
  const top = box.scrollTop;
  box.innerHTML = panelHtml(cur.id);
  box.scrollTop = top;
  syncMixed();
}

function refresh() { refreshPanel(); drawPins(); declutter(); }

/** Light up one layer's pins for a moment. */
function flash(key) {
  const els = [];
  for (const el of $$('.ap', cur.pinsEl)) if (cur.drawn[el.dataset.p]?.l.key === key) { el.classList.add('hl'); els.push(el); }
  setTimeout(() => els.forEach((el) => el.classList.remove('hl')), 2400);
}

function showLayer(key) {
  const S = settings();
  const l = layersFor(cur.id).find((x) => x.key === key);
  if (!l) return;
  if (!S.on[key]) { S.on[key] = true; save(); }
  if (l.group) {
    const sec = l.sec === 'gather' ? `g:${l.group}` : `c:${l.group}`;
    if (!S.open[sec]) { S.open[sec] = true; save(); }
  } else if (l.sec === 'loose' || l.sec === 'keys') {
    if (!S.open[l.sec]) { S.open[l.sec] = true; save(); }
  }
  refresh();
  fitTo(l.pins.map((p) => [p.u, p.v]), l.pins.length > 1 ? 3 : 2.5);
  flash(key);
}

function showPlace(i) {
  const S = settings();
  if (!S.on.places) { S.on.places = true; save(); refresh(); }
  const p = layersFor(cur.id)[0].pins[i];
  if (!p) return;
  fitTo([[p.u, p.v]], 2.5);
  const c = cur;
  const at = c.drawn.findIndex((d) => d.p === p);
  setTimeout(() => { if (cur === c) openPop(at); }, 340); // after the glide, so the popup lands next to the pin
}

function selectQuest(i, zoom = true) {
  const S = settings();
  const q = G.atlas.maps[cur.id].quests[i];
  if (!q) return;
  S.quest[cur.id] = S.quest[cur.id] === q.name && !zoom ? null : q.name;
  S.open.quests = true;
  save();
  refresh();
  $('.al-quest.sel', cur.root)?.scrollIntoView({ block: 'nearest' });
  if (S.quest[cur.id] && zoom) fitTo(q.markers.map((k) => [k[1] / 1e4, k[2] / 1e4]), 2.5);
}

function focusOn(kind, key) {
  if (kind === 'place') {
    const i = placeSlugs(cur.id).indexOf(key);
    if (i >= 0) showPlace(i);
  } else if (kind === 'quest') {
    const i = G.atlas.maps[cur.id].quests.findIndex((q) => q.quest === key || q.href.includes(`/quests/${key}/`));
    if (i >= 0) selectQuest(i);
  } else if (kind === 'open') { // every open quest's spots at once
    const S = settings();
    S.on.qopen = true;
    S.quest[cur.id] = null;
    S.open.quests = true;
    save();
    refresh();
    const spots = questLayers(cur.id).flatMap((l) => l.pins.map((p) => [p.u, p.v]));
    if (spots.length) fitTo(spots, 2);
  } else if (kind === 'layer') {
    showLayer(key);
  }
}

/* ------------------------------------------------------------ find on this map */

function findHits(q) {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  const match = (s) => { const n = norm(s); return words.every((w) => n.includes(w)); };
  const id = cur.id;
  const Ls = layersFor(id);
  const hits = [];
  Ls[0].pins.forEach((p, i) => { if (match(p.name)) hits.push({ kind: 'Place', name: p.name, go: `place:${i}`, rank: 0 }); });
  const KIND = { basics: 'On the map', gather: 'Gathering', box: 'Container', loose: 'Loose pickups', keys: 'Keys & locks' };
  for (const l of Ls.slice(1)) {
    const node = l.nodeNames?.find(match);
    if (match(l.label) || node) hits.push({ kind: KIND[l.sec], name: l.label, sub: `${l.pins.length} on this map${node && !match(l.label) ? ` · from ${node}` : ''}`, go: `layer:${l.key}`, rank: 1 });
  }
  G.atlas.maps[id].quests.forEach((x, i) => { if (match(x.name)) hits.push({ kind: `${x.type} quest`, name: x.name, sub: `${x.markers.length} spots`, go: `quest:${i}`, rank: 2 }); });
  // Containers whose most likely finds include a matching item (their loot tables go further than this).
  const holders = [];
  for (const l of Ls.filter((x) => x.sec === 'box')) {
    let best = null;
    for (const ref of new Set(l.pins.map((p) => p.ref))) {
      for (const [n, chance] of G.atlas.containers[ref]?.holds || []) if (match(n) && (!best || chance > best[1])) best = [n, chance];
    }
    if (best) holders.push({ kind: 'Can hold it', name: l.label, sub: `${best[0]} ${best[1]}% each · ${l.pins.length} on this map`, go: `layer:${l.key}`, rank: 3, chance: best[1] });
  }
  holders.sort((a, b) => b.chance - a.chance);
  return [...hits.sort((a, b) => a.rank - b.rank), ...holders].slice(0, 14);
}

function showHits(q) {
  const box = $('.atlas-hits', cur.root);
  const hits = findHits(q);
  if (!norm(q)) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = hits.length
    ? hits.map((h) => `<button type="button" data-act="atlas-hit" data-go="${esc(h.go)}"><span class="ah-name">${esc(h.name)}</span><span class="ah-sub">${esc(h.kind)}${h.sub ? ` · ${esc(h.sub)}` : ''}</span></button>`).join('')
    : '<p class="ah-empty">Nothing on this map by that name. Try “mill”, “copper”, “vial” or “strongbox”.</p>';
}

/* ------------------------------------------------------------ actions */

onChange('atlas-layer', (el) => { settings().on[el.dataset.key] = el.checked; save(); refresh(); });
onChange('atlas-group', (el) => {
  const S = settings();
  for (const k of el.dataset.keys.split('|')) S.on[k] = el.checked;
  save();
  refresh();
});
onClick('atlas-open', (el) => {
  const S = settings();
  S.open[el.dataset.sec] = !S.open[el.dataset.sec];
  save();
  refreshPanel();
});
onClick('atlas-quest', (el) => selectQuest(Number(el.dataset.i), !el.classList.contains('sel')));
onClick('atlas-step', (el) => {
  const q = G.atlas.maps[cur.id].quests.find((x) => x.name === settings().quest[cur.id]);
  const n = Number(el.dataset.n);
  if (!q) return;
  fitTo(q.markers.filter((k) => k[0] === n).map((k) => [k[1] / 1e4, k[2] / 1e4]), 3);
  // Say where it is: the cave entrance if there is one, otherwise the first spot.
  const c = cur;
  const mine = (d) => d.l.key.startsWith('quest:') && d.p.n === n && G.atlas.maps[c.id].quests[d.l.key.slice(6)] === q;
  const at = c.drawn.findIndex((d) => mine(d) && d.p.cave);
  const i = at >= 0 ? at : c.drawn.findIndex(mine);
  setTimeout(() => { if (cur === c && i >= 0) openPop(i); }, 340);
});
onClick('atlas-zoom', (el) => {
  const c = cur;
  glide();
  if (el.dataset.z === 'fit') fit();
  else zoomAt(c.k * (el.dataset.z === 'in' ? 1.6 : 1 / 1.6), c.w / 2, c.h / 2);
});
onClick('atlas-pop-close', () => closePop());
onClick('atlas-clear', () => { settings().on = {}; save(); refresh(); });
onClick('atlas-defaults', () => { const keep = state.atlas.quest; state.atlas = null; settings().quest = keep; save(); refresh(); });
onClick('atlas-hit', (el) => {
  $('.atlas-hits', cur.root).hidden = true;
  const [kind, ...rest] = el.dataset.go.split(':');
  const key = rest.join(':');
  if (kind === 'place') showPlace(Number(key));
  else if (kind === 'layer') showLayer(key);
  else if (kind === 'quest') selectQuest(Number(key));
});
onInput('atlas-find', (el) => showHits(el.value));
