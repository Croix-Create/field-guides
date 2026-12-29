// Dashboard, the Living roster, each Living's guide and the side-by-side comparison.

import { esc, fmt, img, list, sources, rarityTag, onClick, onChange, hooks, toast, clamp, plural } from './util.js';
import {
  G, state, living, profs, items, nodes, active, charState, lvl, charLevel, masteryPoints, save, isRecipe, unlocked,
  rankOf, gatherNeeds, anyProf, MAX_PROF_LEVEL, MAX_CHAR_LEVEL,
} from './store.js';
import { openProfPicker, renderChrome, setActive, icon } from './shell.js';
import { itemLink, stationCell } from './views-crafting.js';
import { newsStrip, patchBox, communityFor } from './views-news.js';
import { openQuestsCard } from './views-run.js';

const TIER_ORDER = ['solo', 'party', 'pvp', 'pve'];
const TIER_LABEL = { solo: 'Solo', party: 'Duo / trio', pvp: 'PvP', pve: 'PvE' };
const TREE_ORDER = ['arms', 'cunning', 'martial', 'physiology', 'survival'];

export const tierChip = (t) => `<span class="tier t-${esc(t)}">${esc(t)}</span>`;

function abilityCard(a, level, showTip = true) {
  const locked = level != null && level < a.level;
  return `
    <div class="ability ${locked ? 'locked' : ''}">
      ${img(a.icon, '', 'ab-icon')}
      <div class="ab-body">
        <div class="ab-head"><span class="ab-name">${esc(a.name)}</span>
          <span class="tag kind">${esc(a.slot)}${a.key ? ` · ${a.key}` : ''}</span>
          <span class="tag ${locked ? 'locked' : 'faint-tag'}">${locked ? `Unlocks at level ${a.level}` : `Level ${a.level}`}</span></div>
        <div class="ab-effect">${esc(a.effect)}</div>
        ${showTip && a.tip ? `<div class="ab-tip">${esc(a.tip)}</div>` : ''}
      </div>
    </div>`;
}

/* ======================================================================
   Dashboard
   ====================================================================== */

function profCard(pid, type) {
  const p = profs.get(pid);
  if (!p) {
    return `<div class="card prof-card empty">
      <div class="eyebrow">${esc(type)}</div>
      <h3>No ${type.toLowerCase()} profession yet</h3>
      <p class="muted small">Choose one to see its recipes, trainers and leveling plan.</p>
      <button class="btn primary" data-act="open-prof-picker">Choose professions</button></div>`;
  }
  const level = lvl(pid);
  const { rank, from, to, next } = rankOf(pid, level);
  const pct = Math.round(((level - from) / Math.max(1, to - from)) * 100);
  const left = to - level;
  const atCap = level >= to && next;
  const trainerNext = next ? next.trainer : null;
  const trainer = p.trainers.find((t) => t.name === (atCap ? trainerNext : rank.trainer)) || p.trainers[0];
  return `
    <div class="card prof-card">
      <div class="pc-top">
        ${img(p.icon, '', 'pc-big-icon')}
        <div class="pc-title">
          <div class="eyebrow">${esc(type)}</div>
          <h3><a href="#/prof/${p.id}">${esc(p.name)}</a></h3>
          <div class="muted small">${esc(rank.rank)} · levels ${from}–${to}</div>
        </div>
        <div class="stepper">
          <button data-act="prof-step" data-id="${pid}" data-delta="-1" aria-label="Lower ${esc(p.name)} level">−</button>
          <input type="number" min="1" max="${MAX_PROF_LEVEL}" value="${level}" data-change="prof-level" data-id="${pid}" aria-label="${esc(p.name)} level">
          <button data-act="prof-step" data-id="${pid}" data-delta="1" aria-label="Raise ${esc(p.name)} level">+</button>
        </div>
      </div>
      <div class="bar"><span style="width:${pct}%"></span></div>
      <div class="pc-next small">
        ${trainer?.img ? img(trainer.img, '', 'mini-portrait') : ''}
        <span>${atCap
          ? `<strong class="warn-text">Rank up!</strong> Buy ${esc(next.rank)} for ${esc(next.cost)} from ${esc(next.trainer)}.`
          : `${plural(left, 'level')} (≈${fmt(left * rank.xpPerLevel)} XP) to finish ${esc(rank.rank)}.${next ? ` Next: ${esc(next.rank)}, ${esc(next.cost)} from ${esc(next.trainer)}.` : ' Top rank.'}`}</span>
      </div>
    </div>`;
}

function supplyNote(c) {
  const g = anyProf(c.gathering);
  const cr = anyProf(c.crafting);
  if (!g || !cr) return '';
  if (cr.fedBy !== g.name) {
    return `<div class="callout warn"><strong>${esc(cr.name)} runs on ${esc(cr.fedBy)} materials.</strong> ${esc(g.name)} doesn’t gather them, so you’ll buy or loot them. <a href="#/professions">See which pairs feed themselves →</a></div>`;
  }
  const recipes = [...items.values()].filter((it) => it.profession === cr.id && isRecipe(it) && unlocked(it));
  const blocked = recipes.filter((it) => (gatherNeeds(it)[g.id] || 0) > lvl(g.id));
  if (c.gathering === 'conservator' && c.crafting === 'artificer') {
    return `<div class="callout ${blocked.length ? 'warn' : ''}">${blocked.length ? '<strong>Conservator is behind.</strong> ' : ''}${esc(G.goldenRule)}${blocked.length ? `<br>Blocked right now: ${blocked.map((it) => `${itemLink(it.id)} (needs Conservator ${gatherNeeds(it).conservator})`).join(', ')}.` : ''}</div>`;
  }
  return blocked.length
    ? `<div class="callout warn"><strong>${esc(g.name)} is behind.</strong> These ${esc(cr.name)} recipes need materials you can’t refine yet: ${blocked.slice(0, 6).map((it) => `${itemLink(it.id)} (needs ${esc(g.name)} ${gatherNeeds(it)[g.id]})`).join(', ')}${blocked.length > 6 ? '…' : '.'}</div>`
    : `<div class="callout">✓ ${esc(g.name)} supplies ${esc(cr.name)}. Keep ${esc(g.name)} level with or ahead of ${esc(cr.name)} so every recipe you unlock has its materials.</div>`;
}

export function viewHome() {
  const L = active();
  if (!L) return '<div class="page"><h1>Choose your Living</h1><p><button class="btn primary" data-act="open-select">Open the character screen</button></p></div>';
  const c = charState();
  const level = charLevel();
  const pts = masteryPoints(level);
  const planned = Object.values(c.masteries || {}).reduce((s, v) => s + v, 0);
  const xp = G.progression.xpTable.find((r) => r[0] === level);
  const mine = [c.gathering, c.crafting].filter(Boolean);
  const ready = [...items.values()].filter((it) => mine.includes(it.profession) && isRecipe(it) && unlocked(it))
    .sort((a, b) => b.level - a.level);
  const nextUp = [...items.values()].filter((it) => mine.includes(it.profession) && isRecipe(it) && !unlocked(it))
    .sort((a, b) => (a.level - lvl(a.profession)) - (b.level - lvl(b.profession))).slice(0, 6);

  return `
  <div class="page wide">
    <section class="hero-living" style="--c:${L.accent}">
      <div class="hl-bg" style="background-image:url('${esc(G.brand.keyart)}')"></div>
      <div class="hl-text">
        <div class="eyebrow">Playing as</div>
        <h1 class="hl-name">${esc(L.name)}</h1>
        <div class="hl-title">${esc(L.title)} · ${esc(L.role)}</div>
        <p class="hl-summary">${esc(L.summary)}</p>
        <div class="hl-level">
          <label>Character level</label>
          <div class="stepper">
            <button data-act="char-step" data-delta="-1" aria-label="Lower level">−</button>
            <input type="number" min="1" max="${MAX_CHAR_LEVEL}" value="${level}" data-change="char-level" aria-label="Character level">
            <button data-act="char-step" data-delta="1" aria-label="Raise level">+</button>
          </div>
          <div class="hl-facts small">
            <span>${L.abilities.filter((a) => level >= a.level).length}/3 abilities</span>
            <span>${pts} mastery point${pts === 1 ? '' : 's'}${planned ? ` · ${planned} planned` : ''}</span>
            ${xp ? `<span>${fmt(xp[1])} XP to level ${level + 1}</span>` : ''}
          </div>
        </div>
        <div class="hl-abilities">${L.abilities.map((a) => `
          <div class="hl-ab ${level < a.level ? 'locked' : ''}" title="${esc(a.name)}: ${esc(a.effect)}">
            ${img(a.icon, a.name, 'ab-icon')}<span>${esc(a.name)}</span></div>`).join('')}
        </div>
        <div class="hl-actions">
          <a class="btn primary" href="#/living/${L.id}">${esc(L.name)}’s guide</a>
          <a class="btn" href="#/masteries">Plan masteries</a>
          <button class="btn ghost" data-act="open-select">Switch Living</button>
        </div>
      </div>
      <div class="hl-art">${img(L.body, L.name, 'hl-body', 'loading="eager"')}</div>
    </section>

    ${newsStrip()}
    ${openQuestsCard()}

    <div class="section-head"><h2>Your professions</h2><button class="btn small" data-act="open-prof-picker">Change professions</button></div>
    <div class="grid-2">${profCard(c.gathering, 'Gathering')}${profCard(c.crafting, 'Crafting')}</div>
    ${supplyNote(c)}

    ${mine.length ? `
    <div class="grid-2" style="margin-top:16px">
      <div class="card">
        <h3>You can make now</h3>
        ${ready.length ? `<div class="table-wrap"><table>
          <thead><tr><th>Recipe</th><th>Lv</th><th>Station</th></tr></thead>
          <tbody>${ready.slice(0, 10).map((it) => `
            <tr><td>${itemLink(it.id)} <span class="faint small">${esc(anyProf(it.profession).name)}</span></td><td class="num">${it.level}</td><td class="small">${stationCell(it)}</td></tr>`).join('')}
          </tbody></table></div>
          ${ready.length > 10 ? `<p class="small muted">And ${ready.length - 10} more. <a href="#/prof/${c.crafting || c.gathering}">See every recipe →</a></p>` : ''}` : '<p class="muted">Nothing yet. Level up to unlock your first recipes.</p>'}
      </div>
      <div class="card">
        <h3>Coming up next</h3>
        <ul class="ing-list">${nextUp.map((it) => `
          <li><span>${itemLink(it.id)} <span class="faint small">· ${esc(anyProf(it.profession).name)} ${it.level}</span></span>
              <span class="tag locked">${it.level - lvl(it.profession)} lvl</span></li>`).join('') || '<li>Everything is unlocked. Well played.</li>'}
        </ul>
        <p class="small" style="margin-top:12px"><a href="#/plan">Open the leveling plan →</a></p>
      </div>
    </div>` : ''}

    <div class="grid-2" style="margin-top:16px">
      <div class="card">
        <h3>Playing ${esc(L.name)}</h3>
        ${list(L.playstyle.slice(0, 4), 'small')}
        <p class="small"><a href="#/living/${L.id}">Full guide →</a></p>
      </div>
      <div class="card">
        <h3>Watch out for</h3>
        ${list(L.weaknesses.slice(0, 3), 'small')}
        <p class="small"><a href="#/hunger">How to fight the Hunger →</a> · <a href="#/tips">Tips & tricks →</a></p>
      </div>
    </div>
  </div>`;
}

function setProfLevel(pid, v) {
  charState().levels[pid] = clamp(Math.round(Number(v) || 1), 1, MAX_PROF_LEVEL);
  save();
  renderChrome();
  hooks.rerender();
}
function setCharLevel(v) {
  charState().level = clamp(Math.round(Number(v) || 1), 1, MAX_CHAR_LEVEL);
  save();
  renderChrome();
  hooks.rerender();
}
onClick('prof-step', (el) => setProfLevel(el.dataset.id, lvl(el.dataset.id) + Number(el.dataset.delta)));
onChange('prof-level', (el) => setProfLevel(el.dataset.id, el.value));
onClick('char-step', (el) => setCharLevel(charLevel() + Number(el.dataset.delta)));
onChange('char-level', (el) => setCharLevel(el.value));

/* ======================================================================
   The Living roster
   ====================================================================== */

export function viewRoster() {
  return `
  <div class="page wide">
    <div class="eyebrow">Know the game</div>
    <h1>The Living</h1>
    <p class="lede">Six survivors of the End, each with a passive, a Tactical (Q) and an Ultimate (E). Abilities unlock at levels 3, 6 and 9. Each Living costs a Psyche Seed, and they all share your stash, but levels, masteries and professions belong to each one.</p>
    <div class="roster">${G.living.map((l) => `
      <a class="roster-card ${l.id === state.activeLiving ? 'mine' : ''}" href="#/living/${l.id}" style="--c:${l.accent}">
        <div class="rc-art">${img(l.body, l.name, 'rc-body')}</div>
        <div class="rc-info">
          <div class="rc-name">${esc(l.name)} ${l.id === state.activeLiving ? '<span class="tag ok">You</span>' : ''}</div>
          <div class="rc-title">${esc(l.title)}</div>
          <div class="rc-role">${esc(l.role)} · <span class="diff-${esc(l.difficulty.toLowerCase())}">${esc(l.difficulty)}</span></div>
          <div class="rc-abs">${l.abilities.map((a) => img(a.icon, a.name, 'ab-mini', `title="${esc(a.name)}"`)).join('')}</div>
        </div>
      </a>`).join('')}
    </div>

    <h2>At a glance</h2>
    <div class="table-wrap"><table class="glance">
      <thead><tr><th>Living</th><th>Role</th>${TIER_ORDER.map((k) => `<th class="c">${TIER_LABEL[k]}</th>`).join('')}<th>Best professions</th></tr></thead>
      <tbody>${G.living.map((l) => `
        <tr class="${l.id === state.activeLiving ? 'mine' : ''}">
          <td><a href="#/living/${l.id}" class="who-cell">${img(l.portrait, '', 'mini-portrait')}${esc(l.name)}</a></td>
          <td class="small">${esc(l.role)}</td>
          ${TIER_ORDER.map((k) => `<td class="c" title="${esc(l.tiers[k][1])}">${tierChip(l.tiers[k][0])}</td>`).join('')}
          <td class="small">${l.professions.pick.map((id) => esc(anyProf(id).name)).join(' + ')}</td>
        </tr>`).join('')}
      </tbody></table></div>
    <p class="small faint">Tiers are hungers.wiki’s estimate from the kits (8 Dec 2026), not official. Hover a tier for the reason. Suggested trios: Hugo + Marie + Eva, or Gabriel + Otto + Serine.</p>
    <p><a class="btn" href="#/compare">Compare two Living side by side →</a></p>

    <h2>How the Living work</h2>
    <div class="grid-2">
      <div class="card">${list([
        'Every Living has 100 health. Health doesn’t grow with level; gear, armour and masteries make the difference.',
        'Passive at level 3, Tactical (Q) at 6, Ultimate (E) at 9. Ultimates have long cooldowns, so save them for the fight that matters.',
        'Each Living has their own level, masteries, professions and Stash. Cosmetics unlock for all of them at once.',
        'Prestige at level 100 resets that Living but lets every other Living use their abilities.',
      ])}</div>
      <div class="card">
        <h3>Unlocking more Living</h3>
        <p>${esc(G.progression.seeds)}</p>
        <p class="small"><a href="#/progression">Levels, Psyche Seeds & prestige →</a></p>
      </div>
    </div>
  </div>`;
}

/* ======================================================================
   One Living's guide
   ====================================================================== */

const LIVING_TABS = [['overview', 'Overview'], ['builds', 'Builds & masteries'], ['professions', 'Professions'], ['looks', 'Lore & looks']];

function treeSplit(steps) {
  const per = {};
  for (const [id, pts] of steps) { const n = nodes.get(id); if (n) per[n.tree] = (per[n.tree] || 0) + pts; }
  return TREE_ORDER.filter((t) => per[t]).map((t) => {
    const tr = G.masteries.trees.find((x) => x.id === t);
    return `<span class="split-seg" style="flex:${per[t]};--t:${tr.color}" title="${esc(tr.name)}: ${per[t]} points">${esc(tr.name)} ${per[t]}</span>`;
  }).join('');
}

function livingOverview(L) {
  const lvlNow = L.id === state.activeLiving ? charLevel() : null;
  return `
    <div class="grid-2 lv-top">
      <div>
        <p class="lede">${esc(L.summary)}</p>
        <blockquote class="bio">${esc(L.bio)}</blockquote>
        <div class="tags-row">${L.tags.map((t) => `<span class="tag kind">${esc(t)}</span>`).join('')}<span class="tag diff-${esc(L.difficulty.toLowerCase())}">${esc(L.difficulty)} to play</span></div>
      </div>
      <div class="card tier-card">
        <h3>How guides rate ${esc(L.name)}</h3>
        <dl class="tier-list">${TIER_ORDER.map((k) => `
          <dt>${tierChip(L.tiers[k][0])} <span>${TIER_LABEL[k]}</span></dt><dd>${esc(L.tiers[k][1])}</dd>`).join('')}
        </dl>
        <p class="faint small">hungers.wiki tier list (8 Dec 2026), a community estimate.</p>
      </div>
    </div>

    <h2>Abilities</h2>
    <div class="abilities">${L.abilities.map((a) => abilityCard(a, lvlNow)).join('')}</div>

    <div class="grid-2" style="margin-top:22px">
      <div class="card good"><h3>Strengths</h3>${list(L.strengths)}</div>
      <div class="card bad"><h3>Weaknesses</h3>${list(L.weaknesses)}</div>
    </div>

    <h2>How to play ${esc(L.name)}</h2>
    <div class="card">${list(L.playstyle)}</div>
    ${L.id === 'eva' && G.eva?.tips ? `<details class="more"><summary>More Eva tips from your first guide</summary>${list(G.eva.tips, 'small')}</details>` : ''}
    ${L.id === 'gabriel' && G.character?.playTips ? `<details class="more"><summary>More Gabriel tips from your first guide</summary>${list(G.character.playTips, 'small')}<p class="faint small">${esc(G.character.playTipsNote)}</p></details>` : ''}

    <div class="grid-2" style="margin-top:16px">
      <div class="card"><h3>Fighting against ${esc(L.name)}</h3>${list(L.counter)}</div>
      <div class="card">
        <h3>Team & maps</h3>
        <dl class="kv"><dt>Partners</dt><dd>${esc(L.partners)}</dd><dt>Maps</dt><dd>${esc(L.maps)}</dd>
        <dt>Weapons</dt><dd>${L.weapons.map(([w, why]) => `<strong>${esc(w)}</strong>: ${esc(why)}`).join('<br>')}</dd></dl>
      </div>
    </div>
    ${sources([G.sources.find(([l]) => l.startsWith('hunger-codex.com: The Living')) || ['hunger-codex.com: The Living', 'https://hunger-codex.com/living/'], ['hungers.wiki: Living tier list', 'https://hungers.wiki/tier-list/'], ['timesaver.gg: All 6 Living', 'https://timesaver.gg/blog/hunger-extraction-rpg-characters-classes'], ['timesaver.gg: Solo vs party', 'https://timesaver.gg/blog/hunger-characters-solo-vs-party']], 'Ability numbers come from the game data. Strengths, weaknesses and play advice are our reading of the kits and the community guides.')}`;
}

function livingBuilds(L) {
  const eva = L.id === 'eva' ? G.eva : null;
  return `
    <p class="lede">Planned with all 91 points of level 100, in the order to spend them. Load a build into the planner to see it on the trees, then change what you like.</p>
    <div class="builds">${L.builds.map((b) => `
      <div class="card build">
        <div class="build-head">
          <div><h3>${esc(b.name)}</h3><div class="who">${esc(b.for)}</div></div>
          <button class="btn primary small" data-act="load-build" data-living="${L.id}" data-build="${b.id}">Load into planner</button>
        </div>
        <div class="split">${treeSplit(b.steps)}</div>
        <p>${esc(b.why)}</p>
        <p class="small"><strong>Capstones:</strong> ${esc(b.capstones)}</p>
        <details><summary>Spending order (${b.steps.length} steps)</summary>
          <ol class="cols small">${b.steps.map(([id, pts]) => { const n = nodes.get(id); return `<li><a href="#/masteries/${n.tree}/${id}">${esc(n.name)}</a> ${pts}</li>`; }).join('')}</ol>
        </details>
      </div>`).join('')}
    </div>
    <div class="callout">Trees that suit ${esc(L.name)}: ${L.lean.map((t) => `<a href="#/masteries/${t}">${esc(G.masteries.trees.find((x) => x.id === t).name)}</a>`).join(', ')}. With 91 points you can finish at most two trees. <a href="#/masteries/guide">How masteries work →</a></div>

    <h2>Weapons that suit ${esc(L.name)}</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>Weapon</th><th>Why</th></tr></thead>
      <tbody>${L.weapons.map(([w, why]) => `<tr><td class="place-name">${esc(w)}</td><td>${esc(why)}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="small"><a href="#/gear/weapons">All weapons with damage numbers →</a> · <a href="#/hunger#calc">Hits-to-kill calculator →</a></p>

    ${eva ? `
    <h2>Community builds for Eva</h2>
    <p class="muted small">${esc(eva.masteryNote)}</p>
    <div class="grid-2">${eva.builds.map((b, i) => `
      <div class="card route ${i === 0 ? 'best' : ''}">
        <h3>${esc(b.name)} <span class="tag kind">${esc(b.source)}</span></h3>
        <p class="who">${esc(b.for)}</p>
        <dl class="kv"><dt>Weapons</dt><dd>${esc(b.weapons)}</dd><dt>Masteries</dt><dd>${esc(b.masteries)}</dd></dl>
        ${b.key.length ? list(b.key, 'small') : ''}
      </div>`).join('')}
    </div>
    <h3 style="margin-top:20px">Level 60 mastery order</h3>
    <div class="card"><ol class="cols">${eva.level60.map((x) => `<li>${esc(x)}</li>`).join('')}</ol><p class="small faint">${esc(eva.level60Note)}</p></div>
    <h3 style="margin-top:20px">Eva’s weapons</h3>
    <div class="table-wrap"><table><thead><tr><th>Weapon</th><th>Type</th><th>Why</th></tr></thead>
      <tbody>${eva.weapons.map(([w, t, why]) => `<tr><td class="place-name">${esc(w)}</td><td class="small muted">${esc(t)}</td><td>${esc(why)}</td></tr>`).join('')}</tbody></table></div>
    <div class="callout" style="margin-top:16px">${esc(eva.consumable)}</div>` : ''}`;
}

function livingProfessions(L) {
  const c = state.characters[L.id] || {};
  const pairs = [[L.professions.pick, L.professions.why, true], ...L.professions.alts.map(([p, why]) => [p, why, false])];
  return `
    <p class="lede">Every Living learns one gathering and one crafting profession. ${esc(L.name)}’s levels in each are tracked separately.</p>
    ${c.gathering || c.crafting ? `<div class="callout">${esc(L.name)} has ${[c.gathering, c.crafting].filter(Boolean).map((id) => `<a href="#/prof/${id}">${esc(anyProf(id).name)}</a>`).join(' and ')}.</div>` : ''}
    <div class="grid">${pairs.map(([pair, why, best]) => {
      const picked = c.gathering === pair[0] && c.crafting === pair[1];
      return `
      <div class="card route ${best ? 'best' : ''}">
        <div class="eyebrow">${best ? 'Best pick' : 'Alternative'}</div>
        <h3 class="pair-title">${pair.map((id) => `${img(profs.get(id).icon, '', 'inline-icon')}${esc(anyProf(id).name)}`).join(' <span class="faint">+</span> ')}</h3>
        <p class="small">${esc(why)}</p>
        ${picked ? '<span class="tag ok">Chosen</span>' : `<button class="btn ${best ? 'primary' : ''}" data-act="use-pair" data-living="${L.id}" data-pair="${pair.join(',')}">Use for ${esc(L.name)}</button>`}
      </div>`;
    }).join('')}
    </div>
    ${L.id === 'eva' ? `
    <h2>Every profession, rated for Eva</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>Profession</th><th>What it does</th><th>Fit</th></tr></thead>
      <tbody>${['Gathering', 'Crafting'].flatMap((type) => G.allProfessions.filter((p) => p.type === type)).map((p) => `
        <tr><td><a href="#/prof/${p.id}" class="place-name">${esc(p.name)}</a><div class="small muted">${esc(p.type)}</div></td>
        <td class="small">${esc(p.makes)}</td>
        <td class="small"><span class="tag fit-${esc(p.fit)}">${esc({ great: 'Great fit', good: 'Good fit', ok: 'Weaker fit' }[p.fit])}</span><div>${esc(p.why)}</div></td></tr>`).join('')}
      </tbody></table></div>` : ''}
    <p style="margin-top:16px"><a href="#/professions">How all nine professions fit together →</a></p>`;
}

function livingLooks(L) {
  return `
    <div class="looks">
      ${L.lore ? `<figure class="lore-art">${img(L.lore, `${L.name}, official prologue art`)}<figcaption>Official art from the lore prologue</figcaption></figure>` : ''}
      <div class="looks-text">
        <h3>${esc(L.title)}</h3>
        <p>${esc(L.bio)}</p>
        <h3>Prestige looks</h3>
        <p>Prestiging ${esc(L.name)} at level 100 unlocks two exclusive appearances: <strong>${esc(L.prestige[0])}</strong> (Prestige I) and <strong>${esc(L.prestige[1])}</strong> (Prestige II).</p>
        <p class="small muted">Every prestige also grants a Psyche Seed and lets your other Living use ${esc(L.name)}’s abilities. <a href="#/progression#prestige">More on prestige →</a></p>
      </div>
    </div>
    <h2>In-game appearances</h2>
    <div class="bodies">
      <figure>${img(L.bodyStart, '')}<figcaption>Starting clothes</figcaption></figure>
      <figure>${img(L.bodyAlt, '')}<figcaption>Outfit</figcaption></figure>
      <figure>${img(L.body, '')}<figcaption>Outfit</figcaption></figure>
    </div>
    <p class="small faint">Renders from the game files via hunger-codex.com.</p>`;
}

export function viewLiving(id, tab) {
  const L = living.get(id);
  if (!L) return viewRoster();
  const t = LIVING_TABS.some(([k]) => k === tab) ? tab : 'overview';
  const body = { overview: livingOverview, builds: livingBuilds, professions: livingProfessions, looks: livingLooks }[t](L);
  const isMe = L.id === state.activeLiving;
  return `
  <div class="page wide">
    <section class="lv-hero" style="--c:${L.accent}">
      <div class="lv-hero-bg"></div>
      <div class="lv-hero-text">
        <div class="eyebrow"><a href="#/living">The Living</a> / ${esc(L.role)}</div>
        <h1>${esc(L.name)}</h1>
        <div class="hl-title">${esc(L.title)}</div>
        <div class="lv-abs">${L.abilities.map((a) => `<span class="lv-ab">${img(a.icon, '', 'ab-mini')}${esc(a.name)}</span>`).join('')}</div>
        <div class="hl-actions">
          ${isMe ? '<span class="tag ok big">You’re playing this Living</span>' : `<button class="btn primary" data-act="play-as" data-id="${L.id}">Play as ${esc(L.name)}</button>`}
          <a class="btn ghost" href="#/compare/${L.id}/${L.id === 'gabriel' ? 'eva' : 'gabriel'}">Compare</a>
        </div>
      </div>
      ${img(L.body, L.name, 'lv-hero-body', 'loading="eager"')}
    </section>
    <nav class="tabs" aria-label="${esc(L.name)} guide">${LIVING_TABS.map(([k, name]) => `
      <a href="#/living/${L.id}${k === 'overview' ? '' : `/${k}`}" class="tab ${k === t ? 'active' : ''}" ${k === t ? 'aria-current="page"' : ''}>${esc(name)}</a>`).join('')}
    </nav>
    <div class="tab-body">${t === 'overview' ? patchBox('living', L.id, L.name) : ''}${body}${t === 'builds' ? communityFor(L) : ''}</div>
  </div>`;
}

onClick('play-as', (el) => {
  setActive(el.dataset.id);
  const c = charState();
  toast(`Now playing ${active().name}`);
  if (!c.gathering && !c.crafting) openProfPicker();
  hooks.rerender();
});
onClick('use-pair', (el) => {
  const id = el.dataset.living;
  const [g, cr] = el.dataset.pair.split(',');
  const c = charState(id);
  c.gathering = g; c.crafting = cr;
  for (const pid of [g, cr]) if (!c.levels[pid]) c.levels[pid] = 1;
  save();
  renderChrome();
  hooks.rerender();
  toast(`${living.get(id).name}: ${anyProf(g).name} + ${anyProf(cr).name}`);
});

/* ======================================================================
   Compare two Living
   ====================================================================== */

export function viewCompare(a, b) {
  const A = living.get(a) || active() || G.living[0];
  const B = living.get(b) || G.living.find((l) => l.id !== A.id);
  const pick = (cur, side) => `<select data-change="compare" data-side="${side}">${G.living.map((l) => `<option value="${l.id}" ${l.id === cur.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>`;
  const row = (label, fa, fb) => `<tr><th scope="row">${esc(label)}</th><td>${fa(A)}</td><td>${fb ? fb(B) : fa(B)}</td></tr>`;
  const ab = (slot) => (L) => { const x = L.abilities.find((y) => y.slot === slot); return `<div class="cmp-ab">${img(x.icon, '', 'ab-mini')}<div><strong>${esc(x.name)}</strong><div class="small muted">${esc(x.effect)}</div></div></div>`; };
  return `
  <div class="page wide">
    <div class="eyebrow"><a href="#/living">The Living</a></div>
    <h1>Compare the Living</h1>
    <div class="cmp-head">
      <div class="cmp-who" style="--c:${A.accent}">${img(A.body, A.name, 'cmp-body')}${pick(A, 'a')}</div>
      <div class="cmp-vs">vs</div>
      <div class="cmp-who" style="--c:${B.accent}">${img(B.body, B.name, 'cmp-body')}${pick(B, 'b')}</div>
    </div>
    <div class="table-wrap"><table class="cmp">
      <tbody>
        ${row('Role', (L) => esc(L.role))}
        ${row('Difficulty', (L) => `<span class="diff-${esc(L.difficulty.toLowerCase())}">${esc(L.difficulty)}</span>`)}
        ${TIER_ORDER.map((k) => row(TIER_LABEL[k], (L) => `${tierChip(L.tiers[k][0])} <span class="small muted">${esc(L.tiers[k][1])}</span>`)).join('')}
        ${row('Passive', ab('Passive'))}
        ${row('Tactical (Q)', ab('Tactical'))}
        ${row('Ultimate (E)', ab('Ultimate'))}
        ${row('Strengths', (L) => list(L.strengths.slice(0, 3), 'small'))}
        ${row('Weaknesses', (L) => list(L.weaknesses.slice(0, 3), 'small'))}
        ${row('Best professions', (L) => L.professions.pick.map((id) => esc(anyProf(id).name)).join(' + '))}
        ${row('Partners', (L) => `<span class="small">${esc(L.partners)}</span>`)}
      </tbody>
    </table></div>
    ${A.id === 'eva' && B.id === 'gabriel' || A.id === 'gabriel' && B.id === 'eva' ? `
      <div class="grid-2" style="margin-top:16px">
        <div class="card"><h3>Take Eva for</h3>${list(G.eva.versus.takeEva)}</div>
        <div class="card"><h3>Take Gabriel for</h3>${list(G.eva.versus.takeGabriel)}</div>
      </div>` : ''}
    <div class="callout" style="margin-top:16px">You don’t have to choose forever: prestiging a Living at level 100 lets your other Living use their abilities.</div>
  </div>`;
}

onChange('compare', (el) => {
  const [, , a, b] = location.hash.split('/');
  const cur = { a: a || state.activeLiving, b: b || '' };
  cur[el.dataset.side] = el.value;
  location.hash = `#/compare/${cur.a}/${cur.b}`;
});
