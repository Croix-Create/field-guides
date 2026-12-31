// Professions: overview of all nine, each profession, items, crafting chains, calculator, leveling plan.

import { $, esc, fmt, img, list, ext, coins, rarityTag, onChange, onInput, onClick, hooks, plural } from './util.js';
import {
  G, state, items, usedIn, profs, item, prof, anyProf, isRecipe, unlocked, lvl, charState, hasProf, myProfIds,
  rankOf, breakdown, gatherNeeds, stationOf, save, active,
} from './store.js';
import { itemLink, waysHtml } from './loot.js';
import { patchBox } from './views-news.js';

/* ---------------- shared bits ---------------- */

export function kindLabel(it) {
  const p = it.profession ? anyProf(it.profession)?.name : '';
  return {
    refined: `${p} refine`, crafted: `${p} craft`, gathered: `${p} gather`, looted: it.gear ? cap(it.gear.replace(/_/g, ' ')) : 'Looted',
  }[it.kind] || it.kind;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export { itemLink };
const statusTag = (it) => {
  if (!hasProf(it.profession)) return '<span class="tag faint-tag">Not yours</span>';
  return unlocked(it) ? '<span class="tag ok">Unlocked</span>' : `<span class="tag locked">Lv ${it.level}</span>`;
};
const ingText = (it) => (it.ingredients || []).map(([id, q]) => `<span class="ing">${q}× ${itemLink(id)}</span>`).join(' ');

export function stationCell(it) {
  const st = stationOf(it);
  if (!st.name) return '<span class="faint">Not confirmed</span>';
  const confirmed = st.source === 'Confirmed in-game by you' || st.source === 'Set by you';
  return `${esc(st.name)}${confirmed ? ' <span class="tag confirmed" title="Confirmed by you">✓</span>' : ''}`;
}

const mapRowFor = (p) => G.mapCompare.rows.find(([label]) => label.toLowerCase().startsWith(`${p.name.toLowerCase()} spots`));

/* ======================================================================
   All professions
   ====================================================================== */

export function viewProfessions() {
  const mine = myProfIds();
  const L = active();
  const card = (p) => {
    const P = profs.get(p.id);
    const isMine = mine.includes(p.id);
    return `
      <a class="card prof-tile ${isMine ? 'mine' : ''}" href="#/prof/${p.id}">
        <div class="pt-head">${img(P.icon, '', 'pt-icon')}<div><h3>${esc(p.name)}</h3><div class="small muted">${esc(P.summary)}</div></div></div>
        <p class="small">${esc(p.makes)}</p>
        <div class="pt-foot small">
          <span>${p.type === 'Gathering' ? `Feeds ${esc(p.feeds)}` : `Needs ${esc(p.fedBy)}`}</span>
          ${isMine ? `<span class="tag ok">${esc(L.name)} · Lv ${lvl(p.id)}</span>` : ''}
        </div>
      </a>`;
  };
  const gathering = G.allProfessions.filter((p) => p.type === 'Gathering');
  return `
  <div class="page wide">
    <div class="eyebrow">Professions</div>
    <h1>All nine professions</h1>
    <p class="lede">Three gathering professions each supply two crafting professions. Every Living learns one of each, so the cleanest setup is a pair from the same branch.</p>
    ${L ? `<div class="callout">${esc(L.name)}: ${mine.length ? mine.map((id) => `<strong>${esc(anyProf(id).name)}</strong>`).join(' + ') : 'no professions yet'}. <button class="linkish" data-act="open-prof-picker">Change</button></div>` : ''}
    <div class="branches">${gathering.map((g) => {
      const crafts = G.allProfessions.filter((c) => c.type === 'Crafting' && c.fedBy === g.name);
      return `
      <section class="branch">
        <div class="branch-g">${card(g)}</div>
        <div class="branch-arrow" aria-hidden="true">feeds →</div>
        <div class="branch-c">${crafts.map(card).join('')}</div>
      </section>`;
    }).join('')}
    </div>

    <h2>How professions work</h2>
    <div class="grid-2">
      <div class="card">${list(G.accountRules)}</div>
      <div class="card">
        <h3>Ranks (all professions)</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>Rank</th><th>Levels</th><th>Cost</th></tr></thead>
          <tbody>${G.ranks.map((r) => `<tr><td>${esc(r.name)}</td><td>${r.from}–${r.to}</td><td>${esc(r.cost)}</td></tr>`).join('')}</tbody>
        </table></div>
        ${list(G.rankNotes, 'small muted')}
      </div>
    </div>
    <p class="small faint">${esc(G.professionsNote)}</p>
  </div>`;
}

/* ======================================================================
   One profession
   ====================================================================== */

export function viewProfession(id) {
  const p = prof(id);
  if (!p) return viewProfessions();
  const A = anyProf(id);
  const mine = hasProf(id);
  const level = lvl(id);
  const cur = rankOf(id, level);
  const recipes = [...items.values()].filter((it) => it.profession === id && isRecipe(it)).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  const gathers = [...items.values()].filter((it) => it.profession === id && it.kind === 'gathered').sort((a, b) => a.level - b.level);
  const cats = [...new Set(recipes.map((r) => r.category || 'Recipes'))];
  const feeder = A.type === 'Crafting' ? G.allProfessions.find((g) => g.name === A.fedBy) : null;
  const L = active();
  const spots = mapRowFor(p);

  return `
  <div class="page wide">
    <header class="prof-hero">
      ${img(p.icon, '', 'ph-icon')}
      <div>
        <div class="eyebrow"><a href="#/professions">Professions</a> / ${esc(p.type)}${mine ? ` · ${esc(L.name)} is level ${level} (${esc(cur.rank.rank)})` : ''}</div>
        <h1>${esc(p.name)}</h1>
        <p class="lede">${esc(p.summary)}${p.pitch ? ` ${esc(p.pitch)}` : ''}</p>
        <p class="muted">${esc(p.learn)} ${esc(p.feeds)}</p>
        ${!mine && L ? `<p class="small faint">${esc(L.name)} doesn’t have ${esc(p.name)}. <button class="linkish" data-act="open-prof-picker">Change professions</button></p>` : ''}
      </div>
    </header>
    ${p.usage ? `<div class="callout">${list(p.usage)}</div>` : ''}

    <div class="grid-2">
      <div class="card">
        <h3>Trainers</h3>
        <div class="trainers">${p.trainers.map((t) => `
          <div class="trainer">${img(t.img, t.name, 'trainer-img')}
            <div><div class="t-name">${esc(t.name)}</div><div class="small">${esc(t.ranks)}</div><div class="small muted">${esc(t.where)}</div></div>
          </div>`).join('')}
        </div>
      </div>
      <div class="card">
        <h3>Stations</h3>
        <dl class="kv">${p.stations.map((s) => `<dt>${esc(s.name)}</dt><dd>${esc(s.where)}${s.note ? `<br><span class="small muted">${esc(s.note)}</span>` : ''}</dd>`).join('')}</dl>
        <p class="small muted" style="margin-top:10px">${esc(p.stationTip)}</p>
        ${feeder ? `<p class="small">Materials come from <a href="#/prof/${feeder.id}">${esc(feeder.name)}</a>.</p>` : ''}
        ${p.feedsList ? `<p class="small">Supplies ${p.feedsList.map((r) => `<a href="#/prof/${G.allProfessions.find((x) => x.name === r)?.id || ''}">${esc(r)}</a>`).join(' and ')}.</p>` : ''}
      </div>
    </div>

    <h2>Ranks</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>Rank</th><th>Levels</th><th>XP / level</th><th>Cost</th><th>Trainer</th><th>Comes with</th></tr></thead>
      <tbody>${p.ranks.map((r, i) => `
        <tr class="${mine && i === cur.i ? 'current' : ''}">
          <td>${esc(r.rank)}${mine && i === cur.i ? ' <span class="tag ok">You</span>' : ''}</td>
          <td>${esc(r.levels)}</td><td class="num">${fmt(r.xpPerLevel)}</td><td>${esc(r.cost)}</td><td>${esc(r.trainer)}</td>
          <td class="small">${(r.granted || []).map((g) => esc(g.replace(/^\w+ Recipe - /, ''))).join(', ') || '<span class="faint">—</span>'}</td>
        </tr>`).join('')}
      </tbody></table></div>
    ${id === 'naturalist' ? '<p class="small muted">Naturalist needs much less XP per level at Artisan and Mastercrafter than the other professions.</p>' : ''}

    ${recipes.length ? `<h2>Recipes <span class="count">${recipes.length}</span></h2>
    ${cats.map((cat) => `
      ${cats.length > 1 ? `<h3 class="cat-title">${esc(cat)}</h3>` : ''}
      <div class="table-wrap"><table class="recipes">
        <thead><tr><th>Lv</th><th>Recipe</th><th>Ingredients</th>${feeder ? `<th title="Highest ${esc(feeder.name)} level the materials need">${esc(feeder.name.slice(0, 5))}.</th>` : ''}<th>Station</th><th></th></tr></thead>
        <tbody>${recipes.filter((r) => (r.category || 'Recipes') === cat).map((it) => `
          <tr class="${mine && !unlocked(it) ? 'locked' : ''}">
            <td class="num">${it.level}</td>
            <td>${itemLink(it.id)} ${rarityTag(it.rarity)}${it.stat ? `<div class="small muted">${esc(it.stat)}</div>` : ''}</td>
            <td class="small">${ingText(it)}</td>
            ${feeder ? `<td class="num">${gatherNeeds(it)[feeder.id] || '—'}</td>` : ''}
            <td class="small">${stationCell(it)}</td>
            <td>${mine ? statusTag(it) : ''}</td>
          </tr>`).join('')}
        </tbody></table></div>`).join('')}` : ''}

    ${gathers.length ? `
      <h2>Gathering</h2>
      ${spots ? `<p class="muted small">${esc(p.name)} spots per map: ${G.mapCompare.maps.map((m, i) => `${esc(m)} ${esc(spots[i + 1])}`).join(' · ')}. <a href="#/maps/compare">Compare maps →</a></p>` : ''}
      <div class="table-wrap"><table>
        <thead><tr><th>Lv</th><th>Resource</th><th>Node</th><th>Per node</th><th>Spawn</th><th>Refines into</th></tr></thead>
        <tbody>${gathers.map((it) => `
          <tr class="${mine && !unlocked(it) ? 'locked' : ''}">
            <td class="num">${it.level}</td>
            <td>${itemLink(it.id)} ${rarityTag(it.rarity)}</td>
            <td class="small">${esc((it.nodes || []).map((n) => n.node).join(', ') || '—')}</td>
            <td>${esc(it.nodes?.[0]?.holds || it.gather?.yield || '—')}</td>
            <td>${esc(it.nodes?.[0]?.spawn || it.gather?.spawn || '—')}</td>
            <td class="small">${(usedIn.get(it.id) || []).map((u) => itemLink(u.id)).join(', ')}</td>
          </tr>`).join('')}
        </tbody></table></div>` : ''}
    <p class="small faint" style="margin-top:14px">Recipe, rank and node data: hunger-codex.com (build 51930).${id === 'conservator' || id === 'artificer' ? ' Stations and notes for Conservator and Artificer come from your first guide and what you confirmed in-game.' : ''}</p>
  </div>`;
}

/* ======================================================================
   Item
   ====================================================================== */

function droppedBy(id) {
  return G.hunger.creatures.filter((c) => c.loot.some((l) => l.id === id)).map((c) => {
    const l = c.loot.find((x) => x.id === id);
    return `<a href="#/hunger/${c.id}">${esc(c.name)}</a> <span class="faint small">${esc(l.chance)}</span>`;
  });
}

export function viewItem(id) {
  const it = item(id);
  if (!it) return `<div class="page"><h1>Not found</h1><p>No item called “${esc(id)}”.</p></div>`;
  const st = stationOf(it);
  const uses = usedIn.get(id) || [];
  const nested = it.ingredients?.some(([ing]) => item(ing)?.ingredients);
  const full = nested ? breakdown(id, 1) : null;
  const p = it.profession ? prof(it.profession) : null;
  const stationOptions = p ? p.stations.map((s) => s.name).filter((n) => !n.startsWith('(')) : [];
  const drops = droppedBy(id);
  const mine = it.profession && hasProf(it.profession);
  const ways = waysHtml(id, it.name, true);

  return `
  <div class="page">
    <header class="item-hero r-border-${esc(it.rarity || 'none')}">
      ${it.icon ? img(it.icon, '', 'item-big') : ''}
      <div>
        <div class="eyebrow">${esc(kindLabel(it))}${it.level && it.profession ? ` · level ${it.level}` : ''}</div>
        <h1>${esc(it.name)} ${rarityTag(it.rarity)}</h1>
        ${it.stat ? `<p class="item-stat">${esc(it.stat)}</p>` : ''}
        ${it.flavour ? `<p class="flavour">${esc(it.flavour)}</p>` : ''}
        ${it.profession ? `<p class="muted small">${esc(p.name)} ${it.level} · ${mine
          ? (unlocked(it) ? '<span class="ok-text">you have this unlocked</span>' : `you need ${it.level - lvl(it.profession)} more level(s)`)
          : `${active() ? `${esc(active().name)} doesn’t` : 'You don’t'} have ${esc(p.name)}`}</p>` : ''}
      </div>
    </header>

    <div class="grid-2">
      ${it.ingredients ? `
      <div class="card accent">
        <h3>What you need</h3>
        ${it.ingredients.length ? `<ul class="ing-list">${it.ingredients.map(([ing, q]) => {
          const sub = item(ing);
          return `<li><span>${itemLink(ing)} ${sub ? `<span class="small faint">${esc(kindLabel(sub))}</span>` : ''}</span><span class="qty">×${q}</span></li>`;
        }).join('')}</ul>` : '<p class="muted">The ingredients for this recipe haven’t been published yet. hunger-codex.com lists the recipe but not what goes into it.</p>'}
        <div style="margin-top:14px">
          <div class="small muted">Station</div>
          <div><strong>${st.name ? esc(st.name) : 'Not confirmed yet'}</strong> ${st.source ? `<span class="small faint">(${esc(st.source)})</span>` : ''}</div>
          ${stationOptions.length ? `<label class="small muted" style="display:block;margin-top:8px">Found it in-game?
            <select data-change="station" data-id="${esc(id)}">
              <option value="">${it.station ? `Use guide value (${esc(it.station)})` : 'Not confirmed'}</option>
              ${stationOptions.map((s) => `<option ${state.stations[id] === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select></label>` : ''}
        </div>
        ${full ? `<h3 style="margin-top:18px">From scratch, one craft needs</h3>
          <ul class="ing-list">${[...full.raw].map(([rid, q]) => `<li><span>${itemLink(rid)}</span><span class="qty">×${q}</span></li>`).join('')}</ul>` : ''}
        ${it.ingredients.length ? `<p class="small" style="margin-top:12px"><a href="#/calc/${esc(id)}">Calculate materials for several →</a></p>` : ''}
      </div>` : ''}

      <div class="card">
        ${it.ingredients || !ways ? `<h3>${it.ingredients ? 'Details' : 'Where to get it'}</h3>` : ''}
        <dl class="kv">
          ${it.nodes?.length ? `<dt>Gathered from</dt><dd>${it.nodes.map((n) => `${esc(n.node)} <span class="small muted">(${esc(n.holds)} per node, ${esc(n.spawn)} spawn, level ${n.level})</span>`).join('<br>')}</dd>` : ''}
          ${it.gather ? `<dt>Spots</dt><dd>${it.gather.spots.map(([m, n]) => `${esc(m)}: ${n}`).join('<br>')}</dd>` : ''}
          ${drops.length ? `<dt>Dropped by</dt><dd>${drops.join('<br>')}</dd>` : ''}
          ${typeof it.value === 'number' ? `<dt>Value</dt><dd>${coins(it.value)}</dd>` : ''}
          ${it.gear ? `<dt>Category</dt><dd><a href="#/gear/${esc(it.gear)}">${esc(cap(it.gear.replace(/_/g, ' ')))}</a></dd>` : ''}
        </dl>
        ${it.kind === 'looted' && !drops.length && !it.gear && !ways ? `<p>${esc(G.lootedNote)}</p>` : ''}
        ${it.acquisition ? `<p><strong>Recipe:</strong> ${esc(it.acquisition)}</p>` : ''}
        ${typeof it.value === 'string' ? `<p class="muted">${esc(it.value)}</p>` : ''}
        ${it.notes ? `<div class="callout">${esc(it.notes)}</div>` : ''}
        ${it.confidence ? `<p class="small faint">${esc(it.confidence)}</p>` : ''}

        <h3 style="margin-top:16px">Used in</h3>
        ${uses.length || it.externalUses ? `<ul>
          ${uses.map((u) => { const x = item(u.id); return `<li>${itemLink(u.id)} <span class="faint">×${u.qty} · ${esc(anyProf(x.profession).name)} ${x.level}</span>${hasProf(x.profession) ? ' <span class="tag ok">yours</span>' : ''}</li>`; }).join('')}
          ${(it.externalUses || []).map((e) => `<li>${esc(e)}</li>`).join('')}
        </ul>` : '<p class="muted">Not an ingredient in any recipe.</p>'}
        ${it.codex ? `<p class="small" style="margin-top:12px">${ext('Open on hunger-codex.com', it.codex)}</p>` : ''}
      </div>
    </div>

    ${patchBox('items', it.codex?.match(/\/items\/([^/]+)/)?.[1] || id, it.name)}
    ${ways ? `<h2>Where to find it</h2><div class="need"><div class="ways">${ways}</div></div>` : ''}

    <h2>Your notes</h2>
    <textarea data-input="note" data-id="${esc(id)}" placeholder="Where you found it, prices, anything worth remembering…">${esc(state.notes[id] || '')}</textarea>
  </div>`;
}

onChange('station', (el) => {
  if (el.value) state.stations[el.dataset.id] = el.value;
  else delete state.stations[el.dataset.id];
  save();
  hooks.rerender();
});
onInput('note', (el) => { state.notes[el.dataset.id] = el.value; save(); });

/* ======================================================================
   Crafting chains
   ====================================================================== */

function chainHtml(it) {
  const b = breakdown(it.id, 1);
  const needs = gatherNeeds(it);
  const parts = it.ingredients.map(([ing, q]) => {
    const sub = item(ing);
    if (sub?.ingredients) {
      const raw = sub.ingredients.map(([r, rq]) => `<span class="node">${itemLink(r)} <small>×${rq * q} · ${item(r)?.kind === 'gathered' ? 'gather' : 'loot'}</small></span>`).join('');
      return `${raw}<span class="arrow">→</span><span class="node">${itemLink(ing)} <small>×${q} · ${esc(stationOf(sub).name || `${anyProf(sub.profession)?.name || ''} station`)}</small></span>`;
    }
    return `<span class="node">${itemLink(ing)} <small>×${q} · ${sub?.kind === 'gathered' ? 'gather' : 'loot'}</small></span>`;
  }).join('<span class="arrow">+</span>');
  return `
    <div class="card chain-card">
      <div class="chain-head">
        <h3>${itemLink(it.id)} ${rarityTag(it.rarity)}</h3>
        <span class="small muted">${esc(anyProf(it.profession).name)} ${it.level}${Object.entries(needs).map(([pid, l]) => ` · needs ${esc(anyProf(pid).name)} ${l}`).join('')} ${statusTag(it)}</span>
      </div>
      <div class="chain">${parts}<span class="arrow">⇒</span><span class="node final"><strong>${esc(it.name)}</strong><small>${esc(stationOf(it).name || 'Crafting station')}</small></span></div>
      <div class="small faint">One craft from scratch: ${[...b.raw].map(([r, q]) => `${q}× ${esc(item(r)?.name || r)}`).join(', ')}</div>
    </div>`;
}

export function viewChains(pidArg) {
  const c = charState();
  const pid = pidArg && prof(pidArg) ? pidArg : (c.crafting || 'artificer');
  const P = prof(pid);
  const recipes = [...items.values()].filter((it) => it.profession === pid && it.kind === 'crafted').sort((a, b) => a.level - b.level);
  const crafting = G.allProfessions.filter((p) => p.type === 'Crafting');
  const feeder = G.allProfessions.find((g) => g.name === anyProf(pid).fedBy);
  return `
  <div class="page wide">
    <h1>Crafting chains</h1>
    <p class="lede">How ${esc(feeder.name)} gathering turns into ${esc(P.name)} gear: what to gather, what to refine and where it ends up.</p>
    <nav class="tabs">${crafting.map((p) => `<a class="tab ${p.id === pid ? 'active' : ''}" href="#/chains/${p.id}">${esc(p.name)}${hasProf(p.id) ? ' ★' : ''}</a>`).join('')}</nav>
    ${pid === 'artificer' ? `<div class="callout">${esc(G.goldenRule)}</div>` : ''}
    <div class="tab-body">${recipes.map(chainHtml).join('')}</div>
  </div>`;
}

/* ======================================================================
   Materials calculator
   ====================================================================== */

const calcSel = { id: '', qty: 5, all: false };

function calcResult() {
  const it = item(calcSel.id);
  if (!it) return '';
  const qty = Math.max(1, Math.min(9999, Number(calcSel.qty) || 1));
  const b = breakdown(it.id, qty);
  const steps = [...b.crafts].map(([cid, q]) => ({ it: item(cid), q }))
    .sort((a, c) => (a.it.kind === 'refined' ? 0 : 1) - (c.it.kind === 'refined' ? 0 : 1) || a.it.level - c.it.level);
  const raw = [...b.raw].map(([rid, q]) => ({ it: item(rid), q }))
    .sort((a, c) => (a.it?.kind === 'gathered' ? 0 : 1) - (c.it?.kind === 'gathered' ? 0 : 1));
  return `
    <div class="grid-2">
      <div class="card accent">
        <h3>Gather & loot</h3>
        <ul class="ing-list">${raw.map(({ it: r, q }) => `
          <li><span>${itemLink(r.id)} <span class="small faint">${esc(kindLabel(r))}</span></span><span class="qty">×${fmt(q)}</span></li>`).join('')}
        </ul>
      </div>
      <div class="card">
        <h3>Craft in this order</h3>
        <ol>${steps.map(({ it: s, q }) => `
          <li style="margin:8px 0">${fmt(q)}× ${itemLink(s.id)} <span class="small muted">at ${esc(stationOf(s).name || `a ${anyProf(s.profession).name} station`)}</span>
          ${hasProf(s.profession) && unlocked(s) ? '' : `<span class="tag locked">needs ${esc(anyProf(s.profession).name)} ${s.level}</span>`}</li>`).join('')}
        </ol>
      </div>
    </div>`;
}

export function viewCalc(idArg) {
  const mine = myProfIds();
  const pool = [...items.values()].filter((it) => isRecipe(it) && (calcSel.all || !mine.length || mine.includes(it.profession)))
    .sort((a, b) => a.profession.localeCompare(b.profession) || a.level - b.level);
  if (idArg && item(idArg)) { calcSel.id = idArg; if (!pool.some((x) => x.id === idArg)) calcSel.all = true; }
  const list2 = calcSel.all ? [...items.values()].filter(isRecipe).sort((a, b) => a.profession.localeCompare(b.profession) || a.level - b.level) : pool;
  if (!list2.some((x) => x.id === calcSel.id)) calcSel.id = (list2.find((x) => x.kind === 'crafted') || list2[0])?.id || '';
  const groups = [...new Set(list2.map((x) => x.profession))];
  return `
  <div class="page wide">
    <h1>Materials calculator</h1>
    <p class="lede">Pick what you want to make and how many. You get the full shopping list, down to raw materials.</p>
    <div class="card calc-bar">
      <label>I want to make
        <select data-change="calc-item">${groups.map((g) => `<optgroup label="${esc(anyProf(g).name)}">${list2.filter((x) => x.profession === g).map((c) => `
          <option value="${c.id}" ${c.id === calcSel.id ? 'selected' : ''}>${esc(c.name)} (${c.level})</option>`).join('')}</optgroup>`).join('')}
        </select>
      </label>
      <label>How many <input data-input="calc-qty" class="plain" type="number" min="1" max="9999" value="${calcSel.qty}" style="width:100px"></label>
      <label class="check"><input type="checkbox" data-change="calc-all" ${calcSel.all ? 'checked' : ''}> All professions</label>
    </div>
    <div id="calc-out">${calcResult()}</div>
  </div>`;
}

onChange('calc-item', (el) => { calcSel.id = el.value; $('#calc-out').innerHTML = calcResult(); });
onInput('calc-qty', (el) => { calcSel.qty = el.value; $('#calc-out').innerHTML = calcResult(); });
onChange('calc-all', (el) => { calcSel.all = el.checked; hooks.rerender(); });

/* ======================================================================
   Leveling plan
   ====================================================================== */

function handWrittenPlan() {
  const lo = Math.min(lvl('conservator'), lvl('artificer'));
  const hi = Math.max(lvl('conservator'), lvl('artificer'));
  return `
    <div class="callout">${esc(G.goldenRule)}</div>
    <div class="phases">${G.plan.map((ph, i) => {
      const r = G.ranks[i];
      const done = lo > r.to;
      const now = !done && hi >= r.from;
      return `
        <div class="phase ${done ? 'done' : now ? 'now' : ''}">
          <span class="dot"></span>
          <h3>${esc(ph.title)} ${now ? '<span class="tag ok">You are here</span>' : done ? '<span class="tag kind">Done</span>' : ''}</h3>
          <p class="small muted">${esc(ph.where)}</p>
          ${list(ph.steps)}
        </div>`;
    }).join('')}</div>`;
}

function generatedPlan(ids) {
  const P = ids.map((id) => prof(id));
  const levels = ids.map((id) => lvl(id));
  return `
    <div class="phases">${G.ranks.map((r, i) => {
      const done = levels.every((l) => l > r.to);
      const now = !done && levels.some((l) => l >= r.from);
      const per = P.map((p) => {
        const rk = p.ranks[i];
        const recs = [...items.values()].filter((it) => it.profession === p.id && isRecipe(it) && it.level >= r.from && it.level <= r.to).sort((a, b) => a.level - b.level);
        const gath = [...items.values()].filter((it) => it.profession === p.id && it.kind === 'gathered' && it.level >= r.from && it.level <= r.to);
        return `
          <div class="plan-prof">
            <div class="plan-prof-head">${img(p.icon, '', 'inline-icon')}<strong>${esc(p.name)}</strong> <span class="small muted">· ${esc(rk.rank)} from ${esc(rk.trainer)} for ${esc(rk.cost)}</span></div>
            ${gath.length ? `<div class="small"><span class="muted">Gather:</span> ${gath.map((g) => `${itemLink(g.id)} <span class="faint">${g.level}</span>`).join(', ')}</div>` : ''}
            ${recs.length ? `<div class="small"><span class="muted">Unlocks:</span> ${recs.map((x) => `${itemLink(x.id)} <span class="faint">${x.level}</span>`).join(', ')}</div>` : '<div class="small faint">No new recipes in this rank.</div>'}
          </div>`;
      }).join('');
      return `
        <div class="phase ${done ? 'done' : now ? 'now' : ''}">
          <span class="dot"></span>
          <h3>${esc(r.name)}: levels ${r.from} to ${r.to} ${now ? '<span class="tag ok">You are here</span>' : done ? '<span class="tag kind">Done</span>' : ''}</h3>
          ${per}
        </div>`;
    }).join('')}</div>`;
}

export function viewPlan() {
  const c = charState();
  const ids = myProfIds();
  const L = active();
  const special = c.gathering === 'conservator' && c.crafting === 'artificer';
  return `
  <div class="page wide">
    <h1>Leveling plan</h1>
    <p class="lede">${ids.length ? `${esc(L.name)}: ${ids.map((id) => `${esc(anyProf(id).name)} ${lvl(id)}`).join(' · ')}. Change levels on the <a href="#/">dashboard</a>.` : 'Choose professions to get a plan.'}</p>
    ${!ids.length ? '<button class="btn primary" data-act="open-prof-picker">Choose professions</button>' : special ? handWrittenPlan() : `
      <div class="callout">Keep your gathering profession level with or ahead of your crafting profession, so the materials for every new recipe are ready. Rank-ups past Apprentice happen in the Cauldron.</div>
      ${generatedPlan(ids)}`}
    ${special ? `<details class="more"><summary>Recipe unlocks by rank</summary>${generatedPlan(ids)}</details>` : ''}
  </div>`;
}

export { plural };
