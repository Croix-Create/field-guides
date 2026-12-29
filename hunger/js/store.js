// Guide data, derived indexes, the player's saved state and how it is persisted.

import { $, clamp } from './util.js';

export const MAX_PROF_LEVEL = 375;
export const MAX_CHAR_LEVEL = 100;
const LOCAL_KEY = 'hunger-guide-state';
const STATE_VERSION = 2;

export let G = null;
export const items = new Map();   // id -> item
export const usedIn = new Map();  // id -> [{ id, qty }]
export const living = new Map();  // id -> Living
export const profs = new Map();   // id -> profession
export const nodes = new Map();   // mastery id -> node (with tree, tier)
export let state = null;
export let online = true;

// HungerGuide.html (made by tools/build-html.js) carries the guide and its pictures inside the page
// and runs without a server, so progress is kept in the browser only.
const WEB = !!document.querySelector('meta[name="hg-web"]'); // a plain website: data in files, progress in the browser
export const STANDALONE = WEB || !!document.getElementById('hg-guide');

// The copy published on claude.ai (made by tools/build-artifact.js): no server of ours, so progress goes to the
// viewer's own private place in the page's database, with this browser's copy as a fallback.
export const HOSTED = !!document.querySelector('meta[name="hg-hosted"]');

export const item = (id) => items.get(id);
export const prof = (id) => profs.get(id);
export const anyProf = (id) => G.allProfessions.find((p) => p.id === id);
export const isRecipe = (it) => it.kind === 'refined' || it.kind === 'crafted';

/* ---------------- state ---------------- */

export function blankCharacter() {
  return { gathering: '', crafting: '', levels: {}, level: 1, masteries: {} };
}

function defaultState() {
  return {
    version: STATE_VERSION,
    activeLiving: '',
    askOnBoot: true,
    characters: {},
    stations: {},
    notes: {},
    quests: {},
    have: {}, // how many of each quest item you've collected
    handed: {}, // what ticking a quest took off those counts, so unticking gives it back
    journal: '',
  };
}

/** Upgrade a saved state from the first version of the guide (Gabriel + Eva only). */
export function migrate(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const s = { ...base, ...raw };
  s.characters = { ...(raw.characters || {}) };
  if (!raw.version || raw.version < 2) {
    if (raw.levels) {
      s.characters.gabriel = {
        ...blankCharacter(), gathering: 'conservator', crafting: 'artificer',
        levels: { conservator: raw.levels.conservator ?? 1, artificer: raw.levels.artificer ?? 1 },
      };
      s.activeLiving = 'gabriel';
    }
    if (raw.eva && (raw.eva.gathering || raw.eva.crafting)) {
      s.characters.eva = { ...blankCharacter(), gathering: raw.eva.gathering || '', crafting: raw.eva.crafting || '' };
    }
    delete s.levels;
    delete s.eva;
    s.version = STATE_VERSION;
  }
  for (const [id, c] of Object.entries(s.characters)) s.characters[id] = { ...blankCharacter(), ...c, levels: { ...(c.levels || {}) }, masteries: { ...(c.masteries || {}) } };
  for (const k of ['stations', 'notes', 'quests', 'have', 'handed']) s[k] = { ...(raw[k] || {}) };
  return s;
}

/* ---------------- active character helpers ---------------- */

export const active = () => living.get(state.activeLiving) || null;
export function charState(id = state.activeLiving) {
  if (!id) return blankCharacter();
  if (!state.characters[id]) state.characters[id] = blankCharacter();
  return state.characters[id];
}
export const myProfIds = (id = state.activeLiving) => {
  const c = charState(id);
  return [c.gathering, c.crafting].filter(Boolean);
};
export const hasProf = (pid) => myProfIds().includes(pid);
export const lvl = (pid, id = state.activeLiving) => charState(id).levels[pid] ?? 1;
export const charLevel = (id = state.activeLiving) => charState(id).level || 1;
export const masteryPoints = (level) => clamp(level - 9, 0, 91);

/** Unlocked for the active character: recipes of professions they don't have count as locked. */
export function unlocked(it) {
  if (!it.profession) return true;
  if (!hasProf(it.profession)) return false;
  return lvl(it.profession) >= it.level;
}

export function rankOf(pid, level) {
  const p = prof(pid);
  const ranks = p?.ranks || [];
  const i = Math.max(0, ranks.findIndex((r) => {
    const [from, to] = r.levels.split(/[–-]/).map(Number);
    return level >= from && level <= to;
  }));
  const r = ranks[i];
  const [from, to] = r ? r.levels.split(/[–-]/).map(Number) : [1, 75];
  return { i, rank: r, from, to, next: ranks[i + 1] };
}

export function breakdown(id, qty, out = { raw: new Map(), crafts: new Map() }) {
  const it = item(id);
  if (it?.ingredients?.length) {
    out.crafts.set(id, (out.crafts.get(id) || 0) + qty);
    for (const [ing, q] of it.ingredients) breakdown(ing, q * qty, out);
  } else {
    out.raw.set(id, (out.raw.get(id) || 0) + qty);
  }
  return out;
}

/** The highest gathering-profession level any part of this recipe needs, per profession. */
export function gatherNeeds(it, out = {}) {
  for (const [ing] of it.ingredients || []) {
    const sub = item(ing);
    if (!sub) continue;
    if (sub.profession && anyProf(sub.profession)?.type === 'Gathering') out[sub.profession] = Math.max(out[sub.profession] || 0, sub.level);
    if (sub.ingredients) gatherNeeds(sub, out);
  }
  return out;
}

export function stationOf(it) {
  if (state.stations[it.id]) return { name: state.stations[it.id], source: 'Set by you' };
  if (it.station) return { name: it.station, source: it.stationSource || 'Guide' };
  return { name: null, source: null };
}

/* ---------------- quests ---------------- */

export const quest = (id) => G.quests.find((q) => q.id === id);
export const isDone = (q) => !!state.quests[q.id];
/** The quests right before this one that aren't ticked yet. */
export const missing = (q) => q.requires.map(quest).filter((x) => x && !isDone(x));
export const isOpen = (q) => !q.unlisted && !isDone(q) && !missing(q).length;
export const openQuests = () => G.quests.filter(isOpen);
/** Every unticked quest that has to come before this one, first to last. */
export function earlier(q, out = new Set()) {
  for (const x of missing(q)) { earlier(x, out); out.add(x); }
  return [...out];
}

/* ---------------- persistence ---------------- */

let saveTimer = null;

export function setStatus(text, offline = false) {
  const el = $('#save-status');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('offline', offline);
}

export function save() {
  state.savedAt = new Date().toISOString();
  let stored = true;
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(state)); } catch { stored = false; /* storage full or blocked */ }
  if (STANDALONE) {
    setStatus(stored ? `Saved in this browser · ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
      : 'This browser won’t let the guide save. Changes last until you close it.', !stored);
    return;
  }
  if (HOSTED) {
    if (!cloud) setStatus(stored ? 'Saved in this browser' : 'Can’t save here. Changes last until you close this page.', !stored);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(pushCloud, 700);
    return;
  }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const r = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state) });
      if (!r.ok) throw new Error(r.statusText);
      online = true;
      setStatus(`Saved · ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
    } catch {
      online = false;
      setStatus('Server offline. Changes kept in this window; run start.sh again.', true);
    }
  }, 350);
}

/* The published copy: one document per person, private to them. */
let cloud = null;   // set once the database has answered, so nothing is written over progress not read yet
let baseAt = '';    // when this browser's copy was saved, before this visit changed anything
let pushing = false;
let pushAgain = false;
let cloudChanged = () => {};
/** Called when progress saved on another device replaces what's on screen. */
export const onCloudChange = (fn) => { cloudChanged = fn; };

async function pushCloud() {
  if (!cloud) return;
  if (pushing) { pushAgain = true; return; }
  pushing = true;
  let retried = false;
  do {
    pushAgain = false;
    try {
      await cloud.set({ json: JSON.stringify(state) });
      setStatus(`Saved to your Claude account · ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
    } catch (e) {
      if (e?.code === 'unavailable' && !retried) {
        retried = true;
        pushAgain = true;
        await new Promise((r) => { setTimeout(r, 1500 + Math.random() * 1500); });
      } else {
        setStatus('Saved in this browser only', true);
      }
    }
  } while (pushAgain);
  pushing = false;
}

/** Resolves once the first answer has been dealt with, or there's no database for this viewer. */
function openCloud() {
  return new Promise((done) => {
    (async () => {
      const use = (name) => window.claude?.use?.(name) ?? null;
      const [db, user] = await Promise.all([use('db'), use('user')]);
      const id = await user?.id?.();
      if (!db || !id) { done(); return; }
      const ref = db.doc(`data/users/${id}/progress`);
      ref.onSnapshot((snap) => {
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return; // not the database's own answer yet
        let theirs = null;
        try { theirs = snap.exists ? JSON.parse(snap.data().json) : null; } catch { /* unreadable: keep ours */ }
        const at = theirs?.savedAt || '';
        const first = !cloud;
        cloud = ref;
        if (at > (first ? baseAt : state.savedAt || '')) {
          state = migrate(theirs);
          try { localStorage.setItem(LOCAL_KEY, JSON.stringify(state)); } catch { /* blocked */ }
          setStatus('Progress loaded from your Claude account');
          cloudChanged();
        } else if (first) {
          if (state.savedAt && state.savedAt !== at) pushCloud();
          else setStatus('Progress is saved to your Claude account');
        }
        done();
      }, () => { cloud = null; setStatus('Saved in this browser only', true); done(); });
    })().catch(() => done());
  });
}

export async function loadState() {
  let server = null;
  if (STANDALONE || HOSTED) {
    online = false;
  } else {
    try {
      const r = await fetch('/api/state', { cache: 'no-store' });
      if (r.ok) server = await r.json();
    } catch { online = false; }
  }
  let local = null;
  try { local = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'); } catch { /* ignore */ }

  // Prefer the newer format, then the more recent save. A window still running the old app shares
  // this storage and may have saved old-format progress after this one did.
  const ver = (s) => (s && Object.keys(s).length ? s.version || 1 : 0);
  const newer = (a, b) => (ver(a) !== ver(b) ? ver(a) > ver(b) : (a.savedAt || '') > (b.savedAt || ''));
  let chosen = ver(server) ? server : null;
  if (ver(local) && (!chosen || newer(local, chosen))) chosen = local;
  const wasOld = chosen && (!chosen.version || chosen.version < STATE_VERSION);
  state = migrate(chosen);
  if (HOSTED) {
    baseAt = state.savedAt || '';
    setStatus('Progress is saved in this browser');
    // Wait a moment for the saved progress, so the page doesn't open on an empty character first.
    await Promise.race([openCloud(), new Promise((r) => { setTimeout(r, 4000); })]);
  } else if (STANDALONE) setStatus('Progress is saved in this browser');
  else setStatus(online ? 'Progress loaded' : 'Server offline. Using this window’s copy.', !online);
  if (wasOld) save(); // write the upgraded shape back once
}

/** Swap in a restored backup. Returns the state it replaced, for undo. */
export function replaceState(raw) {
  const old = state;
  state = migrate(raw);
  if (state.activeLiving && !living.has(state.activeLiving)) state.activeLiving = '';
  save();
  return old;
}

/* ---------------- data ---------------- */

// In HungerGuide.html each picture is stored as base64. Turn the ones the guide points at into blob: URLs
// (short, and cached by the browser) and point the guide's "img/…" paths at them. Pictures the single
// file leaves out become null, so the pages simply skip them.
function usePackedImages(data, packed, files = new Set()) {
  const TYPES = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml' };
  const urls = new Map();
  const urlFor = (path) => {
    if (!urls.has(path)) {
      let url = files.has(path) ? path : null;
      if (packed[path]) {
        const bin = atob(packed[path]);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        url = URL.createObjectURL(new Blob([bytes], { type: TYPES[path.split('.').pop()] || '' }));
      }
      urls.set(path, url);
    }
    return urls.get(path);
  };
  (function walk(o) {
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (typeof v === 'string') { if (v.startsWith('img/')) o[k] = urlFor(v); }
      else if (v && typeof v === 'object') walk(v);
    }
  })(data);
}

// HungerGuide.html keeps the guide's data gzipped (as base64) to stay small.
async function unpack(id) {
  const bin = atob(document.getElementById(id).textContent);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

// The published copy: big pictures are files, the many small ones come in a few bundles.
async function loadHosted() {
  const get = async (path) => {
    const r = await fetch(path);
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  };
  const list = await get('data/pictures.json');
  const [guide, news, ...packs] = await Promise.all([get('data/guide.json'), get('data/news.json').catch(() => null),
    ...list.packs.map((p) => get(p).catch(() => ({})))]); // a bundle that fails only costs its pictures
  G = guide;
  usePackedImages(G, Object.assign({}, ...packs), new Set(list.files));
  G.news = news;
}

export async function loadGuide() {
  if (STANDALONE && !WEB) {
    G = await unpack('hg-guide');
    G.news = await unpack('hg-news').catch(() => null);
    usePackedImages(G, JSON.parse(document.getElementById('hg-images').textContent));
  } else if (HOSTED) {
    await loadHosted();
  } else {
    const r = await fetch('data/guide.json', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.statusText);
    G = await r.json();
    G.news = await fetch('data/news.json', { cache: 'no-store' }).then((n) => (n.ok ? n.json() : null)).catch(() => null);
  }
  for (const it of G.items) items.set(it.id, it);
  for (const it of G.items) {
    for (const [ing, qty] of it.ingredients || []) {
      if (!usedIn.has(ing)) usedIn.set(ing, []);
      usedIn.get(ing).push({ id: it.id, qty });
    }
  }
  for (const l of G.living) living.set(l.id, l);
  for (const p of G.professions) profs.set(p.id, p);
  for (const t of G.masteries.trees) {
    for (const tier of t.tiers) for (const n of tier.nodes) nodes.set(n.id, { ...n, tree: t.id, treeName: t.name, color: t.color, tier: tier.tier });
  }
}
