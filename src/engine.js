// Engines, task cards, budget, dependencies, cut list and the day-by-day build.
// Pure functions over a project object (see state.js createProject).
import { BUDGET_DAYS, MOVES, FEATURES, SOUND_CUES } from './content.js';

export const SIZE_DAYS = { S: 1, M: 2, L: 3 };

export const ENGINES = {
  sparkplug: {
    id: 'sparkplug',
    name: 'Sparkplug',
    builtIn: ['Side view', 'Gravity', 'Jumping', 'Scrolling'],
    missing: [
      { feature: 'twoPlayers', days: 3, label: '2 players' },
      { feature: 'saving', days: 2, label: 'Saving' },
      { feature: 'tenLevels', days: 2, label: 'More than 5 levels' },
    ],
    setup: 1,
    extraPerCard: 0,
    speed: 'Fast: cards cost as sized',
    bestFor: 'runner',
  },
  blockyard: {
    id: 'blockyard',
    name: 'Blockyard',
    builtIn: ['Top-down grid', 'Collecting', 'Level editor', '2 players on one device'],
    missing: [
      { feature: 'jumping', days: 4, label: 'Gravity and jumping' },
      { feature: 'music', days: 1, label: 'Music' },
    ],
    setup: 1,
    extraPerCard: 0,
    speed: 'Fast: cards cost as sized',
    bestFor: 'collector',
  },
  atlas: {
    id: 'atlas',
    name: 'Atlas',
    builtIn: ['Everything: any view', '2 players', 'Music', 'Saving', '20 levels'],
    missing: [],
    setup: 3,
    extraPerCard: 1,
    speed: 'Slow: every card costs 1 extra day',
    bestFor: 'any',
  },
};

export const ENGINE_IDS = Object.keys(ENGINES);

const featureName = (id) => (FEATURES.find((f) => f.id === id) || { name: id }).name;

/** Compare an engine against the kid's requirements. */
export function engineFit(project, engineId) {
  const eng = ENGINES[engineId];
  const type = project.idea.type;
  const missing = eng.missing
    .filter((m) => project.features[m.feature] || (m.feature === 'jumping' && type === 'runner'))
    .map((m) => ({
      ...m,
      must: project.features[m.feature] === 'must' || (m.feature === 'jumping' && type === 'runner'),
    }));
  const mustMissing = missing.filter((m) => m.must);
  const mustDays = mustMissing.reduce((s, m) => s + m.days, 0);
  const typeFit = eng.bestFor === 'any' || eng.bestFor === type;
  const musts = FEATURES.filter((f) => project.features[f.id] === 'must').map((f) => f.id);
  const covered = musts.filter((f) => !mustMissing.some((m) => m.feature === f));
  return {
    engine: eng,
    missing,
    mustMissing,
    covered,
    mustDays,
    allDays: missing.reduce((s, m) => s + m.days, 0),
    typeFit,
    // Fixed cost you pay for sure: setup plus build-it-yourself cards for must-haves.
    fixedCost: eng.setup + mustDays,
    summary: summarizeFit(eng, mustMissing, typeFit, type),
  };
}

function summarizeFit(eng, mustMissing, typeFit, type) {
  if (eng.id === 'atlas') return 'Has everything, but setup is 3 days and every card costs 1 extra day.';
  const parts = [];
  if (!typeFit) parts.push(`Made for ${eng.bestFor} games, not ${type} games.`);
  if (mustMissing.length) parts.push(`Missing must-haves: ${mustMissing.map((m) => `${m.label} (+${m.days} days)`).join(', ')}.`);
  else parts.push('Covers all your must-haves.');
  return parts.join(' ');
}

// ---------- Cards ----------

function levelTileCount(level) {
  return Object.values(level.tiles || {}).filter(Boolean).length;
}
export function levelTrueSize(level) {
  const n = levelTileCount(level);
  return n <= 6 ? 1 : n <= 11 ? 2 : 3;
}

const isMust = (p, f) => p.features[f] === 'must';

/**
 * Build the full list of task cards from milestones 3-6 (+ art cards for milestone 9).
 * Each card: { id, title, group, trueSize, specDays?, deps[], needs[], art?, protect?, why? }
 *  - every card is sized S/M/L by the kid; trueSize is what the build reveals (spec-sheet days for engine cards)
 *  - deps: must be built before (ordering)
 *  - needs: hard link: if a needed card is cut, this card is cut too
 */
export function buildCards(project) {
  const type = project.idea.type || 'runner';
  const eng = ENGINES[project.engine.id] || ENGINES.sparkplug;
  const cards = [];
  const add = (c) => cards.push({ deps: [], needs: [], protect: null, ...c });

  // Engine cards are sized by the kid like every other card. The spec sheet days are the true size the build reveals.
  add({ id: 'setup', title: `Set up ${eng.name}`, group: 'engine', specDays: eng.setup, trueSize: eng.setup, protect: 'core', line: `Get the engine ready. The spec sheet says ${eng.setup} day${eng.setup > 1 ? 's' : ''}.` });

  const fit = engineFit(project, eng.id);
  for (const m of fit.missing) {
    const core = m.feature === 'jumping' && type === 'runner';
    add({
      id: `byo-${m.feature}`,
      title: `Build ${m.label.toLowerCase()} yourself`,
      group: 'engine',
      specDays: m.days,
      trueSize: m.days,
      deps: ['setup'],
      feature: m.feature,
      protect: core ? 'core' : isMust(project, m.feature) ? 'must' : null,
      line: `${eng.name} is missing ${m.label.toLowerCase()}, so you build it. The spec sheet says ${m.days} days.`,
    });
  }
  const byo = (f) => (cards.some((c) => c.id === `byo-${f}`) ? [`byo-${f}`] : []);

  // Characters (milestone 4)
  const ch = project.characters;
  add({ id: 'hero', title: `Hero: ${ch.hero.name || 'Hero'}`, group: 'character', trueSize: 1, deps: ['setup', ...byo('jumping').filter(() => type === 'runner')], protect: 'core' });
  const enemyRule = ch.enemy.rule;
  add({ id: 'enemy', title: `${type === 'runner' ? 'Obstacle' : 'Enemy'}: ${ch.enemy.name || 'Enemy'}`, group: 'character', trueSize: enemyRule === 'chase' || enemyRule === 'bounce' ? 2 : 1, deps: ['setup'] });
  // In a collector, grabbing items is the whole game, so the collectible is core there.
  add({ id: 'item', title: `Collectible: ${ch.item.name || 'Treasure'}`, group: 'character', trueSize: ch.item.rule === 'life' ? 2 : 1, deps: ['setup'], protect: type === 'collector' ? 'core' : null });
  if (project.features.powerups) {
    add({ id: 'powerup', title: 'Power-up: shield', group: 'character', trueSize: 2, deps: ['setup'], feature: 'powerups', protect: isMust(project, 'powerups') ? 'must' : null });
  }

  // Moves (milestone 5)
  const moveDefs = MOVES[type];
  const moveIds = [];
  for (const id of project.moves) {
    const def = moveDefs.find((m) => m.id === id);
    if (!def || def.builtIn) continue;
    const needs = [];
    if (id === 'jump') needs.push(...byo('jumping'));
    if (def.needsMove && project.moves.includes(def.needsMove)) needs.push(def.needsMove);
    add({
      id,
      title: `Move: ${def.name}`,
      group: 'move',
      trueSize: id === 'double' ? 2 : 1,
      deps: ['setup', 'hero', ...needs],
      needs,
      feature: def.feature,
      protect: def.feature && isMust(project, def.feature) ? 'must' : null,
    });
    moveIds.push(id);
  }

  // Levels (milestone 5)
  project.levels.forEach((lv, i) => {
    add({
      id: `level${i + 1}`,
      title: `Level ${i + 1}${lv.difficulty ? ` (${lv.difficulty})` : ''}`,
      group: 'level',
      trueSize: levelTrueSize(lv),
      deps: ['hero', 'enemy', 'item', ...moveIds],
      line: 'Levels wait on moves, so you know what the hero can do.',
    });
  });
  if (project.features.tenLevels) {
    add({ id: 'bonusLevels', title: 'Levels 4 to 10 (remixes)', group: 'level', trueSize: 3, deps: ['level1', 'level2', 'level3', ...byo('tenLevels')], needs: byo('tenLevels'), feature: 'tenLevels', protect: isMust(project, 'tenLevels') ? 'must' : null });
  }
  if (project.features.twoPlayers && byo('twoPlayers').length) {
    // On Sparkplug 2 players is a build-it-yourself card (above). Elsewhere it is built in.
  }

  // UI (milestone 6)
  add({ id: 'ui-score', title: 'Score display', group: 'ui', trueSize: 1, deps: ['setup'] });
  add({ id: 'ui-lives', title: 'Lives display', group: 'ui', trueSize: 1, deps: ['setup'] });
  add({ id: 'ui-pause', title: 'Pause button', group: 'ui', trueSize: 1, deps: ['setup'] });
  add({ id: 'ui-buttons', title: 'Move buttons', group: 'ui', trueSize: 1, deps: ['setup', ...moveIds], protect: 'core' });

  // Art and sound (milestone 9) - wait on the self-playtest
  const artProtect = (f) => (f && isMust(project, f) ? 'must' : null);
  add({ id: 'art-hero', title: 'Hero art', group: 'art', art: true, trueSize: 1, deps: ['hero'], needs: ['hero'] });
  add({ id: 'art-enemy', title: `${type === 'runner' ? 'Obstacle' : 'Enemy'} art`, group: 'art', art: true, trueSize: 1, deps: ['enemy'], needs: ['enemy'] });
  add({ id: 'art-item', title: 'Collectible art', group: 'art', art: true, trueSize: 1, deps: ['item'], needs: ['item'] });
  add({ id: 'art-bg', title: 'Background', group: 'art', art: true, trueSize: 1, deps: [] });
  // Each of the 3 sound cues is its own card, so the kid sizes and cuts them one by one.
  for (const [cue, def] of Object.entries(SOUND_CUES)) {
    add({ id: soundCardId(cue), title: `Sound: ${def.name.toLowerCase()}`, group: 'art', art: true, trueSize: 1, deps: [], feature: 'sfx', cue, protect: artProtect('sfx') });
  }
  if (project.features.music) {
    add({ id: 'art-music', title: 'Music track', group: 'art', art: true, trueSize: 1, deps: byo('music'), needs: byo('music'), feature: 'music', protect: artProtect('music') });
  }

  // Engine build speed: every card except setup gets the engine's extra day.
  for (const c of cards) c.extra = c.id === 'setup' ? 0 : eng.extraPerCard;
  return cards;
}

export const soundCardId = (cue) => `art-sound-${cue}`;
export const SOUND_CARD_IDS = Object.keys(SOUND_CUES).map(soundCardId);

/** The size a careful kid reads off a spec sheet: 1 day = S, 2 = M, 3 or more = L. */
export const sizeForDays = (d) => (d >= 3 ? 'L' : d === 2 ? 'M' : 'S');

/**
 * Is a requirement really in the built game? Built into the engine, or its build-it-yourself card is in Done.
 * A feature added after the greybox was built never gets its engine card, so it stays out.
 */
export function featureBuilt(project, feature, done = doneCards(project)) {
  if (!project.features[feature]) return false;
  const eng = ENGINES[project.engine.id];
  if (!eng) return false;
  if (eng.missing.some((m) => m.feature === feature)) return done.has(`byo-${feature}`);
  return true;
}
/** Does this feature need build-it-yourself engine work on the picked engine? */
export const needsEngineWork = (project, feature) => !!(ENGINES[project.engine.id] && ENGINES[project.engine.id].missing.some((m) => m.feature === feature));

export function cardMap(cards) {
  return Object.fromEntries(cards.map((c) => [c.id, c]));
}

/** Days a card is planned to take (kid's size) or null if unsized. */
export function plannedDays(card, meta) {
  const d = SIZE_DAYS[meta && meta.size];
  return d ? d + card.extra : null;
}
export function actualDays(card) {
  return card.trueSize + card.extra;
}

export function cardMeta(project, id) {
  if (!project.board.cards[id]) project.board.cards[id] = { size: null, cut: false, cutReason: null };
  return project.board.cards[id];
}

/** Bring board meta + order in line with the current plan. Mutates project.board. */
export function syncBoard(project) {
  const cards = buildCards(project);
  const map = cardMap(cards);
  const board = project.board;
  for (const c of cards) {
    const m = cardMeta(project, c.id);
    if (m.cut && c.protect) { m.cut = false; m.cutReason = null; }
  }
  // cascade: needs on cut cards
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of cards) {
      const m = board.cards[c.id];
      if (m.cut) continue;
      if (c.needs.some((n) => board.cards[n] && board.cards[n].cut)) {
        m.cut = true; m.cutReason = 'cascade'; changed = true;
      }
    }
  }
  // order: keep known, live, uncut ids; insert missing ones at a valid place
  const live = (id) => map[id] && !board.cards[id].cut;
  let order = board.order.filter((id, i, a) => live(id) && a.indexOf(id) === i);
  for (const c of cards) if (live(c.id) && !order.includes(c.id)) order = insertValid(order, c.id, map);
  if (!validOrder(order, map).ok) order = defaultOrder(cards.filter((c) => live(c.id)));
  board.order = order;
  return cards;
}

function defaultOrder(cards) {
  const map = cardMap(cards);
  const out = [];
  const visit = (c, stack = new Set()) => {
    if (out.includes(c.id) || stack.has(c.id)) return;
    stack.add(c.id);
    for (const d of c.deps) if (map[d]) visit(map[d], stack);
    out.push(c.id);
  };
  cards.filter((c) => !c.art).forEach((c) => visit(c));
  cards.filter((c) => c.art).forEach((c) => visit(c));
  return out;
}

function insertValid(order, id, map) {
  const card = map[id];
  let idx;
  if (card.art) idx = order.length;
  else {
    const firstArt = order.findIndex((o) => map[o] && map[o].art);
    idx = firstArt === -1 ? order.length : firstArt;
  }
  const next = [...order];
  next.splice(idx, 0, id);
  if (validOrder(next, map).ok) return next;
  return defaultOrder([...order, id].map((o) => map[o]).filter(Boolean));
}

/** Check that no card comes before something it waits for. */
export function validOrder(order, map) {
  const pos = Object.fromEntries(order.map((id, i) => [id, i]));
  let seenArt = false;
  for (let i = 0; i < order.length; i++) {
    const c = map[order[i]];
    if (!c) continue;
    if (c.art) seenArt = true;
    else if (seenArt) {
      return { ok: false, reason: `"${c.title}" can't go after art. All art waits for the self-playtest, so art comes after the greybox.` };
    }
    for (const d of c.deps) {
      if (pos[d] != null && pos[d] > i) {
        return { ok: false, reason: `"${c.title}" waits for "${map[d].title}". It can't be built before the thing it depends on.` };
      }
    }
  }
  return { ok: true };
}

/** Move a card up (-1) or down (+1) in the build order. Refuses orders that break a dependency. */
export function moveCard(project, id, dir) {
  const cards = syncBoard(project);
  const map = cardMap(cards);
  const order = project.board.order;
  const i = order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return { ok: false, reason: 'It can’t move any further that way.' };
  const next = [...order];
  [next[i], next[j]] = [next[j], next[i]];
  const v = validOrder(next, map);
  if (!v.ok) return v;
  project.board.order = next;
  return { ok: true };
}

/** What a card is waiting for (titles), for the board label. */
export function waitingFor(project, card, map) {
  const out = card.deps.filter((d) => map[d] && !project.board.cards[d].cut).map((d) => map[d].title);
  if (card.art) out.unshift('Self-playtest (Milestone 8)');
  return out;
}

function dependents(cards, id, project) {
  // all cards that hard-need id, transitively
  const out = new Set();
  const walk = (x) => {
    for (const c of cards) {
      if (c.needs.includes(x) && !out.has(c.id) && !project.board.cards[c.id].cut) { out.add(c.id); walk(c.id); }
    }
  };
  walk(id);
  return [...out];
}

/** Explain why a card can't be cut, or null if it can. */
export function cutBlocker(project, id) {
  const cards = syncBoard(project);
  const map = cardMap(cards);
  const c = map[id];
  if (!c) return { kind: 'missing', reason: 'That card is not on the board.' };
  if (c.protect === 'must') return { kind: 'must', reason: `"${c.title}" is a must-have. To cut it, go back to Milestone 2 and change your requirements first.` };
  if (c.protect === 'core') return { kind: 'core', reason: `"${c.title}" is the core of your game. Without it there is no game to play.` };
  if (c.group === 'level') {
    const liveLevels = cards.filter((x) => /^level\d$/.test(x.id) && !project.board.cards[x.id].cut);
    if (/^level\d$/.test(id) && liveLevels.length <= 1) return { kind: 'core', reason: 'Your game needs at least one level.' };
  }
  for (const d of dependents(cards, id, project)) {
    if (map[d].protect) return { kind: map[d].protect, reason: `"${map[d].title}" needs this card, and it is a ${map[d].protect === 'must' ? 'must-have. Change your requirements in Milestone 2 first' : 'core card'}.` };
  }
  return null;
}

export function cutCard(project, id, reason) {
  if (project.board.built && !buildCards(project).find((c) => c.id === id)?.art) {
    return { ok: false, reason: 'The greybox is already built. Only art cards can be cut now.' };
  }
  const block = cutBlocker(project, id);
  if (block) return { ok: false, reason: block.reason, kind: block.kind };
  if (!reason) return { ok: false, reason: 'Pick a reason for the cut list.' };
  const cards = buildCards(project);
  const cascaded = dependents(cards, id, project);
  const m = cardMeta(project, id);
  m.cut = true; m.cutReason = reason;
  for (const d of cascaded) { const dm = cardMeta(project, d); dm.cut = true; dm.cutReason = 'cascade'; }
  syncBoard(project);
  return { ok: true, cascaded };
}

export function restoreCard(project, id) {
  const cards = buildCards(project);
  const c = cards.find((x) => x.id === id);
  if (!c) return { ok: false, reason: 'That card is not on the board.' };
  if (project.board.built && !c.art) return { ok: false, reason: 'The greybox is already built.' };
  const blocked = c.needs.find((n) => project.board.cards[n] && project.board.cards[n].cut);
  if (blocked) return { ok: false, reason: `Bring back "${cards.find((x) => x.id === blocked).title}" first. This card needs it.` };
  const m = cardMeta(project, id);
  m.cut = false; m.cutReason = null;
  syncBoard(project);
  return { ok: true };
}

export function setSize(project, id, size) {
  if (!SIZE_DAYS[size]) return { ok: false, reason: 'Sizes are S, M or L.' };
  const c = buildCards(project).find((x) => x.id === id);
  if (!c) return { ok: false, reason: 'That card is not on the board.' };
  cardMeta(project, id).size = size;
  return { ok: true };
}

/** Budget summary from the plan (kid estimates) and from what was really built. */
export function budget(project) {
  const cards = syncBoard(project);
  const live = cards.filter((c) => !project.board.cards[c.id].cut);
  const unsized = live.filter((c) => plannedDays(c, project.board.cards[c.id]) == null);
  const sum = (list, f) => list.reduce((s, c) => s + (f(c) || 0), 0);
  const planGrey = sum(live.filter((c) => !c.art), (c) => plannedDays(c, project.board.cards[c.id]));
  const planArt = sum(live.filter((c) => c.art), (c) => plannedDays(c, project.board.cards[c.id]));
  const greyUsed = sum(project.board.greyboxLog, (e) => e.actual);
  const artUsed = sum(project.board.artLog, (e) => e.actual);
  const fixUsed = (project.launch.fixes || []).reduce((s, f) => s + f.days, 0);
  const greyDays = project.board.built ? greyUsed : planGrey;
  const artDays = project.art.built ? artUsed : planArt;
  const total = greyDays + artDays + fixUsed;
  const used = greyUsed + artUsed + fixUsed;
  return {
    cards, live, unsized,
    planGrey, planArt, planTotal: planGrey + planArt,
    greyDays, artDays, fixUsed, total, used,
    left: Math.max(0, BUDGET_DAYS - used),
    leftAfterPlan: BUDGET_DAYS - total,
    over: Math.max(0, total - BUDGET_DAYS),
    fits: total <= BUDGET_DAYS,
  };
}

export function canStartBuild(project) {
  const b = budget(project);
  if (b.unsized.length) return { ok: false, reason: `Size every card first. ${b.unsized.length} card${b.unsized.length > 1 ? 's' : ''} still need${b.unsized.length > 1 ? '' : 's'} a size.` };
  if (b.planTotal > BUDGET_DAYS) return { ok: false, reason: `Your plan needs ${b.planTotal} days but the budget is ${BUDGET_DAYS}. Cut ${b.planTotal - BUDGET_DAYS} day${b.planTotal - BUDGET_DAYS > 1 ? 's' : ''} of work.` };
  const v = validOrder(project.board.order, cardMap(b.cards));
  if (!v.ok) return v;
  return { ok: true };
}

function runCards(project, filter, startDay) {
  const map = cardMap(buildCards(project));
  const log = [];
  let day = startDay;
  for (const id of project.board.order) {
    const c = map[id];
    if (!c || !filter(c) || project.board.cards[id].cut) continue;
    const planned = plannedDays(c, project.board.cards[id]);
    const actual = actualDays(c);
    log.push({ id, title: c.title, planned, actual, start: day + 1, end: day + actual, late: actual > planned });
    day += actual;
  }
  return log;
}

/** Build the greybox: true sizes are revealed, in order. Returns the day log. */
export function runGreyboxBuild(project) {
  const ok = canStartBuild(project);
  if (!ok.ok) return { ok: false, reason: ok.reason };
  const log = runCards(project, (c) => !c.art, 0);
  project.board.greyboxLog = log;
  project.board.built = true;
  return { ok: true, log };
}

/** The art pass needs every live art card sized and a plan that fits what is left of the 20 days. */
export function canRunArtBuild(project) {
  if (!project.board.built) return { ok: false, reason: 'Build the greybox first.' };
  if (project.art.built) return { ok: false, reason: 'The art pass is already done.' };
  const b = budget(project);
  const unsized = b.unsized.filter((c) => c.art);
  if (unsized.length) return { ok: false, reason: `Size every art card first. ${unsized.length} art card${unsized.length > 1 ? 's' : ''} still need${unsized.length > 1 ? '' : 's'} a size.` };
  const spent = b.greyDays + b.fixUsed;
  if (b.planArt > 0 && spent + b.planArt > BUDGET_DAYS) {
    const left = Math.max(0, BUDGET_DAYS - spent);
    return { ok: false, reason: `Your art plan needs ${b.planArt} day${b.planArt > 1 ? 's' : ''} but only ${left} ${left === 1 ? 'is' : 'are'} left of the ${BUDGET_DAYS}-day budget. Cut ${spent + b.planArt - BUDGET_DAYS} day${spent + b.planArt - BUDGET_DAYS > 1 ? 's' : ''} of art.` };
  }
  return { ok: true };
}

export function runArtBuild(project) {
  const ok = canRunArtBuild(project);
  if (!ok.ok) return { ok: false, reason: ok.reason };
  const start = project.board.greyboxLog.reduce((s, e) => s + e.actual, 0);
  const built = new Set(project.board.greyboxLog.map((e) => e.id));
  const map = cardMap(buildCards(project));
  // An art card whose greybox card never got built (e.g. music added after the build) can't be built either.
  const log = runCards(project, (c) => c.art && c.needs.every((n) => built.has(n) || (map[n] && map[n].art)), start);
  project.board.artLog = log;
  project.art.built = true;
  return { ok: true, log };
}

/** Which cards made it into the game. Before the build, nothing is done. */
export function doneCards(project) {
  const done = new Set(project.board.greyboxLog.map((e) => e.id));
  for (const e of project.board.artLog) done.add(e.id);
  return done;
}

/** Day blocks for the budget row: at least 20, more if the plan runs late. */
export function dayBlocks(project) {
  const b = budget(project);
  const map = cardMap(b.cards);
  const blocks = [];
  const push = (id, kind, state) => blocks.push({ id, kind, state, title: map[id] ? map[id].title : id });
  if (project.board.built) {
    for (const e of project.board.greyboxLog) for (let i = 0; i < e.actual; i++) push(e.id, e.id === 'setup' || e.id.startsWith('byo') ? 'engine' : 'grey', 'done');
  } else {
    for (const id of project.board.order) {
      const c = map[id];
      if (!c || c.art) continue;
      const d = plannedDays(c, project.board.cards[id]) || 0;
      for (let i = 0; i < d; i++) push(id, c.group === 'engine' ? 'engine' : 'grey', 'plan');
    }
  }
  if (project.art.built) {
    for (const e of project.board.artLog) for (let i = 0; i < e.actual; i++) push(e.id, 'art', 'done');
  } else {
    for (const id of project.board.order) {
      const c = map[id];
      if (!c || !c.art) continue;
      const d = plannedDays(c, project.board.cards[id]) || 0;
      for (let i = 0; i < d; i++) push(id, 'art', 'plan');
    }
  }
  for (const f of project.launch.fixes || []) for (let i = 0; i < f.days; i++) blocks.push({ id: f.id, kind: 'fix', state: 'done', title: f.title });
  while (blocks.length < BUDGET_DAYS) blocks.push({ id: null, kind: 'free', state: 'free', title: 'Free day' });
  blocks.forEach((bk, i) => { bk.late = i >= BUDGET_DAYS; });
  return blocks;
}
