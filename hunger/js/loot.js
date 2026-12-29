// Where things turn up, and which quests are open: shared by the quest pages, item pages, dashboard and run planner.
// Loot chances come from the interactive maps' tables (each container's most likely finds).

import { esc, img, norm, onClick } from './util.js';
import {
  G, state, save, myProfIds, anyProf, item as itemOf, quest, isDone, missing, isOpen, openQuests, earlier,
} from './store.js';
import { placeSlugs } from './views-atlas.js';

export const itemLink = (id, label, withIcon = true) => {
  const it = itemOf(id);
  if (!it) return esc(label ?? id);
  return `<a href="#/item/${esc(id)}" class="item-link r-text-${esc(it.rarity || 'none')}">${withIcon && it.icon ? img(it.icon, '', 'ii') : ''}${esc(label ?? it.name)}</a>`;
};

/* ------------------------------------------------------------------ quests: done, open or still locked */

export { quest, isDone, missing, isOpen, openQuests, earlier };
export const openAttrs = (q) => `data-act="quest-open" data-id="${esc(q.id)}"`;

/** The expedition map a quest map id belongs to: itself, or the map a dungeon is under. */
export const hostMap = (id) => (G.mapGuides.find((m) => m.id === id) || G.mapGuides.find((m) => m.dungeon?.id === id))?.id;
export const questHosts = (q) => new Set([...q.maps.map((m) => m.map), ...q.objectives.flatMap((o) => o.maps || [])].map(hostMap).filter(Boolean));

/* ------------------------------------------------------------------ items collected so far */

export const needKey = (need) => need.item || norm(need.name);
export const have = (key) => state.have[key] || 0;
export function setHave(key, n) {
  if (n > 0) state.have[key] = Math.min(999, n); else delete state.have[key];
  save();
  for (const el of document.querySelectorAll(`.have[data-key="${CSS.escape(key)}"]`)) fillCounter(el);
}
function fillCounter(el) {
  const n = have(el.dataset.key);
  const want = Number(el.dataset.want);
  el.classList.toggle('full', n >= want);
  el.querySelector('.have-n').textContent = `${n} / ${want}`;
}
/** −, "3 / 10", + for an item a quest asks for. */
export function counterHtml(key, want, name) {
  const n = have(key);
  return `<span class="have${n >= want ? ' full' : ''}" data-key="${esc(key)}" data-want="${want}">
    <button type="button" data-act="have" data-delta="-1" aria-label="One fewer ${esc(name)}">−</button>
    <span class="have-n" aria-live="polite">${n} / ${want}</span>
    <button type="button" data-act="have" data-delta="1" aria-label="One more ${esc(name)}">+</button></span>`;
}
onClick('have', (el) => {
  const box = el.closest('.have');
  setHave(box.dataset.key, have(box.dataset.key) + Number(el.dataset.delta));
});

/* ------------------------------------------------------------------ where an item turns up */

const found = new Map();
const pctIn = (name) => new RegExp(`(?:^|, )${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ([\\d.]+)%`, 'i');

function nearestPlace(places, u, v) {
  let best = -1;
  let bd = 700 * 700; // within 7% of the map's width of a named place
  places.forEach(([, pu, pv], i) => { const d = (pu - u) ** 2 + (pv - v) ** 2; if (d < bd) { bd = d; best = i; } });
  return best;
}

/** Container kinds, places (best first, all maps), gathering nodes, Hunger drops and quests for one item. */
export function whereFound(id, name) {
  const key = id || `name:${norm(name)}`;
  if (found.has(key)) return found.get(key);
  const n = norm(name);
  const res = { kinds: [], places: [], gather: [], drops: [], quests: [], wanted: [], spots: 0 };
  const A = G.atlas;
  if (A) {
    const refs = new Map();
    for (const [ref, c] of Object.entries(A.containers)) {
      const h = c.holds.find(([hn, , hid]) => (id && hid === id) || norm(hn) === n);
      if (h) refs.set(ref, { name: c.name, pct: h[1], spawn: (c.spawn?.[0] ?? 100) / 100 });
    }
    const kinds = new Map();
    for (const r of refs.values()) kinds.set(r.name, Math.max(kinds.get(r.name) || 0, r.pct));
    const at = new Map();
    const add = (mid, M, spots, kind, layer, odds) => {
      for (const s of spots.split(' ')) {
        const [u, v] = s.split(',').map(Number);
        res.spots++;
        const i = nearestPlace(M.places, u, v);
        if (i < 0) continue;
        const k = `${mid}|${i}`;
        const e = at.get(k) || { map: mid, i, name: M.places[i][0], n: 0, odds: 0, kinds: new Map() };
        e.n++;
        e.odds += odds;
        e.kinds.set(kind, { n: (e.kinds.get(kind)?.n || 0) + 1, layer });
        at.set(k, e);
      }
    };
    const re = pctIn(name);
    for (const [mid, M] of Object.entries(A.maps)) {
      for (const c of M.containers) for (const [ref, spots] of c.sets) {
        const r = refs.get(ref);
        if (r) add(mid, M, spots, c.name, `c:${c.name}`, (r.spawn * r.pct) / 100);
      }
      for (const l of M.loose) for (const [text, spots] of l.sets) {
        const m = text.match(re);
        if (!m) continue;
        kinds.set(`${l.name} (lying loose)`, Math.max(kinds.get(`${l.name} (lying loose)`) || 0, Number(m[1])));
        add(mid, M, spots, `${l.name} (loose)`, `l:${l.name}`, Number(m[1]) / 100);
      }
      for (const g of M.gather) {
        if ((id && g.item === id) || norm(g.name) === n) res.gather.push({ map: mid, g });
      }
    }
    res.kinds = [...kinds].sort((a, b) => b[1] - a[1]);
    res.places = [...at.values()].sort((a, b) => b.odds - a.odds);
  }
  if (id) for (const c of G.hunger.creatures) { const l = c.loot?.find((x) => x.id === id); if (l) res.drops.push({ c, chance: l.chance }); }
  for (const q of G.quests) {
    for (const [when, rs] of [['reward', q.rewards], ['accept', q.onAccept]]) {
      for (const r of rs) if ((id && r.item === id) || norm(r.name) === n) res.quests.push({ q, qty: r.qty, when });
    }
    for (const o of q.objectives) if (o.need && ((id && o.need.item === id) || norm(o.need.name) === n)) res.wanted.push({ q, qty: o.need.qty });
  }
  found.set(key, res);
  return res;
}

export const givesText = (x) => `${x.qty} ${x.when === 'accept' ? 'when you accept it' : 'as a reward'}`;
export const way = (label, html) => (html ? `<div class="way"><span class="way-k">${esc(label)}</span><div class="way-v">${html}</div></div>` : '');
export const pct = (p) => `${p >= 10 ? Math.round(p) : Number(p.toFixed(1))}%`;
export const mapGuideName = (id) => G.mapGuides.find((m) => m.id === id)?.name || id;
export const placeLink = (mapId, i, label) => {
  const slug = G.atlas?.maps[mapId] && placeSlugs(mapId)[i];
  return slug ? `<a href="#/atlas/${esc(mapId)}/place/${esc(slug)}">${esc(label)}</a>` : esc(label);
};
/** "3× Wardrobe, 2× Coat": the containers behind a best place. */
export const placeKinds = (e, most = 2) => [...e.kinds].sort((a, b) => b[1].n - a[1].n).slice(0, most).map(([k, x]) => `${x.n}× ${esc(k)}`).join(', ');

function craftWay(it) {
  if (!it || !(it.kind === 'crafted' || it.kind === 'refined')) return '';
  const p = anyProf(it.profession);
  const mine = myProfIds().includes(it.profession);
  const parts = (it.ingredients || []).map(([id, n]) => `<span class="chip-ing">${n}× ${itemLink(id)}</span>`).join(' ');
  return way('Craft it', `<b>${esc(p?.name || it.profession)}</b> level ${esc(it.level)} ${mine ? '<span class="tag ok">Yours</span>' : ''}
    ${parts ? `<div class="ings">${parts}</div>` : ''}`);
}

/** The "how to get it" rows. onItemPage leaves out what the item's page already says (recipe, drops, nodes). */
export function waysHtml(id, name, onItemPage = false) {
  const it = id ? itemOf(id) : null;
  const f = whereFound(id, name);
  const places = f.places.slice(0, 5);
  const top = places[0];
  const topKind = top && [...top.kinds].sort((a, b) => b[1].n - a[1].n)[0];
  const rows = [
    onItemPage ? '' : craftWay(it),
    onItemPage ? '' : way('Dropped by', f.drops.map(({ c, chance }) => `<a class="cre" href="#/hunger/${esc(c.id)}">${img(c.looks?.[0], '', 'cre-img')}${esc(c.name)} <span class="muted">${esc(chance)}</span></a>`).join(' ')),
    way('Found in', f.kinds.slice(0, 6).map(([k, p]) => `<span class="chip-src">${esc(k)} <b>${pct(p)}</b></span>`).join(' ')
      + (f.kinds.length > 6 ? ` <span class="small muted">and ${f.kinds.length - 6} more kinds</span>` : '')),
    way('Best places', places.length ? `<ol class="best">${places.map((e) => `<li>${placeLink(e.map, e.i, e.name)}
        <span class="muted">· ${esc(mapGuideName(e.map))} · ${placeKinds(e)}</span></li>`).join('')}</ol>
        ${topKind ? `<a class="small" href="#/atlas/${esc(top.map)}/layer/${encodeURIComponent(topKind[1].layer)}">Show every ${esc(topKind[0].replace(/ \(loose\)$/, ''))} on the ${esc(mapGuideName(top.map))} map →</a>` : ''}` : ''),
    way('Gather it', f.gather.map(({ map, g }) => `${esc(anyProf(g.prof)?.name || g.prof)}: ${g.nodes.map((x) => esc(x.name)).join(', ')} <span class="muted">(${esc(mapGuideName(map))})</span>
      <a class="small" href="#/atlas/${esc(map)}/layer/${encodeURIComponent(`g:${g.name}`)}">Show on the map →</a>`).join('<br>')),
    way('Also from', f.quests.slice(0, 4).map((x) => `<a href="#/quests/${esc(x.q.id)}" ${openAttrs(x.q)}>${esc(x.q.name)}</a> <span class="muted">(${givesText(x)})</span>`).join(', ')),
    onItemPage ? way('Wanted for', f.wanted.map((x) => `<a href="#/quests/${esc(x.q.id)}" ${openAttrs(x.q)}>${esc(x.q.name)}</a> <span class="muted">(${x.qty} for ${esc(x.q.giver)}${isDone(x.q) ? ', done' : ''})</span>`).join(', ')) : '',
  ].join('');
  return rows + (f.kinds.length ? '<p class="small faint">Chances are for one container holding it, from its most likely finds. Best places count the containers near each named place.</p>' : '');
}
