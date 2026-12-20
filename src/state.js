// Project state and the 11-milestone state machine. Pure: no DOM, no storage.
import { MILESTONES, FEATURES, MOVES, GRID, SCREEN, MIN_TAP, DIFFICULTIES, TILES, ART, SOUND_CUES, BUDGET_DAYS, ENEMY_RULES } from './content.js';
import { syncBoard, budget, ENGINES, buildCards, needsEngineWork, soundCardId } from './engine.js';
import { testerNotes } from './testers.js';

export const VERSION = 1;

export function createProject() {
  return {
    version: VERSION,
    completed: [],
    current: 1,
    readAloud: false,
    idea: { type: null, pitch: '', audience: '' },
    features: {},
    engine: { id: null, reason: '' },
    characters: {
      hero: { name: '', speed: null, size: null, rule: null },
      enemy: { name: '', speed: null, size: null, rule: null },
      item: { name: '', points: null, rule: null },
    },
    moves: [],
    levels: [0, 1, 2].map(() => ({ tiles: {}, goal: null, difficulty: null })),
    wireframe: { boxes: {} },
    board: { cards: {}, order: [], built: false, greyboxLog: [], artLog: [] },
    selftest: { plays: 0, notes: [] },
    art: {
      palette: null,
      hero: { body: null, eyes: null, color: null, accessory: null },
      enemy: { body: null, eyes: null, color: null, accessory: null },
      item: { shape: null, color: null },
      background: null,
      sounds: { move: null, collect: null, hit: null },
      built: false,
    },
    outside: { notes: null },
    launch: { fixes: [], name: '', pitch: '', launched: false },
    bestScore: 0,
  };
}

export const isDone = (p, n) => p.completed.includes(n);
export const isUnlocked = (p, n) => n === 1 || isDone(p, n - 1);
/** Milestones 1-6 can be changed until the greybox is built. */
export const isLocked = (p, n) => n <= 7 && p.board.built;

// ---------- Wireframe ----------

export function buttonIds(p) {
  const type = p.idea.type || 'runner';
  const moves = p.moves.filter((m) => !MOVES[type].find((d) => d.id === m)?.builtIn && m !== 'double');
  const base = type === 'collector' ? ['up', 'down', 'left', 'right'] : [];
  return [...base, ...moves].map((m) => `btn-${m}`);
}
export function wireframeIds(p) {
  return ['score', 'lives', 'pause', ...buttonIds(p)];
}
// Features whose only cards are art/sound cards: their requirements can change until the art pass runs.
export const ART_ONLY_FEATURES = ['sfx', 'music'];
/**
 * After the greybox is built, a requirement can only change if it needs no new greybox/engine work:
 * art-only features, before the art pass, on an engine that already has them built in.
 */
export const featureEditableAfterBuild = (p, f) => ART_ONLY_FEATURES.includes(f) && !p.art.built && !needsEngineWork(p, f);

export const isButton = (id) => id === 'pause' || id.startsWith('btn-');

export function boxLabel(p, id) {
  const names = { score: 'Score', lives: 'Lives', pause: 'Pause', 'btn-up': 'Up', 'btn-down': 'Down', 'btn-left': 'Left', 'btn-right': 'Right' };
  if (names[id]) return names[id];
  const m = MOVES[p.idea.type || 'runner'].find((d) => `btn-${d.id}` === id);
  return m ? m.name : id;
}

/** Make sure there is one box per element. New boxes start small in a tray so the kid has to place them. */
export function syncWireframe(p) {
  const ids = wireframeIds(p);
  const boxes = p.wireframe.boxes;
  ids.forEach((id, i) => {
    if (!boxes[id]) boxes[id] = { x: 10 + (i % 6) * 44, y: 10 + Math.floor(i / 6) * 44, w: 40, h: 40 };
  });
  for (const k of Object.keys(boxes)) if (!ids.includes(k)) delete boxes[k];
}

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Flags overlaps, tiny buttons and off-screen boxes. */
export function wireframeIssues(p) {
  syncWireframe(p);
  const boxes = p.wireframe.boxes;
  const ids = Object.keys(boxes);
  const issues = [];
  for (const id of ids) {
    const b = boxes[id];
    if (isButton(id) && (b.w < MIN_TAP || b.h < MIN_TAP)) issues.push({ kind: 'small', ids: [id], text: `${boxLabel(p, id)} is too small to tap. Buttons need to be at least ${MIN_TAP} points wide and tall.` });
    if (b.x < 0 || b.y < 0 || b.x + b.w > SCREEN.w || b.y + b.h > SCREEN.h) issues.push({ kind: 'off', ids: [id], text: `${boxLabel(p, id)} goes off the screen.` });
  }
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    if (overlap(boxes[ids[i]], boxes[ids[j]])) issues.push({ kind: 'overlap', ids: [ids[i], ids[j]], text: `${boxLabel(p, ids[i])} and ${boxLabel(p, ids[j])} overlap.` });
  }
  return issues;
}

// ---------- Levels ----------

export function availableTiles(p) {
  const type = p.idea.type || 'runner';
  return TILES[type].filter((t) => (!t.needsMove || p.moves.includes(t.needsMove)) && (!t.needsFeature || p.features[t.needsFeature]));
}
export function setTile(p, li, r, c, code) {
  const type = p.idea.type || 'runner';
  const g = GRID[type];
  if (r < 0 || c < 0 || r >= g.rows || c >= g.cols) return false;
  if (type === 'collector' && r === 0 && c === 0) return false; // hero start
  const key = `${r},${c}`;
  const t = TILES[type].find((x) => x.id === code);
  if (code && (!t || (t.rows && !t.rows.includes(r)))) return false;
  const tiles = p.levels[li].tiles;
  if (!code || tiles[key] === code) delete tiles[key];
  else {
    if (code === 'O' && type === 'collector') for (const k of Object.keys(tiles)) if (tiles[k] === 'O') delete tiles[k];
    tiles[key] = code;
  }
  return true;
}
export const tileCount = (lv, code) => Object.values(lv.tiles).filter((t) => (code ? t === code : !!t)).length;
const hazards = (lv) => tileCount(lv, 'O') + tileCount(lv, 'B') + tileCount(lv, 'W');

/** Does difficulty go easy -> medium -> hard and do hazards grow? */
export function rampCheck(p) {
  const d = p.levels.map((l) => DIFFICULTIES.indexOf(l.difficulty));
  const labelsRamp = d[0] < d[1] && d[1] < d[2];
  const h = p.levels.map(hazards);
  const hazardsRamp = h[0] <= h[1] && h[1] <= h[2];
  return { ok: labelsRamp && hazardsRamp, labelsRamp, hazardsRamp, hazards: h };
}

// ---------- Milestone validation ----------

const req = (cond, msg, out) => { if (!cond) out.push(msg); };

/** Returns a list of reasons the milestone is not finished yet (empty = can complete). */
export function milestoneIssues(p, n) {
  const out = [];
  const type = p.idea.type;
  switch (n) {
    case 1:
      req(!!type, 'Pick a game type.', out);
      req(p.idea.pitch.trim().length >= 8, 'Write a one-line pitch (at least a few words).', out);
      req(!/[.!?].+[.!?]/.test(p.idea.pitch.trim()), 'A pitch is one sentence. Try to say it in just one.', out);
      req(p.idea.audience.trim().length > 0, 'Say who your game is for.', out);
      break;
    case 2: {
      const sorted = FEATURES.filter((f) => p.features[f.id]);
      req(sorted.length === FEATURES.length, `Sort every feature. ${FEATURES.length - sorted.length} left.`, out);
      req(FEATURES.some((f) => p.features[f.id] === 'must'), 'Pick at least one must-have.', out);
      req(FEATURES.some((f) => p.features[f.id] === 'nice'), 'Pick at least one nice-to-have. Not everything can be a must!', out);
      break;
    }
    case 3:
      req(!!ENGINES[p.engine.id], 'Pick an engine.', out);
      req(p.engine.reason.trim().length >= 4, 'Give a reason for your pick.', out);
      break;
    case 4: {
      const { hero, enemy, item } = p.characters;
      req(hero.name.trim() && hero.speed && hero.size && hero.rule, 'Give the hero a name, speed, size and rule.', out);
      req(enemy.name.trim() && enemy.speed && enemy.size && enemy.rule, `Give the ${type === 'collector' ? 'enemy' : 'obstacle'} a name, speed, size and rule.`, out);
      req(item.name.trim() && item.points && item.rule, 'Give the collectible a name, points and rule.', out);
      break;
    }
    case 5: {
      for (const f of ['jumping', 'ducking']) {
        const move = f === 'jumping' ? 'jump' : 'duck';
        if (p.features[f] === 'must') req(p.moves.includes(move), `${f === 'jumping' ? 'Jumping' : 'Ducking'} is a must-have, so it has to be on your move list.`, out);
      }
      p.levels.forEach((lv, i) => {
        req(!!lv.goal, `Level ${i + 1} needs a goal.`, out);
        req(!!lv.difficulty, `Level ${i + 1} needs a difficulty.`, out);
        req(tileCount(lv, 'C') >= 1, `Level ${i + 1} needs at least one collectible.`, out);
        req(hazards(lv) >= 1, `Level ${i + 1} needs at least one obstacle or wall.`, out);
        if (type === 'collector') req(tileCount(lv, 'O') === 1, `Level ${i + 1} needs an enemy start square.`, out);
        if (lv.goal === 'five') req(tileCount(lv, 'C') >= 5, `Level ${i + 1}'s goal is 5 items, so place at least 5.`, out);
        if (lv.goal === 'flag3') req(tileCount(lv, 'C') >= 3, `Level ${i + 1}'s goal needs 3 treasures, so place at least 3 treasures. It has ${tileCount(lv, 'C')}.`, out);
      });
      break;
    }
    case 6:
      for (const i of wireframeIssues(p)) out.push(i.text);
      break;
    case 7:
      req(p.board.built, 'Size, order and cut the cards to fit, then build the greybox.', out);
      break;
    case 8:
      req(p.selftest.plays > 0, 'Play your greybox at least once.', out);
      req(p.selftest.notes.some((x) => x.fix), 'Art is locked until you log at least one fix.', out);
      break;
    case 9: {
      const a = p.art;
      req(!!a.palette, 'Pick a palette.', out);
      // Color 0 (the first swatch) is a real pick, so check for "not picked" instead of truthiness.
      const picked = (v) => v !== null && v !== undefined && v !== '';
      for (const who of ['hero', 'enemy']) req(a[who].body && a[who].eyes && Number.isInteger(a[who].color) && a[who].accessory, `Choose all the ${who === 'hero' ? 'hero' : type === 'collector' ? 'enemy' : 'obstacle'} parts.`, out);
      req(a.item.shape && Number.isInteger(a.item.color), 'Choose the collectible’s shape and color.', out);
      req(!!a.background, 'Pick a background.', out);
      const liveCues = Object.keys(SOUND_CUES).filter((k) => { const m = p.board.cards[soundCardId(k)]; return !(m && m.cut); });
      req(liveCues.every((k) => picked(a.sounds[k])), liveCues.length === 3 ? 'Pick all 3 sound cues.' : `Pick your ${liveCues.length} sound cue${liveCues.length === 1 ? '' : 's'}.`, out);
      req(a.built, 'Run the art pass.', out);
      break;
    }
    case 10:
      req(!!p.outside.notes, 'Let the three testers play.', out);
      break;
    case 11:
      req(p.launch.name.trim().length > 0, 'Give your game a store name.', out);
      req(p.launch.pitch.trim().length > 0, 'Add your pitch to the store card.', out);
      break;
  }
  return out;
}

export const canComplete = (p, n) => isUnlocked(p, n) && milestoneIssues(p, n).length === 0;

export function completeMilestone(p, n) {
  if (!isUnlocked(p, n)) return { ok: false, reasons: [`Finish Milestone ${n - 1} first.`] };
  const issues = milestoneIssues(p, n);
  if (issues.length) return { ok: false, reasons: issues };
  if (!p.completed.includes(n)) p.completed.push(n);
  p.completed.sort((a, b) => a - b);
  if (n === 11) p.launch.launched = true;
  if (n < 11) p.current = n + 1;
  return { ok: true };
}

/**
 * Keep everything consistent after any edit: wireframe boxes match moves, the board matches the plan,
 * and completed milestones that are no longer valid (before the build) are reopened with everything after them.
 */
export function reconcile(p) {
  const type = p.idea.type || 'runner';
  p.moves = p.moves.filter((m) => MOVES[type].some((d) => d.id === m && !d.builtIn));
  if (p.moves.includes('double') && !p.moves.includes('jump')) p.moves = p.moves.filter((m) => m !== 'double');
  const allowed = Object.fromEntries(availableTiles(p).map((t) => [t.id, t]));
  const g = GRID[type];
  for (const lv of p.levels) {
    for (const [k, v] of Object.entries(lv.tiles)) {
      const [r, c] = k.split(',').map(Number);
      const t = allowed[v];
      if (!t || r >= g.rows || c >= g.cols || (t.rows && !t.rows.includes(r)) || (type === 'collector' && r === 0 && c === 0)) delete lv.tiles[k];
    }
  }
  const enemyRule = p.characters.enemy.rule;
  if (enemyRule && !ENEMY_RULES[type].some((r) => r.id === enemyRule)) p.characters.enemy.rule = null;
  syncWireframe(p);
  if (p.idea.type) syncBoard(p);
  if (!p.board.built) {
    for (let n = 1; n <= 7; n++) {
      if (isDone(p, n) && milestoneIssues(p, n).length) {
        p.completed = p.completed.filter((x) => x < n);
        if (p.current > n) p.current = n;
        break;
      }
    }
  }
  return p;
}

// ---------- Self-playtest ----------

/** Self-playtest notes are free fixes, so they close once the art pass is built on top of them. */
export const selftestLocked = (p) => !!p.art.built;

export function logPlaytestNote(p, pick, note = '', fix = true) {
  if (selftestLocked(p)) return false;
  p.selftest.notes.push({ id: `n${p.selftest.notes.length + 1}`, pick, note: String(note).slice(0, 140), fix: !!fix });
  return true;
}
export const artUnlocked = (p) => isDone(p, 8) && p.selftest.notes.some((x) => x.fix);

// ---------- Outside playtest + launch ----------

export function runOutsidePlaytest(p) {
  p.outside.notes = testerNotes(p);
  return p.outside.notes;
}

export function fixOptions(p) {
  if (!p.outside.notes) return [];
  return p.outside.notes.flatMap((t) => t.notes).filter((n) => n.fix);
}

export function toggleFix(p, noteId) {
  const opt = fixOptions(p).find((n) => n.id === noteId);
  if (!opt) return { ok: false, reason: 'That note has no fix.' };
  const idx = p.launch.fixes.findIndex((f) => f.id === noteId);
  if (idx >= 0) { p.launch.fixes.splice(idx, 1); return { ok: true }; }
  const b = budget(p);
  if (opt.fix.days > b.left) return { ok: false, reason: `That fix needs ${opt.fix.days} day${opt.fix.days > 1 ? 's' : ''} and you have ${b.left} left in the budget.` };
  p.launch.fixes.push({ id: noteId, title: opt.fix.label, days: opt.fix.days, effect: opt.fix.effect });
  return { ok: true };
}

/** Plain progress summary used by the timeline. */
export function progress(p) {
  return MILESTONES.map((m) => ({ ...m, done: isDone(p, m.n), unlocked: isUnlocked(p, m.n), current: p.current === m.n }));
}

export function engineName(p) {
  return ENGINES[p.engine.id] ? ENGINES[p.engine.id].name : '';
}

export { BUDGET_DAYS, ART, buildCards };
