// Upfall's own material set. Tile numbers index the 4x4 procedural atlas in textures.js.
// Faces: top / side / bottom. Colors feed mining particles and the hotbar swatches.

export const AIR = 0;
export const MOSS = 1;
export const LOAM = 2;
export const SLATE = 3;
export const BASALT = 4;
export const DRIFT = 5;
export const VEIL = 6;
export const LUMEN = 7;
export const RIME = 8;

export const BLOCKS = [
  null,
  { id: MOSS, name: 'Moss', top: 0, side: 9, bottom: 1, color: '#6fae5c', hard: 0 },
  { id: LOAM, name: 'Loam', top: 1, side: 1, bottom: 1, color: '#795039', hard: 0 },
  { id: SLATE, name: 'Slate', top: 2, side: 2, bottom: 2, color: '#657086', hard: 0 },
  { id: BASALT, name: 'Basalt', top: 3, side: 3, bottom: 3, color: '#3f3650', hard: 0 },
  { id: DRIFT, name: 'Driftwood', top: 5, side: 4, bottom: 5, color: '#8a5a38', hard: 0 },
  { id: VEIL, name: 'Veilwood', top: 6, side: 6, bottom: 6, color: '#427f58', hard: 0 },
  { id: LUMEN, name: 'Lumen', top: 7, side: 7, bottom: 7, color: '#ffd06a', hard: 0, emissive: true },
  { id: RIME, name: 'Rimeglass', top: 8, side: 8, bottom: 8, color: '#9fd3dc', hard: 0 },
];

export const HOTBAR = [MOSS, SLATE, LOAM, DRIFT, VEIL, LUMEN, RIME];

export function isSolidBlock(id) {
  return id !== AIR;
}

export function blockDef(id) {
  return BLOCKS[id] ?? null;
}
