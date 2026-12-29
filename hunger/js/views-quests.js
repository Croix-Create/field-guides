// Quests: the story quests grouped by who gives them, a quest window that opens from any quest card, and a page
// per quest. Both say how to do each step: screenshots of where things are, map close-ups, what an object looks
// like, where to find the items a quest asks for (from the interactive maps' loot tables), and what the giver says.
// Marker positions (u, v) are fractions of the map picture; quest text, pictures and markers are from hunger-codex.com.

import { $, esc, img, list, ext, norm, clamp, rarityTag, onClick, onChange, hooks, toast } from './util.js';
import { G, state, save, myProfIds, prof, item as itemOf } from './store.js';
import {
  itemLink, quest, isDone, isOpen, missing, earlier, openQuests, openAttrs, needKey, counterHtml, whereFound, waysHtml, givesText, pct, placeLink,
} from './loot.js';
import { whereIs, caveText } from './views-atlas.js';

const line = (id) => G.questLines.find((l) => l.id === id);
const person = (id) => G.people.find((p) => p.id === id);
const giverOf = (q) => { const l = line(q.line); return l?.person ? person(l.person) : null; };
const myTrainers = () => new Set(myProfIds().flatMap((id) => prof(id)?.trainers.map((t) => t.name) || []));

/** The guide's quest with this name, if it has one (used to link quest names elsewhere). */
export const questFor = (name) => G.quests.find((q) => norm(q.name) === norm(name));

/** A picture quest markers sit on: one of the three maps, or a dungeon's floor plan (which isn't square). */
export function questMap(id) {
  const m = G.mapGuides.find((x) => x.id === id);
  if (m) return { id, name: m.name, art: m.art, small: m.artSmall || m.art, ratio: 1, atlas: !!G.atlas?.maps[id], guide: id };
  const host = G.mapGuides.find((x) => x.dungeon?.id === id);
  if (!host) return null;
  const [w, h] = host.dungeon.size || [1, 1];
  return { id, name: host.dungeon.name, art: host.dungeonArt, small: host.dungeonArt, ratio: h / w, dungeon: true, guide: host.id, under: host.name };
}

const mapIds = (q) => [...new Set([...q.maps.map((m) => m.map), ...q.objectives.flatMap((o) => o.maps || [])])];
const spotCount = (q) => q.maps.reduce((n, m) => n + m.markers.filter((k) => !k.cave).length, 0);
export const diffTag = (q) => (q.difficulty ? `<span class="tag diff-${esc(norm(q.difficulty).replace(/ /g, '-'))}">${esc(q.difficulty)}</span>` : '');

export function summary(q) {
  if (q.onMaps.length === 1) return q.onMaps[0].what;
  if (q.onMaps.length > 1) return q.onMaps.map((m) => `${questMap(m.map)?.name}: ${m.what}`).join(' ');
  if (q.note) return q.note;
  return q.objectives.filter((o) => !/^Return to /.test(o.text)).map((o) => o.text).join(' ');
}

/* ------------------------------------------------------------------ the list */

let filter = 'all'; // all | open | todo
const FILTERS = [['all', 'All'], ['open', 'Open to you now'], ['todo', 'Not done yet']];
const passes = (q) => filter === 'all' || (filter === 'open' ? isOpen(q) : !isDone(q));
onClick('quest-filter', (el) => { filter = el.dataset.f; hooks.rerender(); });

export function viewQuests(focus) {
  const story = G.quests.filter((q) => !q.unlisted);
  const done = story.filter((q) => state.quests[q.id]).length;
  const trainers = myTrainers();
  const lines = G.questLines.filter((l) => G.quests.some((q) => q.line === l.id));
  const givers = [...new Map(lines.filter((l) => l.person).map((l) => [l.person, l])).values()];
  return `
  <div class="page">
    ${focus ? `<span hidden data-scroll="line-${esc(focus)}"></span>` : ''}
    <h1>Quests</h1>
    <p class="muted">${done} of ${story.length} story quests done. They’re grouped by who gives them, in the order each person hands them out.
      Click a quest for how to do it: where to go, screenshots of what to look for, where to find the items it asks for, and its rewards.</p>
    <nav class="giver-jump" aria-label="Quest givers">${givers.map((l) => {
      const p = person(l.person);
      const mine = G.quests.filter((q) => G.questLines.find((x) => x.id === q.line)?.person === l.person);
      return `<a href="#/quests/${esc(l.id)}" class="giver-chip">${img(p?.img, '', 'gc-img')}<span>${esc(l.giver)}</span><span class="count">${mine.filter((q) => state.quests[q.id]).length}/${mine.length}</span></a>`;
    }).join('')}</nav>
    <div class="q-tools">
      <div class="q-filter" role="group" aria-label="Show">${FILTERS.map(([f, label]) => `<button type="button" data-act="quest-filter" data-f="${f}" aria-pressed="${filter === f}">${label}${f === 'open' ? ` <span class="count">${openQuests().length}</span>` : ''}</button>`).join('')}</div>
      <a class="btn" href="#/run">Plan a run →</a>
    </div>
    ${lines.map((l) => questLineHtml(l, trainers)).join('')}
    ${lines.some((l) => G.quests.some((q) => q.line === l.id && passes(q))) ? '' : '<p class="muted">Nothing here. Every quest is done.</p>'}
    <div class="callout small"><b>Good to know</b><ul>
      <li>Quest XP is the number shown × your level when you accept the quest. A quest only counts once you extract alive.</li>
      <li>hungers.wiki suggests picking up a later quest’s items on earlier runs, so you can hand them in as soon as that quest opens. Don’t sell them while the chain is open.</li>
      <li>Where to find an item comes from the interactive maps’ loot tables. A quest window lists the containers most likely to hold it and the places with the most of them.</li>
    </ul></div>
    <p class="small muted">Quest text, screenshots and dialogue from ${ext('hunger-codex.com', 'https://hunger-codex.com/quests/')}. Tips from ${ext('hungers.wiki', 'https://hungers.wiki/guides/quests/')}. <a href="#/progression#reputation">Reputation →</a></p>
  </div>`;
}

// "Opens after A Touch Of Bribery" -> a link to that quest, under the guide's name for it.
function opensText(l) {
  const m = l.opens && l.opens.match(/^Opens after (.+)$/);
  const q = m && questFor(m[1]);
  return q ? `Opens after ${q.name}` : l.opens;
}

// Only when it isn't simply the row above: most quests just need the one before them.
function lockText(q) {
  if (isDone(q)) return '';
  const other = missing(q).filter((x) => x.line !== q.line);
  return other.length ? `<div class="small q-lock">Opens after ${other.map((x) => esc(x.name)).join(' and ')} (${esc(other[0].giver)})</div>` : '';
}

function questLineHtml(l, trainers) {
  const qs = G.quests.filter((q) => q.line === l.id);
  const p = l.person && person(l.person);
  const done = qs.filter((q) => state.quests[q.id]).length;
  const shown = qs.filter(passes);
  if (!shown.length) return '';
  return `
    <section class="card quest-line" id="line-${esc(l.id)}">
      <header class="ql-head">
        ${p ? `<a href="#/people/${esc(p.id)}">${img(p.img, p.name, 'ql-portrait')}</a>` : ''}
        <div>
          <h2>${p ? `<a href="#/people/${esc(p.id)}">${esc(l.giver)}</a>` : esc(l.giver)}${l.part ? ` <span class="ql-part">· ${esc(l.part)}</span>` : ''}</h2>
          <div class="small muted">${[opensText(l), `${done} of ${qs.length} done`].filter(Boolean).map(esc).join(' · ')}
            ${trainers.has(l.giver) ? '<span class="tag ok">Your trainer</span>' : ''}</div>
        </div>
      </header>
      <ol class="ql-list">${shown.map((q) => {
        const spots = spotCount(q);
        const shots = (q.looks || []).length;
        const thumb = (q.looks || []).find((k) => k.shot);
        return `
        <li class="qrow ${state.quests[q.id] ? 'done' : ''}" ${openAttrs(q)}>
          <input type="checkbox" data-change="quest" data-id="${esc(q.id)}" ${state.quests[q.id] ? 'checked' : ''} aria-label="Done: ${esc(q.name)}">
          ${q.step ? `<span class="q-step">${q.step}</span>` : '<span class="q-step">·</span>'}
          <div class="q-main">
            <div><a href="#/quests/${esc(q.id)}" class="q-name" ${openAttrs(q)}>${esc(q.name)}</a>
              ${isOpen(q) ? '<span class="tag ok">Open now</span>' : ''}
              ${diffTag(q)}
              ${q.key ? '<span class="tag r-Legendary">Key</span>' : ''}
              ${spots ? `<span class="tag kind">${spots === 1 ? '1 marked spot' : `${spots} marked spots`}</span>` : ''}
              ${shots ? `<span class="tag kind">${shots === 1 ? '1 picture' : `${shots} pictures`}</span>` : ''}</div>
            <div class="small q-sum">${esc(summary(q))}</div>
            ${lockText(q)}
            ${mapIds(q).length ? `<div class="small faint">${mapIds(q).map((id) => esc(questMap(id)?.name)).join(' · ')}</div>` : ''}
          </div>
          ${thumb ? `<span class="q-thumb" style="background-image:url('${esc(thumb.img)}')" aria-hidden="true"></span>` : ''}
          <span class="q-more" aria-hidden="true">›</span>
        </li>`;
      }).join('')}</ol>
    </section>`;
}

// Ticking a quest hands in what it asked for; unticking gives it back.
function tick(q, on) {
  if (on === isDone(q)) return;
  if (on) {
    state.quests[q.id] = true;
    const gave = {};
    for (const o of q.objectives) {
      if (!o.need) continue;
      const k = needKey(o.need);
      const n = Math.min(state.have[k] || 0, o.need.qty);
      if (n) { gave[k] = n; state.have[k] -= n; if (!state.have[k]) delete state.have[k]; }
    }
    if (Object.keys(gave).length) state.handed[q.id] = gave;
  } else {
    delete state.quests[q.id];
    for (const [k, n] of Object.entries(state.handed[q.id] || {})) state.have[k] = (state.have[k] || 0) + n;
    delete state.handed[q.id];
  }
}

function afterTick() {
  save();
  hooks.rerender();
  const box = $('.qw [data-change="quest"]');
  if (!box) return;
  const top = $('.qw-body')?.scrollTop;
  openQuest(box.dataset.id, true);
  if (top) $('.qw-body').scrollTop = top;
}

onChange('quest', (el) => {
  const q = quest(el.dataset.id);
  if (!q) return;
  tick(q, el.checked);
  afterTick();
  const before = el.checked ? earlier(q) : [];
  if (before.length) {
    toast(`${before.length === 1 ? `“${before[0].name}” comes` : `${before.length} quests come`} before this one.`, '', {
      label: before.length === 1 ? 'Tick it too' : 'Tick them too',
      run: () => { before.forEach((x) => tick(x, true)); afterTick(); },
    });
  }
});

/* ------------------------------------------------------------------ where to find things */

const mapName = (id) => questMap(id)?.name || id;

function needHtml(need) {
  const it = need.item ? itemOf(need.item) : null;
  const ways = waysHtml(need.item, need.name);
  return `
    <div class="need">
      <div class="need-head">
        <span class="need-icon r-frame-${esc(it?.rarity || 'none')}">${it?.icon || need.icon ? img(it?.icon || need.icon, '') : '<span class="need-blank">?</span>'}</span>
        <div class="need-title">
          <div><b>${need.qty} × ${it ? itemLink(it.id, need.name, false) : esc(need.name)}</b> ${rarityTag(it?.rarity)}</div>
          ${it?.flavour ? `<div class="small muted">${esc(it.flavour)}</div>` : ''}
        </div>
        <div class="need-have"><span class="small muted">You have</span>${counterHtml(needKey(need), need.qty, need.name)}</div>
      </div>
      <div class="ways">${ways || '<p class="small muted">The map data doesn’t list where this turns up. It’s a rare find in many containers.</p>'}</div>
    </div>`;
}

const KEY_RE = /\b(Bronze|Silver|Gold) Key\b/g;

function keysHtml(warn) {
  const ids = [...new Set([...warn.matchAll(KEY_RE)].map((m) => `${m[1].toLowerCase()}-key`))].filter((id) => itemOf(id));
  if (!ids.length) return '';
  return `<div class="keys">${ids.map((id) => {
    const it = itemOf(id);
    const f = whereFound(id, it.name);
    const gives = f.quests.slice(0, 3).map((x) => `<a href="#/quests/${esc(x.q.id)}" ${openAttrs(x.q)}>${esc(x.q.name)}</a> <span class="muted">(${givesText(x)})</span>`);
    return `<div class="keyrow">
      <span class="need-icon small r-frame-${esc(it.rarity)}">${img(it.icon, '')}</span>
      <div>
        <div><b>${itemLink(id, it.name, false)}</b> ${rarityTag(it.rarity)}</div>
        <div class="small">${f.kinds.length ? `Found in ${f.kinds.slice(0, 4).map(([k, p]) => `${esc(k)} <span class="muted">${pct(p)}</span>`).join(', ')}.` : ''}
          ${gives.length ? ` Quests that give one: ${gives.join(', ')}.` : ''}</div>
      </div>
    </div>`;
  }).join('')}</div>`;
}

// "Return to Eloise." -> Eloise, shown with her portrait.
function personIn(text) {
  return [...G.people].sort((a, b) => b.name.length - a.name.length).find((p) => new RegExp(`\\b${p.name}\\b`).test(text)) || null;
}

/* ------------------------------------------------------------------ map close-ups */

// Markers for one step that are close together share a close-up; far-apart ones get their own.
function closeups(markers) {
  const groups = [];
  for (const k of markers) {
    const near = groups.find((g) => g.n === k.n && g.items.some((x) => Math.abs(x.u - k.u) < 0.09 && Math.abs(x.v - k.v) < 0.09));
    if (near) near.items.push(k); else groups.push({ n: k.n, items: [k] });
  }
  for (const g of groups) {
    const us = g.items.map((k) => k.u); const vs = g.items.map((k) => k.v);
    g.u = (Math.min(...us) + Math.max(...us)) / 2;
    g.v = (Math.min(...vs) + Math.max(...vs)) / 2;
    const span = Math.max(Math.max(...us) - Math.min(...us), Math.max(...vs) - Math.min(...vs));
    g.zoom = clamp(1 / Math.max(0.25, span * 1.4 + 0.08), 1.5, 4);
  }
  return groups.sort((a, b) => a.n - b.n);
}

const pinHtml = (k, cls = '') => `<span class="pin${k.random ? ' random' : ''}${k.cave ? ' cave' : ''}${cls}" style="left:${(k.u * 100).toFixed(2)}%;top:${(k.v * 100).toFixed(2)}%${k.color ? `;--pin:${k.color}` : ''}" data-n="${k.cave ? '' : k.n}" title="${esc(k.cave ? 'Cave entrance' : k.label || `Step ${k.n}`)}">${k.cave ? '<b>Cave entrance</b>' : ''}</span>`;

// A square close-up of the map around group g. The picture may be taller than it is wide (dungeons), so each
// axis has its own zoom.
function cropHtml(map, g, markers) {
  const zx = g.zoom;
  const zy = g.zoom * map.ratio;
  const px = clamp((g.u * zx - 0.5) / (zx - 1), 0, 1);
  const py = clamp((g.v * zy - 0.5) / (zy - 1), 0, 1);
  const inView = markers.map((k) => ({ k, x: (k.u * zx - px * (zx - 1)) * 100, y: (k.v * zy - py * (zy - 1)) * 100 }))
    .filter(({ x, y }) => x > -3 && x < 103 && y > -3 && y < 103);
  return `<div class="crop${map.dungeon ? ' dark' : ''}" style="background-image:url('${esc(map.art)}');background-size:${(zx * 100).toFixed(1)}% auto;background-position:${(px * 100).toFixed(2)}% ${(py * 100).toFixed(2)}%">
    ${inView.map(({ k, x, y }) => pinHtml({ ...k, u: x / 100, v: y / 100 }, g.items.includes(k) ? ' focus' : ' other')).join('')}
  </div>`;
}

const zoomAttrs = (map, extra = '') => `href="${esc(map.art)}" data-act="zoom" data-alt="${esc(map.name)} map"${map.dungeon ? ' data-dark="1"' : ''} ${extra}`;

export function overviewHtml(map, markers, id = '') {
  const style = map.dungeon ? ` style="aspect-ratio:1/${map.ratio.toFixed(4)}"` : '';
  return `<a ${zoomAttrs(map)} title="Enlarge the map"${id ? ` id="${esc(id)}"` : ''}>
    <div class="pinmap${map.dungeon ? ' dark' : ''}">${img(map.small, `${map.name} map`, '', `width="840" height="${Math.round(840 * map.ratio)}"${style}`)}${markers.map((k) => pinHtml(k)).join('')}</div></a>`;
}

/* ------------------------------------------------------------------ how to do each step */

// mini: the quest window, where each step carries its own small close-up. On the page the close-ups are below.
function stepsHtml(q, { mini }) {
  if (!q.objectives.length) return '<p class="muted">The steps for this quest aren’t published yet.</p>';
  return `<ol class="qsteps">${q.objectives.map((o) => stepHtml(q, o, mini)).join('')}</ol>`;
}

function stepHtml(q, o, mini) {
  const looks = (q.looks || []).filter((k) => k.n !== null && k.n === o.n);
  const onMaps = o.n ? q.maps.map((m) => ({ m, map: questMap(m.map), items: m.markers.filter((k) => k.n === o.n) })).filter((x) => x.items.length && x.map) : [];
  const marks = onMaps.flatMap((x) => x.items);
  const who = !o.n && /^(Talk|Speak|Return|Ask)\b/.test(o.text) ? personIn(o.text) : null;
  const needIcon = o.need && (itemOf(o.need.item)?.icon || o.need.icon);
  const named = marks.find((k) => k.label);
  const where = marks.find((k) => k.where)?.where;
  const randoms = marks.filter((k) => k.random).length;
  const badge = o.n
    ? (!mini && marks.length ? `<button type="button" class="qs-n" data-act="spot" data-target="spot-${o.n}" title="Show where on the map">${o.n}</button>` : `<span class="qs-n">${o.n}</span>`)
    : who ? `<a class="qs-n who" href="#/people/${esc(who.id)}" title="${esc(who.name)}">${img(who.img, '')}</a>`
      : needIcon ? `<span class="qs-n item" aria-hidden="true">${img(needIcon, '')}</span>`
        : `<span class="qs-n hub" aria-hidden="true">${/extract/i.test(o.text) ? '⇡' : '✓'}</span>`;
  const placeOn = named && onMaps.find((x) => x.items.includes(named));
  const placeIdx = placeOn && G.atlas?.maps[placeOn.m.map]?.places.findIndex(([nm]) => norm(nm) === norm(named.label));
  const caves = onMaps.flatMap(({ m, items }) => items.filter((k) => k.cave).map((k) => caveText(m.map, k, items.find((x) => !x.cave))));
  // No name on the pin: say which named place it's near.
  const nearText = !named && !where && !caves.length && marks.length === 1 && !marks[0].random ? whereIs(onMaps[0].m.map, marks[0].u, marks[0].v) : '';
  const place = named ? (placeIdx >= 0 ? placeLink(placeOn.m.map, placeIdx, named.label) : esc(named.label)) : '';
  const media = [
    ...looks.map((k) => (k.shot
      ? `<figure class="shot"><a href="${esc(k.img)}" data-act="zoom" data-alt="${esc(k.title || k.text)}" data-hint="Click the picture to see it full size · click outside it or press Esc to close">${img(k.img, k.title || k.text, '', 'loading="lazy"')}</a>
          <figcaption>${k.title ? `<b>${esc(k.title)}</b> ` : ''}${esc(k.text)}</figcaption></figure>`
      : `<figure class="obj">${img(k.img, `What it looks like: ${k.text}`, '', 'loading="lazy"')}<figcaption>What to look for</figcaption></figure>`)),
    ...(mini ? onMaps.flatMap(({ m, map, items }) => closeups(items).map((g) => `<figure class="mini"><a ${zoomAttrs(map, `data-u="${g.u}" data-v="${g.v}" data-pins="qw-map-${esc(m.map)}"`)} title="Open the full map here">
        ${cropHtml(map, g, m.markers)}</a><figcaption>${esc(map.name)}</figcaption></figure>`)) : []),
  ];
  return `
    <li class="qs${o.n ? '' : ' plain'}">
      ${badge}
      <div class="qs-body">
        <div class="qs-text">${esc(o.text)}
          ${(o.maps || []).length ? `<span class="qs-maps">${o.maps.map((id) => esc(mapName(id))).join(' · ')}</span>` : ''}</div>
        ${who?.where && who.name !== q.giver ? `<div class="small muted">${esc(who.name)}${who.role ? `, ${esc(who.role.toLowerCase())},` : ''} is in ${esc(/^the /i.test(who.where) ? who.where.replace(/^The/, 'the') : `the ${who.where}`)}.</div>` : ''}
        ${place || where ? `<div class="qs-where">${place ? `<span class="qs-place">${place}</span>` : ''}${where ? ` ${esc(where)}` : ''}</div>` : ''}
        ${nearText ? `<div class="qs-where"><span class="qs-place">${esc(nearText[0].toUpperCase() + nearText.slice(1))}</span></div>` : ''}
        ${caves.map((t) => `<div class="qs-cave"><span class="pin cave demo" data-n=""></span><span>${esc(t)}</span></div>`).join('')}
        ${randoms > 1 ? `<div class="small muted">It’s at one of ${randoms} possible spots (dashed pins). Check them all.</div>` : ''}
        ${o.warn ? `<div class="obj-warn">${esc(o.warn)}</div>${keysHtml(o.warn)}` : ''}
        ${media.length ? `<div class="qs-media">${media.join('')}</div>` : ''}
        ${o.need ? needHtml(o.need) : ''}
      </div>
    </li>`;
}

function hintHtml(q) {
  const g = giverOf(q);
  const said = (q.talk?.waiting || []).filter(([me]) => !me).map(([, t]) => t);
  const tips = [...(q.tips || []), ...(q.note && !q.tips ? [q.note] : [])];
  if (!said.length && !tips.length) return '';
  return `<div class="qhint">
    ${said.length ? `<div class="qhint-say">${g ? img(g.img, '', 'qhint-img') : ''}<div><div class="eyebrow">${esc(q.giver)}, while it’s unfinished</div>
      <p>“${esc(said.join(' '))}”</p></div></div>` : ''}
    ${tips.length ? `<div class="qhint-tips"><div class="eyebrow">Tips</div>${list(tips)}</div>` : ''}
  </div>`;
}

const TALK = [['start', 'When you take it'], ['waiting', 'While it’s unfinished'], ['end', 'When you hand it in']];
function dialogueHtml(q) {
  if (!q.talk) return '';
  const g = giverOf(q);
  return `<div class="talks">${TALK.filter(([k]) => q.talk[k]).map(([k, label]) => `
    <details class="talk"${k === 'start' ? ' open' : ''}><summary>${esc(label)}</summary>
      <div class="convo">${q.talk[k].map(([me, t]) => (me
        ? `<p class="say me"><span>${esc(t)}</span></p>`
        : `<p class="say npc">${g ? img(g.img, '', 'say-img') : ''}<span>${esc(t)}</span></p>`)).join('')}</div>
    </details>`).join('')}</div>`;
}

function rewardsHtml(q) {
  const tile = (r) => {
    const it = r.item ? itemOf(r.item) : null;
    return `<li class="rw r-frame-${esc(it?.rarity || 'none')}"><span class="rw-icon">${it?.icon ? img(it.icon, '') : '<span class="need-blank">✦</span>'}</span>
      <span class="rw-name">${it ? itemLink(it.id, r.name, false) : esc(r.name)}</span><span class="rw-qty">×${r.qty}</span></li>`;
  };
  const top = [q.xp ? `<span class="rw-chip xp"><b>${esc(q.xp)}</b> XP</span>` : '', q.coins ? `<span class="rw-chip coin">${esc(q.coins)}</span>` : ''].filter(Boolean).join('');
  return `${top ? `<div class="rw-top">${top}</div>` : ''}
    ${q.rewards.length ? `<ul class="rws">${q.rewards.map(tile).join('')}</ul>` : (top ? '' : '<p class="small muted">Not published yet.</p>')}
    ${q.xp ? '<p class="small faint">XP is multiplied by your level when you accept the quest.</p>' : ''}
    ${q.onAccept.length ? `<h4 class="rw-h">Given when you accept</h4><ul class="rws">${q.onAccept.map(tile).join('')}</ul>` : ''}`;
}

function chainHtml(q, inWindow) {
  const next = G.quests.find((x) => x.requires.includes(q.id) && x.line === q.line);
  const opens = G.quests.filter((x) => x.requires.includes(q.id) && x.line !== q.line);
  const qLink = (x) => `<a href="#/quests/${esc(x.id)}"${inWindow ? ` ${openAttrs(x)}` : ''}>${esc(x.name)}</a>`;
  return [
    q.requires.length ? `<span class="muted">After</span> ${q.requires.map((r) => quest(r)).filter(Boolean).map(qLink).join(', ')}` : '',
    next ? `<span class="muted">Next</span> ${qLink(next)}` : '',
    opens.length ? `<span class="muted">Opens</span> ${opens.map(qLink).join(', ')}` : '',
  ].filter(Boolean);
}

/* ------------------------------------------------------------------ the quest window */

// The journal's first paragraph, with the rest folded away so the steps come first.
function journalHtml(q) {
  const [first, ...rest] = q.journal;
  if (!first) return '';
  return `<div class="journal qw-journal"><p>${esc(first)}</p>${rest.length ? `<details><summary>Read the rest of the journal</summary>
    ${rest.map((t) => `<p>${esc(t)}</p>`).join('')}</details>` : ''}</div>`;
}

let win = null;
let opener = null;

function questWindowHtml(q) {
  const l = line(q.line);
  const g = giverOf(q);
  const same = G.quests.filter((x) => x.line === q.line);
  const i = same.indexOf(q);
  const prev = same[i - 1];
  const next = same[i + 1];
  const chain = chainHtml(q, true);
  const shot = (q.looks || []).find((k) => k.shot);
  const banner = shot?.img || G.art.quest;
  const maps = q.maps.map((m) => ({ m, map: questMap(m.map) })).filter((x) => x.map);
  const done = !!state.quests[q.id];
  return `
  <div class="qw" role="dialog" aria-modal="true" aria-labelledby="qw-title">
    <header class="qw-head"${banner ? ` style="--qw-banner:url('${esc(banner)}')"` : ''}>
      ${g ? img(g.img, g.name, 'qw-portrait') : ''}
      <div class="qw-titles">
        <div class="qw-eyebrow">${esc(l?.giver || q.giver)}${l?.part ? ` · ${esc(l.part)}` : ''}${q.step ? ` · quest ${q.step} of ${same.length}` : ''}</div>
        <h2 id="qw-title">${esc(q.name)}</h2>
        <div class="qh-tags">${diffTag(q)}${q.key ? '<span class="tag r-Legendary">Key</span>' : ''}
          ${mapIds(q).map((id) => `<span class="tag kind">${esc(mapName(id))}</span>`).join('')}</div>
      </div>
      <div class="qw-actions">
        <label class="done-toggle ${done ? 'on' : ''}"><input type="checkbox" data-change="quest" data-id="${esc(q.id)}" ${done ? 'checked' : ''}> Done</label>
        <button type="button" class="qw-close" data-act="quest-close" aria-label="Close">×</button>
      </div>
    </header>
    <div class="qw-body">
      <div class="qw-main">
        ${journalHtml(q)}
        <h3 class="qw-h">How to do it</h3>
        ${stepsHtml(q, { mini: true })}
        ${hintHtml(q)}
        ${q.talk ? `<h3 class="qw-h">What ${esc(q.giver)} says</h3>${dialogueHtml(q)}` : ''}
      </div>
      <aside class="qw-side">
        <section class="qw-card"><h4>Rewards</h4>${rewardsHtml(q)}</section>
        ${maps.length ? `<section class="qw-card"><h4>Where to go</h4>${maps.map(({ m, map }) => `
          <div class="qw-map">${overviewHtml(map, m.markers, `qw-map-${m.map}`)}
            <div class="small qw-map-links"><b>${esc(map.name)}</b>${map.dungeon ? ` <span class="muted">dungeon under ${esc(map.under)}</span>` : ''}
              ${map.atlas ? `<a href="#/atlas/${esc(m.map)}/quest/${esc(q.id)}">Interactive map →</a>` : ''}
              <a href="#/maps/${esc(map.guide)}">Map guide →</a></div></div>`).join('')}</section>` : ''}
        ${chain.length ? `<section class="qw-card qw-chain small">${chain.map((c) => `<div>${c}</div>`).join('')}</section>` : ''}
      </aside>
    </div>
    <footer class="qw-foot">
      ${prev ? `<button type="button" class="btn" ${openAttrs(prev)} title="${esc(prev.name)}">‹ <span>${esc(prev.name)}</span></button>` : '<span></span>'}
      <span class="qw-links small"><a href="#/quests/${esc(q.id)}">Open as a page</a>${q.source ? ` · ${ext('hunger-codex.com', q.source)}` : ''}</span>
      ${next ? `<button type="button" class="btn" ${openAttrs(next)} title="${esc(next.name)}"><span>${esc(next.name)}</span> ›</button>` : '<span></span>'}
    </footer>
  </div>`;
}

const onWinKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); closeQuest(); } };
const onWinFocus = (e) => { if (win && !win.contains(e.target) && !e.target.closest?.('.lightbox')) $('.qw-close', win)?.focus({ preventScroll: true }); };

/** Opens the quest window over the current page. */
export function openQuest(id, keep = false) {
  const q = quest(id);
  if (!q) return;
  if (!win) {
    opener = document.activeElement;
    win = document.createElement('div');
    win.className = 'qw-back';
    win.addEventListener('click', (e) => { if (e.target === win) closeQuest(); });
    document.body.append(win);
    document.addEventListener('keydown', onWinKey);
    document.addEventListener('focusin', onWinFocus);
    window.addEventListener('hashchange', closeQuest);
  }
  win.innerHTML = questWindowHtml(q);
  (keep ? $('[data-change="quest"]', win) : $('.qw-close', win)).focus({ preventScroll: true });
}

function closeQuest() {
  if (!win) return;
  win.remove();
  win = null;
  document.removeEventListener('keydown', onWinKey);
  document.removeEventListener('focusin', onWinFocus);
  window.removeEventListener('hashchange', closeQuest);
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  opener = null;
}

onClick('quest-open', (el, e) => {
  if (e.target.closest('input, label') || (el.tagName === 'A' && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey))) return;
  if (el.tagName !== 'LI' && el.tagName !== 'BUTTON') e.preventDefault();
  if (el.tagName === 'LI' && e.target.closest('a[href]:not([data-act])')) return; // a plain link inside the card
  openQuest(el.dataset.id);
});
onClick('quest-close', () => closeQuest());

/* ------------------------------------------------------------------ one quest, as a page */

export function viewQuest(id) {
  const q = quest(id);
  if (!q) return viewQuests();
  const l = line(q.line);
  const p = giverOf(q);
  const count = G.quests.filter((x) => x.line === q.line).length;
  const chain = chainHtml(q, false);
  return `
  <div class="page wide quest-page">
    <div class="eyebrow"><a href="#/quests">Quests</a> · <a href="#/quests/${esc(q.line)}">${esc(l?.giver || q.giver)}${l?.part ? ` · ${esc(l.part)}` : ''}</a></div>
    <div class="quest-head">
      ${p ? `<a href="#/people/${esc(p.id)}" title="${esc(p.name)}">${img(p.img, p.name, 'qh-portrait')}</a>` : ''}
      <div class="qh-text">
        <h1>${esc(q.name)}</h1>
        <div class="qh-tags">
          ${q.step ? `<span class="tag kind">Step ${q.step} of ${count}</span>` : ''}
          ${diffTag(q)}
          ${q.key ? '<span class="tag r-Legendary">Key</span>' : ''}
          <span class="small muted">Given by ${p ? `<a href="#/people/${esc(p.id)}">${esc(q.giver)}</a>` : esc(q.giver)}</span>
        </div>
        ${chain.length ? `<div class="qh-chain small">${chain.join('<span class="sep">·</span>')}</div>` : ''}
      </div>
      <label class="done-toggle ${state.quests[q.id] ? 'on' : ''}"><input type="checkbox" data-change="quest" data-id="${esc(q.id)}" ${state.quests[q.id] ? 'checked' : ''}> Done</label>
    </div>

    ${q.journal.length ? `<div class="journal">${q.journal.map((t) => `<p>${esc(t)}</p>`).join('')}</div>` : ''}

    <div class="quest-cols">
      <div class="card">
        <h3>How to do it</h3>
        ${stepsHtml(q, { mini: false })}
        ${hintHtml(q)}
      </div>
      <div class="card">
        <h3>Rewards</h3>
        ${rewardsHtml(q)}
      </div>
    </div>

    ${!q.tips && q.onMaps.length ? `<div class="callout"><b>Where to look</b>${list(q.onMaps.map((m) => `${mapName(m.map)}: ${m.what}`))}</div>` : ''}

    ${q.maps.length ? `<h2>Where to go</h2>${q.maps.map((m) => whereHtml(q, m)).join('')}` : ''}

    ${q.talk ? `<h2>What ${esc(q.giver)} says</h2>${dialogueHtml(q)}` : ''}

    ${q.source ? `<p class="small faint" style="margin-top:24px">Quest text, screenshots, dialogue and map markers: ${ext('hunger-codex.com', q.source)}. Where items turn up: the interactive maps’ loot data.</p>` : ''}
  </div>`;
}

/* ------------------------------------------------------------------ marked maps */

function whereHtml(q, m) {
  const map = questMap(m.map);
  const groups = closeups(m.markers);
  const counts = {};
  for (const g of groups) counts[g.n] = (counts[g.n] || 0) + 1;
  const seen = {};
  const legend = [
    '<span><span class="pin demo" data-n="1"></span> step</span>',
    m.markers.some((k) => k.random) ? '<span><span class="pin random demo" data-n="1"></span> possible spot: it’s at one of these</span>' : '',
    m.markers.some((k) => k.cave) ? '<span><span class="pin cave demo" data-n=""></span> cave entrance</span>' : '',
  ].filter(Boolean).join('');
  return `
    <section class="where">
      <h3>${esc(map?.name || m.map)}${map?.dungeon ? ` <span class="small muted">dungeon under ${esc(map.under)}</span>` : ''}
        ${map?.atlas ? `<a class="small" href="#/atlas/${esc(m.map)}/quest/${esc(q.id)}">Interactive map →</a>` : ''}
        ${map ? `<a class="small" href="#/maps/${esc(map.guide)}">Map guide →</a>` : ''}</h3>
      <div class="where-grid">
        <figure class="overview">
          ${map?.art ? overviewHtml(map, m.markers) : '<p class="muted">No map picture for this area yet.</p>'}
          <figcaption class="legend">${legend}<span class="faint">Click the map to enlarge it.</span></figcaption>
        </figure>
        <div class="closeups">${groups.map((g) => {
          seen[g.n] = (seen[g.n] || 0) + 1;
          const obj = q.objectives.find((o) => o.n === g.n);
          const named = g.items.find((k) => k.label);
          const where = g.items.find((k) => k.where)?.where;
          const many = counts[g.n] > 1 ? ` (area ${seen[g.n]} of ${counts[g.n]})` : '';
          const randoms = g.items.filter((k) => k.random).length;
          const notes = [
            randoms > 1 ? `It spawns at one of these ${randoms} spots. Check them all.` : '',
            g.items.some((k) => k.cave) ? caveText(m.map, g.items.find((k) => k.cave), g.items.find((k) => !k.cave)) : '',
          ].filter(Boolean);
          return `
          <figure class="closeup" id="spot-${g.n}${seen[g.n] > 1 ? `-${seen[g.n]}` : ''}">
            ${map?.art ? `<a ${zoomAttrs(map, `data-u="${g.u}" data-v="${g.v}"`)} title="Open the full map here">${cropHtml(map, g, m.markers)}</a>` : ''}
            <figcaption>
              <div class="cu-title"><span class="pin demo" data-n="${g.n}"></span> <b>${esc(named?.label || obj?.text || `Step ${g.n}`)}${esc(many)}</b></div>
              ${named && obj ? `<div class="small muted">${esc(obj.text)}</div>` : ''}
              ${where ? `<div class="small">${esc(where)}</div>` : ''}
              ${notes.map((t) => `<div class="small faint">${esc(t)}</div>`).join('')}
              ${obj?.warn ? `<div class="obj-warn small">${esc(obj.warn)}</div>` : ''}
            </figcaption>
          </figure>`;
        }).join('')}</div>
      </div>
    </section>`;
}

// Jump from a step number to its close-up (the first one, when a step has several areas).
onClick('spot', (el) => {
  const target = document.getElementById(el.dataset.target);
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.classList.remove('flash');
  void target.offsetWidth; // restart the highlight animation
  target.classList.add('flash');
});
