// The chrome around every page: top bar, sidebar, character select (boot), profession picker, search.

import { $, $$, esc, img, norm, onClick, onChange, hooks, toast } from './util.js';
import {
  G, state, living, profs, items, nodes, active, charState, myProfIds, lvl, save, anyProf,
} from './store.js';
import { hasUnread } from './views-news.js';
import { atlasMaps, placeSlugs } from './views-atlas.js';

/* ======================================================================
   Top bar + sidebar
   ====================================================================== */

export function applyAccent() {
  const L = active();
  document.documentElement.style.setProperty('--accent', L ? L.accent : '#b3121b');
  document.body.dataset.living = L ? L.id : '';
}

function profChip(pid, type) {
  const p = profs.get(pid);
  if (!p) {
    return `<button class="prof-chip empty" data-act="open-prof-picker" title="Choose a ${type.toLowerCase()} profession">
      <span class="pc-icon">+</span><span class="pc-text"><span class="pc-type">${esc(type)}</span><span class="pc-name">Choose…</span></span></button>`;
  }
  return `<button class="prof-chip" data-act="open-prof-picker" title="Change professions">
    ${img(p.icon, '', 'pc-icon')}<span class="pc-text"><span class="pc-type">${esc(type)}</span><span class="pc-name">${esc(p.name)} <b>${lvl(pid)}</b></span></span></button>`;
}

export function renderTopbar() {
  const L = active();
  const c = charState();
  $('#topbar-living').innerHTML = L ? `
    <button class="living-switch" data-act="toggle-switcher" aria-haspopup="true" aria-expanded="false" title="Switch Living">
      ${img(L.portrait, '', 'ls-portrait')}
      <span class="ls-text"><span class="ls-name">${esc(L.name)}</span><span class="ls-title">${esc(L.title)} · Lv ${c.level || 1}</span></span>
      <svg class="caret" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M7 10l5 5 5-5z"/></svg>
    </button>
    <div class="switcher" id="switcher" hidden>
      <div class="switcher-head">Switch Living</div>
      ${G.living.map((l) => `
        <button class="sw-item ${l.id === L.id ? 'current' : ''}" data-act="switch-living" data-id="${l.id}" style="--c:${l.accent}">
          ${img(l.portrait, '', 'sw-portrait')}
          <span><span class="sw-name">${esc(l.name)}</span><span class="sw-role">${esc(l.role)}</span></span>
          ${l.id === L.id ? '<span class="sw-tick" aria-label="current">✓</span>' : ''}
        </button>`).join('')}
      <button class="sw-all" data-act="open-select">Open the character screen</button>
    </div>` : `<button class="living-switch" data-act="open-select">Choose your Living</button>`;
  $('#topbar-profs').innerHTML = L ? `${profChip(c.gathering, 'Gathering')}${profChip(c.crafting, 'Crafting')}` : '';
}

const NAV = () => {
  const L = active();
  const [g, cft] = [charState().gathering, charState().crafting];
  const pg = profs.get(g); const pc = profs.get(cft);
  return [
    [L ? `Playing ${L.name}` : 'Your Living', [
      ['', 'Dashboard', 'home'],
      ['news', 'News', 'news'],
      L && [`living/${L.id}`, `${L.name}'s guide`, 'book'],
      ['masteries', 'Mastery planner', 'tree'],
    ]],
    ['Your professions', [
      pg ? [`prof/${pg.id}`, pg.name, null, pg.icon] : ['professions', 'Pick a gathering profession', 'plus'],
      pc ? [`prof/${pc.id}`, pc.name, null, pc.icon] : ['professions', 'Pick a crafting profession', 'plus'],
      ['chains', 'Crafting chains', 'chain'],
      ['calc', 'Materials calculator', 'calc'],
      ['plan', 'Leveling plan', 'steps'],
      ['professions', 'All nine professions', 'grid'],
    ]],
    ['Know the game', [
      ['living', 'The Living', 'people'],
      ['masteries/guide', 'Masteries & perks', 'star'],
      ['hunger', 'The Hunger', 'skull'],
      ['combat', 'Combat & survival', 'sword'],
      ['gear', 'Gear & items', 'bag'],
      ['tips', 'Tips & tricks', 'bulb'],
      ['progression', 'Levels & prestige', 'up'],
      ['people', 'People of the Château', 'castle'],
    ]],
    ['World', [
      ['world', 'Château & maps', 'map'],
      ['atlas', 'Interactive maps', 'target'],
      ['maps', 'Map guides', 'pin'],
      ['quests', 'Quests', 'check'],
      ['run', 'Plan a run', 'steps'],
      ['notes', 'Notes & sources', 'note'],
    ]],
  ];
};

const ICONS = {
  news: 'M3 5h14v14H5a2 2 0 0 1-2-2zm15 4h3v8a2 2 0 0 1-3 1.7zM6 8v4h5V8zm7 0v1.5h2V8zm0 2.5V12h2v-1.5zM6 14v1.5h9V14z',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  book: 'M5 4h9a4 4 0 0 1 4 4v12H8a3 3 0 0 1-3-3zm3 13h8V8a2 2 0 0 0-2-2H7v10.2c.3-.1.6-.2 1-.2z',
  tree: 'M12 3l4 4h-3v3h5l-3 4h2l-5 5v2h-0v-2L6 14h2l-3-4h5V7H7z',
  plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z',
  chain: 'M8 12a3 3 0 0 1 3-3h2V7h-2a5 5 0 0 0 0 10h2v-2h-2a3 3 0 0 1-3-3zm5-5v2h2a3 3 0 0 1 0 6h-2v2h2a5 5 0 0 0 0-10zm-4 4h6v2H9z',
  calc: 'M6 3h12v18H6zm2 2v4h8V5zm0 6v2h2v-2zm3 0v2h2v-2zm3 0v6h2v-6zm-6 3v2h2v-2zm3 0v2h2v-2z',
  steps: 'M4 18h5v-4h5v-4h5V6h2v6h-5v4h-5v4H4z',
  grid: 'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm7 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3.3 3.1-6 7-6s7 2.7 7 6zm15.5 0c0-2-.8-3.8-2.1-5.1.5-.1 1-.1 1.6-.1 3.3 0 6 2.3 6 5.2z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  skull: 'M12 3c-4.4 0-8 3.1-8 7.4 0 2.3 1 4.1 2.6 5.2V19c0 .6.4 1 1 1h1.4v-2h2v2h2v-2h2v2h1.4c.6 0 1-.4 1-1v-3.4c1.6-1.1 2.6-2.9 2.6-5.2C20 6.1 16.4 3 12 3zm-3 9.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zm6 0a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6z',
  sword: 'M19 3l2 2-9.5 9.5 1.5 1.5-1.5 1.5-1.8-1.8L6.6 19l1 1-1.4 1.4L3.6 18.8 5 17.4l1 1 3.3-3.1-1.8-1.8L9 12l1.5 1.5z',
  bag: 'M8 7V6a4 4 0 0 1 8 0v1h3l1 14H4L5 7zm2 0h4V6a2 2 0 0 0-4 0z',
  bulb: 'M12 2a7 7 0 0 0-4 12.7V18h8v-3.3A7 7 0 0 0 12 2zm-3 18h6v2H9z',
  up: 'M12 4l7 7h-4v9H9v-9H5z',
  castle: 'M3 21V8h3V5h2v3h2V5h4v3h2V5h2v3h3v13h-7v-5a2 2 0 0 0-4 0v5z',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zm6 0v13.5l6 2V7z',
  pin: 'M12 2a7 7 0 0 0-7 7c0 5.3 7 13 7 13s7-7.7 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z',
  check: 'M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.5-1.5z',
  note: 'M5 3h10l4 4v14H5zm9 1.5V8h3.5zM8 11v2h8v-2zm0 4v2h8v-2z',
  target: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z',
  door: 'M5 21V3h11l3 2v16h-2V6l-2-1v16zm7-10a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM3 21h18v1H3z',
  bolt: 'M13 2L4 14h6l-1 8 9-12h-6z',
  eye: 'M12 5C6.5 5 2.7 9.3 1.5 12c1.2 2.7 5 7 10.5 7s9.3-4.3 10.5-7C21.3 9.3 17.5 5 12 5zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  ear: 'M12 2a7 7 0 0 0-7 7h2a5 5 0 0 1 10 0c0 2-1 3-2.3 4.2C13.3 14.4 12 15.6 12 18a2 2 0 0 1-4 0H6a4 4 0 0 0 8 0c0-1.5.8-2.3 2-3.4C17.6 13.2 19 11.7 19 9a7 7 0 0 0-7-7zm0 4a3 3 0 0 0-3 3h2a1 1 0 0 1 2 0c0 .8-.6 1.3-1.3 1.9L11 11.5l1.3 1.5.7-.6C14 11.5 15 10.6 15 9a3 3 0 0 0-3-3z',
  drop: 'M12 2s-6 7-6 12a6 6 0 0 0 12 0c0-5-6-12-6-12zm-2.5 12.5a1 1 0 0 1 1 1 2 2 0 0 0 1.5 1.9v2A4 4 0 0 1 8.5 15.5a1 1 0 0 1 1-1z',
};
export const icon = (name, size = 18) => (ICONS[name]
  ? `<svg class="ico" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path fill="currentColor" d="${ICONS[name]}"/></svg>` : '');

export function renderSidebar() {
  $('#nav').innerHTML = NAV().map(([group, links]) => `
    <div class="nav-group">${esc(group)}</div>
    ${links.filter(Boolean).map(([route, label, ic, pic]) => `
      <a href="#/${route}" data-route="${esc(route)}">${pic ? img(pic, '', 'nav-pic') : icon(ic)}<span>${esc(label)}</span>${route === 'news' && hasUnread() ? '<span class="nav-dot" title="Something new"></span>' : ''}</a>`).join('')}`).join('');
}

export function markActiveNav(route) {
  let best = null;
  for (const a of $$('#nav a')) {
    const r = a.dataset.route;
    if (r === route || (r && (route.startsWith(`${r}/`)))) { if (!best || r.length > best.dataset.route.length) best = a; }
    if (r === '' && route === '') best = a;
  }
  $$('#nav a').forEach((a) => a.classList.toggle('active', a === best));
}

export function renderChrome() {
  applyAccent();
  renderTopbar();
  renderSidebar();
}

/* ---------- switching Living ---------- */

export function setActive(id) {
  if (!living.has(id)) return;
  state.activeLiving = id;
  charState(id);
  save();
  renderChrome();
}

onClick('toggle-switcher', (el) => {
  const sw = $('#switcher');
  const open = sw.hidden;
  sw.hidden = !open;
  el.setAttribute('aria-expanded', String(open));
  if (open) sw.querySelector('.sw-item.current, .sw-item')?.focus();
});
onClick('switch-living', (el) => {
  setActive(el.dataset.id);
  const L = active();
  toast(`Now playing ${L.name}`);
  const c = charState();
  if (!c.gathering && !c.crafting) openProfPicker();
  // Stay on the same page, but jump to the new Living's guide if we were on another one's.
  if (/^#\/living\/[a-z]+/.test(location.hash) && !location.hash.startsWith(`#/living/${L.id}`)) location.hash = `#/living/${L.id}`;
  else hooks.rerender();
});
document.addEventListener('click', (e) => {
  const sw = $('#switcher');
  if (sw && !sw.hidden && !e.target.closest('#topbar-living')) sw.hidden = true;
});

/* ======================================================================
   Profession picker (modal and boot step 2)
   ====================================================================== */

let pickDraft = { gathering: '', crafting: '' };

function recommendedFor(L) {
  const out = new Map();
  if (!L) return out;
  out.set(L.professions.pick.join('+'), { pair: L.professions.pick, why: L.professions.why, best: true });
  for (const [pair, why] of L.professions.alts) out.set(pair.join('+'), { pair, why, best: false });
  return out;
}

function pickerBody(L) {
  const recs = recommendedFor(L);
  const recIds = new Set([...recs.values()].flatMap((r) => r.pair));
  const bestIds = new Set(L ? L.professions.pick : []);
  const col = (type, key) => G.allProfessions.filter((p) => p.type === type).map((p) => {
    const P = profs.get(p.id);
    const sel = pickDraft[key] === p.id;
    return `
      <button type="button" class="pp-card ${sel ? 'sel' : ''}" data-act="pick-prof" data-kind="${key}" data-id="${p.id}" aria-pressed="${sel}">
        ${img(P.icon, '', 'pp-icon')}
        <span class="pp-text">
          <span class="pp-name">${esc(p.name)} ${bestIds.has(p.id) ? `<span class="tag rec">Best for ${esc(L.name)}</span>` : recIds.has(p.id) ? '<span class="tag rec2">Good fit</span>' : ''}</span>
          <span class="pp-desc">${esc(P.summary)}</span>
          <span class="pp-meta">${type === 'Gathering' ? `Feeds ${esc(p.feeds)}` : `Needs ${esc(p.fedBy)} materials`}</span>
        </span>
      </button>`;
  }).join('');

  const g = anyProf(pickDraft.gathering);
  const c = anyProf(pickDraft.crafting);
  let note = '<p class="muted small">Every Living learns one gathering and one crafting profession. Pick a crafting profession whose materials your gathering profession supplies and you never have to buy them.</p>';
  if (g && c) {
    note = c.fedBy === g.name
      ? `<p class="ok-text small">✓ This pair feeds itself: ${esc(g.name)} gathers everything ${esc(c.name)} needs.</p>`
      : `<p class="warn-text small">${esc(c.name)} runs on ${esc(c.fedBy)} materials, which ${esc(g.name)} doesn’t gather. You’d have to buy or loot them, or bring them from another Living.</p>`;
  }
  const recHtml = [...recs.values()].map((r) => {
    const names = r.pair.map((id) => anyProf(id).name).join(' + ');
    const isSel = pickDraft.gathering === r.pair[0] && pickDraft.crafting === r.pair[1];
    return `<button type="button" class="pp-rec ${r.best ? 'best' : ''} ${isSel ? 'sel' : ''}" data-act="pick-pair" data-pair="${r.pair.join(',')}">
      <span class="pp-rec-name">${r.best ? '★ ' : ''}${esc(names)}</span><span class="pp-rec-why">${esc(r.why)}</span></button>`;
  }).join('');

  return `
    ${L ? `<div class="pp-recs"><div class="pp-label">Suggested for ${esc(L.name)}</div>${recHtml}</div>` : ''}
    <div class="pp-cols">
      <div><div class="pp-label">Gathering</div>${col('Gathering', 'gathering')}</div>
      <div><div class="pp-label">Crafting</div>${col('Crafting', 'crafting')}</div>
    </div>
    <div class="pp-note">${note}</div>`;
}

function renderPicker() {
  const L = active();
  const box = $('#pp-body');
  if (box) box.innerHTML = pickerBody(L);
}

export function openProfPicker() {
  const L = active();
  if (!L) return;
  const c = charState();
  pickDraft = { gathering: c.gathering, crafting: c.crafting };
  let dlg = $('#prof-dialog');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'prof-dialog';
    dlg.className = 'modal';
    document.body.append(dlg);
  }
  dlg.innerHTML = `
    <form method="dialog" class="modal-inner">
      <header class="modal-head">
        ${img(L.portrait, '', 'mh-portrait')}
        <div><div class="eyebrow">Professions</div><h2>What does ${esc(L.name)} do in the Château?</h2></div>
        <button class="icon-btn" value="cancel" aria-label="Close">✕</button>
      </header>
      <div id="pp-body" class="modal-body"></div>
      <footer class="modal-foot">
        <span class="faint small">Your levels are kept for each profession, so switching back later loses nothing here. In the game, forgetting a profession wipes its progress.</span>
        <button class="btn" value="cancel">Cancel</button>
        <button class="btn primary" data-act="save-profs" value="ok">Save professions</button>
      </footer>
    </form>`;
  renderPicker();
  dlg.showModal();
}

onClick('open-prof-picker', () => openProfPicker());
onClick('pick-prof', (el) => {
  pickDraft[el.dataset.kind] = pickDraft[el.dataset.kind] === el.dataset.id ? '' : el.dataset.id;
  renderPicker();
  renderBootProfs();
});
onClick('pick-pair', (el) => {
  const [g, c] = el.dataset.pair.split(',');
  pickDraft = { gathering: g, crafting: c };
  renderPicker();
  renderBootProfs();
});
onClick('save-profs', () => {
  const c = charState();
  c.gathering = pickDraft.gathering;
  c.crafting = pickDraft.crafting;
  for (const pid of [c.gathering, c.crafting]) if (pid && !c.levels[pid]) c.levels[pid] = 1;
  save();
  renderChrome();
  hooks.rerender();
  toast('Professions saved');
});

/* ======================================================================
   Character select (shown at boot)
   ====================================================================== */

let bootSel = '';
let bootStep = 1;

const TIER_ORDER = ['solo', 'party', 'pvp', 'pve'];
const TIER_LABEL = { solo: 'Solo', party: 'Party', pvp: 'PvP', pve: 'PvE' };

function bootCards() {
  return G.living.map((l) => {
    const c = state.characters[l.id];
    const played = c && (c.gathering || c.crafting || (c.level || 1) > 1);
    return `
      <button class="cs-card ${bootSel === l.id ? 'sel' : ''}" data-act="boot-pick" data-id="${l.id}" style="--c:${l.accent}" aria-pressed="${bootSel === l.id}">
        <span class="cs-art">${img(l.body, l.name, 'cs-body', 'fetchpriority="high" loading="eager"')}</span>
        <span class="cs-info">
          <span class="cs-name">${esc(l.name)}</span>
          <span class="cs-title">${esc(l.title)}</span>
          <span class="cs-role">${esc(l.role)}</span>
        </span>
        ${state.activeLiving === l.id ? '<span class="cs-last">Last played</span>' : played ? '<span class="cs-last dim">Started</span>' : ''}
      </button>`;
  }).join('');
}

function bootDetail() {
  const l = living.get(bootSel);
  if (!l) return '<p class="cs-hint">Pick a Living to see what they do. You can switch any time from the top bar.</p>';
  return `
    <div class="cs-detail" style="--c:${l.accent}">
      <div class="cs-d-main">
        <div class="cs-d-head"><h2>${esc(l.name)}</h2><span class="tag diff-${esc(l.difficulty.toLowerCase())}">${esc(l.difficulty)} to play</span>${l.tags.map((t) => `<span class="tag kind">${esc(t)}</span>`).join('')}</div>
        <p>${esc(l.summary)}</p>
        <div class="cs-abilities">${l.abilities.map((a) => `
          <div class="cs-ab">${img(a.icon, '', 'ab-icon')}<div><div class="ab-name">${esc(a.name)} <span class="faint small">${esc(a.slot)}${a.key ? ` · ${a.key}` : ''}</span></div><div class="small muted">${esc(a.effect)}</div></div></div>`).join('')}
        </div>
      </div>
      <div class="cs-d-side">
        <div class="tiers">${TIER_ORDER.map((k) => `<div class="tier-cell"><span class="tier t-${esc(l.tiers[k][0])}">${esc(l.tiers[k][0])}</span><span class="small">${TIER_LABEL[k]}</span></div>`).join('')}</div>
        <p class="faint small">Community tier estimate (hungers.wiki).</p>
        <button class="btn primary big" data-act="boot-go">Play as ${esc(l.name)} →</button>
      </div>
    </div>`;
}

function renderBootProfs() {
  const box = $('#cs-profs');
  if (box) box.innerHTML = pickerBody(living.get(bootSel));
}

export function openSelect(force = false) {
  const last = living.get(state.activeLiving);
  bootSel = state.activeLiving || '';
  bootStep = 1;
  let el = $('#select');
  if (!el) {
    el = document.createElement('div');
    el.id = 'select';
    el.className = 'select-screen';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Choose your Living');
    document.body.append(el);
  }
  el.style.setProperty('--bg', `url("${G.brand.keyart}")`);
  el.hidden = false;
  document.body.classList.add('selecting');
  el.innerHTML = `
    <div class="cs-backdrop" aria-hidden="true"></div>
    <div class="cs-wrap">
      <header class="cs-head">
        <img src="${esc(G.brand.logo)}" alt="HUNGER" class="cs-logo">
        <div class="cs-sub">Field guide · Early Access</div>
      </header>
      <div id="cs-step"></div>
      <footer class="cs-foot">
        <label class="check"><input type="checkbox" data-change="boot-ask" ${state.askOnBoot ? 'checked' : ''}> Show this screen every time the guide opens</label>
        ${force && last ? '<button class="btn ghost" data-act="boot-close">Close</button>' : ''}
      </footer>
    </div>`;
  renderBootStep();
}

function renderBootStep() {
  const box = $('#cs-step');
  const last = living.get(state.activeLiving);
  if (bootStep === 1) {
    box.innerHTML = `
      <div class="cs-titlebar">
        <h1>Choose your Living</h1>
        ${last ? `<button class="btn primary" data-act="boot-continue" title="Enter">Continue as ${esc(last.name)} <kbd>Enter</kbd></button>` : ''}
      </div>
      <div class="cs-grid">${bootCards()}</div>
      <div id="cs-detail">${bootDetail()}</div>`;
  } else {
    const l = living.get(bootSel);
    box.innerHTML = `
      <div class="cs-titlebar">
        <h1>${esc(l.name)}’s professions</h1>
        <div class="cs-step-btns">
          <button class="btn ghost" data-act="boot-back">← Back</button>
          <button class="btn" data-act="boot-finish" data-skip="1">Skip for now</button>
          <button class="btn primary" data-act="boot-finish">Start →</button>
        </div>
      </div>
      <div id="cs-profs" class="cs-profs" style="--c:${l.accent}"></div>`;
    renderBootProfs();
  }
}

function closeSelect() {
  const el = $('#select');
  if (el) el.hidden = true;
  document.body.classList.remove('selecting');
  $('#view')?.focus({ preventScroll: true });
}

function finishBoot(id, skipProfs) {
  const c = charState(id);
  if (!skipProfs && bootStep === 2) {
    c.gathering = pickDraft.gathering;
    c.crafting = pickDraft.crafting;
    for (const pid of [c.gathering, c.crafting]) if (pid && !c.levels[pid]) c.levels[pid] = 1;
  }
  setActive(id);
  closeSelect();
  hooks.rerender();
}

onClick('boot-pick', (el) => {
  bootSel = el.dataset.id;
  $$('.cs-card').forEach((c) => { c.classList.toggle('sel', c.dataset.id === bootSel); c.setAttribute('aria-pressed', String(c.dataset.id === bootSel)); });
  $('#cs-detail').innerHTML = bootDetail();
  document.documentElement.style.setProperty('--accent', living.get(bootSel).accent);
});
onClick('boot-go', () => {
  const c = charState(bootSel);
  if (c.gathering || c.crafting) { finishBoot(bootSel, true); return; }
  pickDraft = { gathering: '', crafting: '' };
  bootStep = 2;
  renderBootStep();
});
onClick('boot-continue', () => finishBoot(state.activeLiving, true));
onClick('boot-back', () => { bootStep = 1; renderBootStep(); });
onClick('boot-finish', (el) => finishBoot(bootSel, !!el.dataset.skip));
onClick('boot-close', () => { applyAccent(); closeSelect(); });
onClick('open-select', () => { const sw = $('#switcher'); if (sw) sw.hidden = true; openSelect(true); });
onChange('boot-ask', (el) => { state.askOnBoot = el.checked; save(); });

document.addEventListener('keydown', (e) => {
  const el = $('#select');
  if (!el || el.hidden) return;
  if (e.key === 'Enter' && bootStep === 1 && !e.target.closest('button, input')) {
    e.preventDefault();
    if (bootSel && bootSel !== state.activeLiving) $('[data-act="boot-go"]')?.click();
    else if (state.activeLiving) finishBoot(state.activeLiving, true);
  } else if (e.key === 'Escape' && state.activeLiving) {
    e.preventDefault();
    applyAccent();
    closeSelect();
  } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && bootStep === 1 && !e.target.closest('input')) {
    const ids = G.living.map((l) => l.id);
    const i = Math.max(0, ids.indexOf(bootSel));
    const next = ids[(i + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length];
    $(`.cs-card[data-id="${next}"]`)?.click();
    $(`.cs-card[data-id="${next}"]`)?.focus();
  }
});

/* ======================================================================
   Search: items, Living, professions, masteries, Hunger, pages
   ====================================================================== */

let index = null;
let hits = [];
let sel = 0;

const PAGES = [
  ['Dashboard', ''], ['Mastery planner', 'masteries'], ['Masteries & perks', 'masteries/guide'], ['The Living', 'living'],
  ['The Hunger (bestiary)', 'hunger'], ['Hits-to-kill calculator', 'hunger#calc'], ['Combat & survival', 'combat'], ['Gear & items', 'gear'],
  ['Tips & tricks', 'tips'], ['Levels, XP & prestige', 'progression'], ['Reputation', 'progression#reputation'], ['People of the Château', 'people'],
  ['Château & maps', 'world'], ['Interactive maps', 'atlas'], ['Map guides', 'maps'], ['Compare maps', 'maps/compare'], ['Quests', 'quests'], ['News', 'news'], ['Patch notes: what each build changed', 'news/builds'], ['Player builds', 'news/players'], ['Community guides', 'news/community'], ['Videos', 'news/videos'], ['Plan a run', 'run'], ['Shopping list for quests', 'run'], ['Back up or restore progress', 'notes#backup'], ['Notes & sources', 'notes'],
  ['Crafting chains', 'chains'], ['Materials calculator', 'calc'], ['Leveling plan', 'plan'], ['All professions', 'professions'],
  ['Compare Living', 'compare'],
];

function buildIndex() {
  index = [];
  for (const l of G.living) index.push({ name: l.name, sub: `${l.title} · ${l.role}`, href: `#/living/${l.id}`, kind: 'Living', icon: l.portrait, rank: 0 });
  for (const l of G.living) for (const a of l.abilities) index.push({ name: a.name, sub: `${l.name}’s ${a.slot.toLowerCase()} ability`, href: `#/living/${l.id}`, kind: 'Ability', icon: a.icon, rank: 1 });
  for (const p of G.professions) index.push({ name: p.name, sub: `${p.type} profession`, href: `#/prof/${p.id}`, kind: 'Profession', icon: p.icon, rank: 0 });
  for (const c of G.hunger.creatures) index.push({ name: c.name, sub: `${c.elite ? 'Elite ' : ''}Hunger · ${c.role}`, href: `#/hunger/${c.id}`, kind: 'Hunger', icon: c.looks[0], rank: 0 });
  for (const n of nodes.values()) index.push({ name: n.name, sub: `${n.treeName} mastery · tier ${n.tier}`, href: `#/masteries/${n.tree}/${n.id}`, kind: 'Mastery', icon: n.icon, rank: 2 });
  for (const q of G.quests) index.push({ name: q.name, sub: `Quest · ${q.giver}${q.difficulty ? ` · ${q.difficulty}` : ''}`, href: `#/quests/${q.id}`, kind: 'Quest', icon: G.people.find((p) => p.name === q.giver)?.img, rank: 1 });
  for (const p of G.people) index.push({ name: p.name, sub: `${p.role}${p.where ? ` · ${p.where}` : ''}`, href: `#/people/${p.id}`, kind: 'Person', icon: p.img, rank: 2 });
  for (const [name, route] of PAGES) index.push({ name, sub: 'Page', href: `#/${route}`, kind: 'Page', rank: 1 });
  for (const m of atlasMaps()) {
    index.push({ name: `${m.name} interactive map`, sub: 'Places, balloons, gathering nodes, chests, quest spots', href: `#/atlas/${m.id}`, kind: 'Map', rank: 1 });
    const slugs = placeSlugs(m.id);
    G.atlas.maps[m.id].places.forEach(([name], i) => index.push({ name, sub: `Place on ${m.name} · show it on the map`, href: `#/atlas/${m.id}/place/${slugs[i]}`, kind: 'Place', rank: 1 }));
  }
  // Containers, on the map that has the most of them.
  const boxes = new Map();
  for (const m of atlasMaps()) for (const c of G.atlas.maps[m.id].containers) {
    const n = c.sets.reduce((s, [, spots]) => s + spots.split(' ').length, 0);
    if (n > (boxes.get(c.name)?.n || 0)) boxes.set(c.name, { n, m });
  }
  for (const [name, { n, m }] of boxes) index.push({ name, sub: `Container · ${n} on ${m.name}, more than the other maps`, href: `#/atlas/${m.id}/layer/${encodeURIComponent(`c:${name}`)}`, kind: 'Container', rank: 2 });
  for (const it of items.values()) {
    const p = it.profession ? anyProf(it.profession) : null;
    index.push({ name: it.name, sub: `${p ? `${p.name}${it.level ? ` ${it.level}` : ''}` : (it.gear ? `${it.gear.replace(/_/g, ' ')}` : 'Looted')}`, href: `#/item/${it.id}`, kind: 'Item', icon: it.icon, rarity: it.rarity, rank: 3 });
  }
  for (const e of index) e.key = norm(e.name);
}

function renderSearch(q) {
  if (!index) buildIndex();
  const box = $('#search-results');
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) { closeSearch(); return; }
  hits = index.filter((e) => words.every((w) => e.key.includes(w) || norm(e.sub).includes(w)))
    .map((e) => ({ e, score: (e.key.startsWith(words[0]) ? 0 : e.key.includes(words[0]) ? 1 : 2) * 10 + e.rank }))
    .sort((a, b) => a.score - b.score || a.e.name.localeCompare(b.e.name))
    .slice(0, 14).map((x) => x.e);
  sel = 0;
  box.innerHTML = hits.length
    ? hits.map((h, i) => `
        <a href="${esc(h.href)}" class="${i === 0 ? 'sel' : ''}">
          ${h.icon ? img(h.icon, '', 'sr-icon') : '<span class="sr-icon blank"></span>'}
          <span class="sr-text"><span class="sr-name">${esc(h.name)}</span><span class="sr-sub">${esc(h.sub)}</span></span>
          <span class="sr-kind">${esc(h.kind)}</span>
        </a>`).join('')
    : '<div class="empty">Nothing matches. Try part of a name: “brute”, “sadist”, “ampoule”, “tank”.</div>';
  box.hidden = false;
}

function closeSearch() {
  const box = $('#search-results');
  if (box) box.hidden = true;
  hits = [];
}

export function bindSearch() {
  const input = $('#search');
  input.addEventListener('input', () => renderSearch(input.value));
  input.addEventListener('focus', () => input.value && renderSearch(input.value));
  input.addEventListener('blur', () => setTimeout(closeSearch, 150));
  input.addEventListener('keydown', (e) => {
    const box = $('#search-results');
    if (e.key === 'Escape') { closeSearch(); input.blur(); return; }
    if (!hits.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
      $$('a', box).forEach((a, i) => a.classList.toggle('sel', i === sel));
      $('a.sel', box)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      location.hash = hits[sel].href;
      input.value = '';
      closeSearch();
      input.blur();
    }
  });
  document.addEventListener('keydown', (e) => {
    if ($('#select') && !$('#select').hidden) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      input.focus();
      input.select();
    }
  });
  window.addEventListener('hashchange', () => { input.value = ''; closeSearch(); });
}

export { myProfIds };
