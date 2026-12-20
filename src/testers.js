// Three simulated testers. Their notes come from the kid's real design choices.
import { TESTERS, BUDGET_DAYS } from './content.js';
import { buildCards, budget, doneCards, ENGINES, SOUND_CARD_IDS } from './engine.js';

/**
 * Every observation the build supports. Each: { key, kind: 'good'|'problem', text, who?, fix? }
 * fix: { label, days, effect } - effect is a tuning change applied in the final game.
 */
export function observations(p) {
  const obs = [];
  const add = (o) => obs.push(o);
  const type = p.idea.type;
  const done = doneCards(p);
  const cards = buildCards(p);
  const cut = (id) => cards.some((c) => c.id === id) && !done.has(id);
  const notes = p.selftest.notes;
  const fixed = (pick) => notes.some((n) => n.pick === pick && n.fix);
  const skipped = (pick) => notes.some((n) => n.pick === pick && !n.fix) && !fixed(pick);
  const levelsLeft = p.levels.map((lv, i) => ({ lv, i })).filter(({ i }) => done.has(`level${i + 1}`));
  const eng = ENGINES[p.engine.id];
  const b = budget(p);

  // Engine fit
  if (eng && eng.bestFor !== 'any' && eng.bestFor !== type) {
    add({ key: 'engineFit', kind: 'problem', who: 'leo', text: `It feels a bit odd. ${eng.name} is really made for ${eng.bestFor} games, and it shows.`, fix: { label: 'Polish the engine’s rough edges', days: 2, effect: 'smooth' } });
  }
  if (done.has('byo-jumping')) add({ key: 'byoJump', kind: 'problem', who: 'maya', text: 'The jumping feels a bit homemade and stiff.', fix: { label: 'Tune the homemade jump', days: 1, effect: 'floaty' } });
  if (eng && eng.id === 'atlas') add({ key: 'atlas', kind: 'problem', who: 'leo', text: 'The game is small for how long it took. Was that big engine worth it?' });
  if (eng && eng.bestFor === type) add({ key: 'engineGood', kind: 'good', who: 'leo', text: `Everything moves smoothly. ${eng.name} was a good fit.` });

  // Self-playtest follow-through
  const pickText = {
    tooHard: 'It’s way too hard. I gave up on level 1.',
    tooEasy: 'Too easy. I won without trying.',
    heroSlow: 'The hero is sooo slow.',
    heroFast: 'The hero zooms too fast to control.',
    floaty: 'The jumps feel like floating on the moon.',
    enemyUnfair: 'The enemy always gets me. Not fair!',
    tooShort: 'The timer runs out before I can do anything.',
    hitUnfair: 'I got hit when I didn’t even touch anything!',
  };
  const pickFix = {
    tooHard: 'easier', tooEasy: 'harder', heroSlow: 'heroFaster', heroFast: 'heroSlower', floaty: 'floaty', enemyUnfair: 'enemySlower', tooShort: 'moreTime', hitUnfair: 'smallerHits',
  };
  for (const [pick, text] of Object.entries(pickText)) {
    if (skipped(pick)) add({ key: `skip-${pick}`, kind: 'problem', who: pick === 'tooHard' || pick === 'enemyUnfair' ? 'ava' : 'maya', text: `${text} (You noticed this in your self-playtest but skipped the fix.)`, fix: { label: `Fix it now: ${pickText[pick].split('.')[0].toLowerCase()}`, days: 2, effect: pickFix[pick] } });
    if (fixed(pick)) add({ key: `fixed-${pick}`, kind: 'good', who: 'ava', text: { tooHard: 'Hard but fair. I can do it!', tooEasy: 'Just challenging enough.', heroSlow: 'The hero feels quick and fun.', heroFast: 'Easy to control the hero.', floaty: 'Jumping feels snappy!', enemyUnfair: 'The enemy is tricky but fair.', tooShort: 'There’s just enough time.', hitUnfair: 'Getting hit feels fair.' }[pick] });
  }
  if (!notes.some((n) => !n.fix) && notes.length >= 2) add({ key: 'allFixed', kind: 'good', who: 'leo', text: 'It feels really polished. You must have tested it a lot.' });

  // Cut features really missing
  if (cut('duck') || (!p.moves.includes('duck') && type === 'runner')) {
    const bars = levelsLeft.some(({ lv }) => Object.values(lv.tiles).includes('B'));
    if (bars) add({ key: 'noDuckBars', kind: 'problem', who: 'maya', text: 'I keep bonking into the low bars and there’s no duck button!', fix: { label: 'Raise the low bars', days: 1, effect: 'removeBars' } });
  }
  if (p.levels.some((_, i) => cut(`level${i + 1}`))) add({ key: 'levelsCut', kind: 'problem', who: 'maya', text: `Only ${levelsLeft.length} level${levelsLeft.length > 1 ? 's' : ''}? I wanted more!` });
  if (cut('ui-score')) add({ key: 'noScore', kind: 'problem', who: 'leo', text: 'I couldn’t tell how many points I had.' });
  if (cut('ui-lives')) add({ key: 'noLives', kind: 'problem', who: 'ava', text: 'I didn’t know how many lives I had left.' });
  if (cut('ui-pause')) add({ key: 'noPause', kind: 'problem', who: 'ava', text: 'My mum called me for dinner and I couldn’t pause!' });
  if (p.features.music && !done.has('art-music')) add({ key: 'noMusic', kind: 'problem', who: 'maya', text: 'It’s really quiet. Some music would help.' });
  if (done.has('art-music')) add({ key: 'music', kind: 'good', who: 'maya', text: 'The music is so catchy!' });
  const cutSounds = SOUND_CARD_IDS.filter(cut);
  if (cutSounds.length === SOUND_CARD_IDS.length) add({ key: 'noSfx', kind: 'problem', who: 'ava', text: 'Nothing makes a sound when I jump or collect.' });
  else if (cutSounds.length) add({ key: 'someSfx', kind: 'problem', who: 'ava', text: 'Some things make a sound and some are silent. Weird!' });
  for (const [id, label] of [['art-hero', 'hero'], ['art-enemy', type === 'collector' ? 'enemy' : 'obstacle'], ['art-item', 'treasure']]) {
    if (cut(id)) add({ key: `grey-${id}`, kind: 'problem', who: 'leo', text: `Why is the ${label} still a grey box?` });
  }
  if (done.has('art-hero') && done.has('art-bg')) add({ key: 'looks', kind: 'good', who: 'ava', text: 'I love how the hero looks!' });

  // Difficulty ramp
  const d = levelsLeft.map(({ lv }) => ['easy', 'medium', 'hard'].indexOf(lv.difficulty));
  const h = levelsLeft.map(({ lv }) => Object.values(lv.tiles).filter((t) => t === 'O' || t === 'B' || t === 'W').length);
  const ramps = d.every((x, i) => i === 0 || x > d[i - 1]) && h.every((x, i) => i === 0 || x >= h[i - 1]);
  if (levelsLeft.length > 1 && ramps) add({ key: 'ramp', kind: 'good', who: 'leo', text: 'Each level got a bit harder. Just right.' });
  if (levelsLeft.length > 1 && !ramps) add({ key: 'noRamp', kind: 'problem', who: 'leo', text: 'A later level felt easier than an earlier one. Weird!', fix: { label: 'Re-tune level difficulty', days: 1, effect: 'ramp' } });
  if (levelsLeft.length && levelsLeft[0].lv.difficulty === 'hard') add({ key: 'hardStart', kind: 'problem', who: 'ava', text: 'The very first level is hard. I needed time to learn.', fix: { label: 'Make level 1 gentler', days: 1, effect: 'easier' } });

  // UI wireframe: buttons that are barely big enough or crowded
  const boxes = p.wireframe.boxes;
  const btns = Object.entries(boxes).filter(([id]) => id.startsWith('btn-') || id === 'pause');
  if (btns.some(([, bx]) => bx.w < 70 || bx.h < 70)) add({ key: 'smallButtons', kind: 'problem', who: 'ava', text: 'The buttons are kind of small for my thumbs.', fix: { label: 'Make buttons bigger', days: 1, effect: 'biggerButtons' } });
  else add({ key: 'bigButtons', kind: 'good', who: 'ava', text: 'The buttons are big and easy to press.' });
  const close = btns.some(([a, ba], i) => btns.slice(i + 1).some(([, bb]) => gap(ba, bb) < 8));
  if (close) add({ key: 'crowded', kind: 'problem', who: 'maya', text: 'I kept pressing the wrong button. They’re squished together.', fix: { label: 'Space out the buttons', days: 1, effect: 'spaceButtons' } });

  // Characters
  const { hero, enemy } = p.characters;
  if (hero.rule === 'lives1') add({ key: 'oneHit', kind: 'problem', who: 'ava', text: 'One hit and game over? That’s harsh.', fix: { label: 'Give the hero 3 lives', days: 1, effect: 'moreLives' } });
  if (enemy.speed === 'fast' && enemy.size === 'big') add({ key: 'bigFast', kind: 'problem', who: 'ava', text: `The ${enemy.name || 'enemy'} is big AND fast. Scary!`, fix: { label: 'Slow the enemy a little', days: 1, effect: 'enemySlower' } });
  if (hero.speed === 'fast') add({ key: 'fastHero', kind: 'good', who: 'maya', text: `${hero.name || 'The hero'} is so fast, I love it!` });

  // Schedule
  if (b.used > BUDGET_DAYS) add({ key: 'late', kind: 'problem', who: 'leo', text: `I heard it came out ${b.used - BUDGET_DAYS} day${b.used - BUDGET_DAYS > 1 ? 's' : ''} late. Worth the wait though.` });

  return obs;
}

function gap(a, b) {
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
  const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  return Math.max(dx, dy);
}

/** Deal observations to the three testers: each gets up to 3 notes, problems first, at least one good one when possible. */
export function testerNotes(p) {
  const obs = observations(p);
  const out = TESTERS.map((t) => ({ ...t, notes: [] }));
  const byId = Object.fromEntries(out.map((t) => [t.id, t]));
  const problems = obs.filter((o) => o.kind === 'problem');
  const goods = obs.filter((o) => o.kind === 'good');
  const deal = (list, limit) => {
    for (const o of list) {
      let t = byId[o.who];
      if (!t || t.notes.length >= limit) t = out.slice().sort((a, b) => a.notes.length - b.notes.length)[0];
      if (t.notes.length < limit) t.notes.push(o);
    }
  };
  deal(problems, 2);
  deal(goods, 3);
  out.forEach((t) => {
    t.notes = t.notes.map((n) => ({ ...n, id: `${t.id}-${n.key}` }));
    const bad = t.notes.filter((n) => n.kind === 'problem').length;
    t.stars = Math.max(1, Math.min(5, 5 - bad + (t.notes.length - bad > 0 ? 0 : -1)));
    if (!t.notes.length) t.notes.push({ id: `${t.id}-fun`, key: 'fun', kind: 'good', text: 'That was fun! Can I play again?' });
  });
  return out;
}
