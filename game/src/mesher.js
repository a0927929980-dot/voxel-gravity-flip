// Builds one chunk's visible faces: culled interiors, ambient occlusion at the corners,
// per-face sun shading, and the atlas tile for each face.

import { BLOCKS } from './blocks.js';
import { SX, SY, SZ, CHUNK } from './world.js';
import { ATLAS_COLS } from './textures.js';

const FACES = [
  {
    n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], shade: 1.0, slot: 'top',
    corners: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]],
  },
  {
    n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], shade: 0.70, slot: 'bottom',
    corners: [[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]],
  },
  {
    n: [1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], shade: 0.82, slot: 'side',
    corners: [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]],
  },
  {
    n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], shade: 0.82, slot: 'side',
    corners: [[0, 0, 1], [0, 0, 0], [0, 1, 0], [0, 1, 1]],
  },
  {
    n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], shade: 0.68, slot: 'side',
    corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
  },
  {
    n: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0], shade: 0.68, slot: 'side',
    corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
  },
];

const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
const PAD = 0.0018;

export function buildChunkMesh(world, cx, cz) {
  const vertices = [];
  const indices = [];
  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;
  const x1 = Math.min(SX, x0 + CHUNK);
  const z1 = Math.min(SZ, z0 + CHUNK);

  for (let y = 0; y < SY; y++) {
    for (let z = z0; z < z1; z++) {
      for (let x = x0; x < x1; x++) {
        const id = world.get(x, y, z);
        if (id === 0) continue;
        const def = BLOCKS[id];
        for (let fi = 0; fi < 6; fi++) {
          const face = FACES[fi];
          const ox = x + face.n[0];
          const oy = y + face.n[1];
          const oz = z + face.n[2];
          if (world.isSolid(ox, oy, oz)) continue;

          const tile = face.slot === 'top' ? def.top : face.slot === 'bottom' ? def.bottom : def.side;
          const col = tile % ATLAS_COLS;
          const row = Math.floor(tile / ATLAS_COLS);
          const u0 = col / ATLAS_COLS + PAD;
          const u1 = (col + 1) / ATLAS_COLS - PAD;
          const vTop = 1 - row / ATLAS_COLS - PAD;
          const vBot = 1 - (row + 1) / ATLAS_COLS + PAD;
          const vertexBase = vertices.length / 6;

          for (let k = 0; k < 4; k++) {
            const c = face.corners[k];
            const su = 2 * (c[0] * face.u[0] + c[1] * face.u[1] + c[2] * face.u[2]) - 1;
            const sv = 2 * (c[0] * face.v[0] + c[1] * face.v[1] + c[2] * face.v[2]) - 1;
            const s1 = world.isSolid(
              ox + su * face.u[0], oy + su * face.u[1], oz + su * face.u[2],
            );
            const s2 = world.isSolid(
              ox + sv * face.v[0], oy + sv * face.v[1], oz + sv * face.v[2],
            );
            const cn = world.isSolid(
              ox + su * face.u[0] + sv * face.v[0],
              oy + su * face.u[1] + sv * face.v[1],
              oz + su * face.u[2] + sv * face.v[2],
            );
            const ao = s1 && s2 ? 0 : 3 - (s1 + s2 + cn);
            const light = def.emissive ? 1.55 : face.shade * (0.6 + ao * 0.14);
            const uv = UV[k];
            vertices.push(
              x + c[0], y + c[1], z + c[2],
              u0 + uv[0] * (u1 - u0),
              vBot + (1 - uv[1]) * (vTop - vBot),
              light,
            );
          }
          indices.push(vertexBase, vertexBase + 1, vertexBase + 2, vertexBase, vertexBase + 2, vertexBase + 3);
        }
      }
    }
  }

  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
    faces: indices.length / 6,
  };
}
