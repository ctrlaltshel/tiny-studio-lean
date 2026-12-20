// The playable game: assembled from the cards in Done, simulated without the DOM.
import { GRID, SCREEN, SOUND_CUES } from './content.js';
import { doneCards, buildCards, featureBuilt, SOUND_CARD_IDS } from './engine.js';
import { buttonIds } from './state.js';

const PICK_EFFECT = {
  tooHard: 'easier', tooEasy: 'harder', heroSlow: 'heroFaster', heroFast: 'heroSlower',
  floaty: 'floaty', enemyUnfair: 'enemySlower', tooShort: 'moreTime', hitUnfair: 'smallerHits',
};

export function tuningFrom(effects) {
  const t = { speed: 1, hero: 1, gravity: 1, enemy: 1, time: 0, hitbox: 1, removeBars: false, ramp: false, buttonScale: 1, moreLives: false, smooth: false, spaceButtons: false };
  for (const e of effects) {
    if (e === 'easier') { t.speed *= 0.85; t.enemy *= 0.85; t.time += 10; }
    if (e === 'harder') { t.speed *= 1.15; t.enemy *= 1.15; t.time -= 5; }
    if (e === 'heroFaster') t.hero *= 1.2;
    if (e === 'heroSlower') t.hero *= 0.85;
    if (e === 'floaty') t.gravity *= 1.25;
    if (e === 'enemySlower') t.enemy *= 0.8;
    if (e === 'moreTime') t.time += 15;
    if (e === 'smallerHits') t.hitbox *= 0.8;
    if (e === 'removeBars') t.removeBars = true;
    if (e === 'ramp') t.ramp = true;
    if (e === 'biggerButtons') t.buttonScale = 1.2;
    if (e === 'moreLives') t.moreLives = true;
    // Polished engine: forgiving controls (jump buffer + late jump, queued steps) and a slightly kinder hit box.
    if (e === 'smooth') { t.smooth = true; t.hitbox *= 0.9; }
    if (e === 'spaceButtons') t.spaceButtons = true;
  }
  return t;
}

/** Every fix effect a tester note can offer. Each one really changes the game (see tuningFrom / buildGameConfig). */
export const FIX_EFFECTS = ['easier', 'harder', 'heroFaster', 'heroSlower', 'floaty', 'enemySlower', 'moreTime', 'smallerHits', 'removeBars', 'ramp', 'biggerButtons', 'moreLives', 'smooth', 'spaceButtons'];

/**
 * Turn the project into a game config. Only cards that were built exist in the game.
 * greybox: true forces the plain grey, silent look (Milestone 7 peek / Milestone 8 self-playtest), even after art.
 */
export function buildGameConfig(p, { greybox = false } = {}) {
  const done = doneCards(p);
  const type = p.idea.type || 'runner';
  const effects = [
    ...p.selftest.notes.filter((n) => n.fix).map((n) => PICK_EFFECT[n.pick]).filter(Boolean),
    ...(greybox ? [] : (p.launch.fixes || []).map((f) => f.effect).filter(Boolean)),
  ];
  const tuning = tuningFrom(effects);
  const styledOn = p.art.built && !greybox;
  const ch = p.characters;

  const levels = playableLevels(p, done);
  if (tuning.removeBars) levels.forEach((lv) => { for (const k of Object.keys(lv.tiles)) if (lv.tiles[k] === 'B') delete lv.tiles[k]; });
  if (tuning.ramp) {
    const order = ['easy', 'medium', 'hard'];
    levels.forEach((lv, i) => { lv.difficulty = order[Math.min(2, Math.round((i * 2) / Math.max(1, levels.length - 1)))]; });
  }

  const abilities = {
    jump: done.has('jump'),
    duck: done.has('duck'),
    double: done.has('double'),
    dash: done.has('dash'),
    powerups: done.has('powerup'),
  };

  let btns = buttonIds(p)
    .filter((id) => {
      const m = id.slice(4);
      return ['up', 'down', 'left', 'right'].includes(m) || abilities[m];
    })
    .map((id) => ({ id, action: id.slice(4), ...scaleBox(p.wireframe.boxes[id], tuning.buttonScale) }))
    .filter((b) => b.w);
  let pause = done.has('ui-pause') && p.wireframe.boxes.pause ? scaleBox(p.wireframe.boxes.pause, tuning.buttonScale) : null;
  if (tuning.spaceButtons) {
    const spaced = spaceOut([...btns, ...(pause ? [{ id: 'pause', ...pause }] : [])]);
    btns = spaced.filter((b) => b.id !== 'pause');
    const sp = spaced.find((b) => b.id === 'pause');
    if (sp) pause = { x: sp.x, y: sp.y, w: sp.w, h: sp.h };
  }

  const livesBy = { lives3: 3, lives5: 5, lives1: 1 };
  // 2 players: built into Blockyard and Atlas; on Sparkplug only if "Build 2 players yourself" was built.
  const twoPlayers = featureBuilt(p, 'twoPlayers', done) && done.has('hero');
  const soundsDone = Object.keys(SOUND_CUES).filter((k, i) => done.has(SOUND_CARD_IDS[i]) && p.art.sounds[k]);

  return {
    type,
    levels,
    abilities,
    hud: {
      score: done.has('ui-score') ? p.wireframe.boxes.score : null,
      lives: done.has('ui-lives') ? p.wireframe.boxes.lives : null,
      pause,
    },
    buttons: btns,
    twoPlayers,
    // Cut cards are really gone: no enemy card means no enemies in the levels, no collectible card means no treasure.
    spawn: { enemy: done.has('enemy'), item: done.has('item') },
    hero: { speed: ch.hero.speed || 'medium', size: ch.hero.size || 'medium', lives: tuning.moreLives ? Math.max(3, livesBy[ch.hero.rule] || 3) : livesBy[ch.hero.rule] || 3, name: ch.hero.name || 'Hero' },
    enemy: { speed: ch.enemy.speed || 'medium', size: ch.enemy.size || 'medium', rule: ch.enemy.rule || (type === 'runner' ? 'still' : 'patrol'), name: ch.enemy.name || 'Enemy' },
    item: { points: ch.item.points || 1, rule: ch.item.rule || 'stay', name: ch.item.name || 'Treasure' },
    tuning,
    look: {
      styled: styledOn,
      hero: styledOn && done.has('art-hero'),
      enemy: styledOn && done.has('art-enemy'),
      item: styledOn && done.has('art-item'),
      background: styledOn && done.has('art-bg'),
      art: p.art,
    },
    sounds: styledOn && soundsDone.length ? Object.fromEntries(soundsDone.map((k) => [k, p.art.sounds[k]])) : null,
    // Music needs its art card and, on engines without music, the build-it-yourself music card.
    music: styledOn && done.has('art-music') && featureBuilt(p, 'music', done),
    saving: featureBuilt(p, 'saving', done),
  };
}

/**
 * The levels in the game, in order. One source of truth for the game and the store card:
 * the built levels (renumbered, so a cut level never leaves a gap or a duplicate name),
 * plus 7 remixes of the last one when "Levels 4 to 10" was built.
 */
export function playableLevels(p, done = doneCards(p)) {
  const levels = p.levels
    .map((lv, i) => ({ ...lv, tiles: { ...lv.tiles }, src: i + 1, n: i + 1, mul: 1 }))
    .filter((lv) => done.has(`level${lv.n}`));
  if (done.has('bonusLevels') && levels.length) {
    const last = levels[levels.length - 1];
    for (let k = 1; k <= 7; k++) levels.push({ ...last, tiles: { ...last.tiles }, n: null, remix: true, mul: 1 + 0.08 * k });
  }
  levels.forEach((lv, i) => { lv.name = `Level ${i + 1}`; });
  return levels;
}

/** Push buttons apart (inside the screen) until no two are closer than `gap` points. */
export function spaceOut(boxes, gap = 12) {
  const out = boxes.map((b) => ({ ...b }));
  const clampBox = (b) => { b.x = Math.max(0, Math.min(SCREEN.w - b.w, b.x)); b.y = Math.max(0, Math.min(SCREEN.h - b.h, b.y)); };
  for (let iter = 0; iter < 60; iter++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j];
      const dx = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w); // >0 = horizontal gap, <0 = overlap
      const dy = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h);
      if (dx >= gap || dy >= gap) continue;
      moved = true;
      // Separate along the axis that needs the smaller push.
      const needX = gap - dx, needY = gap - dy;
      const ax = a.x + a.w / 2, bx = b.x + b.w / 2, ay = a.y + a.h / 2, by = b.y + b.h / 2;
      if (needX <= needY) { const s = (ax <= bx ? -1 : 1) * (needX / 2 + 0.5); a.x += s; b.x -= s; }
      else { const s = (ay <= by ? -1 : 1) * (needY / 2 + 0.5); a.y += s; b.y -= s; }
      clampBox(a); clampBox(b);
    }
    if (!moved) break;
  }
  return out.map((b) => ({ ...b, x: Math.round(b.x), y: Math.round(b.y) }));
}

/**
 * A config for previews (try a level before the build, before/after views): every planned, uncut card
 * counts as built. styled=true previews the art pass.
 */
export function previewConfig(p, { levelIndex = null, styled = false } = {}) {
  const q = JSON.parse(JSON.stringify(p));
  const live = buildCards(q).filter((c) => !(q.board.cards[c.id] || {}).cut);
  q.board.greyboxLog = live.filter((c) => !c.art).map((c) => ({ id: c.id, actual: 0 }));
  if (levelIndex != null && !q.board.greyboxLog.some((e) => e.id === `level${levelIndex + 1}`)) q.board.greyboxLog.push({ id: `level${levelIndex + 1}`, actual: 0 });
  q.board.artLog = styled ? live.filter((c) => c.art).map((c) => ({ id: c.id, actual: 0 })) : [];
  q.art.built = styled;
  const cfg = buildGameConfig(q, { greybox: !styled });
  if (levelIndex != null) cfg.levels = cfg.levels.filter((l) => l.src === levelIndex + 1 && !l.remix).map((l) => ({ ...l, name: `Level ${levelIndex + 1}` }));
  return cfg;
}

function scaleBox(b, s) {
  if (!b) return {};
  if (s === 1) return { ...b };
  const w = Math.min(SCREEN.w, b.w * s), h = Math.min(SCREEN.h, b.h * s);
  const x = Math.max(0, Math.min(SCREEN.w - w, b.x - (w - b.w) / 2));
  const y = Math.max(0, Math.min(SCREEN.h - h, b.y - (h - b.h) / 2));
  return { x, y, w, h };
}

// ---------- shared ----------

const SPEED_MUL = { slow: 0.85, medium: 1, fast: 1.2 };
const DIFF_SPEED = { easy: 150, medium: 185, hard: 220 };
const DIFF_TIME = { easy: 60, medium: 45, hard: 35 };

export const RUNNER = { groundY: 400, colW: 90, startX: 300, heroX: 70, gravity: 1800, jumpV: 720, p2Gap: 40 };
export const COLLECTOR = { cell: 44, ox: 4, oy: 70 };
/** Player 2's input keys are the same actions with this prefix (p2up, p2jump, ...). */
export const P2 = 'p2';
const SMOOTH = { buffer: 0.15, coyote: 0.1 };

export function createGame(config) {
  const g = {
    config,
    type: config.type,
    levelIndex: 0,
    score: 0,
    lives: config.hero.lives,
    status: config.levels.length ? 'playing' : 'empty',
    events: [],
    prev: {},
    t: 0,
    collectedTotal: 0,
    message: '',
    p2Joined: false,
  };
  if (config.levels.length) loadLevel(g, 0);
  return g;
}

function loadLevel(g, i) {
  g.levelIndex = i;
  g.levelCollected = 0;
  g.statusTimer = 0;
  g.shield = 0;
  g.invuln = 0;
  if (g.type === 'runner') loadRunner(g); else loadCollector(g);
  g.hero = g.heroes[0];
}

/** Heroes that are playing right now: Player 1, plus Player 2 once they press a button. */
export const activeHeroes = (g) => g.heroes.filter((h) => h.p === 1 || g.p2Joined);

export function step(g, input = {}, dt = 1 / 60) {
  const pressed = (k) => input[k] && !g.prev[k];
  // Player 2 joins the moment they touch their controls (only if 2 players was built).
  if (g.config.twoPlayers && !g.p2Joined && Object.keys(input).some((k) => k.startsWith(P2) && input[k])) { g.p2Joined = true; g.events.push('move'); }
  if (pressed('pause') && g.config.hud.pause && (g.status === 'playing' || g.status === 'paused')) {
    g.status = g.status === 'paused' ? 'playing' : 'paused';
  }
  if (g.status === 'levelDone') {
    g.statusTimer -= dt;
    if (g.statusTimer <= 0) {
      if (g.levelIndex + 1 < g.config.levels.length) { loadLevel(g, g.levelIndex + 1); g.status = 'playing'; }
      else { g.status = 'won'; g.events.push('win'); }
    }
  } else if (g.status === 'retry') {
    g.statusTimer -= dt;
    if (g.statusTimer <= 0) { loadLevel(g, g.levelIndex); g.status = 'playing'; }
  } else if (g.status === 'playing') {
    g.t += dt;
    if (g.invuln > 0) g.invuln -= dt;
    if (g.shield > 0) g.shield -= dt;
    if (g.type === 'runner') stepRunner(g, input, pressed, dt); else stepCollector(g, input, pressed, dt);
  }
  g.prev = { ...input };
  return g;
}

function hurt(g) {
  if (g.invuln > 0) return false;
  if (g.shield > 0) { g.shield = 0; g.invuln = 0.8; return false; }
  g.lives -= 1;
  g.invuln = 1.2;
  g.events.push('hit');
  if (g.lives <= 0) { g.lives = 0; g.status = 'over'; g.message = 'Game over'; }
  return true;
}

function collect(g, kind) {
  if (kind === 'P') { g.shield = 6; g.events.push('collect'); return; }
  g.score += g.config.item.points;
  g.levelCollected += 1;
  g.collectedTotal += 1;
  g.events.push('collect');
  if (g.config.item.rule === 'life' && g.collectedTotal % 10 === 0) g.lives += 1;
}

function finishLevel(g) {
  g.status = 'levelDone';
  g.statusTimer = 1.2;
  g.message = `${g.config.levels[g.levelIndex].name} complete!`;
  g.events.push('level');
}

/** The level's goal, minus anything that was cut (no collectible card = no treasure to count). */
const goalOf = (g, lv) => (g.config.spawn && !g.config.spawn.item && (lv.goal === 'flag3' || lv.goal === 'five') ? (g.type === 'runner' ? 'flag' : 'all') : lv.goal);
const spawns = (g, code) => !g.config.spawn || (code === 'O' ? g.config.spawn.enemy : code === 'C' ? g.config.spawn.item : true);

// ---------- Runner ----------

const HERO_H = { small: 36, medium: 44, big: 54 };
const OBST = { small: 28, medium: 38, big: 50 };
const ROLL = { slow: 50, medium: 80, fast: 120 };

function loadRunner(g) {
  const c = g.config;
  const lv = c.levels[g.levelIndex];
  const R = RUNNER;
  const things = [];
  for (const [k, code] of Object.entries(lv.tiles)) {
    const [r, col] = k.split(',').map(Number);
    const x = R.startX + col * R.colW;
    if (!spawns(g, code)) continue;
    if (code === 'O') {
      const s = OBST[c.enemy.size];
      things.push({ kind: 'O', x, y: R.groundY - s, w: s, h: s, baseY: R.groundY - s, phase: col });
    } else if (code === 'B') {
      things.push({ kind: 'B', x, y: R.groundY - 240, w: 40, h: 240 - 30 });
    } else if (code === 'C' || (code === 'P' && c.abilities.powerups)) {
      const y = r === 0 ? R.groundY - 130 : R.groundY - 34;
      things.push({ kind: code, x, y, w: 24, h: 24, baseY: y, phase: col });
    }
  }
  things.sort((a, b) => a.x - b.x);
  const heroH = HERO_H[c.hero.size];
  const mk = (p) => ({ p, x: p === 1 ? 0 : -R.p2Gap, y: R.groundY - heroH, w: heroH * 0.8, h: heroH, baseH: heroH, vy: 0, onGround: true, ducking: false, jumps: 0, buffer: 0, coyote: 0 });
  g.heroes = c.twoPlayers ? [mk(1), mk(2)] : [mk(1)];
  g.things = things;
  g.camX = 0;
  g.endX = R.startX + GRID.runner.cols * R.colW + 60;
  const diff = lv.difficulty || 'easy';
  g.speed = DIFF_SPEED[diff] * SPEED_MUL[c.hero.speed] * c.tuning.speed * c.tuning.hero * (lv.mul || 1);
}

function stepRunner(g, input, pressed, dt) {
  const c = g.config;
  const R = RUNNER;
  const lead = g.heroes[0];
  // world scroll: both heroes run together, Player 2 a step behind
  lead.x += g.speed * dt;
  for (const h of g.heroes) if (h.p === 2) h.x = lead.x - R.p2Gap;
  // obstacles move once per frame
  for (const t of g.things) {
    if (t.gone || t.kind !== 'O') continue;
    if (c.enemy.rule === 'roll' && t.x - lead.x < 420) t.x -= ROLL[c.enemy.speed] * c.tuning.enemy * dt;
    if (c.enemy.rule === 'bounce') t.y = t.baseY - Math.abs(Math.sin((g.t * 2.2 * c.tuning.enemy * ROLL[c.enemy.speed]) / 80 + t.phase)) * 70;
  }
  for (const t of g.things) if (!t.gone && (t.kind === 'C' || t.kind === 'P') && c.item.rule === 'bob') t.y = t.baseY + Math.sin(g.t * 3 + t.phase) * 10;
  for (const h of activeHeroes(g)) {
    const k = h.p === 1 ? '' : P2;
    moveRunnerHero(g, h, input, pressed, dt, k);
    if (g.status !== 'playing') return;
  }
  g.camX = lead.x;
  if (lead.x >= g.endX) {
    const lv = c.levels[g.levelIndex];
    if (goalOf(g, lv) === 'flag3' && g.levelCollected < 3) {
      g.status = 'retry'; g.statusTimer = 1.2; g.message = 'You need 3 treasures. Try again!'; g.events.push('hit');
    } else finishLevel(g);
  }
}

function moveRunnerHero(g, h, input, pressed, dt, k) {
  const c = g.config;
  const R = RUNNER;
  const smooth = c.tuning.smooth;
  // duck
  const wantDuck = c.abilities.duck && input[`${k}duck`] && h.onGround;
  if (wantDuck !== h.ducking) {
    h.ducking = wantDuck;
    h.h = wantDuck ? h.baseH * 0.5 : h.baseH;
    h.y = R.groundY - h.h;
  }
  // jump (a polished engine remembers a jump pressed just before landing, and allows one just after leaving the ground)
  if (h.buffer > 0) h.buffer -= dt;
  if (pressed(`${k}jump`)) h.buffer = smooth ? SMOOTH.buffer : 0.0001;
  if (h.buffer > 0 && c.abilities.jump && !h.ducking) {
    const canGround = h.onGround || (smooth && h.coyote > 0 && h.jumps === 0);
    if (canGround) { h.vy = -R.jumpV; h.onGround = false; h.jumps = 1; h.coyote = 0; h.buffer = 0; g.events.push('move'); }
    else if (c.abilities.double && h.jumps < 2 && pressed(`${k}jump`)) { h.vy = -R.jumpV * 0.85; h.jumps = 2; h.buffer = 0; g.events.push('move'); }
  }
  if (!pressed(`${k}jump`) && !smooth) h.buffer = 0;
  if (!h.onGround) {
    h.vy += R.gravity * c.tuning.gravity * dt;
    h.y += h.vy * dt;
    if (h.y >= R.groundY - h.h) { h.y = R.groundY - h.h; h.vy = 0; h.onGround = true; h.jumps = 0; }
  }
  h.coyote = h.onGround ? SMOOTH.coyote : Math.max(0, h.coyote - dt);
  // things
  const hb = c.tuning.hitbox;
  const hx = h.x + (h.w * (1 - hb)) / 2, hy = h.y + (h.h * (1 - hb)) / 2, hw = h.w * hb, hh = h.h * hb;
  const hitKey = h.p === 1 ? 'hitDone' : 'hitDone2';
  for (const t of g.things) {
    if (t.gone) continue;
    const hit = hx < t.x + t.w && t.x < hx + hw && hy < t.y + t.h && t.y < hy + hh;
    if (!hit) continue;
    if (t.kind === 'C' || t.kind === 'P') { t.gone = true; collect(g, t.kind); }
    else if (!t[hitKey]) { t[hitKey] = true; hurt(g); if (g.status !== 'playing') return; }
  }
}

// ---------- Collector ----------

const STEP_TIME = { slow: 0.26, medium: 0.2, fast: 0.15 };
const ENEMY_STEP = { slow: 0.6, medium: 0.45, fast: 0.32 };
const ENEMY_R = { small: 0.3, medium: 0.38, big: 0.48 };
const DIRS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };

function loadCollector(g) {
  const lv = g.config.levels[g.levelIndex];
  const walls = new Set();
  const items = [];
  let enemy = null;
  for (const [k, code] of Object.entries(lv.tiles)) {
    const [r, c] = k.split(',').map(Number);
    if (code === 'W') walls.add(k);
    else if (!spawns(g, code)) continue;
    else if (code === 'C' || (code === 'P' && g.config.abilities.powerups)) items.push({ r, c, kind: code });
    else if (code === 'O') enemy = { r, c, fr: r, fc: c, dir: [0, 1], t: 0 };
  }
  g.walls = walls;
  g.items = items;
  g.enemy = enemy;
  const mk = (p, r, c) => ({ p, r, c, fr: r, fc: c, sr: r, sc: c, moveT: 0, moveDur: 0, facing: [0, 1], hiding: false, queued: null });
  g.heroes = [mk(1, 0, 0)];
  if (g.config.twoPlayers) {
    // Player 2 starts next to Player 1, on the first open square that isn't the enemy's.
    const open = [[0, 1], [1, 0], [1, 1], [0, 2], [2, 0]].find(([r, c]) => !walls.has(`${r},${c}`) && lv.tiles[`${r},${c}`] !== 'O') || [0, 0];
    g.heroes.push(mk(2, open[0], open[1]));
  }
  g.timeLeft = Math.max(10, DIFF_TIME[lv.difficulty || 'easy'] + g.config.tuning.time - Math.round(((lv.mul || 1) - 1) * 30));
  const count = items.filter((i) => i.kind === 'C').length;
  g.need = goalOf(g, lv) === 'five' ? Math.min(5, count) : count;
}

export const free = (g, r, c) => r >= 0 && c >= 0 && r < GRID.collector.rows && c < GRID.collector.cols && !g.walls.has(`${r},${c}`);

function stepCollector(g, input, pressed, dt) {
  const cfg = g.config;
  g.timeLeft -= dt;
  if (g.timeLeft <= 0) {
    g.timeLeft = 0;
    hurt(g);
    if (g.status === 'playing') { g.status = 'retry'; g.statusTimer = 1.2; g.message = 'Out of time! Try again.'; }
    return;
  }
  const heroes = activeHeroes(g);
  for (const h of heroes) moveCollectorHero(g, h, input, pressed, dt, h.p === 1 ? '' : P2);
  // pick up on arrival cell
  for (const h of heroes) for (const it of g.items) {
    if (!it.gone && it.r === h.r && it.c === h.c) { it.gone = true; collect(g, it.kind); }
  }
  // enemy
  const e = g.enemy;
  if (e) {
    e.t += dt;
    const stepDur = ENEMY_STEP[cfg.enemy.speed] / cfg.tuning.enemy;
    if (cfg.enemy.rule !== 'still' && e.t >= stepDur) {
      e.t = 0; e.fr = e.r; e.fc = e.c;
      if (cfg.enemy.rule === 'patrol') {
        if (!free(g, e.r + e.dir[0], e.c + e.dir[1])) e.dir = [-e.dir[0], -e.dir[1]];
        if (!free(g, e.r + e.dir[0], e.c + e.dir[1])) e.dir = e.dir[0] === 0 ? [1, 0] : [0, 1];
        if (!free(g, e.r + e.dir[0], e.c + e.dir[1])) e.dir = [-e.dir[0], -e.dir[1]];
        if (free(g, e.r + e.dir[0], e.c + e.dir[1])) { e.r += e.dir[0]; e.c += e.dir[1]; }
      } else if (cfg.enemy.rule === 'chase') {
        const targets = heroes.filter((h) => !h.hiding);
        const dist = (r, c) => Math.min(...targets.map((h) => Math.abs(r - h.r) + Math.abs(c - h.c)));
        if (targets.length) {
          const opts = Object.values(DIRS)
            .map(([dr, dc]) => [e.r + dr, e.c + dc])
            .filter(([r, c]) => free(g, r, c))
            .sort((a, b) => dist(a[0], a[1]) - dist(b[0], b[1]));
          if (opts.length) [e.r, e.c] = opts[0];
        }
      }
    }
    const ep = enemyPos(g);
    for (const h of heroes) {
      const hp = heroPos(g, h);
      const d = Math.hypot(ep[0] - hp[0], ep[1] - hp[1]);
      if (!h.hiding && d < (ENEMY_R[cfg.enemy.size] + 0.3) * cfg.tuning.hitbox) {
        const lost = hurt(g);
        if (g.status === 'playing' && lost) { h.r = h.fr = h.sr; h.c = h.fc = h.sc; h.moveDur = 0; }
        return;
      }
    }
  }
  if (g.levelCollected >= g.need) finishLevel(g);
}

function moveCollectorHero(g, h, input, pressed, dt, k) {
  const cfg = g.config;
  const smooth = cfg.tuning.smooth;
  h.hiding = cfg.abilities.duck && !!input[`${k}duck`];
  if (h.moveDur > 0) {
    h.moveT += dt;
    if (h.moveT >= h.moveDur) { h.fr = h.r; h.fc = h.c; h.moveDur = 0; }
  }
  const dirName = ['up', 'down', 'left', 'right'].find((d) => input[`${k}${d}`]);
  // A polished engine queues a tap made mid-step, so quick taps are never lost.
  if (smooth && h.moveDur > 0 && dirName && !g.prev[`${k}${dirName}`]) h.queued = dirName;
  if (h.moveDur === 0 && !h.hiding) {
    const dir = dirName || h.queued;
    h.queued = null;
    if (dir) h.facing = DIRS[dir];
    const [dr, dc] = h.facing;
    const base = (STEP_TIME[cfg.hero.speed] / (cfg.tuning.hero * cfg.tuning.speed)) * (smooth ? 0.9 : 1);
    let target = null, dur = base;
    if (pressed(`${k}jump`) && cfg.abilities.jump && !free(g, h.r + dr, h.c + dc) && free(g, h.r + 2 * dr, h.c + 2 * dc)) {
      target = [h.r + 2 * dr, h.c + 2 * dc]; dur = base * 1.6; g.events.push('move');
    } else if (pressed(`${k}dash`) && cfg.abilities.dash && free(g, h.r + dr, h.c + dc) && free(g, h.r + 2 * dr, h.c + 2 * dc)) {
      target = [h.r + 2 * dr, h.c + 2 * dc]; dur = base; g.events.push('move');
    } else if (dir && free(g, h.r + dr, h.c + dc)) {
      target = [h.r + dr, h.c + dc];
    }
    if (target) { h.fr = h.r; h.fc = h.c; [h.r, h.c] = target; h.moveT = 0; h.moveDur = dur; }
  }
}

export function heroPos(g, h = g.hero) {
  if (g.type === 'runner') return [h.x, h.y];
  const k = h.moveDur ? Math.min(1, h.moveT / h.moveDur) : 1;
  return [h.fr + (h.r - h.fr) * k, h.fc + (h.c - h.fc) * k];
}
export function enemyPos(g) {
  const e = g.enemy;
  const stepDur = ENEMY_STEP[g.config.enemy.speed] / g.config.tuning.enemy;
  const k = Math.min(1, e.t / (stepDur * 0.5));
  return [e.fr + (e.r - e.fr) * k, e.fc + (e.c - e.fc) * k];
}
