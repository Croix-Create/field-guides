// Know the game: the Hunger (bestiary + hits-to-kill), combat & survival, gear, tips, progression, people.

import { $, esc, fmt, img, list, sources, coins, rarityTag, onChange, onInput, onClick, hooks } from './util.js';
import { G, items, active, profs, anyProf } from './store.js';
import { itemLink } from './views-crafting.js';
import { icon } from './shell.js';

/* ======================================================================
   The Hunger
   ====================================================================== */

const skulls = (n) => `<span class="threat" title="Threat ${n} of 5">${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(5 - n)}</span>`;
const GEN_ICONS = ['sword', 'target', 'door', 'bolt', 'eye', 'ear', 'bag', 'drop'];

function creatureCard(c) {
  return `
    <article class="creature ${c.elite ? 'elite' : ''}" id="h-${c.id}">
      <div class="cr-art">${img(c.looks[0], c.name, 'cr-img')}</div>
      <div class="cr-body">
        <header class="cr-head">
          <h3>${esc(c.name)}</h3>
          ${c.elite ? '<span class="tag r-Epic">Elite</span>' : ''}
          ${c.effect ? `<span class="tag fx-${esc(c.effect.toLowerCase())}">${esc(c.effect)}</span>` : ''}
          <span class="cr-role">${esc(c.role)}</span>
          ${skulls(c.threat)}
        </header>
        <div class="cr-stats">
          <div><span>Health</span><b>${fmt(c.health)}</b></div>
          <div><span>Damage</span><b>${c.damage ?? '—'}</b></div>
          <div><span>Reach</span><b>${c.range ? `${c.range} m` : '—'}</b></div>
          <div><span>Speed</span><b>${c.combat ? `${c.combat} m/s` : '—'}</b></div>
          <div><span>Sight</span><b>${c.sight ? `${c.sight} m` : '—'}</b></div>
          <div><span>Head</span><b>×${c.head}</b></div>
        </div>
        <p>${esc(c.behaviour)}</p>
        <div class="cr-fight">
          <h4>How to fight it</h4>
          ${list(c.fight)}
          <p class="small"><strong>Weak spot:</strong> ${esc(c.weak)}</p>
        </div>
        ${c.loot.length ? `<div class="cr-loot"><span class="small muted">Drops${c.rolls ? ` (${esc(c.rolls)} rolls)` : ''}:</span> ${c.loot.map((l) => `<span class="loot">${itemLink(l.id)} <span class="faint small">${esc(l.chance)}</span></span>`).join('')}</div>` : ''}
      </div>
    </article>`;
}

export function viewHunger(focus) {
  const H = G.hunger;
  const std = H.creatures.filter((c) => !c.elite);
  const elite = H.creatures.filter((c) => c.elite);
  return `
  <div class="page wide">
    <section class="banner" style="background-image:url('${esc(G.art.kill)}')">
      <div class="banner-text">
        <div class="eyebrow">Know the game</div>
        <h1>The Hunger</h1>
        <p>${esc(H.intro)}</p>
      </div>
    </section>

    <h2>How to fight them</h2>
    <div class="tactics">${H.general.map(([t, d], i) => `
      <div class="tactic"><span class="tac-icon">${icon(GEN_ICONS[i] || 'skull', 22)}</span><div><h4>${esc(t)}</h4><p class="small">${esc(d)}</p></div></div>`).join('')}
    </div>

    <h2>Bestiary</h2>
    <p class="muted small">${esc(H.unitsNote)}</p>
    <nav class="jump">${H.creatures.map((c) => `<a href="#/hunger/${c.id}" class="${c.elite ? 'elite' : ''}">${esc(c.name)}</a>`).join('')}<a href="#/hunger/calc" class="calc-link">Hits-to-kill calculator</a></nav>
    <h3 class="cat-title">Common Hunger</h3>
    <div class="bestiary">${std.map(creatureCard).join('')}</div>
    <h3 class="cat-title">Elites</h3>
    <p class="small muted">Rarer, tougher versions with better loot.</p>
    <div class="bestiary">${elite.map(creatureCard).join('')}</div>

    <h2 id="calc">Hits-to-kill calculator</h2>
    <p class="muted small">Damage per hit = weapon damage × strike or distance multiplier × hit location. Healing, bleeding, blocking and masteries aren’t counted. Same rules as the hunger-codex.com combat simulator.</p>
    <div id="htk">${calcHtml()}</div>

    <h2>Where they gather</h2>
    <div class="card"><dl class="kv">${H.maps.map(([m, d]) => `<dt>${esc(m)}</dt><dd>${esc(d)}</dd>`).join('')}</dl><p class="faint small">${esc(H.mapsNote)}</p></div>
    ${sources(H.sources)}
    ${focus ? `<span hidden data-scroll="${focus === 'calc' ? 'calc' : `h-${esc(focus)}`}"></span>` : ''}
  </div>`;
}

/* ---------- hits-to-kill ---------- */

const calc = { weapon: 'sabre', strike: 'light', dist: 20, target: 'brute', part: 'body', chest: 0, helmet: '', legs: '' };

function falloffMult(cls, d) {
  const t = G.combatData.rules.falloff[cls] || [[100, 1]];
  for (const [m, x] of t) if (d <= m) return x;
  return t[t.length - 1][1];
}

function weaponDamage(w) {
  if (w.kind === 'firearm') return { dmg: w.damage * falloffMult(w.falloff, calc.dist), note: `${w.damage} × ${falloffMult(w.falloff, calc.dist)} at ${calc.dist} m (${w.falloff} falloff)` };
  const opts = {
    light: [w.light * w.dirMax, `light ${w.light}${w.dirMax > 1 ? ` × ${w.dirMax} side swing` : ''}`],
    overhead: [w.light * w.overhead, `light ${w.light} × ${w.overhead} overhead`],
    thrust: [w.light * w.thrust, `light ${w.light} × ${w.thrust} thrust`],
    heavy: [w.heavy, `heavy ${w.heavy}`],
    tired: [w.light * w.outOfEnergy, `light ${w.light} × ${w.outOfEnergy} out of Energy`],
  };
  const [dmg, note] = opts[calc.strike] || opts.light;
  return { dmg, note };
}

function targetFor(id) {
  if (id === 'living') {
    const C = G.combatData;
    const chest = Number(calc.chest) || 0;
    const helm = C.helmets.find((h) => h.name === calc.helmet);
    const legs = C.legs.find((h) => h.name === calc.legs);
    const loc = { head: helm ? helm.value : 2, body: 1, legs: legs ? legs.value : 1 }[calc.part];
    return { name: 'a Living', hp: 100 + chest, loc };
  }
  const c = G.hunger.creatures.find((x) => x.id === id);
  return { name: c.name, hp: c.health, loc: calc.part === 'head' ? c.head : 1 };
}

const hitsFor = (dmg, t) => (dmg > 0 ? Math.ceil(t.hp / (dmg * t.loc)) : Infinity);

function calcHtml() {
  const C = G.combatData;
  const w = C.weapons.find((x) => x.id === calc.weapon) || C.weapons[0];
  const t = targetFor(calc.target);
  const melee = C.weapons.filter((x) => x.kind === 'melee');
  const guns = C.weapons.filter((x) => x.kind === 'firearm');
  const sub = (s) => ({ '1HMelee': 'One-handed', '2HMelee': 'Two-handed', Pistols: 'Pistols', Rifles: 'Rifles' }[s] || s);
  const opt = (arr) => [...new Set(arr.map((x) => x.sub))].map((s) => `<optgroup label="${esc(sub(s))}">${arr.filter((x) => x.sub === s).map((x) => `<option value="${x.id}" ${x.id === w.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('');
  return `
    <div class="card htk">
      <div class="htk-form">
        <label>Weapon<select data-change="htk" data-k="weapon">${opt(melee)}${opt(guns)}</select></label>
        ${w.kind === 'melee' ? `<label>Strike<select data-change="htk" data-k="strike">
          ${[['light', 'Light swing'], ['overhead', 'Light overhead'], ['thrust', 'Light thrust'], ['heavy', 'Heavy'], ['tired', 'Light, out of Energy']].map(([k, n]) => `<option value="${k}" ${calc.strike === k ? 'selected' : ''}>${n}</option>`).join('')}
        </select></label>` : `<label>Distance <b id="htk-dist">${calc.dist} m</b><input type="range" min="1" max="200" value="${calc.dist}" data-input="htk-dist" data-k="dist"></label>`}
        <label>Target<select data-change="htk" data-k="target">
          ${G.hunger.creatures.map((c) => `<option value="${c.id}" ${calc.target === c.id ? 'selected' : ''}>${esc(c.name)} (${fmt(c.health)})</option>`).join('')}
          <option value="living" ${calc.target === 'living' ? 'selected' : ''}>Another Living (player)</option>
        </select></label>
        <label>Hit<select data-change="htk" data-k="part">${['body', 'head', 'legs'].map((p) => `<option value="${p}" ${calc.part === p ? 'selected' : ''}>${p === 'body' ? (calc.target === 'living' ? 'Chest' : 'Body') : p === 'head' ? 'Head' : 'Legs'}</option>`).join('')}</select></label>
        ${calc.target === 'living' ? `
        <label>Chest armour<select data-change="htk" data-k="chest"><option value="0">None</option>${C.chests.map((h) => `<option value="${h.value}" ${Number(calc.chest) === h.value ? 'selected' : ''}>${esc(h.name)} (+${h.value})</option>`).join('')}</select></label>
        <label>Helmet<select data-change="htk" data-k="helmet"><option value="">None (×2 head)</option>${C.helmets.map((h) => `<option ${calc.helmet === h.name ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label>
        <label>Greaves<select data-change="htk" data-k="legs"><option value="">None</option>${C.legs.map((h) => `<option ${calc.legs === h.name ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label>` : ''}
      </div>
      <div id="htk-res">${resultHtml(w, t)}</div>
    </div>`;
}

function resultHtml(w, t) {
  const { dmg, note } = weaponDamage(w);
  const per = dmg * t.loc;
  const hits = hitsFor(dmg, t);
  return `
      <div class="htk-out">
        <div class="htk-big"><span class="big-num">${Number.isFinite(hits) ? hits : '—'}</span><span>hit${hits === 1 ? '' : 's'} to kill ${esc(t.name)}</span></div>
        <div class="small muted">${fmt(Math.round(per * 10) / 10)} damage per hit (${esc(note)}${t.loc !== 1 ? ` × ${t.loc} ${calc.part}` : ''}) against ${fmt(t.hp)} health.</div>
        ${w.kind === 'firearm' ? `<div class="small muted">${esc(w.name)}: ${w.clip} in the ${w.clip > 1 ? 'magazine' : 'barrel'}, ${w.reload ? `about ${w.reload}s to reload` : ''}${w.ramrod ? ' (ramrod)' : ''}, ${esc((w.ammo || []).join('/'))} ammunition.</div>` : `<div class="small muted">Energy: ${w.energy?.light ?? '?'} per light, ${w.energy?.heavy ?? '?'} per heavy.</div>`}
      </div>
      <details class="htk-table"><summary>${esc(w.name)} against every Hunger</summary>
        <div class="table-wrap"><table><thead><tr><th>Hunger</th><th class="num">Health</th><th class="num">Body hits</th><th class="num">Head hits</th></tr></thead>
        <tbody>${G.hunger.creatures.map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${fmt(c.health)}</td><td class="num">${Math.ceil(c.health / dmg)}</td><td class="num">${Math.ceil(c.health / (dmg * c.head))}</td></tr>`).join('')}</tbody></table></div>
      </details>`;
}

onChange('htk', (el) => {
  calc[el.dataset.k] = el.value;
  if (el.dataset.k === 'target' && el.value !== 'living' && calc.part === 'legs') calc.part = 'body';
  $('#htk').innerHTML = calcHtml();
});
// Dragging the distance slider only refreshes the result, so the slider keeps its grip.
onInput('htk-dist', (el) => {
  calc.dist = Number(el.value);
  $('#htk-dist').textContent = `${calc.dist} m`;
  const C = G.combatData;
  $('#htk-res').innerHTML = resultHtml(C.weapons.find((x) => x.id === calc.weapon) || C.weapons[0], targetFor(calc.target));
});

/* ======================================================================
   Combat & survival
   ====================================================================== */

const SECTION_ART = { health: 'bloodbags', armour: 'plates', food: 'food', looting: 'looting', traps: 'traps', extraction: 'balloon', death: 'pricker', melee: null };

export function viewCombat(focus) {
  return `
  <div class="page wide">
    <section class="banner short" style="background-image:url('${esc(G.art.battlefield)}')">
      <div class="banner-text"><div class="eyebrow">Know the game</div><h1>Combat & survival</h1>
      <p>How health, armour, Stamina, Energy, weapons and extraction actually work, mostly from the developers’ own Missives.</p></div>
    </section>
    <nav class="jump">${G.combat.map((s) => `<a href="#/combat/${s.id}">${esc(s.title)}</a>`).join('')}</nav>
    <div class="topics">${G.combat.map((s, i) => `
      <section class="topic ${i % 2 ? 'flip' : ''}" id="c-${s.id}">
        ${SECTION_ART[s.id] && G.art[SECTION_ART[s.id]] ? `<div class="topic-art">${img(G.art[SECTION_ART[s.id]], '')}</div>` : ''}
        <div class="topic-text">
          <h2>${esc(s.title)}</h2>
          <p class="lede">${esc(s.intro)}</p>
          ${list(s.points)}
          ${sources(s.sources)}
        </div>
      </section>`).join('')}
    </div>
    <p class="small"><a href="#/hunger#calc">Work out hits to kill for any weapon →</a></p>
    ${focus ? `<span hidden data-scroll="c-${esc(focus)}"></span>` : ''}
  </div>`;
}

/* ======================================================================
   Gear & items
   ====================================================================== */

const GEAR_ORDER = [['weapons', 'Weapons'], ['armour', 'Armour'], ['armour_plates', 'Armour plates'], ['medicine', 'Medicine'], ['food', 'Food'], ['drink', 'Drink'], ['tools', 'Tools'], ['bags', 'Bags'], ['ammunition', 'Ammunition'], ['keys', 'Keys']];

export function viewGear(cat) {
  const c = GEAR_ORDER.some(([k]) => k === cat) ? cat : 'weapons';
  const g = G.gear[c];
  const crafter = { weapons: 'metallurgist or gunsmith', armour: 'outfitter', armour_plates: 'artificer', medicine: 'physician', food: 'cook', drink: 'cook', tools: 'artificer', bags: 'outfitter', ammunition: 'gunsmith' }[c];
  return `
  <div class="page wide">
    <div class="eyebrow">Know the game</div>
    <h1>Gear & items</h1>
    <nav class="tabs">${GEAR_ORDER.map(([k, n]) => `<a class="tab ${k === c ? 'active' : ''}" href="#/gear/${k}">${esc(n)}</a>`).join('')}</nav>
    <div class="tab-body">
      ${g.intro.length ? `<div class="lede">${g.intro.map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : ''}
      ${crafter ? `<p class="small muted">Crafted by: ${crafter.split(' or ').map((id) => `<a href="#/prof/${id}">${esc(anyProf(id).name)}</a>`).join(' or ')}. Click any item for its recipe, drops and notes.</p>` : ''}
      ${g.groups.map((grp) => `
        ${grp.title ? `<h3 class="cat-title">${esc(grp.title)}</h3>` : ''}
        <div class="table-wrap"><table class="gear">
          <thead><tr><th>Item</th>${grp.head.map((h) => `<th>${esc(h)}</th>`).join('')}<th>Value</th></tr></thead>
          <tbody>${grp.rows.map((r) => `
            <tr><td>${itemLink(r.id, r.name)}${r.stat ? `<div class="small muted">${esc(r.stat)}</div>` : ''}</td>
              ${r.cells.map((cell, i) => `<td class="${i === 0 ? '' : 'num'}">${i === 0 ? rarityTag(cell) : esc(cell)}</td>`).join('')}
              <td class="num">${r.value != null ? coins(r.value) : ''}</td></tr>`).join('')}
          </tbody></table></div>`).join('')}
      <p class="small faint">Data from the game files via hunger-codex.com (build 51930). Values are vendor values; vendors pay and charge different amounts.</p>
    </div>
  </div>`;
}

/* ======================================================================
   Tips & tricks
   ====================================================================== */

export function viewTips() {
  const L = active();
  return `
  <div class="page wide">
    <section class="banner short" style="background-image:url('${esc(G.art.fog)}')">
      <div class="banner-text"><div class="eyebrow">Know the game</div><h1>Tips & tricks</h1>
      <p>What experienced Extractors wish they’d known on their first runs.</p></div>
    </section>
    ${L ? `
    <div class="card accent tips-mine" style="--c:${L.accent}">
      <h3>${img(L.portrait, '', 'mini-portrait')} For ${esc(L.name)}</h3>
      ${list(L.playstyle)}
      <p class="small"><a href="#/living/${L.id}">${esc(L.name)}’s full guide →</a></p>
    </div>` : ''}
    <div class="tips-grid">${G.tips2.map((g) => `
      <div class="card"><h3>${esc(g.title)}</h3>${list(g.items)}</div>`).join('')}
      <div class="card"><h3>From your first guide</h3>${list(G.tips)}</div>
      <div class="card"><h3>Expedition rules</h3>${list(G.expedition)}</div>
    </div>
    ${sources([['rexnor.tv: Beginner guide', 'https://rexnor.tv/the-ultimate-hunger-beginner-guide-2026/'], ['hunger-codex.com: Beginner guide', 'https://hunger-codex.com/guides/beginner-guide/'], ['hunger-companion.com: Game guide', 'https://hunger-companion.com/guide'], ['Official Missives (Steam news)', 'https://store.steampowered.com/news/app/1752080']])}
  </div>`;
}

/* ======================================================================
   Levels, XP & prestige
   ====================================================================== */

export function viewProgression(focus) {
  const P = G.progression;
  const xp = P.xpTable;
  const half = Math.ceil(xp.length / 2);
  const xpTable = (rows) => `<table><thead><tr><th>Level</th><th class="num">XP to next</th><th class="num">Total</th></tr></thead><tbody>${rows.map(([l, n, t]) => `<tr><td>${l}</td><td class="num">${fmt(n)}</td><td class="num">${fmt(t)}</td></tr>`).join('')}</tbody></table>`;
  return `
  <div class="page wide">
    <div class="eyebrow">Know the game</div>
    <h1>Levels, XP & prestige</h1>

    <div class="grid-2">
      <div class="card"><h3>Earning XP</h3>${list(P.xpSources)}</div>
      <div class="card">
        <h3>Milestones</h3>
        <div class="milestones">${P.milestones.map(([l, what]) => `<div class="ms"><span class="ms-lvl">${l}</span><span>${esc(what)}</span></div>`).join('')}</div>
      </div>
    </div>

    <h2>XP per level</h2>
    <p class="muted small">Levels 1–40, from the game data. Levels beyond 40 aren’t published yet.</p>
    <div class="grid-2 xp-grid"><div class="table-wrap">${xpTable(xp.slice(0, half))}</div><div class="table-wrap">${xpTable(xp.slice(half))}</div></div>

    <h2 id="prestige">Prestige</h2>
    <section class="prestige" style="background-image:url('${esc(G.brand.prestige)}')">
      <div class="prestige-text">
        <p class="lede">${esc(P.prestige.what)}</p>
        <div class="grid-3">
          <div><h4>You lose</h4>${list(P.prestige.resets)}</div>
          <div><h4>You keep</h4>${list(P.prestige.keeps)}</div>
          <div><h4>You gain</h4>${list(P.prestige.gains)}</div>
        </div>
      </div>
    </section>
    <div class="table-wrap" style="margin-top:14px"><table>
      <thead><tr><th>Living</th><th>Prestige I</th><th>Prestige II</th></tr></thead>
      <tbody>${G.living.map((l) => `<tr><td><span class="who-cell">${img(l.portrait, '', 'mini-portrait')}${esc(l.name)}</span></td><td>${esc(l.prestige[0])}</td><td>${esc(l.prestige[1])}</td></tr>`).join('')}</tbody>
    </table></div>
    <div class="callout" style="margin-top:14px"><strong>Psyche Seeds.</strong> ${esc(P.seeds)}</div>

    <h2 id="reputation">Reputation</h2>
    <div class="rep-levels">${P.reputation.levels.map((r, i) => `<div class="rep">${img(P.repIcons[Object.keys(P.repIcons)[i]], '', 'rep-icon')}<span>${esc(r)}</span></div>`).join('<span class="rep-arrow">›</span>')}</div>
    <div class="grid-2">
      <div class="card">
        <h3>Reputation per quest</h3>
        <table><tbody>${P.reputation.quests.map(([d, n]) => `<tr><td>${esc(d)}</td><td class="num">${fmt(n)}</td></tr>`).join('')}</tbody></table>
        <h3 style="margin-top:16px">What it unlocks</h3>${list(P.reputation.unlocks)}
      </div>
      <div class="card">
        <h3>Quest givers</h3>
        <table><thead><tr><th>Character</th><th class="num">Story quests</th><th class="num">Story rep</th><th class="num">Repeating</th></tr></thead>
        <tbody>${P.reputation.givers.map(([n, q, rep, rpt]) => {
          const person = G.people.find((p) => p.name === n);
          return `<tr><td><a href="#/people/${person?.id || ''}" class="who-cell">${person ? img(person.img, '', 'mini-portrait') : ''}${esc(n)}</a></td><td class="num">${q}</td><td class="num">${fmt(rep)}</td><td class="num">${rpt}</td></tr>`;
        }).join('')}</tbody></table>
        <p class="small muted">Buying and selling also raises reputation with that vendor.</p>
      </div>
    </div>

    <h2>What’s coming</h2>
    <div class="grid-2">${G.roadmap.map(([t, d]) => `<div class="card"><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join('')}</div>
    <p class="small faint">From the Early Access roadmap in Missive XXIV. Plans can change.</p>
    ${sources(P.sources)}
    ${focus ? `<span hidden data-scroll="${esc(focus)}"></span>` : ''}
  </div>`;
}

/* ======================================================================
   People of the Château
   ====================================================================== */

export function viewPeople(focus) {
  const groups = [['Outer Ramparts', 'The first district, where every Extractor starts.'], ['The Cauldron', 'The old court of honour, now the industrial quarter. Opens through the Outer Ramparts main quests; every trainer past Apprentice is here.']];
  const card = (p) => {
    const t = p.teaches ? G.allProfessions.find((x) => x.name === p.teaches) : null;
    return `
      <article class="person" id="p-${p.id}">
        ${img(p.img, p.name, 'person-img')}
        <div>
          <h3>${esc(p.name)}</h3>
          <div class="small muted">${esc(p.role)}${t ? ` · teaches <a href="#/prof/${t.id}">${esc(t.name)}</a>` : ''}</div>
          <p class="small">${esc(p.bio)}</p>
        </div>
      </article>`;
  };
  return `
  <div class="page wide">
    <section class="banner short" style="background-image:url('${esc(G.art.gate)}')">
      <div class="banner-text"><div class="eyebrow">Know the game</div><h1>People of the Château</h1>
      <p>The trainers, merchants and quest givers you’ll deal with between Expeditions.</p></div>
    </section>
    ${groups.map(([where, blurb]) => `
      <h2>${esc(where)}</h2><p class="muted">${esc(blurb)}</p>
      <div class="people">${G.people.filter((p) => p.where === where).map(card).join('')}</div>`).join('')}
    <p class="small faint">Portraits and descriptions: hunger-codex.com, from the game files.</p>
    ${focus ? `<span hidden data-scroll="p-${esc(focus)}"></span>` : ''}
  </div>`;
}
