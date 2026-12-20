// Tiny Studio app: wires state, views, the game player, audio and read-aloud together.
import { SCREEN, MIN_TAP, BUDGET_DAYS } from './content.js';
import {
  createProject, reconcile, completeMilestone, isUnlocked, setTile, logPlaytestNote, runOutsidePlaytest, toggleFix,
  milestoneIssues, isLocked, featureEditableAfterBuild, selftestLocked,
} from './state.js';
import { moveCard, cutCard, restoreCard, setSize, runGreyboxBuild, runArtBuild, budget } from './engine.js';
import { buildGameConfig, previewConfig, createGame, step, P2 } from './game.js';
import { drawGame } from './render.js';
import { unlockAudio, playPreset, playEvent, startMusic, stopMusic } from './audio.js';
import { speak, stopSpeaking, speechSupported, readableText, spokenText } from './speech.js';
import { loadProject, saveProject, clearProject, storageKeyFor } from './storage.js';
import { renderTimeline, renderMilestone, renderStatus, esc } from './ui.js';

const store = (() => { try { return window.localStorage; } catch { return null; } })();
// The UI smoke test runs the app with ?smoke=…, which saves under its own key and never touches a real project.
const KEY = storageKeyFor(location.search);
let p = (store && loadProject(store, KEY)) || reconcile(createProject());
const ui = { flash: null, levelTab: 0, tileTool: null, selBox: null, cutOpen: null, ptPick: null, ptNote: '', buildAnim: null };
let buildTimer = null;

const $ = (s, el = document) => el.querySelector(s);
const main = $('#main');
const timeline = $('#timeline');

function save() { if (store) saveProject(store, p, KEY); }

function update(fn, { rerender = true } = {}) {
  fn(p);
  reconcile(p);
  save();
  if (rerender) render();
}

function render() {
  timeline.innerHTML = renderTimeline(p);
  main.innerHTML = renderMilestone(p, p.current, ui);
  if (speechSupported()) {
    $('#read-toggle').setAttribute('aria-pressed', String(p.readAloud));
    $('#read-toggle').textContent = p.readAloud ? '\u{1F50A} Read aloud: on' : '\u{1F508} Read aloud: off';
  }
  const cur = $('.ms.current', timeline);
  if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
  afterRender();
}

function renderStatusOnly() {
  const region = $('[data-region=status]', main);
  if (region) region.innerHTML = renderStatus(p, p.current, ui);
  timeline.innerHTML = renderTimeline(p);
}

function afterRender() {
  document.querySelectorAll('canvas[data-thumb]').forEach(drawThumb);
  if (p.current === 9) {
    const before = $('#before'), after = $('#after');
    if (before && after) {
      drawPreview(before, previewConfig(p, { styled: false }));
      drawPreview(after, previewConfig(p, { styled: true }));
    }
  }
  if (p.current === 11) makeScreenshot();
}

function drawPreview(canvas, cfg) {
  const g = createGame(cfg);
  for (let i = 0; i < 150; i++) step(g, {}, 1 / 60);
  g.events.length = 0;
  drawGame(canvas.getContext('2d'), g, cfg.look);
}

function makeScreenshot() {
  const img = $('#shot');
  if (!img) return;
  const c = document.createElement('canvas');
  c.width = SCREEN.w; c.height = SCREEN.h;
  const cfg = buildGameConfig(p);
  const g = createGame(cfg);
  for (let i = 0; i < 150; i++) step(g, { jump: i === 120 }, 1 / 60);
  drawGame(c.getContext('2d'), g, cfg.look);
  img.src = c.toDataURL('image/png');
}

function drawThumb(c) {
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e4e4e4'; ctx.fillRect(0, 0, 120, 80);
  ctx.fillStyle = '#5a5a5a';
  if (c.dataset.thumb === 'runner') {
    ctx.fillStyle = '#a8a8a8'; ctx.fillRect(0, 60, 120, 20);
    ctx.fillStyle = '#5a5a5a'; ctx.fillRect(22, 30, 16, 20);
    ctx.fillStyle = '#7d7d7d'; ctx.fillRect(70, 46, 14, 14);
    ctx.fillStyle = '#b9b9b9'; ctx.beginPath(); ctx.arc(100, 30, 6, 0, 7); ctx.fill();
  } else {
    ctx.strokeStyle = '#bdbdbd';
    for (let i = 0; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(20 + i * 13, 2); ctx.lineTo(20 + i * 13, 78); ctx.stroke(); ctx.beginPath(); ctx.moveTo(20, 2 + i * 12.7); ctx.lineTo(98, 2 + i * 12.7); ctx.stroke(); }
    ctx.fillRect(22, 4, 10, 10);
    ctx.fillStyle = '#7d7d7d'; ctx.fillRect(74, 55, 10, 10);
    ctx.fillStyle = '#b9b9b9'; ctx.beginPath(); ctx.arc(53, 34, 5, 0, 7); ctx.fill();
  }
}

// ---------- paths ----------

function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys[keys.length - 1]] = value;
}

function flash(text, kind = '', extra = {}) { ui.flash = { text, kind, ...extra }; }

function openMilestone(n) {
  if (!isUnlocked(p, n)) return;
  p.current = n;
  Object.assign(ui, { flash: null, cutOpen: null, selBox: null, ptPick: null });
  if (n === 11) {
    if (!p.launch.name) p.launch.name = `${p.characters.hero.name || 'Hero'}’s ${p.idea.type === 'collector' ? 'Big Hunt' : 'Big Run'}`;
    if (!p.launch.pitch) p.launch.pitch = p.idea.pitch;
  }
  save();
  render();
  window.scrollTo(0, 0);
  if (p.readAloud) speak(readableText($('.intro', main)));
}

// ---------- actions ----------

const actions = {
  open: (d) => openMilestone(Number(d.n)),
  complete: (d) => {
    const n = Number(d.n);
    const res = completeMilestone(p, n);
    if (!res.ok) { flash(res.reasons[0], 'warn'); save(); render(); return; }
    save();
    if (n === 11) { ui.flash = null; render(); playPreset('fanfare'); if (p.readAloud) speak(`${p.launch.name} is launched!`); }
    else openMilestone(n + 1);
  },
  set: (d) => update((q) => {
    if (isLocked(q, q.current) && q.current <= 6 && !(q.current === 2 && d.path.startsWith('features.') && featureEditableAfterBuild(q, d.path.slice(9)))) return;
    let v = d.num ? Number(d.value) : d.value;
    setPath(q, d.path, v);
    ui.flash = null;
  }),
  move: (d) => update((q) => {
    const i = q.moves.indexOf(d.id);
    if (i >= 0) q.moves.splice(i, 1); else q.moves.push(d.id);
    if (d.id === 'jump' && i >= 0) q.moves = q.moves.filter((m) => m !== 'double');
  }),
  'level-tab': (d) => { ui.levelTab = Number(d.i); render(); },
  'tile-tool': (d) => { ui.tileTool = d.code; render(); },
  tile: (d) => update((q) => {
    const tool = $('.grid', main).dataset.tool;
    setTile(q, ui.levelTab, Number(d.r), Number(d.c), tool === 'erase' ? '' : tool);
  }),
  'try-level': (d) => openPlayer(previewConfig(p, { levelIndex: Number(d.i) }), 'Level test'),
  'wf-nudge': (d) => update((q) => {
    const b = q.wireframe.boxes[ui.selBox];
    if (!b) return;
    b.x = clamp(b.x + Number(d.dx), 0, SCREEN.w - b.w);
    b.y = clamp(b.y + Number(d.dy), 0, SCREEN.h - b.h);
  }),
  'wf-size': (d) => update((q) => {
    const b = q.wireframe.boxes[ui.selBox];
    if (!b) return;
    const dd = Number(d.d);
    if (!d.axis || d.axis === 'w') b.w = clamp(b.w + dd, 20, SCREEN.w - b.x);
    if (!d.axis || d.axis === 'h') b.h = clamp(b.h + dd, 20, SCREEN.h - b.y);
  }),
  size: (d) => update((q) => { const r = setSize(q, d.id, d.size); if (!r.ok) flash(r.reason, 'warn'); else ui.flash = null; }),
  order: (d) => update((q) => {
    const r = moveCard(q, d.id, Number(d.dir));
    if (!r.ok) flash(`\u{1F6AB} ${r.reason}`, 'warn'); else ui.flash = null;
  }),
  'cut-open': (d) => { ui.cutOpen = d.id; ui.flash = null; render(); },
  'cut-cancel': () => { ui.cutOpen = null; render(); },
  cut: (d) => update((q) => {
    const r = cutCard(q, d.id, d.reason);
    ui.cutOpen = null;
    if (!r.ok) flash(r.reason, 'warn', r.kind === 'must' ? { goto: 2 } : {});
    else flash(`✂ Moved to the cut list${r.cascaded.length ? ` (plus ${r.cascaded.length} card${r.cascaded.length > 1 ? 's' : ''} that needed it)` : ''}.`);
  }),
  restore: (d) => update((q) => { const r = restoreCard(q, d.id); flash(r.ok ? 'Back on the board.' : r.reason, r.ok ? '' : 'warn'); }),
  build: () => {
    const r = runGreyboxBuild(p);
    if (!r.ok) { flash(r.reason, 'warn'); render(); return; }
    reconcile(p); save();
    animateBuild(0, r.log.reduce((s, e) => s + e.actual, 0), false);
  },
  'art-build': () => {
    const issues = milestoneIssues(p, 9).filter((x) => x !== 'Run the art pass.');
    if (issues.length) { flash(issues[0], 'warn'); render(); return; }
    const start = budget(p).greyDays;
    const r = runArtBuild(p);
    if (!r.ok) { flash(r.reason, 'warn'); render(); return; }
    save();
    animateBuild(start, start + r.log.reduce((s, e) => s + e.actual, 0), true);
  },
  play: () => {
    // Milestones 7 and 8 always play the greybox (grey and silent), even after the art pass is done.
    const grey = p.current <= 8;
    if (p.current === 8) update((q) => { q.selftest.plays += 1; });
    openPlayer(buildGameConfig(p, { greybox: grey }), grey ? 'Greybox' : p.current >= 11 ? 'Final game' : 'Your game');
  },
  'pt-pick': (d) => { ui.ptPick = d.id; const t = $('#ptnote'); if (t) ui.ptNote = t.value; render(); },
  'pt-log': (d) => {
    if (selftestLocked(p)) { flash('The self-playtest log is closed: the art pass is already built on top of it.', 'warn'); render(); return; }
    const note = ($('#ptnote') || {}).value || '';
    update((q) => { logPlaytestNote(q, ui.ptPick, note, d.fix === '1'); });
    ui.ptPick = null; ui.ptNote = '';
    flash(d.fix === '1' ? '\u{1F527} Fix logged. It goes straight into your game.' : 'Logged and skipped.');
    render();
  },
  sound: (d) => { playPreset(d.value); update((q) => { q.art.sounds[d.cue] = d.value; }); },
  testers: () => update((q) => { runOutsidePlaytest(q); }),
  fix: (d) => update((q) => { const r = toggleFix(q, d.id); flash(r.ok ? '' : r.reason, r.ok ? '' : 'warn'); if (r.ok) ui.flash = null; }),
  shot: () => makeScreenshot(),
  say: (d, el) => { const sec = el.closest('[data-section]'); if (sec) speak(readableText(sec)); },
};

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function stopBuildAnim() {
  if (buildTimer) clearInterval(buildTimer);
  buildTimer = null;
  ui.buildAnim = null;
}

function animateBuild(from, to, art) {
  stopBuildAnim();
  ui.buildAnim = { day: from, art };
  ui.flash = null;
  render();
  buildTimer = setInterval(() => {
    if (!ui.buildAnim) { stopBuildAnim(); return; } // project was reset mid-build
    ui.buildAnim.day += 1;
    if (ui.buildAnim.day > to) {
      stopBuildAnim();
      const b = budget(p);
      flash(art ? 'Art pass done!' : b.greyDays > b.planGrey ? `Greybox built in ${b.greyDays} days. That's ${b.greyDays - b.planGrey} more than you planned.` : `Greybox built in ${b.greyDays} days. Right on plan!`);
      if (b.used > BUDGET_DAYS) ui.flash.text += ` You're over the ${BUDGET_DAYS}-day budget.`;
    }
    render();
  }, 320);
}

// ---------- events ----------

document.addEventListener('click', (e) => {
  unlockAudio();
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) {
    const fn = actions[el.dataset.act];
    // Read-aloud mode: a choice says its words (name and description) as it is picked.
    const words = p.readAloud && el.dataset.act !== 'say' && main.contains(el) ? spokenText(el) || el.getAttribute('aria-label') : '';
    if (fn) { e.preventDefault(); fn(el.dataset, el); }
    if (words) speak(words);
    return;
  }
  // Read-aloud mode: tap any line of text to hear it.
  if (p.readAloud) {
    const t = e.target.closest('p, h2, h3, h4, li, label, dt, dd, figcaption');
    if (t && main.contains(t)) speak(t.textContent);
  }
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'ptnote') { ui.ptNote = el.value; return; }
  if (!el.dataset.bind) return;
  fnBind(el.dataset.bind, el.value);
});
function fnBind(path, value) {
  setPath(p, path, value);
  reconcile(p);
  save();
  renderStatusOnly();
}

$('#read-toggle').addEventListener('click', () => {
  p.readAloud = !p.readAloud;
  save();
  render();
  if (p.readAloud) speak(speechSupported() ? 'Read aloud is on. Tap any line to hear it.' : '');
  else stopSpeaking();
});
if (!speechSupported()) { const r = $('#read-toggle'); r.disabled = true; r.title = 'Read aloud is not available in this browser'; r.textContent = '\u{1F507} No read aloud here'; }

$('#reset').addEventListener('click', () => {
  if (!window.confirm('Start over? Your saved project will be deleted.')) return;
  resetProject();
});
actions.reset = () => { if (window.confirm('Start a new project? This one will be deleted.')) resetProject(); };
function resetProject() {
  stopBuildAnim();
  closePlayer(true);
  if (store) clearProject(store, KEY);
  p = reconcile(createProject());
  Object.assign(ui, { flash: null, levelTab: 0, tileTool: null, selBox: null, cutOpen: null, ptPick: null, ptNote: '', buildAnim: null });
  render();
  window.scrollTo(0, 0);
}

// Wireframe drag (pointer events work for touch and mouse).
let drag = null;
main.addEventListener('pointerdown', (e) => {
  const box = e.target.closest('[data-box]');
  if (!box || isLocked(p, 6)) return;
  const phone = $('#phone');
  const rect = phone.getBoundingClientRect();
  const id = box.dataset.box;
  const b = p.wireframe.boxes[id];
  drag = { id, el: box, sx: e.clientX, sy: e.clientY, x0: b.x, y0: b.y, k: SCREEN.w / rect.width, moved: false };
  box.setPointerCapture && box.setPointerCapture(e.pointerId);
  if (ui.selBox !== id) { ui.selBox = id; document.querySelectorAll('.wbox.sel').forEach((n) => n.classList.remove('sel')); box.classList.add('sel'); }
  e.preventDefault();
});
main.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const b = p.wireframe.boxes[drag.id];
  const dx = (e.clientX - drag.sx) * drag.k, dy = (e.clientY - drag.sy) * drag.k;
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
  b.x = clamp(Math.round((drag.x0 + dx) / 5) * 5, 0, SCREEN.w - b.w);
  b.y = clamp(Math.round((drag.y0 + dy) / 5) * 5, 0, SCREEN.h - b.h);
  drag.el.style.left = `${(b.x / SCREEN.w) * 100}%`;
  drag.el.style.top = `${(b.y / SCREEN.h) * 100}%`;
});
const endDrag = () => { if (!drag) return; drag = null; reconcile(p); save(); render(); };
main.addEventListener('pointerup', endDrag);
main.addEventListener('pointercancel', endDrag);
main.addEventListener('keydown', (e) => {
  const box = e.target.closest && e.target.closest('[data-box]');
  if (box && (e.key === 'Enter' || e.key === ' ')) { ui.selBox = box.dataset.box; render(); e.preventDefault(); }
});

// ---------- game player ----------

const player = $('#player');
const canvas = $('#game');
const pad = $('#pad');
const pad2 = $('#pad2');
let loop = null;

function openPlayer(cfg, title) {
  unlockAudio();
  closePlayer(true);
  const input = {};
  let g = createGame(cfg);
  $('#player-title').textContent = title;
  player.hidden = false;
  document.body.classList.add('playing');
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = SCREEN.w * dpr; canvas.height = SCREEN.h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Buttons go exactly where the kid placed them in the wireframe.
  pad.innerHTML = '';
  const place = (el, b) => {
    el.style.left = `${(b.x / SCREEN.w) * 100}%`; el.style.top = `${(b.y / SCREEN.h) * 100}%`;
    el.style.width = `${(b.w / SCREEN.w) * 100}%`; el.style.height = `${(b.h / SCREEN.h) * 100}%`;
  };
  const labels = { up: '▲', down: '▼', left: '◀', right: '▶', jump: cfg.type === 'collector' ? 'Hop' : 'Jump', duck: cfg.type === 'collector' ? 'Hide' : 'Duck', dash: 'Dash' };
  const holdButton = (el, key) => {
    const on = (ev) => { ev.preventDefault(); input[key] = true; el.classList.add('down'); };
    const off = (ev) => { ev.preventDefault(); input[key] = false; el.classList.remove('down'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  };
  for (const b of cfg.buttons) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'gbtn'; el.textContent = labels[b.action] || b.action;
    el.setAttribute('aria-label', labels[b.action] || b.action);
    place(el, b);
    holdButton(el, b.action);
    pad.appendChild(el);
  }
  // Player 2 gets their own pad with the same moves, under the game (only when 2 players was built).
  pad2.innerHTML = '';
  pad2.hidden = !cfg.twoPlayers;
  player.classList.toggle('two', !!cfg.twoPlayers);
  if (cfg.twoPlayers) {
    const tag = document.createElement('p');
    tag.className = 'p2-tag'; tag.textContent = 'Player 2';
    pad2.appendChild(tag);
    for (const b of cfg.buttons) {
      const el = document.createElement('button');
      el.type = 'button'; el.className = 'gbtn p2'; el.textContent = labels[b.action] || b.action;
      el.setAttribute('aria-label', `Player 2 ${labels[b.action] || b.action}`);
      el.dataset.p2 = b.action;
      holdButton(el, `${P2}${b.action}`);
      pad2.appendChild(el);
    }
  }
  if (cfg.hud.pause) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'gbtn pause'; el.textContent = '⏸'; el.setAttribute('aria-label', 'Pause');
    place(el, cfg.hud.pause);
    el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); input.pause = true; setTimeout(() => { input.pause = false; }, 80); });
    pad.appendChild(el);
  }
  const best = $('#best');
  best.textContent = cfg.saving ? `Best: ${p.bestScore}` : '';
  if (cfg.music) startMusic();

  // Player 1: arrows, Space (jump/hop), Shift (dash), Z (hide). With 2 players, Player 2 has W A S D, F (jump/hop), G (duck/hide), H (dash).
  const keyAction = (key) => {
    const k = key.length === 1 ? key.toLowerCase() : key;
    const p1 = { ArrowUp: cfg.type === 'runner' ? 'jump' : 'up', ArrowDown: cfg.type === 'runner' ? 'duck' : 'down', ArrowLeft: 'left', ArrowRight: 'right', ' ': 'jump', Shift: 'dash', z: 'duck', p: 'pause', Escape: 'pause' };
    const wasd = { w: cfg.type === 'runner' ? 'jump' : 'up', s: cfg.type === 'runner' ? 'duck' : 'down', a: 'left', d: 'right' };
    if (p1[k]) return p1[k];
    if (cfg.twoPlayers) {
      const p2 = { ...wasd, f: 'jump', g: 'duck', h: 'dash' };
      return p2[k] ? `${P2}${p2[k]}` : null;
    }
    return wasd[k] || null;
  };
  const kd = (e) => { const k = keyAction(e.key); if (!k) return; input[k] = true; e.preventDefault(); };
  const ku = (e) => { const k = keyAction(e.key); if (!k) return; input[k] = false; };
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);

  const endBox = $('#player-end');
  endBox.hidden = true;
  let last = performance.now();
  const frame = (now) => {
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    while (dt > 0) { const s = Math.min(1 / 60, dt); step(g, input, s); dt -= s; }
    for (const ev of g.events) playEvent(cfg.sounds, ev);
    g.events.length = 0;
    drawGame(ctx, g, cfg.look);
    if ((g.status === 'won' || g.status === 'over' || g.status === 'empty') && endBox.hidden) {
      endBox.hidden = false;
      if (cfg.saving && g.score > p.bestScore) { p.bestScore = g.score; save(); best.textContent = `Best: ${p.bestScore} ⭐ new!`; }
    }
    loop.raf = requestAnimationFrame(frame);
  };
  loop = { raf: requestAnimationFrame(frame), kd, ku, game: () => g, restart: () => { g = createGame(cfg); endBox.hidden = true; } };
}

function closePlayer(silent) {
  if (loop) {
    cancelAnimationFrame(loop.raf);
    window.removeEventListener('keydown', loop.kd);
    window.removeEventListener('keyup', loop.ku);
    loop = null;
  }
  stopMusic();
  player.hidden = true;
  if (pad2) { pad2.hidden = true; pad2.innerHTML = ''; }
  document.body.classList.remove('playing');
  if (!silent) render();
}
$('#player-close').addEventListener('click', () => closePlayer(false));
$('#player-again').addEventListener('click', () => loop && loop.restart());
$('#player-done').addEventListener('click', () => closePlayer(false));

// Double-tap zoom is prevented by touch-action: manipulation (CSS), so fast taps are never swallowed.

// Offline: register the service worker when served over http(s).
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

render();
document.documentElement.dataset.booted = 'true';
window.__tinyStudio = { get project() { return p; }, get game() { return loop && loop.game ? loop.game() : null; }, MIN_TAP, esc, readableText };
