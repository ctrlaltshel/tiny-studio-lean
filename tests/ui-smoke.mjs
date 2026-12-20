// Clicks through all 11 milestones in the real app (in an iframe at 390x844, like an iPhone),
// checking tap target sizes and horizontal overflow on every screen. Driven by verify_static.py.
// The app is loaded with ?smoke=..., so it saves under SMOKE_KEY. This page only ever removes that key:
// it never clears localStorage, so a kid's real saved project is safe even on the same origin.
import { SMOKE_KEY, serialize } from '../src/storage.js';
import { planned, planBoard } from './suite.mjs';
const frame = document.getElementById('app');
const list = document.getElementById('results');
let pass = 0, fail = 0;
const log = (ok, msg) => { const li = document.createElement('li'); li.className = ok ? 'pass' : 'fail'; li.textContent = `${ok ? 'PASS' : 'FAIL'} ${msg}`; list.appendChild(li); ok ? pass++ : fail++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const doc = () => frame.contentDocument;
const win = () => frame.contentWindow;
const $ = (s) => doc().querySelector(s);
const $$ = (s) => [...doc().querySelectorAll(s)];

async function load() {
  frame.src = '../index.html?smoke=' + Date.now();
  await new Promise((r) => { frame.onload = r; });
  for (let i = 0; i < 100 && doc().documentElement.dataset.booted !== 'true'; i++) await wait(50);
  win().confirm = () => true;
  win().addEventListener('error', (e) => { appErrors.push(String(e.message || e.error)); });
}
const appErrors = [];
function click(sel) {
  const el = typeof sel === 'string' ? $(sel) : sel;
  if (!el) throw new Error(`missing element ${sel}`);
  if (el.disabled) throw new Error(`disabled element ${typeof sel === 'string' ? sel : el.outerHTML.slice(0, 120)}`);
  el.click();
}
function type(sel, text) {
  const el = $(sel);
  if (!el) throw new Error(`missing input ${sel}`);
  el.value = text;
  el.dispatchEvent(new (win().Event)('input', { bubbles: true }));
}
const set = (path, value) => click(`[data-act="set"][data-path="${path}"][data-value="${value}"]`);
const doneCount = () => $$('.ms.done').length;
const project = () => win().__tinyStudio.project;

function layoutCheck(label) {
  const d = doc();
  const w = d.documentElement.scrollWidth;
  log(w <= 390, `${label}: no horizontal overflow (scrollWidth ${w})`);
  const small = $$('button, [role=button], input[type=text], textarea').filter((el) => {
    if (el.closest('[hidden]') || el.closest('.legend')) return false;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return false;
    if (el.classList.contains('wbox')) return false; // wireframe boxes use a 60px ::after hit area
    return r.width < 59.5 || r.height < 59.5;
  });
  log(small.length === 0, `${label}: every tap target >= 60px${small.length ? ' (small: ' + small.slice(0, 4).map((e) => `${e.className || e.tagName} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`).join(', ') + ')' : ''}`);
}

// ?stop=N stops when Milestone N opens (for screenshots); &play=1 opens the game there; &scroll=Y scrolls.
const params = new URLSearchParams(location.search);
const stopAt = Number(params.get('stop')) || 0;
if (stopAt) document.body.classList.add('shot');
class Stop extends Error {}
function complete(n) {
  click(`[data-act="complete"][data-n="${n}"]`);
  log(doneCount() === n, `Milestone ${n} completes (done: ${doneCount()})`);
  if (stopAt === n + 1) throw new Stop();
}

function selectBox(id) {
  const el = $(`[data-box="${id}"]`);
  const r = el.getBoundingClientRect();
  const opts = { bubbles: true, clientX: r.left + 2, clientY: r.top + 2, pointerId: 1 };
  el.dispatchEvent(new (win().PointerEvent)('pointerdown', opts));
  el.dispatchEvent(new (win().PointerEvent)('pointerup', opts));
}
function nudge(dx, dy) {
  for (let i = 0; i < Math.abs(dx) / 10; i++) click(`[data-act="wf-nudge"][data-dx="${Math.sign(dx) * 10}"][data-dy="0"]`);
  for (let i = 0; i < Math.abs(dy) / 10; i++) click(`[data-act="wf-nudge"][data-dx="0"][data-dy="${Math.sign(dy) * 10}"]`);
}

async function run() {
  localStorage.removeItem(SMOKE_KEY);
  await load();
  log($$('.ms').length === 11, 'timeline has 11 milestones');
  log(!!$('meta[name=viewport][content*="viewport-fit=cover"]'), 'viewport meta');
  layoutCheck('M1');
  log(/New word: Milestone/.test($('#main').textContent) && /New word: Pitch/.test($('#main').textContent), 'M1 explains milestone and pitch');
  {
    const sec = $$('[data-section]').find((x) => /Game type/.test(x.querySelector('h3') ? x.querySelector('h3').textContent : ''));
    const said = win().__tinyStudio.readableText(sec);
    log(/Runner/.test(said) && /Collector/.test(said) && /runs to the right/.test(said) && /Seen from above/.test(said), `M1 read-aloud includes the game type names and descriptions (${said.slice(0, 80)}...)`);
  }

  // M1
  set('idea.type', 'runner');
  type('#pitch', 'A fox races through the woods to grab every acorn.');
  type('#aud', 'Kids like me');
  complete(1);

  // M2
  log(/New word: Requirements/.test($('#main').textContent) && /New word: Scope/.test($('#main').textContent), 'M2 explains requirements and scope');
  for (const path of $$('[data-act="set"][data-value="nice"]').map((b) => b.dataset.path)) set(path, 'nice');
  set('features.jumping', 'must');
  layoutCheck('M2');
  complete(2);

  // M3
  log($$('.sheet').length === 3 && /\+3 day/.test($('.sheets').textContent) && /\+4 day/.test($('.sheets').textContent), 'M3 shows three spec sheets with SPEC numbers');
  click('[data-act="set"][data-path="engine.id"][data-value="sparkplug"]');
  type('#reason', 'It is made for runners');
  layoutCheck('M3');
  complete(3);

  // reload: restored from localStorage
  await load();
  log(project().current === 4 && doneCount() === 3, 'progress restored from localStorage after reload');

  // M4
  type('#hn', 'Pip'); set('characters.hero.speed', 'medium'); set('characters.hero.size', 'medium'); set('characters.hero.rule', 'lives3');
  type('#en', 'Rock'); set('characters.enemy.speed', 'slow'); set('characters.enemy.size', 'small'); set('characters.enemy.rule', 'still');
  type('#in', 'Acorn'); click('[data-act="set"][data-path="characters.item.points"][data-value="5"]'); set('characters.item.rule', 'stay');
  layoutCheck('M4');
  complete(4);

  // M5
  click('[data-act="move"][data-id="jump"]');
  click('[data-act="move"][data-id="duck"]');
  const diffs = ['easy', 'medium', 'hard'];
  for (let i = 0; i < 3; i++) {
    click(`[data-act="level-tab"][data-i="${i}"]`);
    click('[data-act="tile-tool"][data-code="O"]');
    for (let k = 0; k <= i; k++) click(`[data-act="tile"][data-r="1"][data-c="${3 + k * 4}"]`);
    click('[data-act="tile-tool"][data-code="C"]');
    click('[data-act="tile"][data-r="0"][data-c="9"]');
    set(`levels.${i}.goal`, 'flag');
    set(`levels.${i}.difficulty`, diffs[i]);
  }
  log(/Nice ramp/.test($('.ramp').textContent), 'M5 ramp check passes');
  layoutCheck('M5');
  complete(5);

  // M6
  log($$('.wbox.bad').length > 0, 'M6 flags overlaps / small buttons at the start');
  const plan = { score: [0, 0], lives: [40, 0], pause: [180, 0], 'btn-jump': [-120, 460], 'btn-duck': [80, 460] };
  for (const [id, [dx, dy]] of Object.entries(plan)) {
    selectBox(id);
    for (let i = 0; i < 3; i++) click('[data-act="wf-size"][data-d="10"]:not([data-axis])');
    nudge(dx, dy);
  }
  // drag one box with pointer events
  const lives = $('[data-box="lives"]');
  const r = lives.getBoundingClientRect();
  const before = project().wireframe.boxes.lives.x;
  lives.dispatchEvent(new (win().PointerEvent)('pointerdown', { bubbles: true, clientX: r.left + 5, clientY: r.top + 5, pointerId: 2 }));
  $('#main').dispatchEvent(new (win().PointerEvent)('pointermove', { bubbles: true, clientX: r.left + 25, clientY: r.top + 5, pointerId: 2 }));
  $('#main').dispatchEvent(new (win().PointerEvent)('pointerup', { bubbles: true, clientX: r.left + 25, clientY: r.top + 5, pointerId: 2 }));
  log(project().wireframe.boxes.lives.x > before, 'M6 drag moves a box');
  log($$('.wbox.bad').length === 0, `M6 all flags fixed (${$('#main .issues') ? $('#main .issues').textContent : 'none'})`);
  {
    // Every wireframe button keeps a whole 60px hit area on the phone: centered on the box, never clipped.
    const phone = $('#phone');
    const pr = phone.getBoundingClientRect();
    const clips = win().getComputedStyle(phone).overflow !== 'visible';
    const bad = $$('.wbox.isbtn').filter((el) => {
      const r = el.getBoundingClientRect();
      const w = Math.max(60, r.width), h = Math.max(60, r.height);
      const x = r.left + r.width / 2 - w / 2, y = r.top + r.height / 2 - h / 2;
      const after = win().getComputedStyle(el, '::after');
      const hitOk = parseFloat(after.width) >= 59.5 && parseFloat(after.height) >= 59.5;
      const inside = clips ? x >= pr.left && y >= pr.top && x + w <= pr.right && y + h <= pr.bottom : x >= 0 && x + w <= 390;
      return !hitOk || !inside;
    });
    log(bad.length === 0, `M6 every wireframe button has an unclipped 60px hit area at 390px${bad.length ? ' (bad: ' + bad.map((b) => b.dataset.box).join(', ') + ')' : ''}`);
  }
  layoutCheck('M6');
  complete(6);

  // M7
  log(/New word: Dependency/.test($('#main').textContent) && /New word: Cut list/.test($('#main').textContent), 'M7 explains dependency and cut list');
  for (let i = 0; i < 40; i++) { const s = $('.task.unsized [data-size="S"]'); if (!s) break; s.click(); }
  log(!$('.task.unsized'), 'M7 every card sized');
  click('[data-act="cut-open"][data-id="jump"]');
  log(!!$('.flash.must') && !!$('.task [data-act="open"][data-n="2"]'), 'M7 must-have cut refused with link to Milestone 2');
  click('[data-act="cut-cancel"]');
  for (let i = 0; i < 12; i++) $('[data-act="order"][data-id="level1"][data-dir="-1"]').click();
  log(/waits for/.test(($('.flash') || {}).textContent || ''), 'M7 refuses an order that breaks a dependency');
  const planDays = () => Number(($('.big-num').textContent.match(/Plan: (\d+)/) || [])[1]);
  for (const id of ['byo-twoPlayers', 'byo-saving', 'byo-tenLevels', 'bonusLevels', 'powerup', 'art-music', 'ui-pause']) {
    if (planDays() <= 18) break;
    if (!$(`[data-act="cut-open"][data-id="${id}"]`)) continue;
    click(`[data-act="cut-open"][data-id="${id}"]`);
    click(`[data-act="cut"][data-id="${id}"][data-reason="tooMuch"]`);
  }
  log(planDays() <= 20, `M7 plan fits the budget (${planDays()} days)`);
  log($$('.cutlist li').length >= 3, 'M7 cut list shows cut cards with reasons');
  log($$('.days .day').length >= 20, 'M7 shows 20 day blocks');
  layoutCheck('M7');
  click('[data-act="build"]');
  for (let i = 0; i < 200 && !/Greybox build log/.test($('#main').textContent); i++) await wait(100);
  log(/Greybox build log/.test($('#main').textContent), 'M7 greybox build ran day by day');
  complete(7);

  // M8
  log(/Art is locked/.test($('#main').textContent), 'M8 says art is locked');
  log(!!$('[data-act="complete"][data-n="8"]').disabled, 'M8 cannot finish without a fix');
  click('[data-act="play"]');
  await wait(300);
  log(!$('#player').hidden && $$('#pad .gbtn:not(.pause)').length === 2, `M8 greybox plays with the kid's 2 move buttons (${$$('#pad .gbtn:not(.pause)').length})`);
  log(!project().art.built && !$('#player').hidden, 'M8 game renders while art is not built');
  click('#player-close');
  click('[data-act="pt-pick"][data-id="tooHard"]');
  click('[data-act="pt-log"][data-fix="1"]');
  layoutCheck('M8');
  complete(8);

  // M9
  set('art.palette', 'sunny');
  for (const who of ['hero', 'enemy']) {
    set(`art.${who}.body`, 'round'); set(`art.${who}.eyes`, 'big');
    click(`[data-act="set"][data-path="art.${who}.color"][data-value="1"]`); set(`art.${who}.accessory`, 'hat');
  }
  set('art.item.shape', 'star'); click('[data-act="set"][data-path="art.item.color"][data-value="2"]');
  set('art.background', 'sky');
  click('[data-act="sound"][data-cue="move"][data-value="boing"]');
  click('[data-act="sound"][data-cue="collect"][data-value="ding"]');
  click('[data-act="sound"][data-cue="hit"][data-value="fanfare"]');
  log(!!$('#before') && !!$('#after'), 'M9 shows before and after side by side');
  layoutCheck('M9');
  click('[data-act="art-build"]');
  for (let i = 0; i < 200 && !project().art.built; i++) await wait(100);
  await wait(3000);
  complete(9);

  // M10
  click('[data-act="testers"]');
  log($$('#main .card h3').filter((h) => /Maya|Leo|Ava/.test(h.textContent)).length === 3, 'M10 three testers give notes');
  layoutCheck('M10');
  complete(10);

  // M11
  log(($('#shot').getAttribute('src') || '').startsWith('data:image/png'), 'M11 store card has a canvas screenshot');
  log($('#sname').value.length > 0, 'M11 name prefilled');
  const fix = $('[data-act="fix"]');
  if (fix) click(fix);
  click('[data-act="play"]');
  await wait(300);
  log(!$('#player').hidden, 'M11 Play Final Game opens the game');
  log(!!win().__tinyStudio.game && win().__tinyStudio.game.config.look.styled === true, 'M11 final game has the art');
  click('#player-close');
  // Going back to Milestone 8 still plays the greybox (grey and silent), and its log is closed.
  click('[data-act="open"][data-n="8"]');
  click('[data-act="play"]');
  await wait(200);
  const gg = win().__tinyStudio.game;
  log(!!gg && gg.config.look.styled === false && gg.config.sounds === null && gg.config.music === false, 'M8 revisited after art still plays the greybox');
  click('#player-close');
  log(!!$('[data-act="pt-log"]') && $('[data-act="pt-log"]').closest('fieldset').disabled, 'M8 playtest log is closed after the art pass');
  click('[data-act="open"][data-n="11"]');
  layoutCheck('M11');
  complete(11);
  log(!!$('.celebrate'), 'launch celebration shown');
  log(doneCount() === 11, 'all 11 milestones filled in on the timeline');

  // Start over
  click('#reset');
  log(doneCount() === 0 && project().current === 1, 'Start over resets the project');

  // Start over in the middle of a greybox build: the build timer stops cleanly, no errors.
  const ready = planned('runner', 'sparkplug');
  planBoard(ready);
  ready.current = 7;
  localStorage.setItem(SMOKE_KEY, serialize(ready));
  await load();
  appErrors.length = 0;
  click('[data-act="build"]');
  await wait(400);
  click('#reset');
  await wait(1500);
  log(appErrors.length === 0, `Start over during a build throws no errors${appErrors.length ? ' (' + appErrors[0] + ')' : ''}`);
  log(doneCount() === 0 && project().current === 1 && !project().board.built, 'Start over during a build leaves a fresh project');
  localStorage.removeItem(SMOKE_KEY);
}

try { await run(); } catch (e) {
  if (e instanceof Stop) {
    if (params.get('play')) click('[data-act="play"]');
    if (params.get('scroll')) win().scrollTo(0, Number(params.get('scroll')));
  } else log(false, `crashed: ${e && e.stack ? e.stack : e}`);
}
document.getElementById('summary').textContent = `SMOKE pass=${pass} fail=${fail}`;
