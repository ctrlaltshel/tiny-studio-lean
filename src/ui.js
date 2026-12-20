// HTML views for the timeline and each milestone. Returns strings; app.js wires events.
import {
  MILESTONES, TERMS, GAME_TYPES, AUDIENCES, FEATURES, MOVES, SPEEDS, SIZES_CHAR, HERO_RULES, ENEMY_RULES, ITEM_RULES,
  ITEM_POINTS, DIFFICULTIES, GOALS, GRID, SCREEN, MIN_TAP, PLAYTEST_PICKS, ART, SOUND_CUES, CUT_REASONS, BUDGET_DAYS,
} from './content.js';
import {
  isDone, isUnlocked, isLocked, milestoneIssues, availableTiles, rampCheck, wireframeIssues, wireframeIds, boxLabel, isButton,
  artUnlocked, fixOptions, tileCount, ART_ONLY_FEATURES, featureEditableAfterBuild, selftestLocked,
} from './state.js';
import {
  ENGINES, ENGINE_IDS, engineFit, budget, cardMap, plannedDays, waitingFor, dayBlocks, cutBlocker, SIZE_DAYS, canRunArtBuild, needsEngineWork, soundCardId,
} from './engine.js';
import { playableLevels } from './game.js';

export { ART_ONLY_FEATURES };

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const attrs = (data) => Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
export const btn = (label, act, data = {}, cls = '', extra = '') => `<button type="button" class="btn ${cls}" data-act="${act}"${attrs(data)} ${extra}>${label}</button>`;

function chips(path, options, current, { num = false, disabled = false } = {}) {
  return `<div class="chips" role="group">${options.map((o) => {
    const id = typeof o === 'object' ? o.id : o;
    const name = typeof o === 'object' ? o.name : o;
    const on = String(current) === String(id);
    return `<button type="button" class="chip${on ? ' on' : ''}" aria-pressed="${on}" data-act="set" data-path="${path}" data-value="${esc(id)}"${num ? ' data-num="1"' : ''}${disabled ? ' disabled' : ''}>${esc(cap(name))}</button>`;
  }).join('')}</div>`;
}
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

const termBoxes = (n) => Object.values(TERMS).filter((t) => t.home === n)
  .map((t) => `<p class="term"><b>New word: ${esc(t.word)}.</b> ${esc(t.line)}</p>`).join('');

function section(title, body, cls = '') {
  return `<section class="card ${cls}" data-section><div class="card-head"><h3>${title}</h3>${btn('\u{1F50A}<span class="sr">Read aloud</span>', 'say', {}, 'icon', 'aria-label="Read this part aloud"')}</div>${body}</section>`;
}

// ---------- Header + timeline ----------

export function renderTimeline(p) {
  return `<ol class="timeline" aria-label="Project timeline">${MILESTONES.map((m) => {
    const done = isDone(p, m.n), open = isUnlocked(p, m.n), cur = p.current === m.n;
    return `<li><button type="button" class="ms${done ? ' done' : ''}${cur ? ' current' : ''}" data-act="open" data-n="${m.n}" ${open ? '' : 'disabled'} aria-label="Milestone ${m.n}: ${esc(m.title)}${done ? ', done' : open ? '' : ', locked'}"><span class="num">${done ? '✓' : m.n}</span><span class="lbl">${esc(m.short)}</span></button></li>`;
  }).join('')}</ol>`;
}

// ---------- Milestone panel ----------

export function renderMilestone(p, n, ui) {
  const m = MILESTONES[n - 1];
  const locked = isLocked(p, n) && n <= 6;
  const body = VIEWS[n](p, ui);
  return `<article class="panel" aria-labelledby="ms-title">
    <section class="card intro" data-section>
      <div class="card-head"><div><p class="kicker">Milestone ${n} of 11</p><h2 id="ms-title">${esc(m.title)}</h2></div>${btn('\u{1F50A}<span class="sr">Read aloud</span>', 'say', {}, 'icon', 'aria-label="Read this part aloud"')}</div>
      <p class="learn">${esc(INTROS[n](p))}</p>
      <p class="learn small"><b>You'll learn:</b> ${esc(m.learn)}</p>
      ${termBoxes(n)}
    </section>
    ${locked ? `<p class="banner">\u{1F512} Your greybox is built, so this plan is locked. Changing it now would mean building again.${n === 2 && !p.art.built ? ' Art-only features (sound effects, music) can still change until the art pass.' : ''}</p>` : ''}
    <fieldset class="plain" ${locked && !(n === 2 && !p.art.built) ? 'disabled' : ''}>${body}</fieldset>
    <div data-region="status">${renderStatus(p, n, ui)}</div>
  </article>`;
}

export function renderStatus(p, n, ui) {
  const issues = milestoneIssues(p, n);
  const done = isDone(p, n);
  const flash = ui.flash ? `<p class="flash ${ui.flash.kind || ''}" role="status">${esc(ui.flash.text)}${ui.flash.goto ? ' ' + btn(`Go to Milestone ${ui.flash.goto}`, 'open', { n: ui.flash.goto }, 'link') : ''}</p>` : '';
  if (done) {
    return `${flash}<div class="status ok"><p>✅ Milestone ${n} is done.</p>${n < 11 ? btn(`Go to Milestone ${n + 1} →`, 'open', { n: n + 1 }, 'primary') : ''}</div>`;
  }
  return `${flash}<div class="status">${issues.length ? `<p class="todo-title">To finish this milestone:</p><ul class="todo">${issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : '<p>\u{1F44D} Everything is ready.</p>'}
    ${btn(n === 11 ? '\u{1F680} Launch my game!' : `Finish Milestone ${n}`, 'complete', { n }, 'primary', issues.length ? 'disabled' : '')}</div>`;
}

const INTROS = {
  1: () => 'Every game starts with a big idea. Pick what kind of game you are making, say it in one sentence, and say who it is for.',
  2: () => 'Now sort every feature. Must-haves are things your game can’t ship without. Nice-to-haves are things you’d like if there’s time.',
  3: () => 'An engine does some jobs for you. Compare the three spec sheets with your must-haves. No engine is best: pick the one that fits.',
  4: (p) => `Describe your characters by what they do, not how they look. Looks come later. You need a hero, ${p.idea.type === 'collector' ? 'an enemy' : 'an obstacle'} and a collectible.`,
  5: () => 'List every move your hero can do. Then lay out 3 levels on the grid. Give each a goal and a difficulty. Levels should get harder.',
  6: () => 'Place the score, lives, pause and move buttons on the phone screen as grey boxes. The studio checks for overlaps and buttons too small to tap.',
  7: () => 'Everything you planned is now a task card. Size each card, put them in order, and cut what doesn’t fit in 20 days. Then build!',
  8: () => 'Play your own greybox. It is all grey shapes on purpose. Log what feels wrong. Art stays locked until you log at least one fix.',
  9: () => 'Now the fun look! Pick a palette, build your characters from parts, choose a background and 3 sounds. Art cards spend from the same budget.',
  10: () => 'Three testers play your finished game. Other people find things you can’t see. Read their notes carefully.',
  11: () => 'Spend your last days on fixes, then make your store card and launch. Shipping means choosing what to fix now and what waits.',
};

// ---------- M1 ----------
function m1(p) {
  return section('Game type', `<div class="choice-row">${Object.values(GAME_TYPES).map((t) => `
      <button type="button" class="choice${p.idea.type === t.id ? ' on' : ''}" aria-pressed="${p.idea.type === t.id}" data-act="set" data-path="idea.type" data-value="${t.id}">
        <canvas class="type-thumb" data-thumb="${t.id}" width="120" height="80" aria-hidden="true"></canvas>
        <b>${t.name}</b><span>${esc(t.line)}</span></button>`).join('')}</div>
      <p class="hint">A game type sets limits: runners scroll sideways, collectors are seen from above.</p>`)
  + section('One-line pitch', `<label for="pitch">Say your game in one sentence.</label>
      <input id="pitch" type="text" maxlength="120" data-bind="idea.pitch" value="${esc(p.idea.pitch)}" placeholder="A fox races through the woods to grab every acorn.">`)
  + section('Who is it for?', `<label for="aud">Who will play it?</label>
      <input id="aud" type="text" maxlength="60" data-bind="idea.audience" value="${esc(p.idea.audience)}" placeholder="Kids who like fast games">
      <div class="chips">${AUDIENCES.map((a) => `<button type="button" class="chip${p.idea.audience === a ? ' on' : ''}" data-act="set" data-path="idea.audience" data-value="${esc(a)}">${esc(a)}</button>`).join('')}</div>`);
}

// ---------- M2 ----------
function m2(p) {
  const frozen = (id) => p.board.built && !featureEditableAfterBuild(p, id);
  const engineLocked = (id) => p.board.built && !p.art.built && ART_ONLY_FEATURES.includes(id) && needsEngineWork(p, id);
  const rows = FEATURES.map((f) => `<li class="feature"><div><b>${esc(f.name)}</b><span>${esc(f.line)}</span>${engineLocked(f.id) ? `<span class="small">\u{1F512} ${esc(ENGINES[p.engine.id].name)} needs a “build it yourself” card for this, and the greybox is already built.</span>` : ''}</div>
    ${chips(`features.${f.id}`, [{ id: 'must', name: 'Must-have' }, { id: 'nice', name: 'Nice-to-have' }], p.features[f.id] || '', { disabled: frozen(f.id) })}</li>`).join('');
  const musts = FEATURES.filter((f) => p.features[f.id] === 'must').length;
  return section('Sort the features', `<ul class="features">${rows}</ul>
    <p class="hint">${musts} must-have${musts === 1 ? '' : 's'}. Every must-have makes your scope bigger, and must-haves can never be cut later.</p>`);
}

// ---------- M3 ----------
function m3(p) {
  const musts = FEATURES.filter((f) => p.features[f.id] === 'must');
  const sheets = ENGINE_IDS.map((id) => {
    const e = ENGINES[id];
    const fit = engineFit(p, id);
    const on = p.engine.id === id;
    const niceDays = fit.allDays - fit.mustDays;
    return `<div class="sheet${on ? ' on' : ''}">
      <h4>${e.name}</h4>
      <dl>
        <dt>Built in</dt><dd>${e.builtIn.map(esc).join(', ')}</dd>
        <dt>Missing (adds a card)</dt><dd>${e.missing.length ? e.missing.map((m) => `${esc(m.label)} (+${m.days} day${m.days > 1 ? 's' : ''})`).join(', ') : 'Nothing'}</dd>
        <dt>Setup</dt><dd>${e.setup} day${e.setup > 1 ? 's' : ''}</dd>
        <dt>Build speed</dt><dd>${esc(e.speed)}</dd>
      </dl>
      <p class="fit-title">Against your must-haves:</p>
      <ul class="fit">${musts.map((f) => {
        const miss = fit.mustMissing.find((m) => m.feature === f.id);
        return `<li class="${miss ? 'bad' : 'good'}">${miss ? '✖' : '✔'} ${esc(f.name)}${miss ? ` (build it yourself: +${miss.days} days)` : ''}</li>`;
      }).join('')}
      ${p.idea.type === 'runner' && p.features.jumping !== 'must' && fit.mustMissing.some((m) => m.feature === 'jumping') ? '<li class="bad">✖ Runners need gravity and jumping (+4 days)</li>' : ''}
      </ul>
      <p class="small">${esc(fit.summary)}${niceDays ? ` Your nice-to-haves would add ${niceDays} more day${niceDays > 1 ? 's' : ''}.` : ''}</p>
      <p class="small"><b>Days you pay for sure:</b> ${fit.fixedCost}${e.extraPerCard ? ' + 1 extra day on every card' : ''}</p>
      ${btn(on ? '✔ Picked' : `Pick ${e.name}`, 'set', { path: 'engine.id', value: id }, on ? 'primary' : '')}
    </div>`;
  }).join('');
  const reasons = ['It has my must-haves', 'It is fast to build with', 'It is made for my game type', 'It has everything I might want'];
  return section('Compare the spec sheets', `<div class="sheets">${sheets}</div>`)
    + section('Why this engine?', `<label for="reason">Give your reason.</label>
      <input id="reason" type="text" maxlength="120" data-bind="engine.reason" value="${esc(p.engine.reason)}" placeholder="It has my must-haves and it is fast.">
      <div class="chips">${reasons.map((r) => `<button type="button" class="chip" data-act="set" data-path="engine.reason" data-value="${esc(r)}">${esc(r)}</button>`).join('')}</div>`);
}

// ---------- M4 ----------
function m4(p) {
  const type = p.idea.type || 'runner';
  const c = p.characters;
  const foe = type === 'collector' ? 'Enemy' : 'Obstacle';
  return section('Hero', `<label for="hn">Name</label><input id="hn" type="text" maxlength="20" data-bind="characters.hero.name" value="${esc(c.hero.name)}" placeholder="Pip">
      <p class="field">Speed</p>${chips('characters.hero.speed', SPEEDS, c.hero.speed)}
      <p class="field">Size</p>${chips('characters.hero.size', SIZES_CHAR, c.hero.size)}
      <p class="field">Rule</p>${chips('characters.hero.rule', HERO_RULES, c.hero.rule)}
      <p class="hint">Bigger heroes are easier to see but harder to steer past things.</p>`)
    + section(foe, `<label for="en">Name</label><input id="en" type="text" maxlength="20" data-bind="characters.enemy.name" value="${esc(c.enemy.name)}" placeholder="${type === 'collector' ? 'Grumble the cat' : 'Rolling rock'}">
      <p class="field">Speed</p>${chips('characters.enemy.speed', SPEEDS, c.enemy.speed)}
      <p class="field">Size</p>${chips('characters.enemy.size', SIZES_CHAR, c.enemy.size)}
      <p class="field">Rule</p>${chips('characters.enemy.rule', ENEMY_RULES[type], c.enemy.rule)}`)
    + section('Collectible', `<label for="in">Name</label><input id="in" type="text" maxlength="20" data-bind="characters.item.name" value="${esc(c.item.name)}" placeholder="Acorn">
      <p class="field">Points each</p>${chips('characters.item.points', ITEM_POINTS, c.item.points, { num: true })}
      <p class="field">Rule</p>${chips('characters.item.rule', ITEM_RULES, c.item.rule)}`);
}

// ---------- M5 ----------
function m5(p, ui) {
  const type = p.idea.type || 'runner';
  const moves = MOVES[type].map((m) => {
    const on = m.builtIn || p.moves.includes(m.id);
    const must = m.feature && p.features[m.feature] === 'must';
    const dis = m.builtIn || (m.needsMove && !p.moves.includes(m.needsMove));
    return `<li><button type="button" class="check${on ? ' on' : ''}" aria-pressed="${on}" data-act="move" data-id="${m.id}" ${dis ? 'disabled' : ''}>
      <span class="box">${on ? '✔' : ''}</span><span><b>${esc(m.name)}</b>${m.builtIn ? ' (built into the template)' : ''}${must ? ' <em class="tag must">must-have</em>' : ''}<br><small>${esc(m.line)}${m.needsMove ? ' Needs Jump.' : ''}</small></span></button></li>`;
  }).join('');
  const li = ui.levelTab || 0;
  const lv = p.levels[li];
  const g = GRID[type];
  const tools = availableTiles(p);
  const tool = ui.tileTool && (ui.tileTool === 'erase' || tools.some((t) => t.id === ui.tileTool)) ? ui.tileTool : tools[0].id;
  let cells = '';
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    const code = lv.tiles[`${r},${c}`] || '';
    const start = type === 'collector' && r === 0 && c === 0;
    const label = start ? 'Hero start' : code ? (tools.find((t) => t.id === code) || { name: code }).name : 'Empty';
    cells += `<button type="button" class="cell t-${code || 'e'}${start ? ' start' : ''}" data-act="tile" data-r="${r}" data-c="${c}" aria-label="Row ${r + 1}, column ${c + 1}: ${label}" ${start ? 'disabled' : ''}>${start ? 'H' : TILE_ICON[code] || ''}</button>`;
  }
  const ramp = rampCheck(p);
  return section('Every move', `<p>A complete list of moves is a spec. If it’s not on the list, it’s not in the game.</p><ul class="checks">${moves}</ul>`)
    + section('Lay out 3 levels', `<div class="tabs" role="tablist">${[0, 1, 2].map((i) => `<button type="button" role="tab" class="tab${i === li ? ' on' : ''}" aria-selected="${i === li}" data-act="level-tab" data-i="${i}">Level ${i + 1}<small>${esc(p.levels[i].difficulty || '?')}</small></button>`).join('')}</div>
      <p class="field">Tool</p>
      <div class="chips">${tools.map((t) => `<button type="button" class="chip${tool === t.id ? ' on' : ''}" data-act="tile-tool" data-code="${t.id}">${TILE_ICON[t.id]} ${esc(t.name)}</button>`).join('')}<button type="button" class="chip${tool === 'erase' ? ' on' : ''}" data-act="tile-tool" data-code="erase">✖ Eraser</button></div>
      ${type === 'runner' ? '<p class="hint">Top row is the air, bottom row is the ground. The hero runs left to right; the flag is at the end.</p>' : '<p class="hint">H is where the hero starts. Place one enemy start square.</p>'}
      <div class="grid-scroll"><div class="grid g-${type}" style="grid-template-columns:repeat(${g.cols}, 60px)" data-tool="${tool}">${cells}</div></div>
      <p class="small">${tileCount(lv, 'C')} collectibles, ${tileCount(lv, 'O') + tileCount(lv, 'B') + tileCount(lv, 'W')} obstacles and walls.</p>
      <p class="field">Goal for Level ${li + 1}</p>${chips(`levels.${li}.goal`, GOALS[type], lv.goal)}
      <p class="field">Difficulty for Level ${li + 1}</p>${chips(`levels.${li}.difficulty`, DIFFICULTIES, lv.difficulty)}
      <p class="ramp ${ramp.ok ? 'good' : 'warn'}">${ramp.ok ? '\u{1F4C8} Nice ramp: easy, then medium, then hard, with more obstacles each time.' : `⚠ Difficulty should ramp: Level 1 easy, Level 2 medium, Level 3 hard${ramp.hazardsRamp ? '' : ', with more obstacles each level'}. Testers will notice!`}</p>
      ${btn('▶ Try this level', 'try-level', { i: li }, '')}`);
}
const TILE_ICON = { O: '■', B: '═', C: '●', W: '█', P: '⬢', '': '' };

// ---------- M6 ----------
function m6(p, ui) {
  const issues = wireframeIssues(p);
  const bad = new Set(issues.flatMap((i) => i.ids));
  const sel = ui.selBox && p.wireframe.boxes[ui.selBox] ? ui.selBox : null;
  const boxes = wireframeIds(p).map((id) => {
    const b = p.wireframe.boxes[id];
    const style = `left:${(b.x / SCREEN.w) * 100}%;top:${(b.y / SCREEN.h) * 100}%;width:${(b.w / SCREEN.w) * 100}%;height:${(b.h / SCREEN.h) * 100}%`;
    return `<div class="wbox${bad.has(id) ? ' bad' : ''}${sel === id ? ' sel' : ''}${isButton(id) ? ' isbtn' : ''}" data-box="${id}" style="${style}" role="button" tabindex="0" aria-label="${esc(boxLabel(p, id))} box">${esc(boxLabel(p, id))}</div>`;
  }).join('');
  const b = sel && p.wireframe.boxes[sel];
  const tools = sel ? `<p><b>${esc(boxLabel(p, sel))}</b>: ${Math.round(b.w)} × ${Math.round(b.h)} points${isButton(sel) ? ` (buttons need ${MIN_TAP} or more)` : ''}</p>
      <div class="pad">${btn('⬆', 'wf-nudge', { dx: 0, dy: -10 }, '', 'aria-label="Move up"')}${btn('⬇', 'wf-nudge', { dx: 0, dy: 10 }, '', 'aria-label="Move down"')}${btn('⬅', 'wf-nudge', { dx: -10, dy: 0 }, '', 'aria-label="Move left"')}${btn('➡', 'wf-nudge', { dx: 10, dy: 0 }, '', 'aria-label="Move right"')}</div>
      <div class="pad">${btn('Bigger', 'wf-size', { d: 10 })}${btn('Smaller', 'wf-size', { d: -10 })}${btn('Wider', 'wf-size', { d: 10, axis: 'w' })}${btn('Taller', 'wf-size', { d: 10, axis: 'h' })}</div>`
    : '<p class="hint">Tap a box to pick it, then drag it or use the arrows.</p>';
  return section('Phone screen', `<div class="wf-wrap"><div class="phone" id="phone" style="aspect-ratio:${SCREEN.w}/${SCREEN.h}">${boxes}<div class="phone-play" aria-hidden="true">${p.idea.type === 'collector' ? 'grid' : 'game'}</div></div>
      <div class="wf-tools">${tools}</div></div>`)
    + section('Studio check', issues.length ? `<ul class="issues">${issues.map((i) => `<li>⚠ ${esc(i.text)}</li>`).join('')}</ul>` : '<p class="good">✅ No overlaps and every button is big enough to tap.</p>');
}

// ---------- M7 ----------
export function renderDayRow(p, anim) {
  const blocks = dayBlocks(p);
  return `<div class="days" aria-label="Budget: 20 day blocks">${blocks.map((b, i) => {
    const pending = anim && b.state === 'done' && i >= anim.day;
    const cls = `day k-${b.kind} s-${pending ? 'plan' : b.state}${b.late ? ' late' : ''}${anim && i === anim.day - 1 ? ' now' : ''}`;
    return `<span class="${cls}" title="Day ${i + 1}: ${esc(b.title)}">${i + 1}</span>`;
  }).join('')}</div>
  <p class="legend"><span class="day k-engine s-plan">E</span> engine <span class="day k-grey s-plan">G</span> greybox <span class="day k-art s-plan">A</span> art <span class="day k-fix s-done">F</span> fixes <span class="day k-free">&nbsp;</span> free <span class="day late k-grey s-plan">!</span> late</p>`;
}

function m7(p, ui) {
  const b = budget(p);
  const map = cardMap(b.cards);
  const built = p.board.built;
  const anim = ui.buildAnim && !ui.buildAnim.art ? ui.buildAnim : null;
  const head = `<p class="big-num ${b.fits ? '' : 'over'}">${built ? `Built in ${b.greyDays} days. Art plan: ${b.artDays} days.` : `Plan: ${b.planTotal} of ${BUDGET_DAYS} days`}</p>
    ${renderDayRow(p, anim)}
    ${!built && b.planTotal > BUDGET_DAYS ? `<p class="warn">⚠ Over budget by ${b.planTotal - BUDGET_DAYS} day${b.planTotal - BUDGET_DAYS > 1 ? 's' : ''}. Cut cards or rethink your sizes.</p>` : ''}
    ${b.unsized.length && !built ? `<p class="warn">${b.unsized.length} card${b.unsized.length > 1 ? 's need' : ' needs'} a size.</p>` : ''}`;

  if (built) {
    const shown = anim ? p.board.greyboxLog.filter((e) => e.start <= anim.day) : p.board.greyboxLog;
    const log = shown.map((e) => {
      const cur = anim && anim.day < e.end;
      return `<li class="${e.late ? 'late' : 'ontime'}${cur ? ' building' : ''}"><b>Day ${e.start}${e.end > e.start ? `–${e.end}` : ''}:</b> ${esc(e.title)} ${cur ? '\u{1F528} building…' : e.planned === e.actual ? `✔ took ${e.actual} day${e.actual > 1 ? 's' : ''}, just like you guessed` : e.late ? `⏰ you guessed ${e.planned}, it took ${e.actual}. Late!` : `✔ took ${e.actual}, faster than your guess of ${e.planned}`}</li>`;
    }).join('');
    const late = p.board.greyboxLog.filter((e) => e.late).length;
    return section('Task board', head)
      + section(anim ? 'Building…' : 'Greybox build log', `<ol class="buildlog">${log}</ol>${anim ? '' : `<p>${late ? `${late} card${late > 1 ? 's' : ''} ran late. Big cards are easy to underestimate!` : 'Every card was on time. Great estimating!'}</p>
      <p>Days left for art and fixes: <b>${Math.max(0, BUDGET_DAYS - b.greyDays)}</b>.</p>${btn('▶ Peek at the greybox', 'play', {}, '')}`}`)
      + cutListSection(p, map);
  }

  const rows = p.board.order.map((id, idx) => {
    const c = map[id];
    if (!c) return '';
    const meta = p.board.cards[id];
    const waits = waitingFor(p, c, map);
    const days = plannedDays(c, meta);
    const tag = c.protect === 'must' ? '<em class="tag must">must-have</em>' : c.protect === 'core' ? '<em class="tag core">core</em>' : '';
    const size = `${c.specDays != null ? `<p class="small">\u{1F4CB} The ${esc(ENGINES[p.engine.id] ? ENGINES[p.engine.id].name : 'engine')} spec sheet says about ${c.specDays} day${c.specDays > 1 ? 's' : ''}. You make the estimate.</p>` : ''}${sizeChips(id, c, meta)}`;
    const cutting = ui.cutOpen === id;
    const blocker = cutting ? cutBlocker(p, id) : null;
    const cutUi = cutting ? (blocker
      ? `<p class="flash ${blocker.kind}">${esc(blocker.reason)}</p>${blocker.kind === 'must' ? btn('Change requirements (Milestone 2)', 'open', { n: 2 }, 'primary') : ''}${btn('OK', 'cut-cancel')}`
      : `<p class="small">Why is it going on the cut list?</p><div class="chips">${CUT_REASONS.map((r) => btn(esc(r.name), 'cut', { id, reason: r.id }, 'chip')).join('')}${btn('Keep it', 'cut-cancel', {}, 'chip')}</div>`) : '';
    return `<li class="task g-${c.group}${days == null ? ' unsized' : ''}">
      <div class="task-top"><span class="order">${idx + 1}</span><div class="task-name"><b>${esc(c.title)}</b> ${tag}<br><small>${c.group === 'art' ? 'Art & sound (built in Milestone 9)' : esc(cap(c.group))}${days != null ? ` · ${days} day${days > 1 ? 's' : ''}` : ''}</small></div></div>
      ${waits.length ? `<p class="waits">⏳ Waits for: ${waits.map(esc).join(', ')}</p>` : ''}
      ${c.extra ? '<p class="small">Atlas is slow: +1 day.</p>' : ''}
      ${size}
      <div class="task-actions">${btn('▲', 'order', { id, dir: -1 }, '', `aria-label="Move ${esc(c.title)} earlier"`)}${btn('▼', 'order', { id, dir: 1 }, '', `aria-label="Move ${esc(c.title)} later"`)}${btn('✂ Cut', 'cut-open', { id }, '')}</div>
      ${cutUi}</li>`;
  }).join('');

  return section('Task board', `${head}<p class="hint">S = small (1 day), M = medium (2 days), L = large (3 days). Each card has a true size that you will only find out when it gets built.</p><ol class="tasks">${rows}</ol>`)
    + cutListSection(p, map)
    + section('Build the greybox', `<p>When every card is sized and the plan fits in ${BUDGET_DAYS} days, the studio builds the greybox one day at a time.</p>${btn('\u{1F528} Build the greybox', 'build', {}, 'primary', b.unsized.length || b.planTotal > BUDGET_DAYS ? 'disabled' : '')}`);
}

function sizeChips(id, c, meta) {
  return `<div class="sizes" role="group" aria-label="Size">${Object.keys(SIZE_DAYS).map((s) => `<button type="button" class="chip size${meta.size === s ? ' on' : ''}" aria-pressed="${meta.size === s}" data-act="size" data-id="${id}" data-size="${s}">${s}<small>${SIZE_DAYS[s] + c.extra}d</small></button>`).join('')}</div>`;
}

function cutListSection(p, map) {
  const cut = Object.entries(p.board.cards).filter(([id, m]) => m.cut && map[id]);
  const reasonName = (r) => (r === 'cascade' ? 'Needs a card that was cut' : (CUT_REASONS.find((x) => x.id === r) || { name: r }).name);
  return section('Cut list: “Not this version”', cut.length
    ? `<ul class="cutlist">${cut.map(([id, m]) => `<li><div><b>${esc(map[id].title)}</b><br><small>${esc(reasonName(m.cutReason))}</small></div>${p.board.built && !map[id].art ? '' : btn('Bring back', 'restore', { id })}</li>`).join('')}</ul>`
    : '<p class="hint">Nothing cut yet. Cut cards are really gone from the game.</p>');
}

// ---------- M8 ----------
function m8(p, ui) {
  const notes = p.selftest.notes;
  const type = p.idea.type;
  const picks = PLAYTEST_PICKS.filter((x) => !x.type || x.type === type);
  const pick = ui.ptPick || null;
  const fixes = notes.filter((n) => n.fix).length;
  const closed = selftestLocked(p);
  return section('Play your greybox', `<p>Everything is grey shapes. That is on purpose: test if it’s fun before spending days on looks.</p>
      ${btn('▶ Play my greybox', 'play', {}, 'primary')}<p class="small">Times played: ${p.selftest.plays}</p>`)
    + (closed ? `<p class="banner">\u{1F512} The art pass is built on top of this playtest, so the log is closed. New problems go to the outside testers in Milestone 10, and fixes then cost days.</p>` : '')
    + section('What feels wrong?', `<fieldset class="plain"${closed ? ' disabled' : ''}><div class="chips">${picks.map((x) => `<button type="button" class="chip${pick === x.id ? ' on' : ''}" data-act="pt-pick" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div>
      ${pick ? `<p class="small">The fix: ${esc(picks.find((x) => x.id === pick).fix)}.</p>` : ''}
      <label for="ptnote">Note (optional)</label><textarea id="ptnote" maxlength="140" rows="2" placeholder="The second jump is too far.">${esc(ui.ptNote || '')}</textarea>
      <div class="row">${btn('\u{1F527} Log it and fix it', 'pt-log', { fix: 1 }, 'primary', pick ? '' : 'disabled')}${btn('Log it, skip the fix', 'pt-log', { fix: 0 }, '', pick ? '' : 'disabled')}</div>
      <p class="hint">Fixing now is cheap: no days from the budget. Skipped problems may show up again with testers.</p></fieldset>`)
    + section('Playtest log', notes.length ? `<ul class="notes">${notes.map((n) => `<li class="${n.fix ? 'fix' : 'skip'}"><b>${esc((PLAYTEST_PICKS.find((x) => x.id === n.pick) || {}).name || n.pick)}</b>${n.note ? `: ${esc(n.note)}` : ''} <em>${n.fix ? '\u{1F527} fixing' : '⏭ skipped'}</em></li>`).join('')}</ul>` : '<p class="hint">No notes yet.</p>')
    + `<p class="banner ${fixes ? 'good' : ''}">${fixes ? `\u{1F513} ${fixes} fix${fixes > 1 ? 'es' : ''} logged. Art can unlock when you finish this milestone.` : '\u{1F512} Art is locked until you log at least one fix.'}</p>`;
}

// ---------- M9 ----------
function swatches(path, colors, current) {
  return `<div class="chips">${colors.map((c, i) => `<button type="button" class="swatch${String(current) === String(i) ? ' on' : ''}" style="background:${c}" aria-label="Color ${i + 1}" aria-pressed="${String(current) === String(i)}" data-act="set" data-path="${path}" data-value="${i}" data-num="1"></button>`).join('')}</div>`;
}
function m9(p, ui) {
  if (!artUnlocked(p)) return '<p class="banner">\u{1F512} Art is locked until you log at least one fix in your self-playtest.</p>';
  const a = p.art;
  const pal = (ART.palettes.find((x) => x.id === a.palette) || ART.palettes[0]).colors;
  const foe = p.idea.type === 'collector' ? 'Enemy' : 'Obstacle';
  const parts = (who) => `<p class="field">Body</p>${chips(`art.${who}.body`, ART.bodies, a[who].body)}
      <p class="field">Eyes</p>${chips(`art.${who}.eyes`, ART.eyes, a[who].eyes)}
      <p class="field">Color</p>${swatches(`art.${who}.color`, pal, a[who].color)}
      <p class="field">Accessory</p>${chips(`art.${who}.accessory`, ART.accessories, a[who].accessory)}`;
  const b = budget(p);
  const map = cardMap(b.cards);
  const artCards = b.cards.filter((c) => c.art);
  const anim = ui.buildAnim;
  const artList = artCards.map((c) => {
    const m = p.board.cards[c.id];
    const log = p.board.artLog.find((e) => e.id === c.id);
    const cutting = ui.cutOpen === c.id;
    const blocker = cutting ? cutBlocker(p, c.id) : null;
    const days = plannedDays(c, m);
    return `<li class="${m.cut ? 'is-cut' : ''}"><div><b>${esc(c.title)}</b><br><small>${m.cut ? 'Cut: stays grey / silent' : log ? (log.late ? `⏰ guessed ${log.planned}, took ${log.actual}` : `✔ took ${log.actual} day${log.actual > 1 ? 's' : ''}`) : days == null ? 'Needs a size' : `${days} day plan`}</small></div>
      ${a.built ? '' : m.cut ? btn('Bring back', 'restore', { id: c.id }) : btn('✂ Cut', 'cut-open', { id: c.id })}
      ${!a.built && !m.cut && days == null ? sizeChips(c.id, c, m) : ''}
      ${cutting ? (blocker ? `<p class="flash ${blocker.kind}">${esc(blocker.reason)}</p>${blocker.kind === 'must' ? btn('Change requirements (Milestone 2)', 'open', { n: 2 }, 'primary') : ''}${btn('OK', 'cut-cancel')}` : `<div class="chips">${CUT_REASONS.map((r) => btn(esc(r.name), 'cut', { id: c.id, reason: r.id }, 'chip')).join('')}${btn('Keep it', 'cut-cancel', {}, 'chip')}</div>`) : ''}</li>`;
  }).join('');
  const left = BUDGET_DAYS - b.greyDays - b.artDays - b.fixUsed;
  const canArt = canRunArtBuild(p);
  return section('Palette', `<div class="chips">${ART.palettes.map((x) => `<button type="button" class="chip pal${a.palette === x.id ? ' on' : ''}" data-act="set" data-path="art.palette" data-value="${x.id}">${x.colors.map((c) => `<i style="background:${c}"></i>`).join('')}${esc(x.name)}</button>`).join('')}</div>`)
    + section('Hero parts', parts('hero'))
    + section(`${foe} parts`, parts('enemy'))
    + section('Collectible', `<p class="field">Shape</p>${chips('art.item.shape', ART.itemShapes, a.item.shape)}<p class="field">Color</p>${swatches('art.item.color', pal, a.item.color)}`)
    + section('Background', chips('art.background', ART.backgrounds, a.background))
    + section('3 sound cues', Object.entries(SOUND_CUES).map(([k, cue]) => `<p class="field">${esc(cue.name)}${(p.board.cards[soundCardId(k)] || {}).cut ? ' (cut: stays silent)' : ''}</p><div class="chips">${cue.presets.map((s) => `<button type="button" class="chip${a.sounds[k] === s ? ' on' : ''}" data-act="sound" data-cue="${k}" data-value="${s}">▶ ${cap(s)}</button>`).join('')}</div>`).join(''))
    + section('Before and after', `<div class="ba"><figure><canvas id="before" width="360" height="560" aria-label="Greybox version"></canvas><figcaption>Before: greybox</figcaption></figure><figure><canvas id="after" width="360" height="560" aria-label="Art version"></canvas><figcaption>After: art pass</figcaption></figure></div>
      <p class="hint">Same game, two looks. The studio waited so the art went on things that won’t change.</p>`)
    + section('Art cards and budget', `${renderDayRow(p, anim && anim.art ? anim : null)}<p>${a.built ? `Art pass done. ${Math.max(0, BUDGET_DAYS - b.used)} day${BUDGET_DAYS - b.used === 1 ? '' : 's'} left for fixes.` : left >= 0 ? `After art you’ll have ${left} day${left === 1 ? '' : 's'} left.` : `⚠ Your art plan is ${-left} day${-left > 1 ? 's' : ''} over the ${BUDGET_DAYS}-day budget. Cut some art cards so it fits.`}</p>
      ${!a.built && !canArt.ok ? `<p class="warn">${esc(canArt.reason)}</p>` : ''}
      <ul class="cutlist">${artList}</ul>${a.built ? btn('▶ Play with art', 'play', {}, '') : btn('\u{1F3A8} Run the art pass', 'art-build', {}, 'primary', milestoneIssues(p, 9).length > 1 || !canArt.ok ? 'disabled' : '')}`);
}

// ---------- M10 ----------
function m10(p) {
  const testers = p.outside.notes;
  if (!testers) return section('Send it to testers', `<p>Three kids will play your finished build: Maya, Leo and Ava.</p>${btn('\u{1F46D} Send to 3 testers', 'testers', {}, 'primary')}`);
  return testers.map((t) => section(`${esc(t.name)}, ${t.age}`, `<p class="small"><span class="face" style="background:${t.face}" aria-hidden="true"></span>${esc(t.name)} ${esc(t.likes)}. <span aria-label="${t.stars} stars">${'★'.repeat(t.stars)}${'☆'.repeat(5 - t.stars)}</span></p>
      <ul class="notes">${t.notes.map((n) => `<li class="${n.kind}">${n.kind === 'good' ? '\u{1F44D}' : '⚠'} “${esc(n.text)}”${n.fix ? ` <small>(fix: ${esc(n.fix.label)}, ${n.fix.days} day${n.fix.days > 1 ? 's' : ''})</small>` : ''}</li>`).join('')}</ul>`)).join('')
    + section('Try it yourself', btn('▶ Play the finished build', 'play', {}, ''));
}

// ---------- M11 ----------
function m11(p, ui) {
  const b = budget(p);
  const opts = fixOptions(p);
  const noFix = (p.outside.notes || []).flatMap((t) => t.notes).filter((n) => n.kind === 'problem' && !n.fix);
  const chosen = new Set(p.launch.fixes.map((f) => f.id));
  return section('Fix what matters', `${renderDayRow(p)}<p>Days left: <b>${b.left}</b>${b.used > BUDGET_DAYS ? ` (you are ${b.used - BUDGET_DAYS} day${b.used - BUDGET_DAYS > 1 ? 's' : ''} late already)` : ''}.</p>
      ${opts.length ? `<ul class="fixes">${opts.map((n) => `<li><button type="button" class="check${chosen.has(n.id) ? ' on' : ''}" aria-pressed="${chosen.has(n.id)}" data-act="fix" data-id="${n.id}" ${p.launch.launched ? 'disabled' : ''}><span class="box">${chosen.has(n.id) ? '✔' : ''}</span><span><b>${esc(n.fix.label)}</b> (${n.fix.days} day${n.fix.days > 1 ? 's' : ''})<br><small>“${esc(n.text)}”</small></span></button></li>`).join('')}</ul>` : '<p>No fixes to pick. Nice work!</p>'}
      ${noFix.length ? `<p class="field">Saved for an update</p><ul class="notes">${noFix.map((n) => `<li>\u{1F4E6} “${esc(n.text)}”</li>`).join('')}</ul>` : ''}`)
    + section('Store card', `<div class="store">
      <img id="shot" alt="Screenshot of your game" width="180" height="280">
      <div class="store-info">
        <label for="sname">Game name</label><input id="sname" type="text" maxlength="30" data-bind="launch.name" value="${esc(p.launch.name)}" placeholder="Pip's Big Run">
        <label for="spitch">Pitch</label><textarea id="spitch" rows="2" maxlength="120" data-bind="launch.pitch">${esc(p.launch.pitch)}</textarea>
        <p class="small">${esc(storeFacts(p))}</p>
      </div></div>
      ${btn('▶ Play Final Game', 'play', {}, 'primary')}${btn('\u{1F4F8} New screenshot', 'shot', {}, '')}`)
    + (p.launch.launched ? `<p class="banner good celebrate">\u{1F389} ${esc(p.launch.name)} is launched! You took a game from idea to launch like a real studio.</p>${btn('Start a new project', 'reset', {}, '')}` : '');
}

function storeFacts(p) {
  const b = budget(p);
  const levels = playableLevels(p).length; // same list the game plays
  return `${p.idea.type === 'collector' ? 'Collector' : 'Runner'} · ${levels} level${levels === 1 ? '' : 's'} · for ${p.idea.audience || 'everyone'} · made with ${ENGINES[p.engine.id] ? ENGINES[p.engine.id].name : '?'} in ${b.used} days`;
}

const VIEWS = { 1: m1, 2: m2, 3: m3, 4: m4, 5: m5, 6: m6, 7: m7, 8: m8, 9: m9, 10: m10, 11: m11 };
