// News (#/news): the daily report made by tools/update/update.py (public/data/news.json): what the last checks found,
// official posts, what each build changed, and new community guides, player builds and videos. Also the small
// "what patches changed" and "community" boxes on item and Living pages.

import { esc, ext, list, plural, onClick, onChange, hooks } from './util.js';
import { G, state, save, active, items, STANDALONE, HOSTED } from './store.js';

const N = () => G.news;
const day = (iso, long = false) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' });
};
const safe = (url) => (/^https:\/\//.test(url || '') ? url : '#');
const newest = () => N()?.posts?.[0] || null;
const seenId = () => state.newsSeen || '';

/** True when there's an official post the player hasn't had the News page open for. */
export const hasUnread = () => !!newest() && newest().id !== seenId();

/* ------------------------------------------------------------------ pieces */

function changeHtml(w) {
  if (!w.new) return esc(w.what);
  const long = w.new.length > 260;
  const body = `${w.old ? `<div class="chg-old"><span class="sr-only">Before: </span>${esc(w.old)}</div>` : ''}<div class="chg-new"><span class="sr-only">Now: </span>${esc(w.new)}</div>`;
  if (long) return `<details><summary>${esc(w.what || 'Text changed.')}</summary>${body}</details>`;
  return `${w.what ? `${esc(w.what)} ` : ''}${body}`;
}

function changeHref(c) {
  if (c.kind === 'living') return `#/living/${c.slug}`;
  if (c.kind === 'items') return items.has(c.slug) ? `#/item/${c.slug}` : '';
  if (c.kind === 'mastery') return '#/masteries/guide';
  if (c.kind === 'quests') { const q = G.quests.find((x) => x.source?.endsWith(`/${c.slug}/`)); return q ? `#/quests/${q.id}` : ''; }
  return '';
}

const SECTION = { living: 'The Living', items: 'Items', mastery: 'Masteries', quests: 'Quests', loot: 'Loot', npc: 'People', people: 'People' };

function buildHtml(b, open) {
  const by = new Map();
  for (const c of b.changes) { if (!by.has(c.kind)) by.set(c.kind, []); by.get(c.kind).push(c); }
  // Loot tables change by the dozen, so they come last and folded.
  const kinds = [...by].sort((x, y) => (x[0] === 'loot') - (y[0] === 'loot'));
  const rows = (cs) => `<ul class="chg-list">${cs.map((c) => {
    const href = changeHref(c);
    return `<li><b>${href ? `<a href="${esc(href)}">${esc(c.name)}</a>` : esc(c.name)}</b>${c.what.map((w) => `<div class="chg">${changeHtml(w)}</div>`).join('')}</li>`;
  }).join('')}</ul>`;
  return `<details class="card build"${open ? ' open' : ''}><summary><b>${esc(b.name)}</b> <span class="muted">build ${b.build} · ${esc(day(b.date, true))} · ${b.changes.length ? plural(b.changes.length, 'thing') + ' changed' : 'nothing changed in the game files'}</span></summary>
    ${kinds.map(([k, cs]) => (cs.length > 12
      ? `<details class="build-part"><summary>${esc(SECTION[k] || k)} <span class="count">${cs.length}</span></summary>${rows(cs)}</details>`
      : `<h4>${esc(SECTION[k] || k)}</h4>${rows(cs)}`)).join('')}
    <p class="small">${ext('This build on hunger-codex.com', `https://hunger-codex.com/patch-notes/${b.slug}/`)}</p></details>`;
}

/** Steam's posts come as [kind, text, depth] blocks; everything is escaped here. */
function postBody(p) {
  let out = '';
  let inList = false;
  for (const [k, t, depth] of p.body) {
    if (k === 'li' && !inList) { out += '<ul>'; inList = true; }
    if (k !== 'li' && inList) { out += '</ul>'; inList = false; }
    out += k === 'h' ? `<h4>${esc(t)}</h4>` : k === 'li' ? `<li${depth > 1 ? ` style="margin-left:${(depth - 1) * 20}px"` : ''}>${esc(t)}</li>` : `<p>${esc(t)}</p>`;
  }
  return out + (inList ? '</ul>' : '');
}

const postHtml = (p, open, unread) => `<details class="card post" id="post-${esc(p.id)}"${open ? ' open' : ''}>
  <summary><span class="post-date">${esc(day(p.date))}</span><b>${esc(p.title)}</b>${p.patch ? ' <span class="tag r-Rare">Patch</span>' : ''}${unread ? ' <span class="tag ok">New</span>' : ''}</summary>
  <div class="post-body">${postBody(p)}</div><p class="small">${ext('Read it on Steam', safe(p.url))}</p></details>`;

const guideRow = (g) => `<li><div><a href="${esc(safe(g.url))}" target="_blank" rel="noopener">${esc(g.title)}<span class="ext" aria-hidden="true">↗</span></a>
    <span class="tag kind">${esc(g.kind)}</span>${g.changed ? ' <span class="tag ok">Updated</span>' : ''}</div>
  <div class="small muted">${esc(g.site)}${g.date ? ` · ${esc(day(g.date))}` : ''}${g.desc ? ` · ${esc(g.desc)}` : ''}</div></li>`;

const buildRow = (b) => `<li><div><a href="${esc(safe(b.url))}" target="_blank" rel="noopener">${esc(b.name)}<span class="ext" aria-hidden="true">↗</span></a>
    ${b.for ? `<span class="tag kind">${esc(b.for)}</span>` : ''}${b.fits ? '' : ' <span class="tag locked">Needs an update</span>'}</div>
  <div class="small muted">${esc(G.living.find((l) => l.id === b.living)?.name || b.living)} · level ${b.level} · by ${esc(b.by)}${b.likes ? ` · ${plural(b.likes, 'like')}` : ''}${b.guide ? ' · with a written guide' : ''}${b.lang && b.lang !== 'English' ? ` · ${esc(b.lang)}` : ''}</div></li>`;

/* ------------------------------------------------------------------ the page */

let kind = 'All';
let who = '';
onClick('news-kind', (el) => { kind = el.dataset.k; hooks.rerender(); });
onChange('news-living', (el) => { who = el.value; hooks.rerender(); });

let unreadFrom = null; // what was unread when the page was opened, so "New" marks survive a re-render

export function viewNews(focus) {
  const n = N();
  if (!n) return '<div class="page"><h1>News</h1><p>No news has been fetched yet. Run <code>python3 tools/update/update.py</code> in the guide’s folder, or wait for the daily update.</p></div>';
  if (hasUnread()) {
    const i = n.posts.findIndex((p) => p.id === seenId());
    unreadFrom = new Set(n.posts.slice(0, i < 0 ? 1 : i).map((p) => p.id));
    state.newsSeen = newest().id;
    save();
    setTimeout(() => document.querySelector('.nav-dot')?.remove());
  }
  const b = n.builds?.[0];
  const mine = active();
  const forYou = mine ? n.builds.slice(0, 3).flatMap((x) => x.changes.filter((c) => c.kind === 'living' && c.slug === mine.id).map((c) => ({ x, c }))) : [];
  const kinds = ['All', ...new Set(n.guides.map((g) => g.kind))];
  if (!kinds.includes(kind)) kind = 'All';
  const guides = n.guides.filter((g) => kind === 'All' || g.kind === kind);
  const builds = n.playerBuilds.filter((x) => !who || x.living === who);
  return `
  <div class="page news-page">
    ${focus ? `<span hidden data-scroll="${esc(focus)}"></span>` : ''}
    <h1>News</h1>
    <p class="muted">${HOSTED ? `As of ${esc(day(n.checked, true))}. Newer news shows up when this page is published again.`
      : STANDALONE ? `As of ${esc(day(n.checked, true))}. Newer news shows up when this site is updated.`
      : `${Date.now() - new Date(n.checked) < 3 * 864e5 ? 'Checked every day.' : '<b>This hasn’t been checked for a while</b>, so newer news may be missing.'} Last check: ${esc(new Date(n.checked).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}.`}
      ${b ? `The game is on <b>${esc(b.name)}, build ${b.build}</b> (${esc(day(b.date))}).` : ''}</p>
    <nav class="giver-jump" aria-label="On this page">${[['posts', 'Official news'], ['builds', 'What patches changed'], ['community', 'Guides'], ['players', 'Player builds'], ['videos', 'Videos'], ['report', 'Update log']].map(([id, l]) => `<a class="giver-chip news-chip" href="#/news/${id}">${l}</a>`).join('')}</nav>
    ${n.problems?.length && !STANDALONE && !HOSTED ? `<div class="callout warn"><b>The last check had trouble</b>${list(n.problems, 'small')}<p class="small">What it found before is still here. It tries again at the next check.</p></div>` : ''}
    ${forYou.length ? `<div class="callout"><b>For ${esc(mine.name)}</b>${forYou.map(({ x, c }) => `<div class="small muted">Build ${x.build}, ${esc(day(x.date))}</div>${c.what.map((w) => `<div class="chg">${changeHtml(w)}</div>`).join('')}`).join('')}</div>` : ''}

    <h2 id="posts">Official news</h2>
    ${n.posts.slice(0, 6).map((p, i) => postHtml(p, i === 0, unreadFrom?.has(p.id))).join('')}
    ${n.posts.length > 6 ? `<details class="more"><summary>Older posts (${n.posts.length - 6})</summary>${n.posts.slice(6).map((p) => postHtml(p, false, unreadFrom?.has(p.id))).join('')}</details>` : ''}

    <h2 id="builds">What patches changed</h2>
    <p class="small muted">Differences between the game’s files, build by build, from ${ext('hunger-codex.com', 'https://hunger-codex.com/patch-notes/')}. Some fixes only show up in the official notes above.</p>
    ${n.builds.map((x, i) => buildHtml(x, i === 0)).join('')}

    <h2 id="community">Guides from the community</h2>
    <p class="small muted">New and updated articles from the sites this guide watches. They open on the site that wrote them.</p>
    <div class="q-filter news-filter" role="group" aria-label="Kind">${kinds.map((k) => `<button type="button" data-act="news-kind" data-k="${esc(k)}" aria-pressed="${k === kind}">${esc(k)}</button>`).join('')}</div>
    <ul class="card link-list">${guides.slice(0, 15).map(guideRow).join('')}</ul>
    ${guides.length > 15 ? `<details class="more"><summary>${guides.length - 15} more</summary><ul class="card link-list">${guides.slice(15).map(guideRow).join('')}</ul></details>` : ''}

    <h2 id="players">Player builds</h2>
    <div class="q-tools"><p class="small muted">The most liked and newest builds on ${ext('hunger-companion.com', 'https://hunger-companion.com/builds')}. Its own checker says whether each one still works in the current build.</p>
      <label class="small">Show <select data-change="news-living"><option value="">every Living</option>${G.living.map((l) => `<option value="${l.id}"${l.id === who ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label></div>
    ${builds.length ? `<ul class="card link-list">${builds.slice(0, 20).map(buildRow).join('')}</ul>` : '<p class="muted">None in the current list.</p>'}

    <h2 id="videos">New videos</h2>
    <ul class="card link-list">${n.videos.slice(0, 14).map((v) => `<li><div><a href="${esc(safe(v.url))}" target="_blank" rel="noopener">${esc(v.title)}<span class="ext" aria-hidden="true">↗</span></a></div>
      <div class="small muted">${esc(v.by)}${v.length ? ` · ${esc(v.length)}` : ''}${v.date ? ` · ${esc(day(v.date))}` : ''}</div></li>`).join('')}</ul>

    <h2 id="report">Update log</h2>
    <p class="small muted">What each daily check found or changed in this guide. Days with nothing new aren’t listed.</p>
    ${n.report.length ? n.report.slice(0, 14).map((r) => `<div class="card log"><b>${esc(day(r.date, true))}</b>${list(r.lines, 'small')}</div>`).join('') : '<p class="muted">Nothing yet.</p>'}
    <p class="small faint">Quests, ability and item texts update by themselves. Map pins and written advice are checked by hand, so a big patch can get ahead of them.</p>
  </div>`;
}

/* ------------------------------------------------------------------ boxes on other pages */

/** The dashboard's line: the newest official post, and whether it's new to you. */
export function newsStrip() {
  const p = newest();
  if (!p) return '';
  const last = N().report[0];
  return `<a class="news-strip" href="#/news"><span class="tag ${hasUnread() ? 'ok' : 'kind'}">${hasUnread() ? 'New' : 'News'}</span>
    <span class="ns-text"><b>${esc(p.title)}</b> <span class="muted small">${esc(day(p.date))}${last ? ` · guide last changed ${esc(day(last.date))}` : ''}</span></span><span aria-hidden="true">›</span></a>`;
}

/** What recent builds changed about one item, Living or mastery. */
export function patchBox(kindId, slug, name) {
  const hits = (N()?.builds || []).flatMap((b) => b.changes.filter((c) => c.kind === kindId && (c.slug === slug || c.name === name) && (kindId !== 'mastery' || c.name === name)).map((c) => ({ b, c })));
  if (!hits.length) return '';
  return `<div class="callout patch-box"><b>Changed in recent patches</b>${hits.map(({ b, c }) => `<div class="small muted">${esc(day(b.date, true))}, build ${b.build}</div>${c.what.map((w) => `<div class="chg">${changeHtml(w)}</div>`).join('')}`).join('')}</div>`;
}

/** Player builds and articles about one Living, for its Builds tab. */
export function communityFor(L) {
  const n = N();
  if (!n) return '';
  const builds = n.playerBuilds.filter((b) => b.living === L.id).slice(0, 6);
  const guides = n.guides.filter((g) => g.living.includes(L.id)).slice(0, 6);
  if (!builds.length && !guides.length) return '';
  return `<h2>From the community</h2>
    <p class="small muted">Refreshed every day. These open on the site that has them.</p>
    <div class="grid-2">
      ${builds.length ? `<div class="card"><h3>Player builds</h3><ul class="link-list">${builds.map(buildRow).join('')}</ul></div>` : ''}
      ${guides.length ? `<div class="card"><h3>Guides</h3><ul class="link-list">${guides.map(guideRow).join('')}</ul></div>` : ''}
    </div>`;
}
