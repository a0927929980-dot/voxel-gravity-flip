// The Hollow: a floating moor beneath its own upside-down mirror, plus a few islets,
// driftwood trees, a buried shard vault, and six shardlight pickups.

import { makeNoise, fbm, mulberry32 } from './noise.js';
import { AIR, MOSS, LOAM, SLATE, BASALT, DRIFT, VEIL, LUMEN, RIME } from './blocks.js';

export const SX = 96;
export const SY = 80;
export const SZ = 96;
export const CHUNK = 16;
export const CENTER_X = 48;
export const CENTER_Z = 48;

export class World {
  constructor(seed = 1) {
    this.seed = seed >>> 0;
    this.data = new Uint8Array(SX * SY * SZ);
    this.noise = makeNoise(this.seed);
    this.noiseB = makeNoise((this.seed ^ 0x51ed270b) >>> 0);
    this.rng = mulberry32((this.seed ^ 0x9e3779b9) >>> 0);
    this.spires = [];
    this.islets = [];
    this.generate();
    this.spawn = this.findSpawn();
    this.shards = this.placeShards();
  }

  index(x, y, z) {
    return x + SX * (z + SZ * y);
  }

  get(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= SX || y >= SY || z >= SZ) return AIR;
    return this.data[this.index(x, y, z)];
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== AIR;
  }

  setBlock(x, y, z, id) {
    if (x < 0 || y < 0 || z < 0 || x >= SX || y >= SY || z >= SZ) return false;
    this.data[this.index(x, y, z)] = id;
    return true;
  }

  surfaceBelow(x, z, from = SY - 1) {
    for (let y = from; y >= 0; y--) if (this.isSolid(x, y, z)) return y;
    return 0;
  }

  /** The top of the lower moor only: nothing above the mirror's underside (y=34). */
  moorY(x, z) {
    return this.surfaceBelow(x, z, 34);
  }

  surfaceY(x, z) {
    return this.surfaceBelow(x, z, SY - 1);
  }

  floorY(x, z) {
    for (let y = 0; y < SY; y++) if (this.isSolid(x, y, z)) return y;
    return 0;
  }

  /** The lowest solid block of the mirrored ceiling at this column. */
  ceilingY(x, z) {
    for (let y = 34; y < SY; y++) if (this.isSolid(x, y, z)) return y;
    return 60;
  }

  generate() {
    this.buildLowerMoor();
    this.buildUpperMirror();
    this.addRimeSeams();
    this.buildTrees();
    this.buildIslet(24, 68, 2.8, 6);
    this.buildIslet(73, 31, 2.3, 5);
    this.buildIslet(67, 69, 1.8, 4);
    this.buildSpire(63, 40, 7, true);
    this.buildSpire(39, 62, 5, false);
    this.buildSpire(39, 34, 4, false);
    this.carveVault(42, 60);
    this.markTrail();
  }

  buildLowerMoor() {
    const n = this.noise;
    const nb = this.noiseB;
    for (let z = 0; z < SZ; z++) {
      for (let x = 0; x < SX; x++) {
        const dx = (x - CENTER_X) / 36;
        const dz = (z - CENTER_Z) / 36;
        const d = Math.sqrt(dx * dx + dz * dz) + (fbm(n, x * 0.055, z * 0.055) - 0.5) * 0.2;
        if (d > 1.02) continue;
        const edge = Math.max(0, 1 - d);
        const top = Math.round(18 + fbm(nb, x * 0.045, z * 0.045) * 7 + Math.pow(edge, 0.75) * 10);
        const thickness = 4 + Math.pow(edge, 1.35) * 13 + fbm(n, x * 0.07 + 40, z * 0.07) * 4;
        const bottom = Math.max(1, Math.round(top - thickness));
        for (let y = bottom; y <= top; y++) {
          const depth = top - y;
          let id = MOSS;
          if (depth === 1) id = LOAM;
          else if (depth === 2) id = LOAM;
          else if (depth > 2) id = SLATE;
          if (y <= bottom + 1) id = BASALT;
          if (id === SLATE && depth > 5) {
            const vein = fbm(n, x * 0.17 + 11, z * 0.17 + 3) * 0.6 + fbm(nb, x * 0.29, z * 0.29) * 0.4;
            if (vein > 0.665) id = LUMEN;
          }
          this.setBlock(x, y, z, id);
        }
      }
    }
  }

  buildUpperMirror() {
    const n = this.noiseB;
    const nb = this.noise;
    for (let z = 0; z < SZ; z++) {
      for (let x = 0; x < SX; x++) {
        const dx = (x - CENTER_X) / 43;
        const dz = (z - CENTER_Z) / 43;
        const d = Math.sqrt(dx * dx + dz * dz) + (fbm(nb, x * 0.05 + 90, z * 0.05) - 0.5) * 0.16;
        if (d > 1.02) continue;
        const edge = Math.max(0, 1 - d);
        const under = Math.round(42 + fbm(n, x * 0.05, z * 0.05) * 5 + edge * 6);
        const thickness = 4 + (1 - d) * 9 + fbm(nb, x * 0.08, z * 0.08) * 3;
        const top = Math.min(SY - 3, Math.round(under + thickness));
        for (let y = under; y <= top; y++) {
          const up = y - under;
          let id = up < 2 ? BASALT : up < 4 ? SLATE : up < thickness - 2 ? SLATE : LOAM;
          if (up === Math.floor(thickness) - 1) id = MOSS;
          if (id === SLATE) {
            const vein = fbm(n, x * 0.19 + 7, z * 0.19 + 50);
            if (vein > 0.72) id = RIME;
          }
          this.setBlock(x, y, z, id);
        }
        // roots and drips hanging from the underside
        const drip = fbm(n, x * 0.31 + 5, z * 0.31 + 5);
        if (drip > 0.775) {
          const len = 1 + Math.min(4, Math.floor((drip - 0.775) * 20));
          for (let k = 1; k <= len; k++) {
            if (this.isSolid(x, under - k, z)) break;
            this.setBlock(x, under - k, z, k === len ? RIME : BASALT);
          }
        }
      }
    }
  }

  addRimeSeams() {
    const rnd = this.rng;
    for (let i = 0; i < 90; i++) {
      const x = 12 + Math.floor(rnd() * (SX - 24));
      const z = 12 + Math.floor(rnd() * (SZ - 24));
      const y = this.floorY(x, z) + 1 + Math.floor(rnd() * 3);
      if (this.isSolid(x, y, z)) this.setBlock(x, y, z, RIME);
    }
  }

  buildTrees() {
    this.addTree(62, 56, 5);
    this.addTree(35, 35, 4);
    this.addTree(71, 47, 5);
    this.addTree(29, 52, 4);
  }

  addTree(x, z, height) {
    const ground = this.moorY(x, z);
    if (ground < 2) return;
    for (let y = 1; y <= height; y++) this.setBlock(x, ground + y, z, DRIFT);
    const cy = ground + height + 1;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          const dist = dx * dx + dz * dz + dy * dy * 1.7;
          if (dist > 5.5) continue;
          if (dx === 0 && dz === 0 && dy <= 0) continue;
          if (this.isSolid(x + dx, cy + dy, z + dz)) continue;
          this.setBlock(x + dx, cy + dy, z + dz, VEIL);
        }
      }
    }
    this.setBlock(x, cy + 2, z, VEIL);
  }

  buildIslet(x, z, radius, height) {
    const base = Math.max(this.moorY(x, z) + 7, 26);
    const top = base + height;
    for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
      for (let dz = -Math.ceil(radius); dz <= Math.ceil(radius); dz++) {
        for (let dy = 0; dy <= height; dy++) {
          const ry = (dy - height * 0.45) / (height * 0.62);
          const rx = dx / radius;
          const rz = dz / radius;
          if (rx * rx + rz * rz + ry * ry > 1) continue;
          const id = dy >= height - 1 ? (Math.abs(dx) + Math.abs(dz) < radius ? MOSS : BASALT) : dy === 0 ? BASALT : SLATE;
          this.setBlock(x + dx, base + dy, z + dz, id);
        }
      }
    }
    this.islets.push({ x, z, top: this.surfaceBelow(x, z, base + height + 1) });
  }

  buildSpire(x, z, height, lumencap) {
    const ground = this.moorY(x, z);
    for (let y = 1; y <= height; y++) {
      const id = y === height && lumencap ? LUMEN : y > 1 ? BASALT : SLATE;
      this.setBlock(x, ground + y, z, id);
      if (height > 4 && y > 2) {
        this.setBlock(x + 1, ground + 1, z, BASALT);
        this.setBlock(x - 1, ground + 1, z, BASALT);
      }
    }
    this.spires.push({ x, z, top: ground + height });
  }

  carveVault(x, z) {
    const bottom = this.floorY(x, z);
    const top = this.moorY(x, z);
    const cy = Math.max(bottom + 6, Math.min(20, top - 7));
    const r = 5.1;
    for (let dx = -6; dx <= 6; dx++) {
      for (let dy = -6; dy <= 6; dy++) {
        for (let dz = -6; dz <= 6; dz++) {
          if (dx * dx + dy * dy + dz * dz > r * r) continue;
          this.setBlock(x + dx, cy + dy, z + dz, AIR);
        }
      }
    }
    this.setBlock(x, cy - 3, z, BASALT);
    this.setBlock(x, cy - 2, z, LUMEN);
    const ring = [
      [x - 4, cy + 1, z], [x + 4, cy + 1, z], [x, cy + 4, z - 3], [x, cy + 4, z + 3],
      [x - 2, cy - 3, z - 2], [x + 3, cy - 3, z + 2],
    ];
    for (const [lx, ly, lz] of ring) {
      if (!this.isSolid(lx, ly, lz)) this.setBlock(lx, ly, lz, LUMEN);
    }
    this.vault = { x, y: cy, z };
  }

  markTrail() {
    const sx = Math.floor(CENTER_X);
    const sz = Math.floor(CENTER_Z + 6);
    const ground = this.moorY(sx, sz);
    for (const [dx, dz] of [[-4, 0], [-2, -2], [2, -2], [4, 0], [2, 2], [-2, 2]]) {
      const x = sx + dx;
      const z = sz + dz;
      const y = this.moorY(x, z);
      if (Math.abs(y - ground) <= 2) this.setBlock(x, y, z, LUMEN);
    }
  }

  findSpawn() {
    const x = CENTER_X;
    const z = CENTER_Z + 7;
    const ground = this.moorY(x, z);
    for (let y = ground + 1; y < ground + 5; y++) {
      this.setBlock(x, y, z, AIR);
      this.setBlock(x + 1, y, z, AIR);
      this.setBlock(x, y, z + 1, AIR);
    }
    return { x: x + 0.5, y: ground + 1 + 0.9, z: z + 0.5 };
  }

  shardAt(x, y, z, label) {
    return { x: x + 0.5, y, z: z + 0.5, label, taken: false };
  }

  placeShards() {
    const shards = [];
    const spawnColumn = { x: Math.floor(this.spawn.x), z: Math.floor(this.spawn.z) + 2 };
    const g1 = this.moorY(spawnColumn.x, spawnColumn.z);
    shards.push(this.shardAt(spawnColumn.x, g1 + 1.45, spawnColumn.z, 'trailhead'));

    const spire = this.spires[0];
    shards.push(this.shardAt(spire.x, spire.top + 1.5, spire.z, 'spire'));

    const vault = this.vault;
    shards.push(this.shardAt(vault.x, vault.y, vault.z, 'vault'));

    const islet = this.islets[0];
    shards.push(this.shardAt(islet.x, islet.top + 1.4, islet.z, 'islet'));

    shards.push(this.ceilingShard(53, 47, 'mirror'));
    shards.push(this.ceilingShard(67, 62, 'far-mirror'));
    return shards;
  }

  ceilingShard(x, z, label) {
    let y = this.ceilingY(x, z);
    if (y >= SY - 2) y = 45;
    this.setBlock(x, y, z, LUMEN);
    let ay = y - 1;
    let guard = 0;
    while (this.isSolid(x, ay, z) && guard++ < 6) ay--;
    return this.shardAt(x, ay - 0.5, z, label);
  }

  /** Amanatides & Woo voxel traversal. Returns the first solid block and the face normal. */
  raycast(ox, oy, oz, dx, dy, dz, maxDistance = 6) {
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = dx >= 0 ? 1 : -1;
    const stepY = dy >= 0 ? 1 : -1;
    const stepZ = dz >= 0 ? 1 : -1;
    const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
    const tDeltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
    let tMaxX = dx === 0 ? Infinity : dx > 0 ? (x + 1 - ox) / dx : (ox - x) / -dx;
    let tMaxY = dy === 0 ? Infinity : dy > 0 ? (y + 1 - oy) / dy : (oy - y) / -dy;
    let tMaxZ = dz === 0 ? Infinity : dz > 0 ? (z + 1 - oz) / dz : (oz - z) / -dz;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let t = 0;
    for (let guard = 0; guard < 256 && t <= maxDistance; guard++) {
      if (this.isSolid(x, y, z)) return { x, y, z, nx, ny, nz, t };
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
    return null;
  }
}
