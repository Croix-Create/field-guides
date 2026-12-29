// Masteries: the rules and advice page, and an interactive planner for the active Living.

import { $, esc, img, list, sources, onClick, onChange, hooks, toast, ask } from './util.js';
import { G, state, nodes, living, active, charState, charLevel, masteryPoints, save } from './store.js';

const TREE_ORDER = ['arms', 'cunning', 'martial', 'physiology', 'survival'];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const CAP = 91;
const tree = (id) => G.masteries.trees.find((t) => t.id === id);

const alloc = () => charState().masteries;
const total = (a = alloc()) => Object.values(a).reduce((s, v) => s + v, 0);
const tierSum = (a, t, tier) => tree(t).tiers.find((x) => x.tier === tier)?.nodes.reduce((s, n) => s + (a[n.id] || 0), 0) || 0;
const treeSum = (a, t) => tree(t).tiers.reduce((s, tier) => s + tier.nodes.reduce((x, n) => x + (a[n.id] || 0), 0), 0);

function blockReason(a, id) {
  const n = nodes.get(id);
  if (n.tier > 1 && tierSum(a, n.tree, n.tier - 1) < 5) return `Needs 5 points in tier ${ROMAN[n.tier - 1]}`;
  if (n.requires && !(a[n.requires] > 0)) return `Needs ${nodes.get(n.requires).name} first`;
  return '';
}
function valid(a) {
  for (const [id, pts] of Object.entries(a)) if (pts > 0 && blockReason(a, id)) return false;
  return true;
}

/* ======================================================================
   Planner
   ====================================================================== */

function nodeCard(n, a) {
  const pts = a[n.id] || 0;
  const reason = blockReason(a, n.id);
  const full = pts >= n.max;
  const capped = total(a) >= CAP;
  const st = pts ? (full ? 'full' : 'some') : reason ? 'blocked' : 'open';
  return `
    <div class="mnode ${st}" id="m-${n.id}" data-node="${n.id}">
      <button class="mn-main" data-act="m-add" data-id="${n.id}" ${reason || full || capped ? 'aria-disabled="true"' : ''}
        title="${esc(reason || (full ? 'Maxed' : capped ? 'All 91 points spent' : 'Click to add a point. Right-click or use − to remove one.'))}">
        ${img(n.icon, '', 'mn-icon')}
        <span class="mn-pts">${pts}/${n.max}</span>
      </button>
      <div class="mn-text">
        <div class="mn-name">${esc(n.name)} ${n.max === 1 ? '<span class="tag faint-tag">switch</span>' : ''}</div>
        <div class="mn-effect">${esc(n.effect)}</div>
        ${reason && !pts ? `<div class="mn-req">${esc(reason)}</div>` : ''}
      </div>
      <button class="mn-minus" data-act="m-remove" data-id="${n.id}" ${pts ? '' : 'disabled'} aria-label="Remove a point from ${esc(n.name)}">−</button>
    </div>`;
}

function planSummary(a) {
  const L = active();
  const level = charLevel();
  const have = masteryPoints(level);
  const t = total(a);
  const capWarn = TREE_ORDER.filter((id) => tree(id).tiers.find((x) => x.tier === 8).nodes.filter((n) => a[n.id]).length > 1);
  return `
    <aside class="plan-side card">
      <div class="ps-total"><span class="big-num">${t}</span><span class="muted">/ ${CAP} points planned</span></div>
      <div class="small ${t > have ? 'warn-text' : 'muted'}">${esc(L.name)} is level ${level}: ${have} point${have === 1 ? '' : 's'} to spend${t > have ? `. Your plan needs level ${t + 9}.` : '.'}</div>
      <div class="ps-trees">${TREE_ORDER.map((id) => {
        const s = treeSum(a, id);
        return `<a href="#/masteries/${id}" class="ps-tree" style="--t:${tree(id).color}"><span>${esc(tree(id).name)}</span><span class="ps-bar"><i style="width:${Math.min(100, (s / 36) * 100)}%"></i></span><b>${s}</b></a>`;
      }).join('')}</div>
      <p class="faint small">36 points in one tree reaches its Tier VIII capstone.</p>
      ${capWarn.length ? `<div class="callout warn small">More than one Tier VIII pick in ${capWarn.map((id) => tree(id).name).join(', ')}. Open Beta players reported one per tree; not confirmed in Early Access.</div>` : ''}
      <div class="ps-actions">
        <label class="small muted">Load a build
          <select data-change="m-load">
            <option value="">Choose…</option>
            ${G.living.map((l) => `<optgroup label="${esc(l.name)}">${l.builds.map((b) => `<option value="${l.id}:${b.id}">${esc(b.name)}</option>`).join('')}</optgroup>`).join('')}
          </select>
        </label>
        <button class="btn small ghost" data-act="m-reset" ${t ? '' : 'disabled'}>Clear plan</button>
      </div>
      ${t ? `<details class="ps-picks" open><summary>Your picks</summary><ul class="small">${TREE_ORDER.flatMap((id) => tree(id).tiers.flatMap((tier) => tier.nodes.filter((n) => a[n.id]).map((n) => `<li><span class="dot-t" style="--t:${tree(id).color}"></span>${esc(n.name)} <b>${a[n.id]}</b></li>`))).join('')}</ul></details>` : ''}
    </aside>`;
}

export function viewPlanner(treeId, focus) {
  const L = active();
  if (!L) return '<div class="page"><p>Choose a Living first.</p></div>';
  const t = TREE_ORDER.includes(treeId) ? treeId : (L.lean[0] || 'arms');
  const a = alloc();
  const T = tree(t);
  return `
  <div class="page wide">
    <div class="eyebrow">${img(L.portrait, '', 'mini-portrait')} ${esc(L.name)}</div>
    <div class="section-head"><h1>Mastery planner</h1><a class="btn small ghost" href="#/masteries/guide">How masteries work</a></div>
    <p class="lede">Click a mastery to add a point, use − (or right-click) to take one back. Tiers open after 5 points in the tier before. The plan is saved for ${esc(L.name)}.</p>
    <nav class="tabs tree-tabs">${TREE_ORDER.map((id) => `
      <a class="tab ${id === t ? 'active' : ''}" href="#/masteries/${id}" style="--t:${tree(id).color}">${esc(tree(id).name)} <span class="count">${treeSum(a, id)}</span>${L.lean.includes(id) ? ' <span class="lean" title="Suits ' + esc(L.name) + '">★</span>' : ''}</a>`).join('')}
    </nav>
    <div class="planner">
      <div class="tree-view" style="--t:${T.color}">
        <p class="tree-blurb">${esc(T.blurb)}</p>
        ${T.tiers.map((tier) => {
          const open = tier.tier === 1 || tierSum(a, t, tier.tier - 1) >= 5;
          return `
          <div class="tier-row ${open ? '' : 'closed'}">
            <div class="tier-label"><span class="roman">${ROMAN[tier.tier]}</span><span class="small faint">${tierSum(a, t, tier.tier)} pts</span></div>
            <div class="tier-nodes">${tier.nodes.map((n) => nodeCard(nodes.get(n.id), a)).join('')}</div>
          </div>`;
        }).join('')}
      </div>
      ${planSummary(a)}
    </div>
    ${focus ? `<span hidden data-focus="${esc(focus)}"></span>` : ''}
  </div>`;
}

function change(id, delta) {
  const a = alloc();
  const n = nodes.get(id);
  const cur = a[id] || 0;
  if (delta > 0) {
    if (cur >= n.max) return;
    if (total(a) >= CAP) { toast('All 91 points are spent.', 'warn'); return; }
    const r = blockReason(a, id);
    if (r) { toast(r, 'warn'); return; }
    a[id] = cur + 1;
  } else {
    if (!cur) return;
    const copy = { ...a, [id]: cur - 1 };
    if (!copy[id]) delete copy[id];
    if (!valid(copy)) { toast('Other picks depend on this point. Remove those first.', 'warn'); return; }
    if (cur - 1) a[id] = cur - 1; else delete a[id];
  }
  save();
  const scroller = $('#view');
  const top = scroller.scrollTop;
  hooks.rerender();
  scroller.scrollTop = top;
}

onClick('m-add', (el) => change(el.dataset.id, 1));
onClick('m-remove', (el) => change(el.dataset.id, -1));
document.addEventListener('contextmenu', (e) => {
  const b = e.target.closest('[data-act="m-add"]');
  if (!b) return;
  e.preventDefault();
  change(b.dataset.id, -1);
});
onClick('m-reset', async () => {
  if (!await ask(`Clear ${active().name}’s whole mastery plan?`, 'Clear it')) return;
  charState().masteries = {};
  save();
  hooks.rerender();
});
export function loadBuild(livingId, buildId) {
  const b = living.get(livingId)?.builds.find((x) => x.id === buildId);
  if (!b) return;
  const a = {};
  for (const [id, pts] of b.steps) a[id] = (a[id] || 0) + pts;
  charState().masteries = a;
  save();
  toast(`Loaded “${b.name}” for ${active().name}`);
}
onChange('m-load', async (el) => {
  if (!el.value) return;
  const [lid, bid] = el.value.split(':');
  if (total() && !await ask('Replace your current plan with this build?', 'Replace it')) { el.value = ''; return; }
  loadBuild(lid, bid);
  hooks.rerender();
});
onClick('load-build', async (el) => {
  if (total() && !await ask(`Replace ${active().name}’s current plan with this build?`, 'Replace it')) return;
  loadBuild(el.dataset.living, el.dataset.build);
  const first = living.get(el.dataset.living).builds.find((x) => x.id === el.dataset.build).steps[0][0];
  location.hash = `#/masteries/${nodes.get(first).tree}`;
});

/* ======================================================================
   Masteries & perks: the guide page
   ====================================================================== */

export function viewMasteryGuide() {
  const M = G.masteries;
  const L = active();
  return `
  <div class="page wide">
    <div class="eyebrow">Know the game</div>
    <div class="section-head"><h1>Masteries & perks</h1><a class="btn primary" href="#/masteries">Open the planner</a></div>
    <p class="lede">Masteries are HUNGER’s perk trees: 106 permanent bonuses across five trees, bought with the points you earn from level 10 to 100.</p>
    <div class="grid-2">
      <div class="card"><h3>The rules</h3>${list(M.rules)}</div>
      <div class="card">
        <h3>Your first 11 points</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>Route</th><th>Tree</th><th>Spend</th></tr></thead>
          <tbody>${M.starters.map(([n, t, how]) => `<tr><td class="place-name">${esc(n)}</td><td>${esc(t)}</td><td class="small">${esc(how)}</td></tr>`).join('')}</tbody>
        </table></div>
        <p class="faint small">${esc(M.startersNote)}</p>
      </div>
    </div>

    <h2>The five trees</h2>
    <div class="trees-grid">${TREE_ORDER.map((id) => {
      const T = tree(id);
      const caps = T.tiers.find((x) => x.tier === 8).nodes;
      return `
      <a class="card tree-card" href="#/masteries/${id}" style="--t:${T.color}">
        <h3>${esc(T.name)}</h3>
        <p class="small muted">${esc(T.blurb)}</p>
        <div class="small"><strong>Capstones:</strong></div>
        <ul class="caps">${caps.map((n) => `<li>${img(n.icon, '', 'cap-icon')}<span><strong>${esc(n.name)}</strong> <span class="small muted">${esc(n.effect)}</span></span></li>`).join('')}</ul>
        ${L && L.lean.includes(id) ? `<span class="tag rec">Suits ${esc(L.name)}</span>` : ''}
      </a>`;
    }).join('')}
    </div>

    <div class="grid-2" style="margin-top:22px">
      <div class="card good"><h3>Cheap picks that pay off</h3><dl class="kv">${M.picks.map(([n, why]) => `<dt>${esc(n)}</dt><dd>${esc(why)}</dd>`).join('')}</dl></div>
      <div class="card bad"><h3>Easy to waste points on</h3><dl class="kv">${M.skips.map(([n, why]) => `<dt>${esc(n)}</dt><dd>${esc(why)}</dd>`).join('')}</dl></div>
    </div>
    <h2>Tips</h2>
    <div class="card">${list(M.tips)}</div>

    <h2>Builds for every Living</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>Living</th><th>Build</th><th>For</th><th>Capstones</th><th></th></tr></thead>
      <tbody>${G.living.flatMap((l) => l.builds.map((b) => `
        <tr><td><a href="#/living/${l.id}/builds" class="who-cell">${img(l.portrait, '', 'mini-portrait')}${esc(l.name)}</a></td>
        <td class="place-name">${esc(b.name)}</td><td class="small">${esc(b.for)}</td><td class="small">${esc(b.capstones)}</td>
        <td><button class="btn small" data-act="load-build" data-living="${l.id}" data-build="${b.id}">Load</button></td></tr>`)).join('')}
      </tbody></table></div>
    <p class="small faint">Loading a build puts it into ${L ? esc(L.name) : 'your Living'}’s plan. Builds are ours, written from the mastery data and the community guides below.</p>
    ${sources([['hunger-codex.com: Masteries', 'https://hunger-codex.com/masteries/'], ['timesaver.gg: Mastery trees', 'https://timesaver.gg/blog/hunger-mastery-trees-guide'], ['hungers.wiki: Builds', 'https://hungers.wiki/guides/builds/']])}
  </div>`;
}

export function focusMastery() {
  const f = document.querySelector('[data-focus]');
  if (!f) return;
  const el = document.getElementById(`m-${f.dataset.focus}`);
  if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); }
}
