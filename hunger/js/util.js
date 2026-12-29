// Small shared helpers: DOM, escaping, formatting and the click/change action registry.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
export const fmt = (n) => Number(n).toLocaleString('en-US');
export const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[’']/g, '').replace(/\s+/g, ' ').trim();
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
export const plural = (n, word, many = `${word}s`) => `${fmt(n)} ${n === 1 ? word : many}`;

/** Copper value → "2g 35s 10c" style coins. */
export function coins(copper) {
  if (copper == null || Number.isNaN(Number(copper))) return '';
  let c = Math.round(Number(copper));
  const g = Math.floor(c / 10000); c -= g * 10000;
  const s = Math.floor(c / 100); c -= s * 100;
  const part = (n, k) => (n ? `<span class="coin ${k}" title="${k}">${n}<i></i></span>` : '');
  const parts = part(g, 'gold') + part(s, 'silver') + part(c, 'copper');
  return `<span class="coins">${parts || '<span class="coin copper" title="copper">0<i></i></span>'}</span>`;
}

export const ext = (label, url) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}<span class="ext" aria-hidden="true">↗</span></a>`;
export const list = (arr, cls = '') => (arr && arr.length ? `<ul class="${cls}">${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
export const img = (src, alt = '', cls = '', extra = '') => (src
  ? `<img src="${esc(src)}" alt="${esc(alt)}" class="${cls}" decoding="async" ${extra}>`
  : '');
export const rarityTag = (r) => (r ? `<span class="tag r-${esc(r)}">${esc(r)}</span>` : '');

export function sources(list, note = '') {
  if (!list || !list.length) return '';
  return `<details class="sources"><summary>Sources</summary><ul>${list.map(([label, url]) => `<li>${ext(label, url)}</li>`).join('')}</ul>${note ? `<p class="faint small">${esc(note)}</p>` : ''}</details>`;
}

/* ---------------- toast ---------------- */
let toastTimer = null;
/** action: { label, run } adds a button and keeps the message up longer. */
export function toast(msg, kind = '', action = null) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.className = `toast show ${kind}`;
  el.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = action.label;
    b.addEventListener('click', () => { el.className = 'toast'; action.run(); });
    el.append(b);
    el.classList.add('has-action');
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, action ? 9000 : 2600);
}

/** A yes/no question in the page (claude.ai blocks the browser's own confirm box). Resolves true for yes. */
export function ask(question, yes) {
  return new Promise((done) => {
    const d = document.createElement('dialog');
    d.className = 'ask';
    d.innerHTML = `<form method="dialog"><p>${esc(question)}</p><div class="btn-row">
      <button class="btn" value="no">Cancel</button><button class="btn primary" value="yes">${esc(yes)}</button></div></form>`;
    const finish = (yesNo) => { if (!d.isConnected) return; d.remove(); done(yesNo); };
    // Answered here rather than by the form: a sandboxed page may not submit forms, not even this kind.
    d.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { e.preventDefault(); finish(b.value === 'yes'); } });
    d.addEventListener('cancel', () => finish(false)); // Esc
    d.addEventListener('close', () => finish(false));
    document.body.append(d);
    d.showModal();
  });
}

/* ---------------- actions ----------------
   Views put data-act="name" (click), data-change="name" or data-input="name" on elements;
   modules register the handlers here; main.js delegates the DOM events. */
export const actions = { click: {}, change: {}, input: {} };
export const onClick = (name, fn) => { actions.click[name] = fn; };
export const onChange = (name, fn) => { actions.change[name] = fn; };
export const onInput = (name, fn) => { actions.input[name] = fn; };

/* ---------------- re-render hook (set by main.js) ---------------- */
export const hooks = { render: () => {}, rerender: () => {} };
