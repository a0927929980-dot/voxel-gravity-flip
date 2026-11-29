// Little cuboid motes: block chips when mining, dust when placing, sparks on a flip
// and a warm burst when a shardlight is recovered.

import { mulberry32 } from './noise.js';

function toColor(hex) {
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  ];
}

export class Motes {
  constructor(seed = 7) {
    this.list = [];
    this.rand = mulberry32(seed);
  }

  burst(x, y, z, color, count, opts = {}) {
    const { speed = 2.2, spread = 0.32, up = 2.0, float = false, life = 0.75, size = 0.09 } = opts;
    const rgb = toColor(color);
    for (let i = 0; i < count; i++) {
      const a = this.rand() * Math.PI * 2;
      const r = this.rand() * spread;
      const shaded = [
        Math.min(1, rgb[0] * (0.75 + this.rand() * 0.4)),
        Math.min(1, rgb[1] * (0.75 + this.rand() * 0.4)),
        Math.min(1, rgb[2] * (0.75 + this.rand() * 0.4)),
      ];
      this.list.push({
        p: [x + Math.cos(a) * r, y + (this.rand() - 0.5) * spread, z + Math.sin(a) * r],
        v: [
          Math.cos(a) * speed * (0.3 + this.rand() * 0.8),
          (float ? 1 - this.rand() * 2 : up * (0.4 + this.rand())),
          Math.sin(a) * speed * (0.3 + this.rand() * 0.8),
        ],
        color: shaded,
        life: life * (0.6 + this.rand() * 0.8),
        size: size * (0.6 + this.rand() * 0.9),
        float,
      });
    }
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const mote = this.list[i];
      mote.life -= dt;
      if (mote.life <= 0) {
        this.list.splice(i, 1);
        continue;
      }
      if (!mote.float) mote.v[1] -= 16 * dt;
      mote.v[0] *= 0.985;
      mote.v[2] *= 0.985;
      mote.p[0] += mote.v[0] * dt;
      mote.p[1] += mote.v[1] * dt;
      mote.p[2] += mote.v[2] * dt;
    }
  }
}
