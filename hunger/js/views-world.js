// World: the Château, map guides, quests, notes & sources.

import { esc, img, list, ext, onClick, onChange, onInput, hooks, toast } from './util.js';
import { G, state, active, charState, myProfIds, anyProf, prof, save, replaceState, STANDALONE, HOSTED } from './store.js';
import { itemLink } from './views-crafting.js';
import { questFor } from './views-quests.js';
import { renderChrome } from './shell.js';
import { atlasMaps, placeSlugs } from './views-atlas.js';

const RISK_LABEL = { high: 'High risk', medium: 'Medium risk', low: 'Low risk', unknown: 'Risk unknown' };
const mapGuide = (id) => G.mapGuides.find((m) => m.id === id);
const myTrainers = () => new Set(myProfIds().flatMap((id) => prof(id)?.trainers.map((t) => t.name) || []));

export function viewWorld() {
  return `
  <div class="page wide">
    <section class="banner short" style="background-image:url('${esc(G.art.expeditionMap)}')">
      <div class="banner-text"><div class="eyebrow">World</div><h1>Château & maps</h1>
      <p>The Château is your hub. Its districts open in order through the main quests. ${esc(G.currency)}</p></div>
    </section>
    <div class="grid">${G.chateau.map((d) => `
      <div class="card">
        <div class="eyebrow">District ${d.order}</div>
        <h3>${esc(d.name)}</h3>
        <p class="small muted">${esc(d.unlock)}</p>
        ${d.npcs.length ? `<dl class="kv">${d.npcs.map(([n, what]) => {
          const p = G.people.find((x) => x.name === n);
          return `<dt>${p ? `<a href="#/people/${p.id}" class="who-cell">${img(p.img, '', 'mini-portrait')}${esc(n)}</a>` : esc(n)}</dt><dd>${esc(what)}</dd>`;
        }).join('')}</dl>` : '<p class="faint small">No details yet.</p>'}
      </div>`).join('')}
    </div>
    <p class="small"><a href="#/people">Everyone in the Château, with portraits →</a></p>

    <h2>Expedition maps</h2>
    <div class="map-cards">${G.maps.map((m) => {
      const g = mapGuide(m.id);
      return `
      <a class="map-card" href="#/maps/${esc(m.id)}">
        <div class="mc-art">${g?.art ? img(g.art, '') : g?.dungeonArt ? img(g.dungeonArt, '', 'dungeon') : ''}</div>
        <div class="mc-text">
          <h3>${esc(m.name)}</h3>
          <p class="small tagline-sm">${esc(g?.tagline || '')}</p>
          ${list(m.notes, 'small')}
          <span class="open-guide">Open guide →</span>
        </div>
      </a>`;
    }).join('')}
    </div>
    <p class="small" style="margin-top:10px">${atlasMaps().length ? `<b>Interactive maps:</b> ${atlasMaps().map((m) => `<a href="#/atlas/${esc(m.id)}">${esc(m.name)}</a>`).join(' · ')} · ` : ''}<a href="#/maps/compare">Compare all three maps →</a></p>

    <h2>Expedition rules</h2>
    <div class="card">${list(G.expedition)}</div>
  </div>`;
}

function mapTabs(activeId) {
  const tabs = [...G.mapGuides.map((m) => [m.id, m.name]), ['compare', 'Compare all three']];
  return `<nav class="tabs" aria-label="Map guides">${tabs.map(([id, name]) => `
    <a href="#/maps/${id}" class="tab ${id === activeId ? 'active' : ''}" ${id === activeId ? 'aria-current="page"' : ''}>${esc(name)}</a>`).join('')}</nav>`;
}

function forYou(m) {
  const c = charState();
  const L = active();
  if (c.gathering === 'conservator' && c.crafting === 'artificer') {
    return `<div class="card accent"><h3>For ${esc(L.name)} (Conservator + Artificer)</h3>${list(m.forGabriel, 'small')}</div>`;
  }
  const idx = G.mapGuides.findIndex((x) => x.id === m.id);
  const lines = [];
  for (const pid of myProfIds()) {
    const P = anyProf(pid);
    const row = G.mapCompare.rows.find(([label]) => label.toLowerCase().startsWith(`${P.name.toLowerCase()} spots`));
    if (row) {
      const counts = row.slice(1).map((v) => Number(String(v).replace(/[^\d]/g, '')));
      const best = Math.max(...counts);
      lines.push(`${P.name}: ${row[idx + 1]} gathering spots here${counts[idx] === best ? ' (the most of the three maps)' : ` (best: ${G.mapCompare.maps[counts.indexOf(best)]}, ${best})`}.`);
    }
  }
  if (L) lines.push(`${L.name}: ${L.maps}`);
  return `<div class="card accent"><h3>For ${L ? esc(L.name) : 'you'}</h3>${list(lines, 'small')}
    ${c.gathering === 'conservator' || c.crafting === 'artificer' ? `<details class="small"><summary>Notes for Conservator / Artificer</summary>${list(m.forGabriel)}</details>` : ''}</div>`;
}

// The interactive map's address for one of this guide's loot places, if the in-game map names it.
function placeHref(m, i) {
  const a = G.atlas?.maps[m.id];
  const at = a ? a.places.findIndex((p) => p[3] === i) : -1;
  return at >= 0 ? `#/atlas/${m.id}/place/${placeSlugs(m.id)[at]}` : null;
}

function mapGuideHtml(m) {
  const d = m.dungeon;
  const trainers = myTrainers();
  const live = G.atlas?.maps[m.id];
  return `
    <div class="map-intro${m.art || m.artSmall ? '' : ' no-art'}">
      ${m.art || m.artSmall ? `<figure class="map-art"><a href="${esc(m.art || m.artSmall)}" data-act="zoom" data-alt="${esc(m.name)} map" title="Enlarge the map">${img(m.artSmall || m.art, `${m.name} map`, '', 'width="840" height="840"')}</a><figcaption>In-game map (hunger-codex.com). Click to enlarge.</figcaption></figure>` : ''}
      <div>
        <p class="tagline">${esc(m.tagline)}</p>
        <p>${esc(m.summary)}</p>
        ${live ? `<p><a class="btn primary" href="#/atlas/${esc(m.id)}">Open the interactive map</a></p>
          <p class="small muted">Every named place, balloon site, spawn, miniboss, gathering node, chest, key and quest spot on ${esc(m.name)}, with filters.</p>` : ''}
      </div>
    </div>
    <div class="stats">${m.stats.map((s) => `
      <div class="stat"><div class="stat-label">${esc(s.label)}</div><div class="stat-value">${esc(s.value)}</div>${s.note ? `<div class="stat-note">${esc(s.note)}</div>` : ''}</div>`).join('')}
    </div>

    <h2>Best for farming</h2>
    <div class="grid-2">
      <div class="card"><dl class="farm-list">${m.bestFor.map(([t, detail]) => `<dt>${esc(t)}</dt><dd>${esc(detail)}</dd>`).join('')}</dl></div>
      ${forYou(m)}
    </div>

    <h2>Best loot locations</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>#</th><th>Place</th><th>Where</th><th>Loot</th><th>Risk</th></tr></thead>
      <tbody>${m.places.map((p, i) => `
        <tr><td class="num">${i + 1}</td><td class="place-name">${placeHref(m, i) ? `<a href="${placeHref(m, i)}" title="Show it on the interactive map">${esc(p.name)}</a>` : esc(p.name)}</td><td class="small">${esc(p.where)}</td><td class="small">${esc(p.loot)}</td>
          <td><span class="risk ${esc(p.risk)}">${RISK_LABEL[p.risk] || esc(p.risk)}</span>${p.riskNote ? `<div class="small muted" style="margin-top:4px">${esc(p.riskNote)}</div>` : ''}</td></tr>`).join('')}
      </tbody></table></div>
    ${m.riskNote ? `<p class="small faint" style="margin-top:8px">${esc(m.riskNote)}</p>` : ''}

    <h2>Routes</h2>
    <div class="grid-2">${m.routes.map((r, i) => `
      <div class="card route ${i === 0 ? 'best' : ''}"><h3>${esc(r.name)}</h3><div class="who">${esc(r.who)} · ${esc(r.source)}</div>
        <ol class="small">${r.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>`).join('')}
    </div>

    <div class="grid-2" style="margin-top:16px">
      <div class="card"><h3>Your first runs here</h3><ol class="small">${m.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></div>
      <div class="card"><h3>Getting out</h3>${list(m.extraction.rules, 'small')}
        ${m.extraction.sites.length ? `<div class="small muted" style="margin-top:10px">Balloon sites</div><p class="small">${m.extraction.sites.map(esc).join(' · ')}</p>` : ''}
        <p class="small faint">${esc(m.extraction.sitesNote)}</p></div>
    </div>

    <div class="card" style="margin-top:16px">
      <h3>Enemies & hotspots</h3>
      <dl class="kv">${m.enemies.map(([n, where, how]) => `<dt>${esc(n)}</dt><dd>${esc(how)} <span class="small muted">· ${esc(where)}</span></dd>`).join('')}</dl>
      <p class="small" style="margin:12px 0 0"><strong>Player hotspots:</strong> ${esc(m.hotspots)}</p>
      <p class="small"><a href="#/hunger">Bestiary: how to fight each Hunger →</a></p>
    </div>

    <h2>${esc(d.name)} (dungeon)</h2>
    <div class="dungeon">
      ${m.dungeonArt ? `<figure class="dungeon-art">${img(m.dungeonArt, `${d.name} layout`)}<figcaption>Layout (hunger-codex.com)</figcaption></figure>` : ''}
      <div>${list(d.entry)}</div>
    </div>
    <div class="grid-2">
      <div class="card">
        <h3>${esc(d.tableTitle)}</h3>
        <div class="table-wrap"><table><thead><tr>${d.tableHead.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
          <tbody>${d.table.map((row) => `<tr>${row.map((c, i) => `<td class="${i === 2 ? 'small' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <h3 style="margin-top:16px">Before you go in</h3>${list(d.warnings, 'small')}
      </div>
      <div class="card">
        <h3>${esc(d.chest.name)}</h3>
        <p class="small">${esc(d.chest.text)}</p>
        <div class="table-wrap"><table><thead><tr>${d.chest.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
          <tbody>${d.chest.drops.map(([n, c]) => {
            const hit = d.chest.highlight && n.includes(d.chest.highlight);
            const name = hit && d.chest.highlightItem ? esc(n).replace(esc(d.chest.highlight), itemLink(d.chest.highlightItem, d.chest.highlight, false)) : esc(n);
            return `<tr class="${hit ? 'mine' : ''}"><td>${name}</td><td>${esc(c)}</td></tr>`;
          }).join('')}</tbody></table></div>
        ${d.chest.highlight ? '<p class="small faint" style="margin-top:8px">Highlighted: used in Artificer recipes.</p>' : ''}
      </div>
    </div>

    <h2>Quests on this map</h2>
    <p class="small muted" style="margin-bottom:4px">Click a quest for its steps, rewards and a marked map.</p>
    <p class="muted small">${trainers.size ? `Highlighted rows come from your trainers (${[...trainers].map(esc).join(', ')}).` : ''}</p>
    <div class="table-wrap"><table>
      <thead><tr><th>Quest</th><th>Giver</th><th>What to do here</th></tr></thead>
      <tbody>${m.quests.map(([n, giver, what]) => `<tr class="${trainers.has(giver) ? 'mine' : ''}"><td class="place-name">${questFor(n) ? `<a href="#/quests/${esc(questFor(n).id)}" data-act="quest-open" data-id="${esc(questFor(n).id)}">${esc(n)}</a>` : esc(n)}</td><td>${esc(giver)}</td><td class="small">${esc(what)}</td></tr>`).join('')}</tbody>
    </table></div>

    <h2>Where sources disagree</h2>${list(m.disagreements, 'small')}
    <details class="sources"><summary>Sources</summary><ul>${m.sources.map(([l, u]) => `<li>${ext(l, u)}</li>`).join('')}</ul></details>
    <p class="small faint">Fan-site data from Early Access (December 2026). Counts and drop rates can change with patches.</p>`;
}

function compareHtml() {
  const C = G.mapCompare;
  return `
    <p class="tagline">Which map to farm for what.</p>
    <div class="card accent"><h3>Pick a map for…</h3><dl class="kv">${C.pickFor.map(([w, where]) => `<dt>${esc(w)}</dt><dd>${esc(where)}</dd>`).join('')}</dl></div>
    <h2>Side by side</h2>
    <div class="table-wrap"><table class="compare">
      <thead><tr><th></th>${C.maps.map((n, i) => `<th><a href="#/maps/${G.mapGuides[i].id}">${esc(n)}</a></th>`).join('')}</tr></thead>
      <tbody>${C.rows.map(([label, ...vals]) => `<tr><td class="muted">${esc(label.replace(/ \(Eva\)$/, ''))}</td>${vals.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <p class="small faint" style="margin-top:8px">${esc(C.note)}</p>`;
}

export function viewMaps(id) {
  const m = mapGuide(id);
  return `
  <div class="page wide">
    <div class="eyebrow">Map guides</div>
    <h1>${m ? esc(m.name) : 'Compare the maps'}</h1>
    ${mapTabs(m ? m.id : 'compare')}
    <div class="tab-body">${m ? mapGuideHtml(m) : compareHtml()}</div>
  </div>`;
}

export function viewNotes(focus) {
  const noted = Object.entries(state.notes).filter(([, v]) => v && v.trim());
  return `
  <div class="page">
    ${focus ? `<span hidden data-scroll="${esc(focus)}"></span>` : ''}
    <h1>Notes & sources</h1>
    <h2 style="margin-top:0.6em">Journal</h2>
    <textarea data-input="journal" placeholder="Anything: routes, prices, who to trade with, what to do next session…" style="min-height:170px">${esc(state.journal || '')}</textarea>
    ${noted.length ? `<h2>Your item notes</h2>
      <div class="card"><dl class="kv">${noted.map(([id, v]) => `<dt>${itemLink(id)}</dt><dd style="white-space:pre-wrap">${esc(v)}</dd>`).join('')}</dl></div>` : ''}
    <h2 id="backup">Back up your progress</h2>
    <div class="card">
      <p>Saves your Living, levels, masteries, ticked quests, item counts and notes as one small file. Restore it here, on another computer${HOSTED ? ', or in another copy of the guide' : STANDALONE ? ', or after clearing this browser’s data. <b>This copy keeps progress only in this browser</b>, so a backup now and then is worth it' : ', or in someone else’s copy of the guide'}.</p>
      <div class="btn-row"><button type="button" class="btn" data-act="backup-save">Download a backup</button>
        <label class="btn">Restore from a backup…<input type="file" accept=".json,application/json" data-change="backup-load" class="sr-only"></label></div>
    </div>
    <h2>About this data</h2>
    <div class="callout warn">${esc(G.meta.disclaimer)}</div>
    <p class="small muted">Data gathered ${esc(G.meta.dataGathered)} for ${esc(G.meta.gameVersion)}. ${HOSTED ? 'Your progress is private to you and saved with your Claude account when you’re signed in, otherwise in this browser.' : STANDALONE ? 'Your progress is saved in this browser.' : 'Your progress is saved to <code>data/progress.json</code> in the project folder.'} Art and game data belong to GOOD FUN CORP; this guide is a personal, unofficial companion.</p>
    <h3>Where sources disagree</h3>${list(G.disagreements, 'small')}
    <h3>Sources</h3>
    <ul class="small">${G.sources.map(([label, url]) => `<li>${ext(label, url)}</li>`).join('')}</ul>
  </div>`;
}

onInput('journal', (el) => { state.journal = el.value; save(); });

// Maps open in an overlay rather than a new tab (HungerGuide.html can't open its pictures in a tab).
// Any quest pins on the clicked map come along. Click the map to switch between fitting the screen and
// full size; click outside it or press Esc to close. A link with data-u/data-v opens at full size there.
onClick('zoom', (el, e) => {
  e.preventDefault();
  const box = document.createElement('div');
  box.className = 'lightbox';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', el.dataset.alt || 'Picture');
  // Pins come from the clicked map, or for a quest close-up, from that section's overview map.
  // A close-up in the quest window names its overview map in data-pins.
  const pinned = el.querySelector('.pinmap') || el.closest('.where')?.querySelector('.overview .pinmap')
    || (el.dataset.pins && document.getElementById(el.dataset.pins)?.querySelector('.pinmap'));
  const pins = pinned ? [...pinned.querySelectorAll('.pin')].map((p) => p.outerHTML).join('') : '';
  box.innerHTML = `<div class="pinmap${el.dataset.dark ? ' dark' : ''}"><img src="${esc(el.getAttribute('href'))}" alt="${esc(el.dataset.alt || '')}">${pins}</div>
    <p class="lightbox-hint">${esc(el.dataset.hint || 'Click the map to zoom · click outside it or press Esc to close')}</p>`;
  const image = box.querySelector('img');
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } };
  const focusOn = (u, v) => {
    box.classList.add('zoomed');
    const go = () => { box.scrollLeft = u * image.offsetWidth - box.clientWidth / 2; box.scrollTop = v * image.offsetHeight - box.clientHeight / 2; };
    if (image.complete) go(); else image.addEventListener('load', go, { once: true });
  };
  box.addEventListener('click', (ev) => {
    if (!ev.target.closest('.pinmap')) { close(); return; }
    if (box.classList.contains('zoomed')) { box.classList.remove('zoomed'); return; }
    const r = image.getBoundingClientRect();
    focusOn((ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height);
  });
  document.addEventListener('keydown', onKey, true);
  document.body.append(box);
  if (el.dataset.u) focusOn(Number(el.dataset.u), Number(el.dataset.v));
});

/* ---------------- backup ---------------- */

onClick('backup-save', async () => {
  const filename = `hunger-guide-progress-${new Date().toLocaleDateString('sv')}.json`; // sv: 2026-12-23
  const text = JSON.stringify(state, null, 2);
  if (HOSTED) { // claude.ai only lets a page save files through its own prompt
    try {
      const downloads = await window.claude?.use?.('downloads');
      if (!downloads) throw new Error('none');
      await downloads.save({ filename, data: text });
      toast('Backup saved');
    } catch (e) {
      if (e?.code !== 'declined') toast('Claude can’t save files in this view. Open the page in a browser to back up.', 'warn');
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast('Backup saved to your downloads');
});

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
function looksLikeProgress(d) {
  return isObject(d) && isObject(d.characters) && Object.values(d.characters).every(isObject)
    && ['quests', 'notes', 'have', 'handed', 'stations', 'atlas'].every((k) => d[k] == null || isObject(d[k]));
}
function swapState(next) {
  const old = replaceState(next);
  renderChrome();
  hooks.rerender();
  return old;
}
onChange('backup-load', async (el) => {
  const file = el.files[0];
  el.value = '';
  if (!file) return;
  let data = null;
  try { data = JSON.parse(await file.text()); } catch { /* not JSON */ }
  if (!looksLikeProgress(data)) { toast('That file isn’t a Hunger Guide backup. Nothing changed.', 'warn'); return; }
  const old = swapState(data);
  toast('Progress restored', '', { label: 'Undo', run: () => { swapState(old); toast('Put back as it was'); } });
});
