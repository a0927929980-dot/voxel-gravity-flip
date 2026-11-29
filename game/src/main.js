// Upfall — state machine, input wiring, mining and building, shard collection,
// and the frame loop that hands the world to the renderer.

import { World, SX, SY, SZ } from './world.js';
import { Renderer } from './renderer.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { Hud } from './hud.js';
import { Motes } from './particles.js';
import { AIR, BLOCKS, HOTBAR } from './blocks.js';
import { stageShot } from './shots.js';

const FOV = (72 * Math.PI) / 180;
const SENS = 0.0022;
const params = new URLSearchParams(window.location.search);
const shotMode = params.has('shot');

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

class Game {
  constructor() {
    this.canvas = document.getElementById('view');
    this.renderer = new Renderer(this.canvas);
    this.hud = new Hud(this.renderer.atlas);
    this.input = new Input(this.canvas);
    this.sfx = new Sfx();
    this.motes = new Motes();

    this.state = 'title';
    this.time = 0;
    this.elapsed = 0;
    this.score = 0;
    this.collected = 0;
    this.mined = 0;
    this.placed = 0;
    this.selected = 0;
    this.inventory = {};
    this.hit = null;
    this.cameraOverride = null;
    this.titleAngle = 2.1;
    this.last = performance.now();
    this.frameCount = 0;
    this.seed = Number(params.get('seed')) || 7331;

    this.world = new World(this.seed);
    this.renderer.setWorld(this.world);
    this.shards = this.world.shards.map((s) => ({ ...s }));
    this.player = new Player(this.world, this.world.spawn);
    this.fillInventory();
    this.hud.showTitle();

    this.bindUI();
    this.input.onLockChange = (locked) => {
      if (shotMode) return;
      if (locked && this.state === 'paused') {
        this.state = 'play';
        this.hud.hidePause();
      } else if (!locked && this.state === 'play') {
        this.pause();
      }
    };

    if (shotMode) this.setupShot(params.get('shot'));
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  fillInventory() {
    this.inventory = {};
    const starting = [22, 28, 34, 16, 14, 10, 12];
    HOTBAR.forEach((id, i) => {
      this.inventory[id] = starting[i] ?? 0;
    });
  }

  bindUI() {
    document.getElementById('play-btn').addEventListener('click', (event) => {
      event.stopPropagation();
      this.sfx.init();
      this.sfx.click();
      this.startRun(this.seed);
    });
    document.getElementById('resume-btn').addEventListener('click', (event) => {
      event.stopPropagation();
      this.sfx.click();
      this.resume();
    });
    document.getElementById('restart-btn').addEventListener('click', (event) => {
      event.stopPropagation();
      this.sfx.click();
      this.restart();
    });
    this.canvas.addEventListener('click', () => {
      if (shotMode) return;
      if (this.state === 'play' && !this.input.locked) this.input.requestLock();
    });
  }

  startRun(seed = this.seed, opts = {}) {
    this.seed = seed >>> 0;
    this.world = new World(this.seed);
    this.renderer.setWorld(this.world);
    this.shards = this.world.shards.map((s) => ({ ...s }));
    this.player = new Player(this.world, this.world.spawn);
    this.fillInventory();
    this.selected = 0;
    this.score = 0;
    this.collected = 0;
    this.mined = 0;
    this.placed = 0;
    this.elapsed = 0;
    this.hit = null;
    this.cameraOverride = null;
    this.state = 'play';
    this.hud.hideEnd();
    this.hud.showPlaying();
    this.hud.hidePause();
    this.motes.list.length = 0;
    if (!opts.silent) {
      this.sfx.init();
      this.hud.toast('Recover six shardlights · mine, build, and turn gravity over', true);
      if (!shotMode) this.input.requestLock();
    }
  }

  restart() {
    this.seed = (Math.random() * 1e9) >>> 0;
    this.startRun(this.seed);
  }

  pause() {
    if (this.state !== 'play') return;
    this.state = 'paused';
    this.hud.showPause();
  }

  resume() {
    this.state = 'play';
    this.hud.hidePause();
    if (!shotMode) this.input.requestLock();
  }

  setupShot(kind) {
    stageShot(this, kind || 'title', 1701);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          window.__shotReady = true;
        }, 450);
      });
    });
  }

  updatePlay(dt) {
    const movement = this.input.movement();
    const [lookX, lookY] = this.input.takeLook();
    if (this.input.locked) {
      // when the camera is rolled onto the ceiling, screen-relative look flips too
      const lookSign = this.player.gravitySign;
      this.player.yaw += lookX * SENS * lookSign;
      this.player.pitch = clamp(this.player.pitch - lookY * SENS * lookSign, -1.45, 1.45);
    }

    const wheel = this.input.takeWheel();
    if (wheel !== 0) {
      this.selected = (this.selected + wheel + HOTBAR.length) % HOTBAR.length;
    }

    for (const code of this.input.takePressed()) {
      if (code === 'KeyG') {
        if (this.player.flip()) this.onFlip();
      } else if (code === 'KeyQ') {
        this.selected = (this.selected + 1) % HOTBAR.length;
      } else if (code.startsWith('Digit')) {
        const n = Number(code.slice(5));
        if (n >= 1 && n <= HOTBAR.length) this.selected = n - 1;
      }
    }

    this.player.update(dt, movement);
    if (this.player.jumped) {
      this.player.jumped = false;
      this.sfx.jump();
    }
    if (this.player.pendingStep) {
      this.player.pendingStep = false;
      this.sfx.step(0.9 + (this.player.stepCount % 2) * 0.16);
    }

    const eye = this.player.eyePosition();
    const forward = this.player.forwardVector();
    this.hit = this.world.raycast(eye[0], eye[1], eye[2], forward[0], forward[1], forward[2], 6.2);

    if (this.input.takeMine()) this.mine();
    if (this.input.takePlace()) this.place();

    this.elapsed += dt;
    this.checkShards();
    this.checkVoid();
  }

  onFlip() {
    this.sfx.flip();
    this.hud.flash();
    const p = this.player.pos;
    this.motes.burst(p[0], p[1], p[2], '#ffd06a', 26, { speed: 2.6, spread: 0.55, float: true, life: 0.9, size: 0.07 });
    this.motes.burst(p[0], p[1], p[2], '#8fe3c0', 14, { speed: 1.8, spread: 0.45, float: true, life: 1.1, size: 0.06 });
    this.hud.toast(this.player.gravitySign < 0 ? 'Gravity inverted · the ceiling is a floor' : 'Gravity restored', true);
  }

  mine() {
    if (!this.hit) return;
    const { x, y, z } = this.hit;
    const id = this.world.get(x, y, z);
    if (id === AIR) return;
    this.world.setBlock(x, y, z, AIR);
    this.renderer.rebuildAround(x, z);
    this.inventory[id] = (this.inventory[id] ?? 0) + 1;
    this.mined += 1;
    this.score += 5;
    const def = BLOCKS[id];
    this.motes.burst(x + 0.5, y + 0.5, z + 0.5, def.color, 14, { speed: 2.4, spread: 0.36, life: 0.7, size: 0.085 });
    this.sfx.mine(0.85 + (id % 5) * 0.08);
    this.hit = null;
  }

  place() {
    if (!this.hit) return;
    const id = HOTBAR[this.selected];
    if ((this.inventory[id] ?? 0) <= 0) return;
    const x = this.hit.x + this.hit.nx;
    const y = this.hit.y + this.hit.ny;
    const z = this.hit.z + this.hit.nz;
    if (x < 0 || y < 0 || z < 0 || x >= SX || y >= SY || z >= SZ) return;
    if (this.world.get(x, y, z) !== AIR) return;
    const p = this.player.pos;
    const overlap =
      p[0] + 0.32 > x && p[0] - 0.32 < x + 1 &&
      p[1] + 0.86 > y && p[1] - 0.86 < y + 1 &&
      p[2] + 0.32 > z && p[2] - 0.32 < z + 1;
    if (overlap) return;
    this.world.setBlock(x, y, z, id);
    this.renderer.rebuildAround(x, z);
    this.inventory[id] -= 1;
    this.placed += 1;
    this.score += 2;
    const def = BLOCKS[id];
    this.motes.burst(x + 0.5, y + 0.5, z + 0.5, def.color, 8, { speed: 1.6, spread: 0.3, life: 0.5, size: 0.07 });
    this.sfx.place(0.9 + (this.selected % 3) * 0.1);
    this.hit = null;
  }

  checkShards() {
    const p = this.player.pos;
    for (const shard of this.shards) {
      if (shard.taken) continue;
      const dx = shard.x - p[0];
      const dy = shard.y - p[1];
      const dz = shard.z - p[2];
      if (dx * dx + dy * dy + dz * dz > 3.4) continue;
      shard.taken = true;
      this.collected += 1;
      this.score += 150;
      this.motes.burst(shard.x, shard.y, shard.z, '#ffd06a', 34, { speed: 2.8, spread: 0.3, float: true, life: 1.2, size: 0.09 });
      this.motes.burst(shard.x, shard.y, shard.z, '#8fe3c0', 18, { speed: 2.0, spread: 0.3, float: true, life: 1.3, size: 0.07 });
      this.sfx.collect();
      if (this.collected >= 6) {
        this.win();
      } else {
        this.hud.toast(`Shardlight recovered · ${this.collected} / 6`, true);
      }
    }
  }

  checkVoid() {
    const y = this.player.pos[1];
    if (y < -6) {
      this.die('SWALLOWED BY THE VOID', 'The hollow is quiet, and very far below.');
    } else if (y > SY + 5) {
      this.die('LOST IN THE OPEN SKY', 'You flipped once too often and let go of the world.');
    }
  }

  die(reason, copy) {
    if (this.state !== 'play') return;
    this.state = 'dead';
    this.sfx.hurt();
    this.input.exitLock();
    this.hud.showEnd('dead', {
      score: this.score,
      collected: this.collected,
      elapsed: this.elapsed,
      blocks: this.mined + this.placed,
      reason,
      copy,
    });
  }

  win() {
    this.state = 'won';
    const bonus = 600 + Math.max(0, Math.round(600 - this.elapsed * 3));
    this.score += bonus;
    this.sfx.win();
    this.input.exitLock();
    this.hud.showEnd('won', {
      score: this.score,
      collected: 6,
      elapsed: this.elapsed,
      blocks: this.mined + this.placed,
    });
  }

  playerCamera() {
    const basis = this.player.cameraBasis();
    const eye = this.player.eyePosition();
    const speed = Math.min(1, this.player.horizontalSpeed / 4.6);
    const bob = this.player.onGround ? Math.sin(this.player.walkPhase * 2) * 0.02 * speed : 0;
    eye[0] += basis.up[0] * bob;
    eye[1] += basis.up[1] * bob;
    eye[2] += basis.up[2] * bob;
    return { eye, forward: basis.forward, up: basis.up, right: basis.right };
  }

  titleCamera() {
    const angle = this.titleAngle;
    const eye = [48 + Math.cos(angle) * 44, 31.5, 48 + Math.sin(angle) * 44];
    const target = [48, 34, 48];
    let fx = target[0] - eye[0];
    let fy = target[1] - eye[1];
    let fz = target[2] - eye[2];
    const len = Math.hypot(fx, fy, fz) || 1;
    fx /= len; fy /= len; fz /= len;
    let rx = fy * 0 - fz * 1;
    let ry = fz * 0 - fx * 0;
    let rz = fx * 1 - fy * 0;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    return { eye, forward: [fx, fy, fz], up: [0, 1, 0], right: [rx, ry, rz] };
  }

  renderCamera() {
    if (this.cameraOverride) return this.cameraOverride;
    if (this.state === 'title') return this.titleCamera();
    return this.playerCamera();
  }

  loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    this.frameCount += 1;

    if (this.state === 'title') {
      this.titleAngle += dt * 0.055;
    } else if (this.state === 'play') {
      this.updatePlay(dt);
    } else {
      this.input.takeLook();
      this.input.takeMine();
      this.input.takePlace();
      for (const code of this.input.takePressed()) {
        if (code === 'KeyR' && (this.state === 'dead' || this.state === 'won')) this.restart();
      }
    }

    if (this.state === 'play') {
      this.hud.update({
        collected: this.collected,
        score: this.score,
        elapsed: this.elapsed,
        gravitySign: this.player.gravitySign,
        inventory: this.inventory,
        selected: this.selected,
      });
    }

    this.motes.update(dt);
    const cam = this.renderCamera();
    this.renderer.render({
      eye: cam.eye,
      forward: cam.forward,
      up: cam.up,
      right: cam.right,
      fov: FOV,
      time: this.time,
      shards: this.shards,
      particles: this.motes.list,
      hit: this.state === 'play' ? this.hit : null,
    });

    requestAnimationFrame(this.loop);
  }
}

const game = new Game();
window.__upfall = game;
