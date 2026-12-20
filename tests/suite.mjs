// Shared test suite. Runs under node:test (tests/run-tests.mjs) and in a browser (tests/browser.html).
// Uses only assert.equal / ok / deepEqual / match so a tiny browser shim can run it too.
import { MILESTONES, TERMS, FEATURES, BUDGET_DAYS, SOUND_CUES } from '../src/content.js';
import {
  createProject, completeMilestone, isUnlocked, milestoneIssues, reconcile, setTile, wireframeIssues, wireframeIds,
  logPlaytestNote, artUnlocked, runOutsidePlaytest, fixOptions, toggleFix, rampCheck, isLocked,
} from '../src/state.js';
import {
  ENGINES, engineFit, buildCards, syncBoard, budget, setSize, moveCard, cutCard, restoreCard, cutBlocker, canStartBuild,
  runGreyboxBuild, runArtBuild, dayBlocks, waitingFor, cardMap, doneCards, levelTrueSize,
  canRunArtBuild, featureBuilt, sizeForDays, SOUND_CARD_IDS, plannedDays,
} from '../src/engine.js';
import { testerNotes, observations } from '../src/testers.js';
import { buildGameConfig, previewConfig, createGame, step, RUNNER, tuningFrom, FIX_EFFECTS, playableLevels, spaceOut, activeHeroes } from '../src/game.js';
import { serialize, deserialize, saveProject, loadProject, clearProject, STORAGE_KEY, SMOKE_KEY, storageKeyFor } from '../src/storage.js';
import { featureEditableAfterBuild, selftestLocked } from '../src/state.js';
import { readableText } from '../src/speech.js';
import { RECIPES } from '../src/audio.js';

// ---------- helpers ----------

export function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

function done(p, n, assert) {
  const r = completeMilestone(p, n);
  assert.ok(r.ok, `Milestone ${n} should complete: ${(r.reasons || []).join(' | ')}`);
  reconcile(p);
}

/** Fill milestones 1-6 with a sensible plan. */
export function planned(type = 'runner', engine = type === 'runner' ? 'sparkplug' : 'blockyard', assert) {
  const p = reconcile(createProject());
  p.idea = { type, pitch: 'A fox races through the woods to grab every acorn.', audience: 'Kids like me' };
  reconcile(p);
  if (assert) done(p, 1, assert);
  for (const f of FEATURES) p.features[f.id] = 'nice';
  p.features.jumping = 'must';
  if (assert) done(p, 2, assert);
  p.engine = { id: engine, reason: 'It has my must-haves' };
  reconcile(p);
  if (assert) done(p, 3, assert);
  p.characters.hero = { name: 'Pip', speed: 'medium', size: 'medium', rule: 'lives3' };
  p.characters.enemy = { name: 'Rock', speed: 'slow', size: 'small', rule: type === 'runner' ? 'still' : 'patrol' };
  p.characters.item = { name: 'Acorn', points: 5, rule: 'stay' };
  if (assert) done(p, 4, assert);
  p.moves = type === 'runner' ? ['jump', 'duck'] : ['jump'];
  reconcile(p);
  const diffs = ['easy', 'medium', 'hard'];
  p.levels.forEach((lv, i) => {
    lv.goal = type === 'runner' ? 'flag' : 'all';
    lv.difficulty = diffs[i];
  });
  if (type === 'runner') {
    setTile(p, 0, 1, 4, 'O'); setTile(p, 0, 0, 7, 'C');
    setTile(p, 1, 1, 3, 'O'); setTile(p, 1, 1, 8, 'O'); setTile(p, 1, 1, 6, 'C');
    setTile(p, 2, 1, 3, 'O'); setTile(p, 2, 0, 6, 'B'); setTile(p, 2, 1, 10, 'O'); setTile(p, 2, 1, 12, 'C');
  } else {
    setTile(p, 0, 0, 3, 'C'); setTile(p, 0, 4, 4, 'W'); setTile(p, 0, 7, 0, 'O');
    setTile(p, 1, 2, 2, 'C'); setTile(p, 1, 3, 3, 'W'); setTile(p, 1, 3, 4, 'W'); setTile(p, 1, 7, 7, 'O');
    setTile(p, 2, 5, 5, 'C'); setTile(p, 2, 2, 2, 'W'); setTile(p, 2, 2, 3, 'W'); setTile(p, 2, 2, 4, 'W'); setTile(p, 2, 6, 0, 'O');
  }
  if (assert) done(p, 5, assert);
  // Lay out the wireframe: info on top, buttons along the bottom, all 70x70.
  reconcile(p);
  const ids = wireframeIds(p);
  let bx = 0;
  for (const id of ids) {
    if (id === 'score') p.wireframe.boxes[id] = { x: 10, y: 10, w: 120, h: 40 };
    else if (id === 'lives') p.wireframe.boxes[id] = { x: 140, y: 10, w: 100, h: 40 };
    else if (id === 'pause') p.wireframe.boxes[id] = { x: 280, y: 10, w: 70, h: 70 };
    else { p.wireframe.boxes[id] = { x: 5 + (bx % 4) * 88, y: 400 + Math.floor(bx / 4) * 80, w: 70, h: 70 }; bx++; }
  }
  if (assert) done(p, 6, assert);
  return p;
}

/** Size every card (engine cards from their spec sheet, the rest S) and cut nice-to-haves until it fits, the way a careful kid would. */
export function planBoard(p) {
  const cards = syncBoard(p);
  for (const c of cards) setSize(p, c.id, c.specDays != null ? sizeForDays(c.specDays) : 'S');
  for (const id of ['byo-twoPlayers', 'byo-saving', 'byo-tenLevels', 'bonusLevels', 'powerup', 'art-music', 'byo-music', 'ui-pause', 'art-sound-hit', 'art-item', 'art-enemy']) {
    if (budget(p).planTotal <= BUDGET_DAYS - 2) break;
    if (p.board.cards[id] && !p.board.cards[id].cut) cutCard(p, id, 'tooMuch');
  }
  return p;
}

/** A runner bot: jumps when an obstacle is close, ducks under bars. */
function runnerBot(g) {
  const h = g.hero;
  const next = g.things.find((t) => !t.gone && !t.hitDone && (t.kind === 'O' || t.kind === 'B') && t.x + t.w > h.x);
  const input = {};
  if (next) {
    const d = next.x - (h.x + h.w);
    if (next.kind === 'O' && d < 50 && d > 0 && h.onGround && !g.prev.jump) input.jump = true;
    if (next.kind === 'B' && d < 40) input.duck = true;
  }
  return input;
}

function simulate(g, bot, seconds = 30) {
  for (let i = 0; i < seconds * 60 && !['won', 'over'].includes(g.status); i++) step(g, bot ? bot(g) : {}, 1 / 60);
  return g;
}

export function fullRun(type, assert) {
  const p = planned(type, undefined, assert);
  planBoard(p);
  const r = runGreyboxBuild(p);
  assert.ok(r.ok, r.reason);
  done(p, 7, assert);
  p.selftest.plays = 1;
  logPlaytestNote(p, 'tooHard', 'Level 3 is mean', true);
  done(p, 8, assert);
  const a = p.art;
  a.palette = 'sunny';
  a.hero = { body: 'round', eyes: 'big', color: 1, accessory: 'hat' };
  a.enemy = { body: 'square', eyes: 'dots', color: 4, accessory: 'horns' };
  a.item = { shape: 'star', color: 2 };
  a.background = 'sky';
  a.sounds = { move: 'boing', collect: 'ding', hit: 'fanfare' };
  runArtBuild(p);
  done(p, 9, assert);
  runOutsidePlaytest(p);
  done(p, 10, assert);
  p.launch.name = 'Pip Runs';
  p.launch.pitch = p.idea.pitch;
  done(p, 11, assert);
  return p;
}

// ---------- suite ----------

export function defineTests(test, assert) {
  test('content: 11 milestones in studio order with every studio term defined once', () => {
    assert.equal(MILESTONES.length, 11);
    assert.deepEqual(MILESTONES.map((m) => m.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    assert.deepEqual(MILESTONES.map((m) => m.title).slice(0, 3), ['Big idea', 'Requirements', 'Pick an engine']);
    for (const t of ['requirements', 'scope', 'milestone', 'dependency', 'playtest', 'cutlist']) {
      assert.ok(TERMS[t], `term ${t}`);
      assert.ok(TERMS[t].line.length > 10 && TERMS[t].home >= 1 && TERMS[t].home <= 11);
    }
    assert.ok(FEATURES.some((f) => f.id === 'twoPlayers') && FEATURES.some((f) => f.id === 'tenLevels'));
  });

  test('state machine: milestones unlock in order and validate their work', () => {
    const p = reconcile(createProject());
    assert.equal(isUnlocked(p, 1), true);
    assert.equal(isUnlocked(p, 2), false);
    assert.equal(completeMilestone(p, 2).ok, false);
    assert.ok(milestoneIssues(p, 1).length >= 3);
    p.idea = { type: 'runner', pitch: 'Run fast. Jump high. Win big.', audience: 'Me' };
    assert.ok(milestoneIssues(p, 1).some((x) => /one sentence/.test(x)), 'two-sentence pitch is flagged');
    p.idea.pitch = 'A fox runs and jumps to grab acorns';
    assert.equal(completeMilestone(p, 1).ok, true);
    assert.equal(p.current, 2);
    assert.equal(isUnlocked(p, 2), true);
    for (const f of FEATURES) p.features[f.id] = 'must';
    assert.ok(milestoneIssues(p, 2).some((x) => /nice-to-have/.test(x)), 'everything must is not allowed');
  });

  test('end to end: runner goes through all 11 milestones', () => {
    const p = fullRun('runner', assert);
    assert.equal(p.completed.length, 11);
    assert.equal(p.launch.launched, true);
    assert.equal(isLocked(p, 3), true);
  });

  test('end to end: collector goes through all 11 milestones', () => {
    const p = fullRun('collector', assert);
    assert.equal(p.completed.length, 11);
    const cfg = buildGameConfig(p);
    assert.equal(cfg.type, 'collector');
    assert.equal(cfg.look.styled, true);
  });

  test('reopening: changing an earlier milestone reopens it and everything after', () => {
    const p = planned('runner', 'sparkplug', assert);
    assert.ok(p.completed.includes(6));
    p.idea.pitch = '';
    reconcile(p);
    assert.deepEqual(p.completed, []);
    assert.equal(p.current, 1);
  });

  test('engine spec sheets use the exact SPEC numbers', () => {
    assert.equal(ENGINES.sparkplug.setup, 1);
    assert.equal(ENGINES.blockyard.setup, 1);
    assert.equal(ENGINES.atlas.setup, 3);
    assert.equal(ENGINES.atlas.extraPerCard, 1);
    assert.equal(ENGINES.sparkplug.extraPerCard, 0);
    const days = (e, f) => ENGINES[e].missing.find((m) => m.feature === f).days;
    assert.equal(days('sparkplug', 'twoPlayers'), 3);
    assert.equal(days('sparkplug', 'saving'), 2);
    assert.ok(ENGINES.sparkplug.missing.some((m) => m.feature === 'tenLevels' && /more than 5 levels/i.test(m.label)));
    assert.equal(days('blockyard', 'jumping'), 4);
    assert.equal(days('blockyard', 'music'), 1);
    assert.equal(ENGINES.atlas.missing.length, 0);
  });

  test('engine fit: must-haves missing from an engine become build-it-yourself cards', () => {
    const p = planned('runner', 'sparkplug');
    p.features.twoPlayers = 'must';
    let fit = engineFit(p, 'sparkplug');
    assert.equal(fit.mustMissing.length, 1);
    assert.equal(fit.mustDays, 3);
    assert.equal(fit.fixedCost, 4);
    fit = engineFit(p, 'blockyard');
    assert.ok(fit.mustMissing.some((m) => m.feature === 'jumping' && m.days === 4), 'runner on Blockyard needs gravity');
    assert.equal(fit.typeFit, false);
    fit = engineFit(p, 'atlas');
    assert.equal(fit.missing.length, 0);
    assert.equal(fit.fixedCost, 3);
    reconcile(p);
    const cards = cardMap(buildCards(p));
    // Spec-sheet days are the true size; the kid still makes the estimate.
    assert.equal(cards['byo-twoPlayers'].specDays, 3);
    assert.equal(cards['byo-twoPlayers'].trueSize, 3);
    assert.equal(cards['byo-twoPlayers'].protect, 'must');
    assert.equal(cards['byo-saving'].specDays, 2);
    assert.equal(cards['byo-saving'].protect, null);
    assert.equal(cards.setup.specDays, 1);
  });

  test('engine fit: Atlas adds a day to every card and a 3-day setup', () => {
    const p = planned('runner', 'atlas');
    const cards = buildCards(p);
    assert.equal(cards.find((c) => c.id === 'setup').specDays, 3);
    assert.ok(cards.filter((c) => c.id !== 'setup').every((c) => c.extra === 1));
    assert.ok(!cards.some((c) => c.id.startsWith('byo-')));
    for (const c of cards) setSize(p, c.id, c.id === 'setup' ? 'L' : 'S');
    const b = budget(p);
    assert.equal(b.planTotal, 3 + (cards.length - 1) * 2);
    assert.ok(b.planTotal > BUDGET_DAYS, 'Atlas trap is visible on the board');
  });

  test('cards come from milestones 4-6 plus engine and art cards', () => {
    const p = planned('runner', 'blockyard');
    const ids = buildCards(p).map((c) => c.id);
    for (const id of ['setup', 'byo-jumping', 'byo-music', 'hero', 'enemy', 'item', 'jump', 'duck', 'level1', 'level2', 'level3', 'ui-score', 'ui-lives', 'ui-pause', 'ui-buttons', 'art-hero', 'art-enemy', 'art-item', 'art-bg', 'art-sound-move', 'art-sound-collect', 'art-sound-hit', 'art-music']) {
      assert.ok(ids.includes(id), `missing card ${id}`);
    }
    const map = cardMap(buildCards(p));
    assert.equal(map['byo-jumping'].protect, 'core', 'runner on Blockyard cannot cut gravity');
  });

  test('budget: kid sizes S/M/L, 20-day budget blocks the build when over', () => {
    const p = planned('runner', 'sparkplug');
    syncBoard(p);
    assert.equal(canStartBuild(p).ok, false);
    assert.match(canStartBuild(p).reason, /Size every card/);
    for (const c of buildCards(p)) setSize(p, c.id, 'L');
    assert.ok(budget(p).planTotal > BUDGET_DAYS);
    assert.match(canStartBuild(p).reason, /budget is 20/);
    assert.equal(runGreyboxBuild(p).ok, false);
    planBoard(p);
    for (const c of buildCards(p)) setSize(p, c.id, 'S');
    planBoard(p);
    assert.ok(budget(p).planTotal <= BUDGET_DAYS, `plan ${budget(p).planTotal}`);
    assert.equal(canStartBuild(p).ok, true);
    const blocks = dayBlocks(p);
    assert.ok(blocks.length >= BUDGET_DAYS);
  });

  test('dependencies: waiting cards show what they wait for and bad orders are refused', () => {
    const p = planned('runner', 'sparkplug');
    syncBoard(p);
    const map = cardMap(buildCards(p));
    assert.ok(waitingFor(p, map.level1, map).includes('Move: Jump'), 'levels wait on moves');
    assert.ok(waitingFor(p, map['art-enemy'], map).some((x) => /Obstacle/.test(x)), 'enemy art waits on enemy');
    assert.ok(waitingFor(p, map['art-hero'], map)[0].includes('Self-playtest'), 'art waits on self-playtest');
    // Move level1 up until it hits the moves.
    let r = { ok: true };
    for (let i = 0; i < 20 && r.ok; i++) r = moveCard(p, 'level1', -1);
    assert.equal(r.ok, false);
    assert.match(r.reason, /waits for/);
    const order = p.board.order;
    assert.ok(order.indexOf('level1') > order.indexOf('jump'));
    // Art can never jump ahead of the greybox.
    r = { ok: true };
    for (let i = 0; i < 30 && r.ok; i++) r = moveCard(p, 'art-bg', -1);
    assert.equal(r.ok, false);
    assert.match(r.reason, /self-playtest|waits for/);
    assert.ok(p.board.order.indexOf('art-bg') > p.board.order.indexOf('ui-buttons'));
  });

  test('cut list: reasons, cascades, must-have protection and the trip back to Milestone 2', () => {
    const p = planned('runner', 'sparkplug');
    syncBoard(p);
    let r = cutCard(p, 'jump', 'tooMuch');
    assert.equal(r.ok, false);
    assert.equal(r.kind, 'must');
    assert.match(r.reason, /Milestone 2/);
    assert.equal(cutCard(p, 'hero', 'tooMuch').kind, 'core');
    assert.equal(cutCard(p, 'duck', null).ok, false, 'a reason is required');
    r = cutCard(p, 'enemy', 'notMust');
    assert.ok(r.ok);
    assert.ok(r.cascaded.includes('art-enemy'), 'cutting the enemy cuts its art');
    assert.equal(p.board.cards['art-enemy'].cut, true);
    assert.ok(!p.board.order.includes('enemy'));
    assert.equal(restoreCard(p, 'art-enemy').ok, false, 'needs enemy back first');
    assert.ok(restoreCard(p, 'enemy').ok);
    assert.ok(restoreCard(p, 'art-enemy').ok);
    // levels: at least one stays
    assert.ok(cutCard(p, 'level3', 'update').ok);
    assert.ok(cutCard(p, 'level2', 'update').ok);
    assert.equal(cutBlocker(p, 'level1').kind, 'core');
    // scope change: go back to M2, make jumping nice, now it can be cut
    p.features.jumping = 'nice';
    reconcile(p);
    assert.ok(!p.completed.includes(5) || p.completed.includes(2));
    assert.ok(cutCard(p, 'jump', 'notMust').ok);
    // making it a must again un-cuts it
    p.features.jumping = 'must';
    reconcile(p);
    assert.equal(p.board.cards.jump.cut, false);
  });

  test('build: true sizes are revealed day by day and big misses run late', () => {
    const p = planned('runner', 'sparkplug');
    setTile(p, 2, 1, 0, 'O'); setTile(p, 2, 1, 1, 'C'); setTile(p, 2, 0, 2, 'C'); setTile(p, 2, 1, 5, 'C'); setTile(p, 2, 0, 9, 'C');
    assert.equal(levelTrueSize(p.levels[2]), 2);
    planBoard(p);
    const r = runGreyboxBuild(p);
    assert.ok(r.ok, r.reason);
    const l3 = r.log.find((e) => e.id === 'level3');
    assert.equal(l3.planned, 1);
    assert.equal(l3.actual, 2);
    assert.equal(l3.late, true);
    // contiguous day ranges
    r.log.forEach((e, i) => { if (i) assert.equal(e.start, r.log[i - 1].end + 1); });
    assert.ok(!r.log.some((e) => e.id.startsWith('art-')), 'art is not part of the greybox');
    const b = budget(p);
    assert.equal(b.greyDays, r.log.reduce((s, e) => s + e.actual, 0));
    assert.ok(dayBlocks(p).filter((x) => x.state === 'done').length === b.greyDays);
    assert.equal(cutCard(p, 'duck', 'tooMuch').ok, false, 'greybox cards are locked after the build');
  });

  test('self-playtest: art stays locked until at least one fix is logged', () => {
    const p = planned('runner', 'sparkplug', assert);
    planBoard(p);
    runGreyboxBuild(p);
    done(p, 7, assert);
    assert.ok(milestoneIssues(p, 8).some((x) => /Play/.test(x)));
    p.selftest.plays = 1;
    logPlaytestNote(p, 'tooEasy', 'meh', false);
    assert.equal(completeMilestone(p, 8).ok, false);
    assert.equal(artUnlocked(p), false);
    assert.equal(isUnlocked(p, 9), false);
    logPlaytestNote(p, 'floaty', '', true);
    done(p, 8, assert);
    assert.equal(artUnlocked(p), true);
    assert.equal(isUnlocked(p, 9), true);
    const cfg = buildGameConfig(p);
    assert.ok(cfg.tuning.gravity > 1, 'logged fix changes the game');
    assert.equal(cfg.look.styled, false, 'still greybox before art');
  });

  test('outside playtest: three testers with notes drawn from real design choices', () => {
    const p = planned('runner', 'sparkplug', assert);
    planBoard(p);
    cutCard(p, 'duck', 'tooMuch'); // level 3 has a low bar
    runGreyboxBuild(p);
    done(p, 7, assert);
    p.selftest.plays = 2;
    logPlaytestNote(p, 'tooHard', '', false); // skipped
    logPlaytestNote(p, 'floaty', '', true);
    done(p, 8, assert);
    const obs = observations(p);
    const keys = obs.map((o) => o.key);
    assert.ok(keys.includes('noDuckBars'), 'cut duck + low bars');
    assert.ok(keys.includes('skip-tooHard'), 'skipped fix comes back');
    assert.ok(keys.includes('fixed-floaty'), 'logged fix is praised');
    assert.ok(keys.includes('ramp'), 'ramp noticed');
    const testers = testerNotes(p);
    assert.equal(testers.length, 3);
    for (const t of testers) {
      assert.ok(t.notes.length >= 1 && t.notes.length <= 5);
      assert.ok(t.stars >= 1 && t.stars <= 5);
    }
    // Bad ramp + Atlas + one-hit hero are noticed too
    const q = planned('runner', 'atlas');
    q.levels[0].difficulty = 'hard'; q.levels[2].difficulty = 'easy';
    q.characters.hero.rule = 'lives1';
    assert.equal(rampCheck(q).ok, false);
    q.board.greyboxLog = buildCards(q).filter((c) => !c.art).map((c) => ({ id: c.id, actual: 1 }));
    const k2 = observations(q).map((o) => o.key);
    for (const k of ['noRamp', 'hardStart', 'atlas', 'oneHit']) assert.ok(k2.includes(k), k);
  });

  test('fix and launch: fixes spend remaining days and cannot exceed the budget', () => {
    const p = fullRun('runner', assert);
    const opts = fixOptions(p);
    const b = budget(p);
    let spent = 0;
    for (const o of opts) {
      const r = toggleFix(p, o.id);
      if (spent + o.fix.days <= b.left) { assert.ok(r.ok); spent += o.fix.days; }
      else { assert.equal(r.ok, false); assert.match(r.reason, /left in the budget/); }
    }
    assert.ok(budget(p).used <= Math.max(BUDGET_DAYS, b.used));
    assert.equal(budget(p).fixUsed, spent);
  });

  test('runner game: gravity, jumping over obstacles, collecting and reaching the end', () => {
    const p = planned('runner', 'sparkplug');
    planBoard(p);
    runGreyboxBuild(p);
    const cfg = buildGameConfig(p);
    assert.equal(cfg.levels.length, 3);
    assert.equal(cfg.abilities.jump, true);
    // No input: you hit the obstacle in level 1
    let g = createGame(cfg);
    simulate(g, null, 6);
    assert.ok(g.lives < cfg.hero.lives, 'standing still hits the obstacle');
    // Jumping by hand: hero leaves the ground and gravity brings it back
    g = createGame(cfg);
    step(g, { jump: true }, 1 / 60);
    assert.equal(g.hero.onGround, false);
    for (let i = 0; i < 120; i++) step(g, {}, 1 / 60);
    assert.equal(g.hero.onGround, true);
    // Bot plays all levels and wins
    g = createGame(cfg);
    simulate(g, runnerBot, 60);
    assert.equal(g.status, 'won', `status ${g.status} lives ${g.lives} level ${g.levelIndex}`);
    assert.ok(g.score > 0, 'collected treasure');
  });

  test('runner game: cut moves and cut levels are really gone', () => {
    const p = planned('runner', 'sparkplug');
    planBoard(p);
    cutCard(p, 'duck', 'tooMuch');
    cutCard(p, 'level2', 'update');
    runGreyboxBuild(p);
    const cfg = buildGameConfig(p);
    assert.equal(cfg.levels.length, 2);
    assert.deepEqual(cfg.levels.map((l) => l.n), [1, 3]);
    assert.deepEqual(cfg.levels.map((l) => l.name), ['Level 1', 'Level 2'], 'levels are renumbered, no gaps or duplicates');
    assert.equal(cfg.abilities.duck, false);
    assert.ok(!cfg.buttons.some((b) => b.action === 'duck'), 'no duck button');
    const g = createGame(cfg);
    step(g, { duck: true }, 1 / 60);
    assert.equal(g.hero.ducking, false, 'duck input does nothing');
  });

  test('collector game: 4-way moves, items, timer and a patrolling enemy', () => {
    const p = planned('collector', 'blockyard');
    planBoard(p);
    runGreyboxBuild(p);
    const cfg = buildGameConfig(p);
    assert.deepEqual(cfg.buttons.map((b) => b.action).sort(), ['down', 'jump', 'left', 'right', 'up']);
    let g = createGame(cfg);
    assert.equal(g.need, 1);
    for (let i = 0; i < 90 && g.status === 'playing'; i++) step(g, { right: true }, 1 / 60);
    assert.equal(g.score, 5, 'grabbed the item at (0,3)');
    assert.equal(g.status, 'levelDone');
    // timer runs out if you stand still
    g = createGame(cfg);
    const t0 = g.timeLeft;
    assert.ok(t0 >= 45);
    for (let i = 0; i < (t0 + 1) * 60 && g.status === 'playing'; i++) step(g, {}, 1 / 60);
    assert.equal(g.status, 'retry');
    assert.equal(g.lives, cfg.hero.lives - 1);
    // patrolling enemy moves
    g = createGame(cfg);
    const e0 = [g.enemy.r, g.enemy.c];
    for (let i = 0; i < 120; i++) step(g, {}, 1 / 60);
    assert.ok(e0[0] !== g.enemy.r || e0[1] !== g.enemy.c, 'enemy patrolled');
    // hop over a wall in level 1 path: wall at (4,4)
    g = createGame(cfg);
    g.hero.r = 4; g.hero.c = 3; g.hero.fr = 4; g.hero.fc = 3; g.hero.facing = [0, 1];
    step(g, { jump: true }, 1 / 60);
    assert.equal(g.hero.c, 5, 'hopped over the wall');
  });

  test('collector game: enemy touch costs a life', () => {
    const p = planned('collector', 'blockyard');
    p.characters.enemy.rule = 'still';
    planBoard(p);
    runGreyboxBuild(p);
    const cfg = buildGameConfig(p);
    const g = createGame(cfg);
    g.hero.r = 7; g.hero.c = 1; g.hero.fr = 7; g.hero.fc = 1; // enemy start at (7,0)
    for (let i = 0; i < 5; i++) step(g, { left: true }, 1 / 60);
    for (let i = 0; i < 30; i++) step(g, {}, 1 / 60);
    assert.equal(g.lives, cfg.hero.lives - 1);
    assert.equal(g.hero.r, 0, 'sent back to start');
  });

  test('greybox before Milestone 9, parts-kit art and sound after; cut art stays grey', () => {
    const p = fullRun('runner', assert);
    const cfg = buildGameConfig(p);
    assert.equal(cfg.look.styled, true);
    assert.equal(cfg.look.hero, true);
    const picked = { move: 'boing', collect: 'ding', hit: 'fanfare' };
    const builtCues = Object.keys(picked).filter((k) => doneCards(p).has('art-sound-' + k));
    assert.ok(builtCues.length >= 2);
    assert.deepEqual(cfg.sounds, Object.fromEntries(builtCues.map((k) => [k, picked[k]])), 'exactly the sound cues whose cards were built');
    const pre = previewConfig(p, { styled: false });
    assert.equal(pre.look.styled, false);
    assert.equal(pre.look.hero, false);
    // a project with cut hero art
    const q = planned('runner', 'sparkplug');
    planBoard(q);
    cutCard(q, 'art-hero', 'tooMuch');
    runGreyboxBuild(q);
    q.art.palette = 'ocean';
    runArtBuild(q);
    const c2 = buildGameConfig(q);
    assert.equal(c2.look.styled, true);
    assert.equal(c2.look.hero, false, 'cut hero art stays grey');
    assert.equal(c2.look.background, true);
    for (const cue of Object.values(SOUND_CUES)) for (const s of cue.presets) assert.ok(RECIPES[s], `sound ${s}`);
  });

  test('art cards: a must-have sound pass is protected until requirements change in Milestone 2', () => {
    const p = planned('runner', 'sparkplug');
    p.features.sfx = 'must';
    reconcile(p);
    planBoard(p);
    runGreyboxBuild(p);
    for (const id of SOUND_CARD_IDS) {
      const r = cutCard(p, id, 'tooMuch');
      assert.equal(r.ok, false);
      assert.equal(r.kind, 'must');
    }
    assert.equal(featureEditableAfterBuild(p, 'sfx'), true, 'sound effects are art-only, so they can still change');
    p.features.sfx = 'nice'; // scope change in Milestone 2 (still allowed for art-only features)
    reconcile(p);
    for (const id of SOUND_CARD_IDS) assert.ok(cutCard(p, id, 'tooMuch').ok);
    p.art.sounds = { move: 'boing', collect: 'ding', hit: 'fanfare' };
    assert.ok(runArtBuild(p).ok);
    assert.equal(buildGameConfig(p).sounds, null, 'cut sound cues are really gone');
  });

  test('art pass spends from the same 20-day budget', () => {
    const p = planned('runner', 'sparkplug');
    planBoard(p);
    runGreyboxBuild(p);
    const before = budget(p).used;
    runArtBuild(p);
    const after = budget(p).used;
    assert.ok(after > before);
    assert.equal(after - before, p.board.artLog.reduce((s, e) => s + e.actual, 0));
    assert.ok(doneCards(p).has('art-hero'));
  });

  test('UI wireframe: flags overlaps and buttons under 60pt', () => {
    const p = planned('runner', 'sparkplug');
    assert.equal(wireframeIssues(p).length, 0);
    p.wireframe.boxes['btn-jump'] = { x: 10, y: 10, w: 50, h: 50 };
    const issues = wireframeIssues(p);
    assert.ok(issues.some((i) => i.kind === 'small'));
    assert.ok(issues.some((i) => i.kind === 'overlap'));
    assert.ok(milestoneIssues(p, 6).length > 0);
    p.wireframe.boxes['btn-jump'] = { x: 200, y: 470, w: 60, h: 60 };
    assert.equal(wireframeIssues(p).length, 0);
    p.wireframe.boxes.score = { x: 330, y: 10, w: 60, h: 30 };
    assert.ok(wireframeIssues(p).some((i) => i.kind === 'off'));
    // Score and lives are not buttons, so they may be smaller than 60.
    p.wireframe.boxes.score = { x: 10, y: 10, w: 80, h: 30 };
    assert.equal(wireframeIssues(p).length, 0);
    // The game's buttons go where the kid put them
    planBoard(p); runGreyboxBuild(p);
    const jump = buildGameConfig(p).buttons.find((b) => b.action === 'jump');
    assert.equal(jump.x, 200);
    assert.equal(jump.y, 470);
  });

  test('levels: tiles respect rows and tools, ramp check, must-have moves required', () => {
    const p = planned('runner', 'sparkplug');
    assert.equal(setTile(p, 0, 0, 0, 'O'), false, 'obstacles go on the ground');
    assert.equal(setTile(p, 0, 1, 0, 'B'), false, 'low bars go in the air');
    assert.equal(rampCheck(p).ok, true);
    p.moves = ['duck'];
    reconcile(p);
    assert.ok(milestoneIssues(p, 5).some((x) => /Jumping is a must-have/.test(x)));
    p.moves = ['jump'];
    reconcile(p);
    assert.ok(!Object.values(p.levels[2].tiles).includes('B'), 'removing duck removes low bars from the editor');
  });

  test('localStorage: save, restore and start over', () => {
    const storage = memoryStorage();
    const p = fullRun('collector', assert);
    assert.ok(saveProject(storage, p));
    assert.ok(storage.getItem(STORAGE_KEY).length > 100);
    const back = loadProject(storage);
    assert.deepEqual(back.completed, p.completed);
    assert.equal(back.launch.name, 'Pip Runs');
    assert.deepEqual(buildGameConfig(back).levels.length, buildGameConfig(p).levels.length);
    assert.equal(deserialize('not json'), null);
    assert.equal(deserialize(JSON.stringify({ app: 'other', version: 1, project: {} })), null);
    const partial = deserialize(JSON.stringify({ app: 'tiny-studio', version: 1, project: { idea: { type: 'runner', pitch: 'x', audience: '' } } }));
    assert.equal(partial.idea.type, 'runner');
    assert.equal(partial.levels.length, 3);
    assert.ok(Array.isArray(partial.completed));
    assert.equal(serialize(back), serialize(deserialize(serialize(back))));
    clearProject(storage);
    assert.equal(loadProject(storage), null);
  });

  // ---------- review fixes ----------

  test('storage: test runs save under their own key and never touch a real project', () => {
    assert.equal(storageKeyFor(''), STORAGE_KEY);
    assert.equal(storageKeyFor('?smoke=123'), SMOKE_KEY);
    assert.ok(SMOKE_KEY !== STORAGE_KEY);
    const storage = memoryStorage();
    const real = reconcile(createProject());
    real.idea.pitch = 'My real game';
    saveProject(storage, real);
    const scratch = reconcile(createProject());
    saveProject(storage, scratch, SMOKE_KEY);
    clearProject(storage, SMOKE_KEY);
    assert.equal(loadProject(storage, SMOKE_KEY), null);
    assert.equal(loadProject(storage).idea.pitch, 'My real game', 'the real project survives a test reset');
  });

  test('art: the first color swatch (index 0) is a real pick', () => {
    const p = planned('runner', 'sparkplug', assert);
    planBoard(p);
    runGreyboxBuild(p);
    p.art.palette = 'sunny';
    p.art.hero = { body: 'round', eyes: 'big', color: 0, accessory: 'hat' };
    p.art.enemy = { body: 'square', eyes: 'dots', color: 0, accessory: 'none' };
    p.art.item = { shape: 'star', color: 0 };
    p.art.background = 'sky';
    p.art.sounds = { move: 'boing', collect: 'ding', hit: 'bonk' };
    assert.deepEqual(milestoneIssues(p, 9), ['Run the art pass.']);
    p.art.hero.color = null;
    assert.ok(milestoneIssues(p, 9).some((x) => /hero parts/.test(x)), 'no color picked is still flagged');
  });

  test('art pass: a restored art card must be sized, and the plan must fit the 20 days', () => {
    const p = planned('runner', 'sparkplug');
    planBoard(p);
    p.board.cards['art-bg'].size = null; // cut before the kid ever sized it
    assert.ok(cutCard(p, 'art-bg', 'tooMuch').ok);
    assert.ok(runGreyboxBuild(p).ok);
    assert.ok(restoreCard(p, 'art-bg').ok, 'art cards can come back before the art pass');
    let r = runArtBuild(p);
    assert.equal(r.ok, false);
    assert.match(r.reason, /Size every art card/);
    assert.equal(p.art.built, false);
    // too big a plan is refused
    for (const c of buildCards(p).filter((x) => x.art)) if (!p.board.cards[c.id].cut) setSize(p, c.id, 'L');
    const b = budget(p);
    assert.ok(b.greyDays + b.planArt > BUDGET_DAYS);
    r = runArtBuild(p);
    assert.equal(r.ok, false);
    assert.match(r.reason, /budget/);
    assert.equal(p.art.built, false);
    // cut until it fits, then it runs
    for (const c of buildCards(p).filter((x) => x.art)) {
      if (canRunArtBuild(p).ok) break;
      if (!p.board.cards[c.id].cut && !c.protect) cutCard(p, c.id, 'tooMuch');
    }
    assert.ok(canRunArtBuild(p).ok, canRunArtBuild(p).reason);
    assert.ok(runArtBuild(p).ok);
  });

  test('2 players: built into Blockyard, a real second hero with its own controls', () => {
    const p = planned('collector', 'blockyard');
    planBoard(p);
    runGreyboxBuild(p);
    assert.ok(featureBuilt(p, 'twoPlayers'));
    const cfg = buildGameConfig(p);
    assert.equal(cfg.twoPlayers, true);
    const g = createGame(cfg);
    assert.equal(g.heroes.length, 2);
    assert.equal(activeHeroes(g).length, 1, 'Player 2 joins when they press a button');
    const p2 = g.heroes[1];
    const start = [p2.r, p2.c];
    for (let i = 0; i < 30; i++) step(g, { p2down: true }, 1 / 60);
    assert.equal(g.p2Joined, true);
    assert.ok(p2.r > start[0], 'Player 2 moved down with their own controls');
    assert.equal(g.hero.r, 0, 'Player 1 did not move');
    for (let i = 0; i < 30; i++) step(g, { right: true }, 1 / 60);
    assert.ok(g.hero.c > 0, 'Player 1 still moves with their controls');
  });

  test('2 players: on Sparkplug only when "Build 2 players yourself" is built', () => {
    const p = planned('runner', 'sparkplug');
    planBoard(p); // cuts byo-twoPlayers
    runGreyboxBuild(p);
    assert.equal(buildGameConfig(p).twoPlayers, false, 'cut 2-player card: no Player 2');
    assert.equal(createGame(buildGameConfig(p)).heroes.length, 1);
    const q = planned('runner', 'sparkplug');
    q.features.twoPlayers = 'must';
    reconcile(q);
    planBoard(q);
    for (const id of ['ui-lives', 'ui-score', 'art-enemy', 'art-item', 'art-bg', 'level3']) {
      if (budget(q).planTotal <= BUDGET_DAYS) break;
      cutCard(q, id, 'tooMuch');
    }
    assert.ok(runGreyboxBuild(q).ok, canStartBuild(q).reason);
    assert.ok(doneCards(q).has('byo-twoPlayers'));
    const cfg = buildGameConfig(q);
    assert.equal(cfg.twoPlayers, true);
    const g = createGame(cfg);
    step(g, { p2jump: true }, 1 / 60);
    assert.equal(g.heroes[1].onGround, false, 'Player 2 jumps on their own button');
    assert.equal(g.hero.onGround, true, 'Player 1 stays on the ground');
  });

  test('cut enemy and collectible cards are really gone from the levels', () => {
    const p = planned('runner', 'sparkplug');
    p.levels[0].goal = 'flag3';
    setTile(p, 0, 1, 10, 'C'); setTile(p, 0, 1, 12, 'C');
    planBoard(p);
    assert.ok(cutCard(p, 'enemy', 'tooMuch').ok);
    assert.ok(cutCard(p, 'item', 'tooMuch').ok);
    runGreyboxBuild(p);
    const cfg = buildGameConfig(p);
    assert.deepEqual(cfg.spawn, { enemy: false, item: false });
    const g = createGame(cfg);
    assert.ok(!g.things.some((t) => t.kind === 'O'), 'no obstacles');
    assert.ok(!g.things.some((t) => t.kind === 'C'), 'no treasure');
    simulate(g, runnerBot, 15);
    assert.ok(g.status !== 'retry', 'a "3 treasures" goal with no treasure card becomes "reach the flag"');
    assert.equal(g.levelIndex > 0 || g.status === 'won' || g.status === 'levelDone', true);
    // collector: the enemy can be cut, the collectible is the core of the game
    const q = planned('collector', 'blockyard');
    planBoard(q);
    assert.equal(cutCard(q, 'item', 'tooMuch').ok, false, 'collectibles are core in a collector');
    assert.ok(cutCard(q, 'enemy', 'tooMuch').ok);
    runGreyboxBuild(q);
    assert.equal(createGame(buildGameConfig(q)).enemy, null);
  });

  test('requirements changed after the build never sneak in engine work', () => {
    const p = planned('collector', 'blockyard');
    planBoard(p);
    if (!p.board.cards['byo-music'].cut) assert.ok(cutCard(p, 'byo-music', 'tooMuch').ok);
    assert.ok(p.board.cards['art-music'].cut, 'music art goes with its engine card');
    runGreyboxBuild(p);
    assert.equal(featureEditableAfterBuild(p, 'music'), false, 'Blockyard needs a build-it-yourself card for music');
    assert.equal(featureEditableAfterBuild(p, 'sfx'), true);
    const s = planned('runner', 'sparkplug');
    planBoard(s); runGreyboxBuild(s);
    assert.equal(featureEditableAfterBuild(s, 'music'), true, 'Sparkplug has music built in');
    // Even if the requirement is forced, the game only gets music when the engine card is really built.
    p.features.music = 'must';
    reconcile(p);
    assert.equal(p.board.cards['byo-music'].cut, false);
    for (const c of buildCards(p).filter((x) => x.art)) if (!p.board.cards[c.id].size) setSize(p, c.id, 'S');
    p.art.sounds = { move: 'boing', collect: 'ding', hit: 'bonk' };
    for (const id of ['art-enemy', 'art-item', 'art-bg']) if (!canRunArtBuild(p).ok) cutCard(p, id, 'tooMuch');
    assert.ok(runArtBuild(p).ok, canRunArtBuild(p).reason);
    assert.ok(!doneCards(p).has('art-music'), 'music art waits on an engine card that was never built');
    assert.equal(buildGameConfig(p).music, false);
  });

  test('levels: a "3 treasures" goal needs 3 treasures on the grid', () => {
    const p = planned('runner', 'sparkplug');
    p.levels[0].goal = 'flag3';
    assert.ok(milestoneIssues(p, 5).some((x) => /Level 1's goal needs 3 treasures/.test(x)));
    setTile(p, 0, 1, 10, 'C'); setTile(p, 0, 1, 12, 'C');
    assert.ok(!milestoneIssues(p, 5).some((x) => /3 treasures/.test(x)));
  });

  test('levels: one list for the game and the store card, even with a cut level and 10 levels', () => {
    const p = planned('collector', 'blockyard');
    p.board.greyboxLog = ['setup', 'hero', 'enemy', 'item', 'level1', 'level2', 'bonusLevels'].map((id) => ({ id, actual: 0 }));
    const lv = playableLevels(p);
    assert.equal(lv.length, 9, '2 built levels + 7 remixes');
    assert.equal(new Set(lv.map((l) => l.name)).size, 9, 'no duplicate level names');
    assert.deepEqual(lv.map((l) => l.name), [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `Level ${n}`));
    assert.equal(buildGameConfig(p).levels.length, lv.length);
    p.board.greyboxLog.push({ id: 'level3', actual: 0 });
    assert.equal(playableLevels(p).length, 10);
  });

  test('sizing: the kid estimates engine cards too, and each sound cue is its own card', () => {
    const p = planned('runner', 'atlas');
    syncBoard(p);
    assert.ok(setSize(p, 'setup', 'S').ok, 'engine setup is estimated by the kid');
    const map = cardMap(buildCards(p));
    assert.equal(plannedDays(map.setup, p.board.cards.setup), 1);
    for (const id of SOUND_CARD_IDS) assert.ok(map[id], `card ${id}`);
    assert.ok(!map['art-sounds']);
    const q = planned('runner', 'sparkplug');
    planBoard(q);
    setSize(q, 'setup', 'L');
    runGreyboxBuild(q);
    const e = q.board.greyboxLog.find((x) => x.id === 'setup');
    assert.equal(e.planned, 3);
    assert.equal(e.actual, 1, 'the true size from the spec sheet is revealed by the build');
    assert.ok(cutCard(q, 'art-sound-hit', 'tooMuch').ok, 'one sound cue can be cut on its own');
    q.art.sounds = { move: 'boing', collect: 'ding', hit: null };
    assert.ok(!milestoneIssues(q, 9).some((x) => /sound/.test(x)), 'a cut cue does not need a pick');
    runArtBuild(q);
    assert.deepEqual(buildGameConfig(q).sounds, { move: 'boing', collect: 'ding' });
  });

  test('every launch fix really changes the game', () => {
    const base = JSON.stringify(tuningFrom([]));
    for (const e of FIX_EFFECTS) assert.ok(JSON.stringify(tuningFrom([e])) !== base, `fix ${e} does something`);
    for (const type of ['runner', 'collector']) {
      for (const engine of ['sparkplug', 'blockyard', 'atlas']) {
        const p = planned(type, engine);
        p.characters.hero.rule = 'lives1';
        p.characters.enemy = { ...p.characters.enemy, speed: 'fast', size: 'big' };
        for (const o of observations(p)) if (o.fix) assert.ok(FIX_EFFECTS.includes(o.fix.effect), `${o.key} uses a real effect (${o.fix.effect})`);
      }
    }
  });

  test('fix: "Space out the buttons" really separates crowded buttons', () => {
    const p = planned('collector', 'blockyard');
    const b = p.wireframe.boxes;
    b['btn-up'] = { x: 100, y: 420, w: 64, h: 64 };
    b['btn-down'] = { x: 166, y: 420, w: 64, h: 64 };
    b['btn-left'] = { x: 232, y: 420, w: 64, h: 64 };
    b['btn-right'] = { x: 100, y: 486, w: 64, h: 64 };
    b['btn-jump'] = { x: 166, y: 486, w: 64, h: 64 };
    planBoard(p);
    runGreyboxBuild(p);
    assert.ok(observations(p).some((o) => o.key === 'crowded'));
    const gap = (a, c) => Math.max(Math.max(a.x, c.x) - Math.min(a.x + a.w, c.x + c.w), Math.max(a.y, c.y) - Math.min(a.y + a.h, c.y + c.h));
    const minGap = (list) => Math.min(...list.flatMap((a, i) => list.slice(i + 1).map((c) => gap(a, c))));
    assert.ok(minGap(buildGameConfig(p).buttons) < 8);
    p.launch.fixes = [{ id: 'x', title: 'Space out the buttons', days: 1, effect: 'spaceButtons' }];
    const after = buildGameConfig(p).buttons;
    assert.ok(minGap(after) >= 8, `min gap ${minGap(after)}`);
    for (const c of after) assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 360 && c.y + c.h <= 560 && c.w >= 60, 'still on screen and tappable');
    assert.equal(minGap(spaceOut([{ x: 0, y: 0, w: 60, h: 60 }, { x: 10, y: 0, w: 60, h: 60 }])) >= 8, true);
  });

  test('fix: "Polish the engine" makes jumps forgiving', () => {
    const p = planned('runner', 'sparkplug');
    planBoard(p);
    runGreyboxBuild(p);
    const tryLateJump = (cfg) => {
      const g = createGame(cfg);
      step(g, { jump: true }, 1 / 60);
      let i = 0;
      while (!(g.hero.vy > 0 && g.hero.y > RUNNER.groundY - g.hero.h - 12) && i++ < 200) step(g, {}, 1 / 60);
      step(g, { jump: true }, 1 / 60); // pressed a moment before landing
      for (let k = 0; k < 12 && !g.hero.onGround; k++) step(g, { jump: true }, 1 / 60);
      for (let k = 0; k < 3; k++) step(g, {}, 1 / 60);
      return g.hero.onGround === false && g.hero.vy < 0;
    };
    assert.equal(tryLateJump(buildGameConfig(p)), false, 'without the fix an early press is lost');
    p.launch.fixes = [{ id: 'x', title: 'Polish the engine’s rough edges', days: 2, effect: 'smooth' }];
    assert.equal(tryLateJump(buildGameConfig(p)), true, 'with the fix the jump is remembered and happens on landing');
  });

  test('greybox stays greybox: Milestone 8 play after art, and the playtest log closes', () => {
    const p = fullRun('runner', assert);
    const grey = buildGameConfig(p, { greybox: true });
    assert.equal(grey.look.styled, false);
    assert.equal(grey.look.hero, false);
    assert.equal(grey.sounds, null);
    assert.equal(grey.music, false);
    assert.equal(buildGameConfig(p).look.styled, true);
    assert.equal(selftestLocked(p), true);
    const n = p.selftest.notes.length;
    assert.equal(logPlaytestNote(p, 'tooEasy', 'free fix?', true), false);
    assert.equal(p.selftest.notes.length, n, 'no free fixes after the art pass');
  });

  if (typeof document !== 'undefined') {
    test('read aloud: section text includes the words on choice buttons', async () => {
      const { renderMilestone } = await import('../src/ui.js');
      const { GAME_TYPES } = await import('../src/content.js');
      const p = reconcile(createProject());
      const el = document.createElement('div');
      el.innerHTML = renderMilestone(p, 1, {});
      const sec = [...el.querySelectorAll('[data-section]')].find((x) => /Game type/.test(x.textContent));
      const text = readableText(sec);
      for (const t of Object.values(GAME_TYPES)) {
        assert.ok(text.includes(t.name), `reads "${t.name}"`);
        assert.ok(text.includes(t.line), `reads the ${t.name} description`);
      }
      assert.ok(!/Read aloud/.test(text), 'does not read the speaker button');
    });
  }
}
