// Plan a run (#/run/<map>): everything your open quests want from one map on one page. Marked spots with a letter
// per quest, one shopping list with counters, and the places that cover the most of that list.

import { esc, img, plural } from './util.js';
import { G, item as itemOf, isOpen, isDone, openQuests } from './store.js';
import { openAttrs, questHosts, hostMap, needKey, counterHtml, have, whereFound, placeLink, placeKinds, itemLink, mapGuideName } from './loot.js';
import { questMap, overviewHtml, diffTag, summary } from './views-quests.js';
import { whereIs, caveText } from './views-atlas.js';

const COLORS = ['#c4161f', '#2e6fb0', '#2f8a43', '#8e44ad', '#b35900', '#00798c', '#ad1457', '#546e7a', '#7a5c00'];
const upper = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');

/** Items a set of quests still asks for: [{ key, item, name, qty, icon, quests }]. */
function shopping(quests) {
  const out = new Map();
  for (const q of quests) for (const o of q.objectives) {
    if (!o.need) continue;
    const key = needKey(o.need);
    const e = out.get(key) || { key, item: o.need.item, name: o.need.name, qty: 0, icon: itemOf(o.need.item)?.icon || o.need.icon, quests: [] };
    e.qty += o.need.qty;
    if (!e.quests.includes(q)) e.quests.push(q);
    out.set(key, e);
  }
  return [...out.values()];
}

function balloonNear(id, u, v) {
  let best = null;
  for (const s of (G.atlas?.maps[id]?.balloons || '').split(' ').filter(Boolean)) {
    const [bu, bv] = s.split(',').map((x) => Number(x) / 1e4);
    const d = Math.hypot(bu - u, bv - v);
    if (!best || d < best.d) best = { u: bu, v: bv, d };
  }
  return best;
}

export function viewRun(mapArg) {
  const open = openQuests();
  const maps = G.mapGuides;
  const at = Object.fromEntries(maps.map((m) => [m.id, open.filter((q) => questHosts(q).has(m.id))]));
  const best = [...maps].sort((a, b) => at[b.id].length - at[a.id].length)[0];
  const m = maps.find((x) => x.id === mapArg) || best;
  const here = at[m.id];
  const items = shopping(open);
  const tasks = open.filter((q) => !questHosts(q).size && !q.objectives.some((o) => o.need));

  const letters = new Map(here.map((q, i) => [q, { letter: String.fromCharCode(65 + (i % 26)), color: COLORS[i % COLORS.length] }]));
  const marks = here.flatMap((q) => q.maps.filter((x) => x.map === m.id).flatMap((x) => x.markers.map((k) => ({
    ...k, n: `${letters.get(q).letter}${k.n}`, label: `${q.name}: step ${k.n}${k.label ? ` · ${k.label}` : ''}`, color: letters.get(q).color,
  }))));

  return `
  <div class="page wide run-page">
    <div class="eyebrow"><a href="#/quests">Quests</a></div>
    <h1>Plan a run</h1>
    <p class="muted">What your open quests want from each map, so one trip can cover several. A quest is open when you’ve ticked the ones before it.
      If this looks wrong, <a href="#/quests">tick the quests you’ve finished</a>.</p>
    <nav class="run-maps" aria-label="Maps">${maps.map((x) => `
      <a href="#/run/${esc(x.id)}" class="run-map${x.id === m.id ? ' active' : ''}"${x.id === m.id ? ' aria-current="page"' : ''}>
        <b>${esc(x.name)}</b><span class="small">${at[x.id].length ? plural(at[x.id].length, 'open quest') : 'No marked quests'}</span>
        ${x.id === best.id && at[x.id].length ? '<span class="tag ok">Most to do</span>' : ''}</a>`).join('')}</nav>

    <div class="run-cols">
      <div>
        <h2>Quests on ${esc(m.name)}</h2>
        ${here.length ? here.map((q) => runQuest(q, m.id, letters.get(q))).join('') : `<p class="muted">None of your open quests has a marked spot here.${items.length ? ' It can still be good for the shopping list.' : ''}</p>`}
      </div>
      <aside class="run-side">
        ${overviewHtml(questMap(m.id), marks)}
        <p class="small">${marks.length ? `<a href="#/atlas/${esc(m.id)}/open/quests">Open these on the interactive map →</a>` : `<a href="#/atlas/${esc(m.id)}">Interactive map →</a>`} · <a href="#/maps/${esc(m.id)}">Map guide →</a></p>
      </aside>
    </div>

    ${items.length ? shoppingHtml(items, m) : ''}
    ${tasks.length ? `<h2>No map needed</h2><ul class="run-tasks">${tasks.map((q) => `<li><a href="#/quests/${esc(q.id)}" ${openAttrs(q)}>${esc(q.name)}</a> <span class="muted">· ${esc(q.giver)} · ${esc(summary(q))}</span></li>`).join('')}</ul>` : ''}
    ${laterHtml()}
  </div>`;
}

function runQuest(q, mapId, { letter, color }) {
  const person = G.people.find((p) => p.name === q.giver);
  const spots = q.maps.filter((x) => x.map === mapId).flatMap((x) => x.markers);
  const steps = q.objectives.filter((o) => (o.maps || []).some((x) => hostMap(x) === mapId) || spots.some((k) => k.n === o.n));
  const real = spots.filter((k) => !k.cave);
  const mid = real.length === 1 || (real.length && real.every((k) => k.n === real[0].n && Math.hypot(k.u - real[0].u, k.v - real[0].v) < 0.1)) ? real[0] : null;
  const out = mid && balloonNear(mapId, mid.u, mid.v);
  const outAt = out && whereIs(mapId, out.u, out.v, 1);
  return `
    <article class="card run-quest" style="--q:${color}">
      <header><span class="rq-letter">${letter}</span>
        <div><a class="rq-name" href="#/quests/${esc(q.id)}" ${openAttrs(q)}>${esc(q.name)}</a> ${diffTag(q)}
          <div class="small muted">${person ? img(person.img, '', 'rq-giver') : ''}${esc(q.giver)}${q.coins ? ` · ${esc(q.coins)}` : ''}${q.xp ? ` · ${esc(q.xp)} XP` : ''}</div></div>
        <label class="done-toggle"><input type="checkbox" data-change="quest" data-id="${esc(q.id)}"> Done</label></header>
      <ol class="rq-steps">${(steps.length ? steps : q.objectives.filter((o) => o.n)).map((o) => {
        const ks = spots.filter((k) => k.n === o.n);
        const cave = ks.find((k) => k.cave);
        const pins = ks.filter((k) => !k.cave);
        const inside = !ks.length && (o.maps || []).find((x) => x !== mapId && hostMap(x) === mapId);
        const at = cave ? caveText(mapId, cave, pins[0]) : inside ? `Inside ${questMap(inside)?.name || 'the dungeon'}, the dungeon on this map.`
          : pins.length === 1 ? pins[0].label || upper(whereIs(mapId, pins[0].u, pins[0].v)) : pins.length ? `At one of ${pins.length} spots${pins[0].label ? `: ${pins.map((k) => k.label).filter(Boolean).join(', ')}` : ''}` : '';
        return `<li><span class="rq-n">${letter}${o.n ?? ''}</span><div>${esc(o.text)}${at ? `<div class="small muted">${esc(at)}</div>` : ''}${o.warn ? `<div class="obj-warn small">${esc(o.warn)}</div>` : ''}</div></li>`;
      }).join('')}</ol>
      ${outAt ? `<p class="small muted rq-out">Nearest balloon site: ${esc(outAt)}. Only some sites are active each run.</p>` : ''}
    </article>`;
}

function shoppingHtml(items, m) {
  const byPlace = new Map();
  const rows = items.map((x) => {
    const f = whereFound(x.item, x.name);
    const spots = f.places.filter((e) => e.map === m.id);
    if (have(x.key) < x.qty) {
      for (const e of spots) {
        const p = byPlace.get(e.i) || { e, items: [], score: 0 };
        p.items.push(x);
        p.score += Math.min(1, e.odds / x.qty); // at most one point for each item it can fully supply
        byPlace.set(e.i, p);
      }
    }
    const elsewhere = f.places.find((e) => e.map !== m.id);
    const nodes = f.gather.filter((g) => g.map === m.id);
    const drops = f.drops.map(({ c }) => `<a href="#/hunger/${esc(c.id)}">${esc(c.name)}</a>`).join(', ');
    const best = spots.slice(0, 2).map((e) => `${placeLink(e.map, e.i, e.name)} <span class="muted">(${placeKinds(e, 1)})</span>`).join(', ');
    const it = itemOf(x.item);
    const how = [
      best,
      drops && `dropped by ${drops}`,
      nodes.length ? 'gathered here' : '',
      it?.ingredients ? 'can be crafted' : '',
      !best && !drops && elsewhere ? `not listed here; try ${placeLink(elsewhere.map, elsewhere.i, elsewhere.name)} <span class="muted">on ${esc(mapGuideName(elsewhere.map))}</span>` : '',
    ].filter(Boolean).join(' · ');
    return `<li class="shop-row"><span class="need-icon small r-frame-${esc(it?.rarity || 'none')}">${x.icon ? img(x.icon, '') : '<span class="need-blank">?</span>'}</span>
      <div class="shop-main"><b>${it ? itemLink(it.id, x.name, false) : esc(x.name)}</b> <span class="small muted">for ${x.quests.map((q) => `<a href="#/quests/${esc(q.id)}" ${openAttrs(q)}>${esc(q.name)}</a>`).join(', ')}</span>
        <div class="small">${how || `<span class="muted">Not in the map data. ${x.quests[0].onMaps.length || x.quests[0].note ? `The quest’s tip: ${esc(summary(x.quests[0]))}` : ''}</span>`}</div></div>
      ${counterHtml(x.key, x.qty, x.name)}</li>`;
  }).join('');
  const top = [...byPlace.values()].sort((a, b) => b.score - a.score || b.items.length - a.items.length).slice(0, 4);
  return `
    <h2>Shopping list</h2>
    <p class="muted small">Items your open quests ask for, with the best places on ${esc(m.name)}. Count them as you extract with them. Ticking a quest takes what it asked for off the count.</p>
    ${top.length ? `<div class="run-stops"><b>Best stops for this list</b><ol>${top.map((p) => `<li>${placeLink(m.id, p.e.i, p.e.name)} <span class="muted">${p.items.map((x) => esc(x.name)).join(', ')}</span></li>`).join('')}</ol></div>` : ''}
    <ul class="card shop">${rows}</ul>`;
}

function laterHtml() {
  const later = shopping(G.quests.filter((q) => !q.unlisted && !isDone(q) && !isOpen(q)));
  if (!later.length) return '';
  return `<details class="run-later"><summary>Worth keeping for later quests (${later.length})</summary>
    <p class="small muted">Quests that aren’t open yet will ask for these. If you find one on the way, don’t sell it.</p>
    <ul class="shop card">${later.map((x) => {
      const it = itemOf(x.item);
      return `<li class="shop-row"><span class="need-icon small r-frame-${esc(it?.rarity || 'none')}">${x.icon ? img(x.icon, '', '', 'loading="lazy"') : ''}</span>
        <div class="shop-main"><b>${it ? itemLink(it.id, x.name, false) : esc(x.name)}</b><div class="small muted">for ${x.quests.map((q) => `${esc(q.name)} (${esc(q.giver)})`).join(', ')}</div></div>
        ${counterHtml(x.key, x.qty, x.name)}</li>`;
    }).join('')}</ul></details>`;
}

/** The dashboard's card: up to five open quests, one from each giver first. */
export function openQuestsCard() {
  const open = openQuests();
  if (!open.length) return '';
  const total = G.quests.filter((q) => !q.unlisted);
  return `
    <div class="section-head"><h2>Your open quests</h2><div class="btn-row"><a class="btn small primary" href="#/run">Plan a run</a><a class="btn small" href="#/quests">All quests</a></div></div>
    <div class="oq-grid">${open.slice(0, 6).map((q) => {
      const p = G.people.find((x) => x.name === q.giver);
      const where = [...questHosts(q)].map(mapGuideName).join(' · ');
      const needs = shopping([q]);
      return `<a class="oq" href="#/quests/${esc(q.id)}" ${openAttrs(q)}>
        ${p ? img(p.img, p.name, 'oq-img') : ''}
        <span class="oq-text"><span class="oq-name">${esc(q.name)}</span><span class="small muted">${esc(q.giver)}${where ? ` · ${esc(where)}` : ''}</span>
          <span class="small">${needs.length ? needs.slice(0, 3).map((x) => `${have(x.key)}/${x.qty} ${esc(x.name)}`).join(', ') : esc(summary(q))}</span></span></a>`;
    }).join('')}</div>
    <p class="small muted">${total.filter(isDone).length} of ${total.length} story quests done.</p>`;
}
