// Reproducible scenes for Upfall's hand-in screenshots. Each one stages the real game:
// same world generator, same meshes, same HUD — only the camera and a few edits differ.

import { AIR, MOSS, RIME, LUMEN, SLATE, BASALT } from './blocks.js';

function set(game, x, y, z, id) {
  game.world.setBlock(x, y, z, id);
}

function take(game, indices) {
  for (const i of indices) if (game.shards[i]) game.shards[i].taken = true;
  game.collected = indices.length;
}

function startAt(game, x, z, yOffset = 0.9) {
  const top = game.world.moorY(Math.floor(x), Math.floor(z));
  game.player.pos = [x, top + 1 + yOffset, z];
  game.player.vel = [0, 0, 0];
  game.player.onGround = true;
}

function look(yaw, pitch) {
  return { yaw, pitch };
}

function stageTitle(game) {
  game.state = 'title';
  game.hud.showTitle();
  game.titleAngle = 2.25;
  game.cameraOverride = null;
  // two shardlights hung close in the gap, so the cover reads as a hunt for them
  game.shards.push({ x: 39.5, y: 35.7, z: 71.5, label: 'cover', taken: false });
  game.shards.push({ x: 55.5, y: 39.2, z: 42.5, label: 'cover-far', taken: false });
}

function stagePlay(game) {
  const w = game.world;
  const px = Math.floor(w.spawn.x);
  const pz = Math.floor(w.spawn.z);

  // A quarry the player has been working: three terraces cut into the moor.
  const qx = px + 3;
  const qz = pz - 6;
  for (let dx = 0; dx < 4; dx++) {
    for (let dz = 0; dz < 3; dz++) {
      const top = w.moorY(qx + dx, qz + dz);
      for (let d = 0; d < 3; d++) set(game, qx + dx, top - d, qz + dz, AIR);
    }
  }
  // A placed moss walkway along the quarry lip and a rime marker.
  const lip = w.moorY(qx - 1, qz + 3);
  for (let i = 0; i < 4; i++) set(game, qx + i, lip, qz + 3, MOSS);
  const cairnX = px + 6;
  const cairnZ = pz - 3;
  const cairnTop = w.moorY(cairnX, cairnZ);
  set(game, cairnX, cairnTop + 1, cairnZ, RIME);
  set(game, cairnX, cairnTop + 2, cairnZ, RIME);
  set(game, cairnX, cairnTop + 3, cairnZ, LUMEN);
  set(game, cairnX + 1, cairnTop + 1, cairnZ, SLATE);

  // a short rime stair the player placed down into the quarry
  const stairTop = w.moorY(qx + 1, qz + 3);
  set(game, qx + 1, stairTop - 1, qz + 3, RIME);
  set(game, qx + 1, stairTop - 2, qz + 3, RIME);
  set(game, qx + 2, stairTop - 2, qz + 3, SLATE);

  game.renderer.rebuildAll();
  take(game, [0, 1]);
  game.collected = 2;
  game.shards.push({ x: qx + 1.5, y: stairTop + 1.6, z: qz + 1.5, label: 'quarry', taken: false });
  game.score = 480;
  game.elapsed = 83;
  game.mined = 21;
  game.placed = 9;

  startAt(game, px + 0.5, pz + 5.2);
  const view = look(0.34, -0.24);
  game.player.yaw = view.yaw;
  game.player.pitch = view.pitch;
  game.player.gravitySign = 1;
  game.player.roll = 0;
  game.player.targetRoll = 0;
  game.player.eyeSide = 1;
  game.state = 'play';
  game.hud.showPlaying();
  game.cameraOverride = null;
}

function stageFlip(game) {
  const w = game.world;
  const x = 52;
  const z = 42;
  const ceiling = w.ceilingY(x, z);

  // Blocks the player has placed on the underside: a short hanging ledge and a
  // pair of lumen posts, right where the flip lands you.
  for (let i = 0; i < 3; i++) set(game, 51, ceiling - 1, 46 + i, i === 1 ? MOSS : RIME);
  set(game, 50, ceiling - 1, 46, BASALT);
  set(game, 50, ceiling - 2, 46, LUMEN);
  game.renderer.rebuildAll();

  take(game, [0, 1, 2, 5]);
  game.collected = 4;
  game.score = 1240;
  game.elapsed = 127;
  game.mined = 34;
  game.placed = 17;

  const p = game.player;
  p.pos = [52.5, ceiling - 0.9, 42.5];
  p.vel = [0, 0, 0];
  p.yaw = 3.02;
  p.pitch = -0.1;
  p.gravitySign = -1;
  p.roll = Math.PI;
  p.targetRoll = Math.PI;
  p.eyeSide = -1;
  p.onGround = true;
  game.state = 'play';
  game.hud.showPlaying();
  game.cameraOverride = null;
}

function stageFail(game) {
  take(game, [0, 1, 3]);
  game.collected = 3;
  game.score = 760;
  game.elapsed = 96;
  game.mined = 14;
  game.placed = 9;
  game.state = 'dead';
  game.hud.showEnd('dead', {
    score: game.score,
    collected: 3,
    elapsed: game.elapsed,
    blocks: 23,
    reason: 'SWALLOWED BY THE VOID',
    copy: 'You flipped too late over the eastern rim. The hollow is quiet, and very far below.',
  });

  const eye = [22, 3, 98];
  const target = [46, 27, 46];
  let fx = target[0] - eye[0];
  let fy = target[1] - eye[1];
  let fz = target[2] - eye[2];
  const len = Math.hypot(fx, fy, fz) || 1;
  fx /= len; fy /= len; fz /= len;
  let rx = -fz;
  let ry = 0;
  let rz = fx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; rz /= rl;
  game.cameraOverride = { eye, forward: [fx, fy, fz], up: [0, 1, 0], right: [rx, ry, rz] };
}

export function stageShot(game, kind) {
  game.startRun(1701, { silent: true });
  if (kind === 'play') stagePlay(game);
  else if (kind === 'flip') stageFlip(game);
  else if (kind === 'fail') stageFail(game);
  else stageTitle(game);
}
