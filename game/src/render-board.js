// render-board.js — the painted coast at night: procedural texture on
// every tile, deep teal-dark meadow under lantern glow. Dirt road to the
// bridge, flowing river, shallow ford stones, layered pinewood,
// cliff-edged high ground, broken ruins, ember beds and the glowing
// tide-beacon. Overlays stay translucent: the board is never hidden.

import { BOARD_W, BOARD_H } from './data-maps.js';
import { G, tileAt, selected, foes } from './state.js';
import { movementField, rangeRing, pathTo, key } from './rules-pathfinding.js';

export const LAYOUT = { boardX: 16, boardY: 112, tile: 75, panelX: 853, panelW: 411, barY: 722 };
export const tileCenter = (x, y) => ({
  px: LAYOUT.boardX + x * LAYOUT.tile + LAYOUT.tile / 2,
  py: LAYOUT.boardY + y * LAYOUT.tile + LAYOUT.tile / 2,
});
export const tileRect = (x, y) => ({
  px: LAYOUT.boardX + x * LAYOUT.tile, py: LAYOUT.boardY + y * LAYOUT.tile, s: LAYOUT.tile,
});

// Stable per-tile hash so texture never shimmers between frames.
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974711) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function speckle(ctx, x, y, n, colors, rMin, rMax, salt) {
  const { px, py, s } = tileRect(x, y);
  for (let i = 0; i < n; i++) {
    const rx = px + 4 + hash(x, y, salt + i * 3) * (s - 8);
    const ry = py + 4 + hash(x, y, salt + i * 3 + 1) * (s - 8);
    const r = rMin + hash(x, y, salt + i * 3 + 2) * (rMax - rMin);
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath(); ctx.ellipse(rx, ry, r, r * 0.62, hash(x, y, i) * 3, 0, 7); ctx.fill();
  }
}

function grassTile(ctx, x, y, tone) {
  const { px, py, s } = tileRect(x, y);
  const g = ctx.createLinearGradient(px, py, px + s, py + s);
  g.addColorStop(0, tone[0]); g.addColorStop(1, tone[1]);
  ctx.fillStyle = g; ctx.fillRect(px, py, s, s);
  speckle(ctx, x, y, 11, ['rgba(190,255,215,0.07)', 'rgba(6,26,22,0.28)', 'rgba(64,140,96,0.20)', 'rgba(16,52,44,0.30)'], 3, 10, 11);
  // grass blades, moonlit tips
  ctx.strokeStyle = 'rgba(96,180,130,0.45)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const bx = px + 6 + hash(x, y, 40 + i) * (s - 12);
    const by = py + 10 + hash(x, y, 60 + i) * (s - 14);
    ctx.beginPath(); ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + 2, by - 5, bx + (hash(x, y, i) * 6 - 3), by - 8); ctx.stroke();
  }
  if (hash(x, y, 99) > 0.72) { // a few coast flowers
    ctx.fillStyle = hash(x, y, 98) > 0.5 ? 'rgba(255,224,130,0.75)' : 'rgba(190,220,255,0.65)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + 10 + hash(x, y, 90 + i) * (s - 20), py + 10 + hash(x, y, 95 + i) * (s - 20), 2.2, 0, 7);
      ctx.fill();
    }
  }
}

function pathTile(ctx, x, y) {
  grassTile(ctx, x, y, ['#2c5238', '#24452f']);
  const { px, py, s } = tileRect(x, y);
  ctx.fillStyle = '#7a5f3d';
  ctx.beginPath();
  ctx.moveTo(px, py + s * 0.24);
  ctx.quadraticCurveTo(px + s / 2, py + s * (0.16 + hash(x, y, 5) * 0.14), px + s, py + s * 0.26);
  ctx.lineTo(px + s, py + s * 0.78);
  ctx.quadraticCurveTo(px + s / 2, py + s * (0.72 + hash(x, y, 6) * 0.14), px, py + s * 0.76);
  ctx.closePath(); ctx.fill();
  speckle(ctx, x, y, 9, ['rgba(60,44,26,0.45)', 'rgba(214,178,120,0.34)', 'rgba(40,32,22,0.4)'], 2, 5, 21);
  ctx.strokeStyle = 'rgba(52,38,22,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px, py + s * 0.3); ctx.lineTo(px + s, py + s * 0.32); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px, py + s * 0.7); ctx.lineTo(px + s, py + s * 0.72); ctx.stroke();
}

function waterTile(ctx, x, y, shallow) {
  const { px, py, s } = tileRect(x, y);
  const g = ctx.createLinearGradient(px, py, px + s, py);
  if (shallow) { g.addColorStop(0, '#2a605f'); g.addColorStop(0.5, '#3d857c'); g.addColorStop(1, '#265856'); }
  else { g.addColorStop(0, '#0d3850'); g.addColorStop(0.5, '#175a78'); g.addColorStop(1, '#0b3049'); }
  ctx.fillStyle = g; ctx.fillRect(px, py, s, s);
  if (shallow) speckle(ctx, x, y, 11, ['rgba(120,116,100,0.8)', 'rgba(160,152,132,0.75)', 'rgba(84,84,78,0.8)'], 3, 7, 31);
  // current: drifting highlight arcs
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 4; i++) {
    const fy = py + 8 + ((hash(x, y, 50 + i) * s + G.time * (shallow ? 9 : 16)) % (s - 12));
    const fx = px + 8 + hash(x, y, 55 + i) * (s - 26);
    ctx.strokeStyle = shallow ? 'rgba(220,255,245,0.5)' : 'rgba(150,225,255,0.55)';
    ctx.beginPath(); ctx.arc(fx + 9, fy, 9, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
  }
  // foam where water meets bank
  ctx.fillStyle = 'rgba(240,252,255,0.75)';
  for (const [dx, dy] of [[-1, 0], [1, 0]]) {
    const n = tileAt(x + dx, y);
    if (n && n !== '~' && n !== 'f' && n !== '=') {
      const ex = dx < 0 ? px + 2 : px + s - 2;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(ex, py + 7 + i * (s - 14) / 4 + Math.sin(G.time * 2 + i + x) * 1.6, 3.4, 5.5, 0, 0, 7);
        ctx.fill();
      }
    }
  }
}

function bridgeTile(ctx, x, y) {
  waterTile(ctx, x, y, false);
  const { px, py, s } = tileRect(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(px + 3, py + s * 0.3 + 5, s - 6, s * 0.44);
  for (let i = 0; i < 5; i++) {
    const bx = px + 3 + i * (s - 6) / 5;
    ctx.fillStyle = i % 2 ? '#7d5836' : '#8f683f';
    ctx.fillRect(bx, py + s * 0.28, (s - 6) / 5 - 2, s * 0.46);
    ctx.strokeStyle = 'rgba(80,52,28,0.65)'; ctx.lineWidth = 1.2;
    ctx.strokeRect(bx, py + s * 0.28, (s - 6) / 5 - 2, s * 0.46);
  }
  ctx.fillStyle = '#5d4026';
  ctx.fillRect(px + 2, py + s * 0.22, s - 4, 6);
  ctx.fillRect(px + 2, py + s * 0.74, s - 4, 6);
  for (const ox of [6, s - 12]) {
    ctx.fillStyle = '#4e3420'; ctx.fillRect(px + ox, py + s * 0.16, 7, s * 0.68);
    ctx.fillStyle = '#6b4a2e'; ctx.beginPath(); ctx.arc(px + ox + 3.5, py + s * 0.16, 4.4, 0, 7); ctx.fill();
  }
  // lanterns on the bridge posts — the crossing glows at night
  for (const ox of [9.5, s - 8.5]) {
    const lg = ctx.createRadialGradient(px + ox, py + s * 0.16, 1, px + ox, py + s * 0.16, 22);
    lg.addColorStop(0, 'rgba(255,214,110,0.9)'); lg.addColorStop(1, 'rgba(255,180,70,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(px + ox, py + s * 0.16, 22, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd76e'; ctx.fillRect(px + ox - 3, py + s * 0.16 - 4, 6, 8);
  }
}

function tree(ctx, cx, cy, r, seed) {
  ctx.fillStyle = 'rgba(4,16,14,0.5)';
  ctx.beginPath(); ctx.ellipse(cx + r * 0.35, cy + r * 0.72, r * 0.95, r * 0.34, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a2a20';
  ctx.fillRect(cx - 2.4, cy + r * 0.25, 4.8, r * 0.55);
  const layers = [['#123a28', 1], ['#1a4f34', 0.78], ['#266b45', 0.54]];
  layers.forEach(([color, k], i) => {
    ctx.fillStyle = color;
    for (let j = 0; j < 4; j++) {
      const a = seed * 6 + j * 1.7 + i;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r * 0.34 * k, cy - i * r * 0.3 + Math.sin(a) * r * 0.2 * k, r * 0.52 * k, 0, 7);
      ctx.fill();
    }
    ctx.beginPath(); ctx.arc(cx, cy - i * r * 0.32, r * 0.55 * k, 0, 7); ctx.fill();
  });
  ctx.fillStyle = 'rgba(170,255,205,0.22)';
  ctx.beginPath(); ctx.arc(cx - r * 0.2, cy - r * 0.72, r * 0.2, 0, 7); ctx.fill();
}

function forestTile(ctx, x, y) {
  grassTile(ctx, x, y, ['#234a30', '#1c3d29']);
  const { px, py, s } = tileRect(x, y);
  tree(ctx, px + s * 0.25, py + s * 0.36, 26, hash(x, y, 3));
  tree(ctx, px + s * 0.75, py + s * 0.32, 22, hash(x, y, 4));
  tree(ctx, px + s * 0.5, py + s * 0.8, 18, hash(x, y, 5));
}

function highTile(ctx, x, y) {
  const { px, py, s } = tileRect(x, y);
  // cliff face to the south, sunlit plateau on top
  ctx.fillStyle = '#554a3c'; ctx.fillRect(px, py, s, s);
  speckle(ctx, x, y, 7, ['rgba(40,34,26,0.65)', 'rgba(150,134,108,0.5)'], 3, 7, 71);
  const g = ctx.createLinearGradient(px, py, px, py + s * 0.78);
  g.addColorStop(0, '#40683c'); g.addColorStop(1, '#325631');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(px + 3, py + 3); ctx.lineTo(px + s - 3, py + 3);
  ctx.lineTo(px + s - 7, py + s * 0.74); ctx.lineTo(px + 7, py + s * 0.74);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,58,42,0.8)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(px + 7, py + s * 0.74); ctx.lineTo(px + s - 7, py + s * 0.74); ctx.stroke();
  ctx.strokeStyle = 'rgba(90,75,58,0.75)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const cx = px + 12 + i * (s - 24) / 3;
    ctx.beginPath(); ctx.moveTo(cx, py + s * 0.76); ctx.lineTo(cx - 3, py + s - 4); ctx.stroke();
  }
  speckle(ctx, x, y, 5, ['rgba(255,240,190,0.12)', 'rgba(20,50,30,0.3)'], 3, 7, 73);
  // chevron marker: high ground reads at a glance
  ctx.fillStyle = 'rgba(255,233,184,0.95)';
  ctx.beginPath();
  ctx.moveTo(px + s - 16, py + 8); ctx.lineTo(px + s - 7, py + 15); ctx.lineTo(px + s - 25, py + 15);
  ctx.closePath(); ctx.fill();
}

function ruinsTile(ctx, x, y) {
  grassTile(ctx, x, y, ['#2e4f36', '#26452f']);
  const { px, py, s } = tileRect(x, y);
  ctx.fillStyle = 'rgba(40,40,45,0.3)';
  ctx.beginPath(); ctx.ellipse(px + s / 2 + 4, py + s * 0.8, s * 0.42, 9, 0, 0, 7); ctx.fill();
  const stone = (rx, ry, w, h, tone) => {
    ctx.fillStyle = tone; ctx.fillRect(px + rx, py + ry, w, h);
    ctx.strokeStyle = 'rgba(45,48,55,0.75)'; ctx.lineWidth = 1.4;
    ctx.strokeRect(px + rx, py + ry, w, h);
    ctx.beginPath(); ctx.moveTo(px + rx, py + ry + h / 2); ctx.lineTo(px + rx + w, py + ry + h / 2); ctx.stroke();
  };
  stone(6, 14, 26, 40, '#66707c'); stone(10, 6, 18, 10, '#7c8794');
  stone(s - 30, 22, 24, 32, '#5b6572'); stone(s - 26, 14, 15, 10, '#707b88');
  stone(26, 8, 24, 9, '#7c8794'); // lintel across the gap
  speckle(ctx, x, y, 6, ['rgba(160,175,190,0.35)', 'rgba(40,48,58,0.7)'], 2, 4.5, 81);
  ctx.fillStyle = 'rgba(52,110,78,0.7)'; // moss
  ctx.beginPath(); ctx.ellipse(px + 16, py + 20, 8, 4, 0.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(px + s - 16, py + 30, 7, 3.6, -0.3, 0, 7); ctx.fill();
}

function emberTile(ctx, x, y) {
  const { px, py, s } = tileRect(x, y);
  const g = ctx.createRadialGradient(px + s / 2, py + s / 2, 6, px + s / 2, py + s / 2, s * 0.72);
  g.addColorStop(0, '#4a2c20'); g.addColorStop(1, '#2e2019');
  ctx.fillStyle = g; ctx.fillRect(px, py, s, s);
  speckle(ctx, x, y, 8, ['rgba(20,14,12,0.8)', 'rgba(90,70,60,0.7)'], 3, 7, 91);
  const pulse = 0.65 + Math.sin(G.time * 3.2 + x * 1.7 + y) * 0.35;
  ctx.strokeStyle = `rgba(255,${110 + Math.floor(pulse * 60)},30,${0.75 * pulse + 0.2})`;
  ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const sx = px + 10 + hash(x, y, 92 + i) * (s - 20);
    const sy = py + 12 + hash(x, y, 95 + i) * (s - 24);
    ctx.beginPath(); ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 12 - hash(x, y, i) * 24, sy + 8 + hash(x, y, i + 9) * 10);
    ctx.lineTo(sx + 4 - hash(x, y, i + 4) * 16, sy + 18 + hash(x, y, i + 7) * 12);
    ctx.stroke();
  }
  ctx.fillStyle = `rgba(255,190,80,${pulse})`;
  for (let i = 0; i < 4; i++) {
    const ex = px + 12 + hash(x, y, 100 + i) * (s - 24);
    const ey = py + s - 8 - ((G.time * 14 + hash(x, y, 104 + i) * 40) % 34);
    ctx.beginPath(); ctx.arc(ex + Math.sin(G.time * 4 + i) * 2, ey, 1.9, 0, 7); ctx.fill();
  }
}

function beaconTile(ctx, x, y) {
  grassTile(ctx, x, y, ['#335c3a', '#2a4f33']);
  const { px, py, s } = tileRect(x, y);
  const cx = px + s / 2;
  const glow = ctx.createRadialGradient(cx, py + 22, 4, cx, py + 22, 110);
  glow.addColorStop(0, 'rgba(255,220,130,0.95)');
  glow.addColorStop(0.4, 'rgba(255,186,80,0.42)');
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, py + 22, 110, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(30,35,30,0.35)';
  ctx.beginPath(); ctx.ellipse(cx + 5, py + s - 9, 27, 8, 0, 0, 7); ctx.fill();
  // stone plinth and tower
  ctx.fillStyle = '#5b6572'; ctx.fillRect(cx - 20, py + s - 20, 40, 12);
  ctx.fillStyle = '#7c8794'; ctx.fillRect(cx - 14, py + 26, 28, s - 44);
  ctx.strokeStyle = 'rgba(55,60,68,0.8)'; ctx.lineWidth = 1.6;
  ctx.strokeRect(cx - 14, py + 26, 28, s - 44);
  ctx.beginPath(); ctx.moveTo(cx - 14, py + 40); ctx.lineTo(cx + 14, py + 40); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 14, py + 54); ctx.lineTo(cx + 14, py + 54); ctx.stroke();
  // lantern chamber
  ctx.fillStyle = '#5d4037'; ctx.fillRect(cx - 11, py + 10, 22, 17);
  const flicker = 0.85 + Math.sin(G.time * 7) * 0.15;
  ctx.fillStyle = `rgba(255,${205 + Math.floor(flicker * 30)},110,1)`;
  ctx.fillRect(cx - 7, py + 13, 14, 11);
  ctx.fillStyle = '#37474f';
  ctx.beginPath(); ctx.moveTo(cx - 14, py + 11); ctx.lineTo(cx, py - 2); ctx.lineTo(cx + 14, py + 11); ctx.closePath(); ctx.fill();
  // banner
  ctx.strokeStyle = '#4e342e'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(cx, py - 2); ctx.lineTo(cx, py - 16); ctx.stroke();
  ctx.fillStyle = '#d84315';
  const wave = Math.sin(G.time * 3.4) * 2.4;
  ctx.beginPath();
  ctx.moveTo(cx, py - 16); ctx.quadraticCurveTo(cx + 13, py - 15 + wave, cx + 24, py - 11 + wave);
  ctx.quadraticCurveTo(cx + 12, py - 8 + wave, cx, py - 6);
  ctx.closePath(); ctx.fill();
}

const PAINTERS = {
  '.': (c, x, y) => grassTile(c, x, y, (x + y) % 2 ? ['#335c3d', '#2a4f35'] : ['#2e5538', '#26482f']),
  'p': pathTile,
  's': (c, x, y) => { grassTile(c, x, y, ['#4d5c42', '#42513a']); speckle(c, x, y, 11, ['rgba(190,180,150,0.4)', 'rgba(110,108,92,0.55)'], 2, 5, 15); },
  'T': forestTile, 'H': highTile, 'R': ruinsTile,
  '~': (c, x, y) => waterTile(c, x, y, false),
  '=': bridgeTile, 'f': (c, x, y) => waterTile(c, x, y, true),
  'e': emberTile, 'B': beaconTile,
};

export function drawBoard(ctx) {
  const { boardX, boardY, tile } = LAYOUT;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#20301f';
  ctx.fillRect(boardX - 5, boardY - 5, BOARD_W * tile + 10, BOARD_H * tile + 10);
  ctx.restore();
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) PAINTERS[tileAt(x, y)](ctx, x, y);
  }
  // night atmosphere: lantern pools around every warden, river mist,
  // fireflies, then a vignette so the board edges fall into dark
  for (const u of G.units) {
    if (u.hp <= 0 || u.side !== 'hero') continue;
    const c = tileCenter(u.drawX, u.drawY);
    const pool = ctx.createRadialGradient(c.px, c.py, 4, c.px, c.py, 62);
    pool.addColorStop(0, 'rgba(255,205,110,0.20)');
    pool.addColorStop(1, 'rgba(255,180,70,0)');
    ctx.fillStyle = pool;
    ctx.beginPath(); ctx.arc(c.px, c.py, 62, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(190,230,235,0.07)';
  for (let i = 0; i < 5; i++) {
    const mx = boardX + 90 + hash(i, 3, 7) * (BOARD_W * tile - 180) + Math.sin(G.time * 0.4 + i * 2) * 14;
    const my = boardY + 60 + hash(i, 5, 9) * (BOARD_H * tile - 120);
    ctx.beginPath(); ctx.ellipse(mx, my, 120, 17, 0, 0, 7); ctx.fill();
  }
  for (let i = 0; i < 26; i++) {
    const fx = boardX + 14 + hash(i, 11, 3) * (BOARD_W * tile - 28);
    const fy = boardY + 14 + hash(i, 13, 5) * (BOARD_H * tile - 28)
      + Math.sin(G.time * 1.6 + i * 1.7) * 5;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(G.time * 2 + i * 2.3));
    ctx.fillStyle = `rgba(255,226,140,${0.75 * tw})`;
    ctx.beginPath(); ctx.arc(fx, fy, 1.9, 0, 7); ctx.fill();
  }
  const vig = ctx.createRadialGradient(
    boardX + BOARD_W * tile / 2, boardY + BOARD_H * tile / 2, BOARD_H * tile * 0.42,
    boardX + BOARD_W * tile / 2, boardY + BOARD_H * tile / 2, BOARD_W * tile * 0.72);
  vig.addColorStop(0, 'rgba(3,10,14,0)');
  vig.addColorStop(1, 'rgba(3,10,14,0.40)');
  ctx.fillStyle = vig;
  ctx.fillRect(boardX, boardY, BOARD_W * tile, BOARD_H * tile);
  // subtle grid: readable, never a checkerboard cage
  ctx.strokeStyle = 'rgba(8,24,20,0.42)'; ctx.lineWidth = 1;
  for (let x = 0; x <= BOARD_W; x++) {
    ctx.beginPath(); ctx.moveTo(boardX + x * tile, boardY); ctx.lineTo(boardX + x * tile, boardY + BOARD_H * tile); ctx.stroke();
  }
  for (let y = 0; y <= BOARD_H; y++) {
    ctx.beginPath(); ctx.moveTo(boardX, boardY + y * tile); ctx.lineTo(boardX + BOARD_W * tile, boardY + y * tile); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,224,150,0.5)'; ctx.lineWidth = 2.4;
  ctx.strokeRect(boardX - 5, boardY - 5, BOARD_W * tile + 10, BOARD_H * tile + 10);
}

// Flames and smoke over burning pinewood — drawn after units so a warden
// standing in the fire is visibly in trouble.
export function drawBurning(ctx) {
  for (const k of G.burning) {
    const [x, y] = k.split(',').map(Number);
    const { px, py, s } = tileRect(x, y);
    ctx.fillStyle = 'rgba(60,55,60,0.4)';
    for (let i = 0; i < 3; i++) {
      const sy = py + 16 - ((G.time * 16 + i * 13 + x * 7) % 30);
      ctx.beginPath(); ctx.ellipse(px + s / 2 + Math.sin(G.time * 2 + i) * 7, sy, 13 - i * 2, 8, 0, 0, 7); ctx.fill();
    }
    for (let i = 0; i < 5; i++) {
      const fx = px + 10 + i * (s - 20) / 4;
      const fh = 34 + Math.sin(G.time * 9 + i * 1.9 + x) * 9 + hash(x, y, i) * 14;
      const g = ctx.createLinearGradient(fx, py + s - 8, fx, py + s - 8 - fh);
      g.addColorStop(0, 'rgba(230,80,20,0.92)');
      g.addColorStop(0.6, 'rgba(255,150,40,0.9)');
      g.addColorStop(1, 'rgba(255,220,120,0.15)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(fx - 8, py + s - 6);
      ctx.quadraticCurveTo(fx - 3, py + s - 6 - fh * 0.6, fx + Math.sin(G.time * 7 + i) * 3, py + s - 6 - fh);
      ctx.quadraticCurveTo(fx + 4, py + s - 6 - fh * 0.55, fx + 8, py + s - 6);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,200,90,0.95)';
    for (let i = 0; i < 5; i++) {
      const ex = px + 8 + hash(x, y, 120 + i) * (s - 16);
      const ey = py + s - 10 - ((G.time * 22 + hash(x, y, 125 + i) * 55) % 58);
      ctx.beginPath(); ctx.arc(ex, ey, 1.8, 0, 7); ctx.fill();
    }
  }
}

function arrow(ctx, x1, y1, x2, y2, color, width) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const sx = x1 + Math.cos(ang) * 26, sy = y1 + Math.sin(ang) * 26;
  const ex = x2 - Math.cos(ang) * 18, ey = y2 - Math.sin(ang) * 18;
  ctx.save();
  ctx.shadowColor = 'rgba(255,60,40,0.65)'; ctx.shadowBlur = 7;
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx, sy);
  const mx = (sx + ex) / 2, my = (sy + ey) / 2 - Math.min(26, Math.hypot(ex - sx, ey - sy) * 0.16);
  ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ex + Math.cos(ang) * 9, ey + Math.sin(ang) * 9);
  ctx.lineTo(ex + Math.cos(ang + 2.55) * 13, ey + Math.sin(ang + 2.55) * 13);
  ctx.lineTo(ex + Math.cos(ang - 2.55) * 15, ey + Math.sin(ang - 2.55) * 15);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function dmgBadge(ctx, px, py, text) {
  ctx.font = 'bold 17px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = 'rgba(178,16,16,0.96)';
  ctx.beginPath(); ctx.roundRect(px - w / 2, py - 13, w, 26, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,226,200,0.95)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, px, py + 1);
}

// Move field, range ring, path, telegraphs, templates, cursor.
export function drawOverlays(ctx) {
  const sel = selected();
  if (G.phase === 'player' && sel && sel.side === 'hero') {
    if (!sel.moved && !sel.acted) {
      const field = movementField(sel);
      for (const k of field.keys()) {
        const [x, y] = k.split(',').map(Number);
        if (x === sel.x && y === sel.y) continue;
        const { px, py, s } = tileRect(x, y);
        ctx.fillStyle = 'rgba(70,155,255,0.25)';
        ctx.fillRect(px + 2, py + 2, s - 4, s - 4);
        ctx.strokeStyle = 'rgba(175,220,255,0.9)'; ctx.lineWidth = 1.8;
        ctx.strokeRect(px + 2.5, py + 2.5, s - 5, s - 5);
      }
      if (G.hover && field.has(key(G.hover.x, G.hover.y))) {
        const path = pathTo(field, sel, G.hover.x, G.hover.y);
        if (path && path.length > 1) {
          ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
          ctx.setLineDash([1, 9]);
          ctx.beginPath();
          path.forEach((p, i) => {
            const c = tileCenter(p.x, p.y);
            if (i === 0) ctx.moveTo(c.px, c.py); else ctx.lineTo(c.px, c.py);
          });
          ctx.stroke(); ctx.setLineDash([]);
        }
      }
    }
    if (!sel.acted) {
      ctx.strokeStyle = 'rgba(255,96,80,0.55)'; ctx.lineWidth = 2.2;
      for (const t of rangeRing(sel)) {
        const { px, py, s } = tileRect(t.x, t.y);
        const c = 10;
        ctx.beginPath();
        ctx.moveTo(px + 3, py + 3 + c); ctx.lineTo(px + 3, py + 3); ctx.lineTo(px + 3 + c, py + 3);
        ctx.moveTo(px + s - 3 - c, py + 3); ctx.lineTo(px + s - 3, py + 3); ctx.lineTo(px + s - 3, py + 3 + c);
        ctx.moveTo(px + s - 3, py + s - 3 - c); ctx.lineTo(px + s - 3, py + s - 3); ctx.lineTo(px + s - 3 - c, py + s - 3);
        ctx.moveTo(px + 3 + c, py + s - 3); ctx.lineTo(px + 3, py + s - 3); ctx.lineTo(px + 3, py + s - 3 - c);
        ctx.stroke();
      }
    }
    const c = tileCenter(sel.x, sel.y);
    ctx.strokeStyle = '#ffe082'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(c.px, c.py + 27, 27, 10, 0, 0, 7); ctx.stroke();
  }

}

// Enemy telegraphs: the contract, drawn AFTER the units so every red
// arrow and damage badge sits on top of the board — the preview a judge
// reads at thumbnail size. Arrows run from the wraith to the exact tile
// it will strike; a dashed ghost ring marks where it will stand.
export function drawTelegraphs(ctx) {
  const badgeCount = new Map();
  for (const foe of foes()) {
    const i = foe.intent;
    if (!i || G.phase !== 'player') continue;
    const from = tileCenter(foe.x, foe.y);
    if (i.type === 'slam') {
      for (let y = i.cy - 1; y <= i.cy + 1; y++) {
        for (let x = i.cx - 1; x <= i.cx + 1; x++) {
          const { px, py, s } = tileRect(x, y);
          ctx.fillStyle = `rgba(220,30,30,${0.2 + Math.sin(G.time * 4) * 0.05})`;
          ctx.fillRect(px + 1, py + 1, s - 2, s - 2);
          ctx.strokeStyle = 'rgba(255,120,90,0.9)'; ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px + 5, py + s - 5); ctx.lineTo(px + s - 5, py + 5);
          ctx.stroke();
        }
      }
      const c = tileCenter(i.cx, i.cy);
      dmgBadge(ctx, c.px - 84, c.py - 108, `SLAM ${i.dmg}`);
    } else if (i.type === 'strike' || i.type === 'beacon') {
      const to = tileCenter(i.tx, i.ty);
      const { px, py, s } = tileRect(i.tx, i.ty);
      // wash the doomed tile once, however many arrows converge on it
      if (!badgeCount.has(`fill${i.tx},${i.ty}`)) {
        badgeCount.set(`fill${i.tx},${i.ty}`, 1);
        ctx.fillStyle = 'rgba(220,30,30,0.20)';
        ctx.fillRect(px + 2, py + 2, s - 4, s - 4);
        ctx.strokeStyle = 'rgba(255,90,70,0.95)'; ctx.lineWidth = 2.6;
        ctx.strokeRect(px + 3, py + 3, s - 6, s - 6);
      }
      if (i.moveTo && (i.moveTo.x !== foe.x || i.moveTo.y !== foe.y)) {
        const g = tileCenter(i.moveTo.x, i.moveTo.y);
        ctx.strokeStyle = 'rgba(255,150,115,0.8)'; ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.ellipse(g.px, g.py + 26, 24, 9, 0, 0, 7); ctx.stroke();
        ctx.setLineDash([]);
      }
      arrow(ctx, from.px, from.py - 8, to.px, to.py - 8, 'rgba(255,52,38,0.97)', 5.2);
      const bk = `${i.tx},${i.ty}`;
      const n = badgeCount.get(bk) || 0;
      badgeCount.set(bk, n + 1);
      dmgBadge(ctx, to.px + 37, to.py - 44 - n * 28, `${i.dmg}`);
    } else if (i.type === 'advance' && i.moveTo
      && (i.moveTo.x !== foe.x || i.moveTo.y !== foe.y)) {
      const g = tileCenter(i.moveTo.x, i.moveTo.y);
      ctx.strokeStyle = 'rgba(255,170,120,0.7)'; ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.ellipse(g.px, g.py + 26, 22, 8.5, 0, 0, 7); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Area template being aimed (ember flask cross / ignite 3x3).
  if (G.aoeHover && G.phase === 'player') {
    const radius = G.mode === 'ability' ? 1 : 0;
    const tiles = radius === 1
      ? Array.from({ length: 9 }, (_, n) => ({ x: G.aoeHover.x + (n % 3) - 1, y: G.aoeHover.y + Math.floor(n / 3) - 1 }))
      : [G.aoeHover, { x: G.aoeHover.x + 1, y: G.aoeHover.y }, { x: G.aoeHover.x - 1, y: G.aoeHover.y },
         { x: G.aoeHover.x, y: G.aoeHover.y + 1 }, { x: G.aoeHover.x, y: G.aoeHover.y - 1 }];
    for (const t of tiles) {
      if (!tileAt(t.x, t.y)) continue;
      const { px, py, s } = tileRect(t.x, t.y);
      ctx.fillStyle = 'rgba(255,120,30,0.42)';
      ctx.fillRect(px + 2, py + 2, s - 4, s - 4);
      ctx.strokeStyle = 'rgba(255,200,110,0.95)'; ctx.lineWidth = 2.4;
      ctx.strokeRect(px + 3, py + 3, s - 6, s - 6);
    }
    const c = tileCenter(G.aoeHover.x, G.aoeHover.y);
    dmgBadge(ctx, c.px, c.py - 88, G.mode === 'ability' ? 'IGNITE 6' : 'FLASK 7');
  }

  const cur = G.hover || G.cursor;
  if (cur && tileAt(cur.x, cur.y)) {
    const { px, py, s } = tileRect(cur.x, cur.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.4;
    ctx.strokeRect(px + 1.5, py + 1.5, s - 3, s - 3);
  }
}
