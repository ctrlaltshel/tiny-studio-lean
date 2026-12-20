// Canvas drawing for the game: greybox shapes before Milestone 9, parts-kit art after.
import { ART, SCREEN, GRID } from './content.js';
import { RUNNER, COLLECTOR, heroPos, enemyPos, activeHeroes } from './game.js';

const GREY = { bg: '#e4e4e4', ground: '#a8a8a8', hero: '#5a5a5a', hero2: '#3b3b3b', enemy: '#7d7d7d', item: '#b9b9b9', wall: '#8c8c8c', line: '#4a4a4a' };

function palette(art) {
  return (ART.palettes.find((p) => p.id === art.palette) || ART.palettes[0]).colors;
}
function bgPreset(art) {
  return ART.backgrounds.find((b) => b.id === art.background) || ART.backgrounds[0];
}
const colorOf = (art, idx) => palette(art)[Number(idx) || 0] || '#888';

export function drawGame(ctx, g, look = g.config.look) {
  ctx.save();
  ctx.clearRect(0, 0, SCREEN.w, SCREEN.h);
  drawBackground(ctx, g, look);
  if (g.status !== 'empty') {
    if (g.type === 'runner') drawRunner(ctx, g, look); else drawCollector(ctx, g, look);
  }
  drawHud(ctx, g, look);
  drawBanner(ctx, g);
  ctx.restore();
}

function drawBackground(ctx, g, look) {
  if (look.background) {
    const b = bgPreset(look.art);
    const grad = ctx.createLinearGradient(0, 0, 0, SCREEN.h);
    grad.addColorStop(0, b.top);
    grad.addColorStop(1, b.bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, SCREEN.w, SCREEN.h);
    if (b.id === 'night' || b.id === 'space') {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 30; i++) ctx.fillRect((i * 97) % SCREEN.w, (i * 53) % 300, 2, 2);
    }
  } else {
    ctx.fillStyle = GREY.bg;
    ctx.fillRect(0, 0, SCREEN.w, SCREEN.h);
  }
}

function drawRunner(ctx, g, look) {
  const R = RUNNER;
  const off = R.heroX - g.camX;
  const b = bgPreset(look.art);
  ctx.fillStyle = look.background ? b.ground : GREY.ground;
  ctx.fillRect(0, R.groundY, SCREEN.w, SCREEN.h - R.groundY);
  // ground markers for scroll feel
  ctx.fillStyle = look.background ? 'rgba(0,0,0,0.12)' : '#949494';
  for (let x = -((g.camX) % 60); x < SCREEN.w; x += 60) ctx.fillRect(x, R.groundY + 6, 30, 4);
  // flag
  const fx = g.endX + off;
  if (fx < SCREEN.w + 20) {
    ctx.fillStyle = look.background ? '#333' : GREY.line;
    ctx.fillRect(fx, R.groundY - 120, 5, 120);
    ctx.fillStyle = look.styled ? colorOf(look.art, 4) : '#bdbdbd';
    ctx.fillRect(fx + 5, R.groundY - 120, 36, 24);
  }
  for (const t of g.things) {
    if (t.gone) continue;
    const x = t.x + off;
    if (x < -60 || x > SCREEN.w + 60) continue;
    if (t.kind === 'O') drawCharacter(ctx, x, t.y, t.w, t.h, look.enemy ? look.art.enemy : null, look, 'enemy');
    else if (t.kind === 'B') {
      ctx.fillStyle = look.enemy ? colorOf(look.art, look.art.enemy.color) : GREY.wall;
      ctx.fillRect(x, t.y, t.w, t.h);
      ctx.strokeStyle = GREY.line; ctx.lineWidth = 2; ctx.strokeRect(x, t.y, t.w, t.h);
    } else if (t.kind === 'C') drawItem(ctx, x + t.w / 2, t.y + t.h / 2, 12, look);
    else if (t.kind === 'P') drawPower(ctx, x + t.w / 2, t.y + t.h / 2, look);
  }
  for (const h of activeHeroes(g).slice().reverse()) {
    const sx = R.heroX + (h.x - g.camX);
    if (!(g.invuln > 0 && Math.floor(g.t * 12) % 2)) drawHero(ctx, sx, h.y, h.w, h.h, h.p, look);
    if (g.shield > 0) ring(ctx, sx + h.w / 2, h.y + h.h / 2, h.h * 0.8);
  }
}

function drawCollector(ctx, g, look) {
  const C = COLLECTOR;
  const s = C.cell;
  const { rows, cols } = GRID.collector;
  ctx.fillStyle = look.background ? 'rgba(255,255,255,0.35)' : '#d0d0d0';
  ctx.fillRect(C.ox, C.oy, cols * s, rows * s);
  ctx.strokeStyle = look.background ? 'rgba(0,0,0,0.12)' : '#bdbdbd';
  ctx.lineWidth = 1;
  for (let i = 0; i <= cols; i++) { ctx.beginPath(); ctx.moveTo(C.ox + i * s, C.oy); ctx.lineTo(C.ox + i * s, C.oy + rows * s); ctx.stroke(); }
  for (let i = 0; i <= rows; i++) { ctx.beginPath(); ctx.moveTo(C.ox, C.oy + i * s); ctx.lineTo(C.ox + cols * s, C.oy + i * s); ctx.stroke(); }
  for (const k of g.walls) {
    const [r, c] = k.split(',').map(Number);
    ctx.fillStyle = look.background ? bgPreset(look.art).ground : GREY.wall;
    ctx.fillRect(C.ox + c * s + 1, C.oy + r * s + 1, s - 2, s - 2);
  }
  for (const it of g.items) {
    if (it.gone) continue;
    const cx = C.ox + it.c * s + s / 2, cy = C.oy + it.r * s + s / 2;
    if (it.kind === 'P') drawPower(ctx, cx, cy, look); else drawItem(ctx, cx, cy, 13, look);
  }
  if (g.enemy) {
    const [er, ec] = enemyPos(g);
    const size = { small: 0.6, medium: 0.76, big: 0.96 }[g.config.enemy.size] * s;
    drawCharacter(ctx, C.ox + ec * s + (s - size) / 2, C.oy + er * s + (s - size) / 2, size, size, look.enemy ? look.art.enemy : null, look, 'enemy');
  }
  const hs = { small: 0.6, medium: 0.72, big: 0.86 }[g.config.hero.size] * s;
  for (const h of activeHeroes(g)) {
    const [hr, hc] = heroPos(g, h);
    ctx.globalAlpha = h.hiding ? 0.4 : g.invuln > 0 && Math.floor(g.t * 12) % 2 ? 0.3 : 1;
    drawHero(ctx, C.ox + hc * s + (s - hs) / 2, C.oy + hr * s + (s - hs) / 2, hs, hs, h.p, look);
    ctx.globalAlpha = 1;
    if (g.shield > 0) ring(ctx, C.ox + hc * s + s / 2, C.oy + hr * s + s / 2, s * 0.55);
  }
}

/** Player 1 is the kid's hero. Player 2 is the same hero in the next palette color (darker grey in the greybox), marked "2". */
function drawHero(ctx, x, y, w, h, p, look) {
  if (p === 1) { drawCharacter(ctx, x, y, w, h, look.hero ? look.art.hero : null, look, 'hero'); return; }
  if (look.hero) drawCharacter(ctx, x, y, w, h, { ...look.art.hero, color: (Number(look.art.hero.color) + 1) % 5 }, look, 'hero');
  else {
    ctx.fillStyle = GREY.hero2; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = GREY.line; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
  }
  ctx.fillStyle = look.hero ? '#111' : '#fff';
  ctx.font = `bold ${Math.max(11, Math.round(h * 0.4))}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('2', x + w / 2, look.hero ? y - 8 : y + h / 2);
}

function ring(ctx, x, y, r) {
  ctx.strokeStyle = 'rgba(80,160,255,0.8)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
}

/** Draw a hero or enemy. parts=null draws the greybox shape. */
export function drawCharacter(ctx, x, y, w, h, parts, look, kind) {
  if (!parts) {
    ctx.fillStyle = kind === 'hero' ? GREY.hero : GREY.enemy;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = GREY.line; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    if (kind === 'enemy') { ctx.beginPath(); ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + w - 4, y + h - 4); ctx.moveTo(x + w - 4, y + 4); ctx.lineTo(x + 4, y + h - 4); ctx.stroke(); }
    return;
  }
  const col = colorOf(look.art, parts.color);
  ctx.fillStyle = col;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (parts.body === 'round') ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (parts.body === 'tall') roundRect(ctx, x + w * 0.15, y, w * 0.7, h, w * 0.2);
  else roundRect(ctx, x, y, w, h, Math.min(w, h) * 0.18);
  ctx.fill(); ctx.stroke();
  // eyes
  const ey = y + h * 0.36, ex1 = x + w * 0.34, ex2 = x + w * 0.66;
  const er = parts.eyes === 'big' ? Math.max(3, w * 0.13) : Math.max(2, w * 0.07);
  for (const ex of [ex1, ex2]) {
    if (parts.eyes === 'sleepy') { ctx.strokeStyle = '#111'; ctx.beginPath(); ctx.moveTo(ex - er * 1.4, ey); ctx.lineTo(ex + er * 1.4, ey); ctx.stroke(); continue; }
    if (parts.eyes === 'big') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(ex + (kind === 'hero' ? 1 : -1), ey, parts.eyes === 'big' ? er * 0.5 : er, 0, Math.PI * 2); ctx.fill();
  }
  // accessory
  const acc = parts.accessory;
  ctx.fillStyle = colorOf(look.art, (Number(parts.color) + 2) % 5);
  if (acc === 'hat') { ctx.fillRect(x + w * 0.2, y - h * 0.12, w * 0.6, h * 0.14); ctx.fillRect(x + w * 0.05, y - h * 0.02, w * 0.9, h * 0.05); }
  if (acc === 'crown') { ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + 2); ctx.lineTo(x + w * 0.2, y - h * 0.2); ctx.lineTo(x + w * 0.35, y - h * 0.08); ctx.lineTo(x + w * 0.5, y - h * 0.22); ctx.lineTo(x + w * 0.65, y - h * 0.08); ctx.lineTo(x + w * 0.8, y - h * 0.2); ctx.lineTo(x + w * 0.8, y + 2); ctx.closePath(); ctx.fill(); }
  if (acc === 'bow') { ctx.beginPath(); ctx.moveTo(x + w * 0.5, y + 2); ctx.lineTo(x + w * 0.25, y - h * 0.14); ctx.lineTo(x + w * 0.25, y + h * 0.14); ctx.closePath(); ctx.moveTo(x + w * 0.5, y + 2); ctx.lineTo(x + w * 0.75, y - h * 0.14); ctx.lineTo(x + w * 0.75, y + h * 0.14); ctx.closePath(); ctx.fill(); }
  if (acc === 'horns') { for (const hx of [x + w * 0.2, x + w * 0.8]) { ctx.beginPath(); ctx.moveTo(hx - w * 0.08, y + 3); ctx.lineTo(hx, y - h * 0.2); ctx.lineTo(hx + w * 0.08, y + 3); ctx.closePath(); ctx.fill(); } }
  // mouth
  ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (kind === 'hero') ctx.arc(x + w / 2, y + h * 0.58, w * 0.14, 0.1 * Math.PI, 0.9 * Math.PI);
  else { ctx.moveTo(x + w * 0.35, y + h * 0.66); ctx.lineTo(x + w * 0.65, y + h * 0.62); }
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawItem(ctx, cx, cy, r, look) {
  if (!look.item) {
    ctx.fillStyle = GREY.item; ctx.strokeStyle = GREY.line; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    return;
  }
  const it = look.art.item;
  ctx.fillStyle = colorOf(look.art, it.color);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (it.shape === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
  } else if (it.shape === 'gem') {
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.8, cy - r * 0.2); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.8, cy - r * 0.2); ctx.closePath();
  } else {
    ctx.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
  }
  ctx.fill(); ctx.stroke();
  if (it.shape === 'coin') { ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2); ctx.stroke(); }
}

function drawPower(ctx, cx, cy, look) {
  ctx.fillStyle = look.styled ? '#4fa3ff' : '#c9c9c9';
  ctx.strokeStyle = GREY.line; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, cy - 13); ctx.lineTo(cx + 11, cy - 6); ctx.lineTo(cx + 9, cy + 7); ctx.lineTo(cx, cy + 13); ctx.lineTo(cx - 9, cy + 7); ctx.lineTo(cx - 11, cy - 6); ctx.closePath();
  ctx.fill(); ctx.stroke();
}

function drawHud(ctx, g, look) {
  const hud = g.config.hud;
  const box = (b, text) => {
    ctx.fillStyle = look.styled ? 'rgba(255,255,255,0.85)' : '#cfcfcf';
    ctx.strokeStyle = GREY.line; ctx.lineWidth = 1.5;
    ctx.fillRect(b.x, b.y, b.w, b.h); ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#222';
    ctx.font = `bold ${Math.max(12, Math.min(20, b.h * 0.45))}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, b.x + b.w / 2, b.y + b.h / 2, b.w - 6);
  };
  if (hud.score) box(hud.score, `Score ${g.score}`);
  if (hud.lives) box(hud.lives, `Lives ${g.lives}`);
  if (g.type === 'collector' && g.status !== 'empty') {
    ctx.fillStyle = '#222'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillText(`⏱ ${Math.ceil(g.timeLeft)}`, SCREEN.w - 8, COLLECTOR.oy - 22);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  const lv = g.config.levels[g.levelIndex];
  if (lv) ctx.fillText(lv.name, 8, g.type === 'collector' ? COLLECTOR.oy - 18 : RUNNER.groundY + 20);
  if (g.config.twoPlayers && g.status !== 'empty') {
    ctx.textAlign = 'right';
    ctx.fillText(g.p2Joined ? 'Player 2 is in!' : 'Player 2: press a P2 button to join', SCREEN.w - 8, g.type === 'collector' ? COLLECTOR.oy + GRID.collector.rows * COLLECTOR.cell + 6 : RUNNER.groundY + 20);
  }
}

function drawBanner(ctx, g) {
  let text = '';
  if (g.status === 'empty') text = 'No levels were built.';
  else if (g.status === 'levelDone' || g.status === 'retry') text = g.message;
  else if (g.status === 'over') text = 'Game over!';
  else if (g.status === 'won') text = 'You win! ⭐';
  else if (g.status === 'paused') text = 'Paused';
  if (!text) return;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(20, SCREEN.h / 2 - 70, SCREEN.w - 40, 70);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, SCREEN.w / 2, SCREEN.h / 2 - 35, SCREEN.w - 60);
}
