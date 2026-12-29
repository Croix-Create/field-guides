// Router, event delegation and boot.

import { $, actions, hooks, onClick, toast } from './util.js';
import { G, state, living, profs, items, loadGuide, loadState, active, onCloudChange, STANDALONE, HOSTED } from './store.js';
import { renderChrome, markActiveNav, openSelect, bindSearch } from './shell.js';
import { viewHome, viewRoster, viewLiving, viewCompare } from './views-living.js';
import { viewProfessions, viewProfession, viewItem, viewChains, viewCalc, viewPlan } from './views-crafting.js';
import { viewPlanner, viewMasteryGuide, focusMastery } from './views-masteries.js';
import { viewHunger, viewCombat, viewGear, viewTips, viewProgression, viewPeople } from './views-knowledge.js';
import { viewWorld, viewMaps, viewNotes } from './views-world.js';
import { viewQuests, viewQuest } from './views-quests.js';
import { viewNews } from './views-news.js';
import { viewRun } from './views-run.js';
import { viewAtlas, mountAtlas, atlasMaps } from './views-atlas.js';

const LEGACY = {
  conservator: '#/prof/conservator',
  artificer: '#/prof/artificer',
  eva: '#/living/eva',
  'eva/overview': '#/living/eva',
  'eva/builds': '#/living/eva/builds',
  'eva/professions': '#/living/eva/professions',
  'eva/vs-gabriel': '#/compare/eva/gabriel',
  'jacques-bridge': '#/maps/jacques-bridge',
};

function parse() {
  // "#/hunger#calc" and "#/hunger/calc" both mean route "hunger", argument "calc".
  const path = decodeURIComponent(location.hash.replace(/^#\/?/, '')).replace('#', '/');
  return path.split('/').filter((x, i) => x || i === 0);
}

function route() {
  const parts = parse();
  const [r = '', a, b] = parts;
  const key = parts.join('/');
  if (LEGACY[key]) return { redirect: LEGACY[key] };
  const L = active();
  const t = (title, html, nav = r) => ({ title, html, nav });
  switch (r) {
    case '': return t(L ? `${L.name} · Dashboard` : 'Dashboard', viewHome(), '');
    case 'living': return a ? t(`${living.get(a)?.name || 'Living'} guide`, viewLiving(a, b), `living/${a}`) : t('The Living', viewRoster());
    case 'compare': return t('Compare the Living', viewCompare(a, b), 'living');
    case 'masteries':
      if (a === 'guide') return t('Masteries & perks', viewMasteryGuide(), 'masteries/guide');
      return t('Mastery planner', viewPlanner(a, b), 'masteries');
    case 'professions': return t('All professions', viewProfessions());
    case 'prof': return t(profs.get(a)?.name || 'Profession', viewProfession(a), `prof/${a}`);
    case 'item': return t(items.get(a)?.name || 'Item', viewItem(a), 'gear');
    case 'chains': return t('Crafting chains', viewChains(a));
    case 'calc': return t('Materials calculator', viewCalc(a));
    case 'plan': return t('Leveling plan', viewPlan());
    case 'hunger': return t('The Hunger', viewHunger(a));
    case 'combat': return t('Combat & survival', viewCombat(a));
    case 'gear': return t('Gear & items', viewGear(a));
    case 'tips': return t('Tips & tricks', viewTips());
    case 'progression': return t('Levels, XP & prestige', viewProgression(a));
    case 'people': return t('People of the Château', viewPeople(a));
    case 'world': return t('Château & maps', viewWorld());
    case 'maps': return t(a === 'compare' ? 'Compare maps' : `${G.mapGuides.find((m) => m.id === (a || G.mapGuides[0].id))?.name || 'Map'} guide`, viewMaps(a || G.mapGuides[0].id), 'maps');
    case 'atlas': {
      const m = atlasMaps().find((x) => x.id === a) || atlasMaps()[0];
      return t(m ? `${m.name} · Interactive map` : 'Interactive maps', viewAtlas(m?.id, b, parts[3]), 'atlas');
    }
    case 'quests': {
      const q = a && G.quests.find((x) => x.id === a);
      return q ? t(q.name, viewQuest(a), 'quests') : t('Quests', viewQuests(a));
    }
    case 'news': return t('News', viewNews(a), 'news');
    case 'run': return t('Plan a run', viewRun(a), 'run');
    case 'notes': return t('Notes & sources', viewNotes(a));
    default: return t('Dashboard', viewHome(), '');
  }
}

let lastHash = null;

function render() {
  const r = route();
  if (r.redirect) { location.replace(r.redirect); return; }
  const main = $('#view');
  main.innerHTML = r.html;
  document.title = `${r.title} — Hunger Guide`;
  markActiveNav(r.nav);
  const changed = location.hash !== lastHash;
  lastHash = location.hash;
  const atlas = $('.atlas', main);
  if (atlas) mountAtlas(atlas, changed);
  if (!changed) return;
  const target = $('[data-scroll]', main);
  if (target) {
    const el = document.getElementById(target.dataset.scroll);
    if (el) { setTimeout(() => { el.scrollIntoView({ block: 'start' }); el.classList.add('flash'); }); return; }
  }
  if ($('[data-focus]', main)) { requestAnimationFrame(focusMastery); return; }
  main.scrollTop = 0;
}

function rerender() {
  const main = $('#view');
  const top = main.scrollTop;
  render();
  main.scrollTop = top;
}
hooks.render = render;
hooks.rerender = rerender;

function setNav(open) {
  document.body.classList.toggle('nav-open', open);
  $('.nav-scrim').hidden = !open;
  $('.menu-btn').setAttribute('aria-expanded', String(open));
}
onClick('nav-toggle', () => setNav(!document.body.classList.contains('nav-open')));
onClick('nav-close', () => setNav(false));

function bindEvents() {
  window.addEventListener('hashchange', () => { setNav(false); render(); });
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const fn = actions.click[el.dataset.act];
    if (fn) fn(el, e);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (el && actions.change[el.dataset.change]) actions.change[el.dataset.change](el, e);
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input]');
    if (el && actions.input[el.dataset.input]) actions.input[el.dataset.input](el, e);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input[type="number"]')) e.target.blur();
    if (e.key === 'Escape' && document.body.classList.contains('nav-open')) setNav(false);
  });
}

function heartbeat() {
  fetch('/api/heartbeat', { method: 'POST' }).catch(() => {});
}

// The daily update can finish while the window is open: offer to load what it brought.
let told = '';
async function lookForUpdate() {
  try {
    const n = await (await fetch('data/news.json', { cache: 'no-store' })).json();
    if (!n.updated || n.updated === G.news?.updated || n.updated === told) return;
    told = n.updated;
    toast('The guide has just been updated.', '', { label: 'Load it', run: () => location.reload() });
  } catch { /* no server or no news yet */ }
}

async function boot() {
  try {
    await loadGuide();
  } catch {
    document.body.classList.remove('booting');
    $('#view').innerHTML = `<div class="page"><h1>Couldn’t load the guide</h1>${HOSTED ? '<p>Reload the page to try again.</p>' : '<p>Reload the page to try again.</p>'}</div>`;
    return;
  }
  await loadState();
  if (state.activeLiving && !living.has(state.activeLiving)) state.activeLiving = '';
  bindEvents();
  bindSearch();
  renderChrome();
  render();
  if (state.askOnBoot || !state.activeLiving) openSelect();
  document.body.classList.remove('booting');
  if (HOSTED) {
    onCloudChange(() => { renderChrome(); rerender(); });
    // When a new version of the page is published it reloads by itself: come back to the same place.
    const hot = window.claude?.hot;
    hot?.snapshot?.(() => ({ hash: location.hash, top: $('#view').scrollTop }));
    hot?.ready?.((d) => {
      if (!d?.hash) return;
      if (d.hash !== location.hash) location.hash = d.hash;
      setTimeout(() => { $('#view').scrollTop = d.top || 0; }, 80);
    });
  }
  if (!STANDALONE && !HOSTED) { // the server stops a few minutes after the window stops checking in
    heartbeat();
    setInterval(heartbeat, 20 * 1000);
    setTimeout(lookForUpdate, 90 * 1000);
    setInterval(lookForUpdate, 5 * 60 * 1000);
  }
}

boot();
