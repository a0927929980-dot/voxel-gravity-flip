// Every texture in Upfall is painted here, pixel by pixel, at load time: a 4x4 atlas of
// 16x16 tiles scaled up to 64px each. No image files, no borrowed art.

import { mulberry32 } from './noise.js';

const PX = 16;
const TILE = 64;
export const ATLAS_COLS = 4;
const COLS = ATLAS_COLS;

function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function rgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function baseTile(base, amp, seed) {
  const c = canvasOf(PX, PX);
  const g = c.getContext('2d');
  const img = g.createImageData(PX, PX);
  const rnd = mulberry32(seed);
  const b = rgb(base);
  for (let i = 0; i < PX * PX; i++) {
    const n = (rnd() - 0.5) * amp;
    const warm = (rnd() - 0.5) * 6;
    img.data[i * 4 + 0] = b[0] + n + warm;
    img.data[i * 4 + 1] = b[1] + n;
    img.data[i * 4 + 2] = b[2] + n - warm;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return { c, g, rnd };
}

function speck(g, rnd, color, count, w = 1, h = 1) {
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    g.fillRect(Math.floor(rnd() * PX), Math.floor(rnd() * PX), w, h);
  }
}

function crack(g, rnd, color, x, y, len) {
  g.fillStyle = color;
  let cx = x;
  let cy = y;
  for (let i = 0; i < len; i++) {
    g.fillRect(cx, cy, 1, 1);
    cx += rnd() < 0.55 ? (rnd() < 0.5 ? -1 : 1) : 0;
    cy += 1;
    cx = (cx + PX) % PX;
    cy = (cy + PX) % PX;
  }
}

function mossTop() {
  const { c, g, rnd } = baseTile('#5f9e58', 19, 101);
  speck(g, rnd, '#3f7549', 20, 1, 2);
  speck(g, rnd, '#83bd68', 16, 2, 1);
  speck(g, rnd, '#a9d47d', 7, 1, 1);
  // tiny night-blooms
  const bloom = ['#e7a6c7', '#f6e3a1', '#bfe6d4'];
  for (let i = 0; i < 3; i++) {
    g.fillStyle = bloom[i % 3];
    g.fillRect(2 + Math.floor(rnd() * 12), 2 + Math.floor(rnd() * 12), 1, 1);
  }
  return c;
}

function loam() {
  const { c, g, rnd } = baseTile('#6d4a34', 16, 211);
  speck(g, rnd, '#53372a', 24, 2, 1);
  speck(g, rnd, '#8a6344', 18, 1, 1);
  speck(g, rnd, '#a07a55', 5, 2, 2);
  for (let i = 0; i < 4; i++) crack(g, rnd, '#4a2f23', Math.floor(rnd() * 16), Math.floor(rnd() * 16), 3);
  return c;
}

function slate() {
  const { c, g, rnd } = baseTile('#565d6d', 12, 307);
  for (let y = 0; y < PX; y += 3) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(60,65,80,0.55)' : 'rgba(123,130,148,0.28)';
    g.fillRect(0, y + Math.floor(rnd() * 2), PX, 1);
  }
  speck(g, rnd, '#3c4150', 16, 1, 1);
  speck(g, rnd, '#9aa2b3', 6, 1, 1);
  for (let i = 0; i < 3; i++) crack(g, rnd, '#343947', Math.floor(rnd() * 16), Math.floor(rnd() * 8), 6);
  return c;
}

function basalt() {
  const { c, g, rnd } = baseTile('#4a4263', 10, 409);
  for (let i = 0; i < 4; i++) crack(g, rnd, '#7a6a96', Math.floor(rnd() * 16), Math.floor(rnd() * 16), 7);
  speck(g, rnd, '#2e2839', 16, 1, 2);
  speck(g, rnd, '#a08fb8', 9, 1, 1);
  speck(g, rnd, '#5ea090', 4, 1, 1);
  return c;
}

function driftSide() {
  const { c, g, rnd } = baseTile('#8a5a38', 10, 503);
  g.fillStyle = 'rgba(63,38,24,0.75)';
  g.fillRect(0, 0, 1, PX);
  g.fillRect(8, 0, 1, PX);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(103,64,42,0.7)' : 'rgba(169,122,82,0.6)';
    const x = Math.floor(rnd() * 16);
    g.fillRect(x, 0, 1, PX);
  }
  const kx = 4;
  const ky = 5;
  g.fillStyle = '#5c3a26';
  g.fillRect(kx, ky, 3, 3);
  g.fillStyle = '#a97a52';
  g.fillRect(kx + 1, ky + 1, 1, 1);
  speck(g, rnd, '#67402a', 5, 2, 1);
  return c;
}

function driftTop() {
  const { c, g, rnd } = baseTile('#9a6844', 12, 601);
  for (let r = 1; r < 8; r += 2) {
    g.strokeStyle = 'rgba(103,64,42,0.6)';
    g.strokeRect(8 - r, 8 - r, r * 2, r * 2);
  }
  g.fillStyle = '#5c3a26';
  g.fillRect(7, 7, 2, 2);
  speck(g, rnd, '#b88960', 8, 1, 1);
  return c;
}

function veil() {
  const { c, g, rnd } = baseTile('#3d7752', 20, 701);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = rnd() < 0.6 ? 'rgba(90,154,99,0.85)' : 'rgba(40,82,59,0.85)';
    const x = Math.floor(rnd() * 14);
    const y = Math.floor(rnd() * 14);
    g.fillRect(x, y, 2 + Math.floor(rnd() * 3), 2);
  }
  speck(g, rnd, '#28523b', 12, 2, 2);
  speck(g, rnd, '#7fb877', 5, 1, 1);
  for (let i = 0; i < 2; i++) {
    g.fillStyle = '#d9b566';
    g.fillRect(3 + Math.floor(rnd() * 10), 3 + Math.floor(rnd() * 10), 1, 1);
  }
  return c;
}

function lumen() {
  const { c, g, rnd } = baseTile('#2c2545', 12, 809);
  const glow = g.createRadialGradient(8, 8, 1, 8, 8, 9);
  glow.addColorStop(0, 'rgba(255,208,106,0.5)');
  glow.addColorStop(1, 'rgba(255,208,106,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, PX, PX);
  // faceted shards of light
  const facets = [
    ['#ffe9ae', 5, 2, 3, 8],
    ['#ffd06a', 8, 4, 5, 7],
    ['#f0a94e', 3, 7, 4, 5],
    ['#fff6d6', 9, 3, 2, 4],
    ['#8fe3c0', 11, 9, 2, 3],
  ];
  for (const [color, x, y, w, h] of facets) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x, y + h);
    g.lineTo(x + w / 2, y);
    g.lineTo(x + w, y + h);
    g.closePath();
    g.fill();
  }
  speck(g, rnd, '#5b4a86', 7, 1, 1);
  return c;
}

function rime() {
  const { c, g, rnd } = baseTile('#86b9c6', 12, 907);
  for (let i = 0; i < 6; i++) {
    g.fillStyle = 'rgba(224,250,250,0.7)';
    const x = Math.floor(rnd() * 16);
    const y = Math.floor(rnd() * 16);
    g.fillRect(x, y, 1, 1);
    g.fillRect((x + 1) % 16, (y + 1) % 16, 1, 1);
    g.fillRect((x + 2) % 16, (y + 2) % 16, 1, 1);
  }
  speck(g, rnd, '#5d8f9e', 14, 1, 2);
  speck(g, rnd, '#c8eef2', 10, 2, 1);
  speck(g, rnd, '#ffd06a', 2, 1, 1);
  return c;
}

function mossSide() {
  const { c, g, rnd } = baseTile('#6d4a34', 15, 1009);
  speck(g, rnd, '#53372a', 16, 2, 1);
  speck(g, rnd, '#8a6344', 10, 1, 1);
  for (let x = 0; x < PX; x++) {
    const depth = 3 + (rnd() < 0.4 ? 1 : 0) + (rnd() < 0.15 ? 1 : 0);
    for (let y = 0; y < depth; y++) {
      g.fillStyle = y === depth - 1 ? '#4b8450' : '#5f9e58';
      g.fillRect(x, y, 1, 1);
    }
  }
  speck(g, rnd, '#83bd68', 6, 1, 1);
  speck(g, rnd, '#4a2f23', 4, 2, 1);
  return c;
}

export function makeAtlas() {
  const atlas = canvasOf(TILE * COLS, TILE * COLS);
  const g = atlas.getContext('2d');
  g.imageSmoothingEnabled = false;
  const tiles = [
    mossTop(), loam(), slate(), basalt(),
    driftSide(), driftTop(), veil(), lumen(),
    rime(), mossSide(),
  ];
  tiles.forEach((tile, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    g.drawImage(tile, col * TILE, row * TILE, TILE, TILE);
  });
  return atlas;
}

/** Draw one atlas tile into a small canvas for the hotbar. */
export function drawTileIcon(target, tileIndex, atlas) {
  const g = target.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, target.width, target.height);
  const col = tileIndex % COLS;
  const row = Math.floor(tileIndex / COLS);
  g.drawImage(atlas, col * TILE, row * TILE, TILE, TILE, 0, 0, target.width, target.height);
  const shade = g.createLinearGradient(0, 0, 0, target.height);
  shade.addColorStop(0, 'rgba(255,255,255,0.12)');
  shade.addColorStop(1, 'rgba(0,0,0,0.22)');
  g.fillStyle = shade;
  g.fillRect(0, 0, target.width, target.height);
}

export { mix };
