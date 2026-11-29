// Player physics: a capsule-ish AABB that can live on either side of the world.
// gravitySign +1 pulls down, -1 pulls up; the camera rolls a half-turn with it.

const HALF_W = 0.32;
const HALF_H = 0.86;
const EYE = 0.55;
const GRAVITY = 26;
const WALK = 4.5;
const SPRINT = 6.8;
const JUMP = 8.6;
const MAX_FALL = 34;

export class Player {
  constructor(world, spawn) {
    this.world = world;
    this.pos = [spawn.x, spawn.y, spawn.z];
    this.vel = [0, 0, 0];
    this.yaw = 0;
    this.pitch = -0.06;
    this.gravitySign = 1;
    this.onGround = false;
    this.flipCooldown = 0;
    this.roll = 0;
    this.targetRoll = 0;
    this.eyeSide = 1;
    this.walkPhase = 0;
    this.stepCount = 0;
    this.horizontalSpeed = 0;
  }

  reset(spawn) {
    this.pos = [spawn.x, spawn.y, spawn.z];
    this.vel = [0, 0, 0];
    this.yaw = 0;
    this.pitch = -0.06;
    this.gravitySign = 1;
    this.onGround = false;
    this.flipCooldown = 0;
    this.roll = 0;
    this.targetRoll = 0;
    this.eyeSide = 1;
    this.walkPhase = 0;
    this.stepCount = 0;
    this.horizontalSpeed = 0;
  }

  forwardVector() {
    const cp = Math.cos(this.pitch);
    return [Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
  }

  eyePosition() {
    return [this.pos[0], this.pos[1] + this.eyeSide * EYE, this.pos[2]];
  }

  /** Camera basis with a rolling up-vector, so a flip reads as the world turning over. */
  cameraBasis() {
    const forward = this.forwardVector();
    const dot = forward[1];
    let ux = -forward[0] * dot;
    let uy = 1 - forward[1] * dot;
    let uz = -forward[2] * dot;
    const ulen = Math.hypot(ux, uy, uz) || 1;
    ux /= ulen;
    uy /= ulen;
    uz /= ulen;
    const c = Math.cos(this.roll);
    const s = Math.sin(this.roll);
    // Rodrigues rotation of the level up-vector around forward.
    const fx = forward[0];
    const fy = forward[1];
    const fz = forward[2];
    const kx = fy * uz - fz * uy;
    const ky = fz * ux - fx * uz;
    const kz = fx * uy - fy * ux;
    const kd = fx * ux + fy * uy + fz * uz;
    let upX = ux * c + kx * s + fx * kd * (1 - c);
    let upY = uy * c + ky * s + fy * kd * (1 - c);
    let upZ = uz * c + kz * s + fz * kd * (1 - c);
    let rightX = fy * upZ - fz * upY;
    let rightY = fz * upX - fx * upZ;
    let rightZ = fx * upY - fy * upX;
    const rlen = Math.hypot(rightX, rightY, rightZ) || 1;
    rightX /= rlen;
    rightY /= rlen;
    rightZ /= rlen;
    upX = rightY * fz - rightZ * fy;
    upY = rightZ * fx - rightX * fz;
    upZ = rightX * fy - rightY * fx;
    return { forward, right: [rightX, rightY, rightZ], up: [upX, upY, upZ] };
  }

  flip() {
    if (this.flipCooldown > 0) return false;
    this.gravitySign *= -1;
    this.targetRoll += Math.PI;
    this.flipCooldown = 0.62;
    this.onGround = false;
    this.vel[1] = this.gravitySign * 2.6;
    return true;
  }

  collidesAt(x, y, z) {
    const minX = Math.floor(x - HALF_W);
    const maxX = Math.floor(x + HALF_W - 1e-5);
    const minY = Math.floor(y - HALF_H);
    const maxY = Math.floor(y + HALF_H - 1e-5);
    const minZ = Math.floor(z - HALF_W);
    const maxZ = Math.floor(z + HALF_W - 1e-5);
    for (let bx = minX; bx <= maxX; bx++) {
      for (let by = minY; by <= maxY; by++) {
        for (let bz = minZ; bz <= maxZ; bz++) {
          if (this.world.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  moveAxis(axis, amount) {
    if (amount === 0) return;
    this.pos[axis] += amount;
    if (!this.collidesAt(this.pos[0], this.pos[1], this.pos[2])) return;
    const dir = Math.sign(amount);
    let guard = 0;
    while (this.collidesAt(this.pos[0], this.pos[1], this.pos[2]) && guard < 80) {
      this.pos[axis] -= dir * 0.008;
      guard++;
    }
    this.pos[axis] -= dir * 0.001;
    if (axis === 1) {
      if (dir === -this.gravitySign) this.onGround = true;
      this.vel[1] = 0;
    } else {
      this.vel[axis] = 0;
    }
  }

  update(dt, input) {
    this.flipCooldown = Math.max(0, this.flipCooldown - dt);
    this.eyeSide += (this.gravitySign - this.eyeSide) * (1 - Math.exp(-dt * 9));
    this.roll += (this.targetRoll - this.roll) * (1 - Math.exp(-dt * 11));

    const basis = this.cameraBasis();
    const f = basis.forward;
    const flatLen = Math.hypot(f[0], f[2]) || 1;
    const fx = f[0] / flatLen;
    const fz = f[2] / flatLen;
    const gs = this.gravitySign;
    const rx = -fz * gs;
    const rz = fx * gs;

    let mx = 0;
    let mz = 0;
    if (input.forward) { mx += fx; mz += fz; }
    if (input.back) { mx -= fx; mz -= fz; }
    if (input.right) { mx += rx; mz += rz; }
    if (input.left) { mx -= rx; mz -= rz; }
    const mlen = Math.hypot(mx, mz);
    if (mlen > 0) { mx /= mlen; mz /= mlen; }

    const speed = input.sprint ? SPRINT : WALK;
    const control = this.onGround ? 13 : 4.2;
    const k = 1 - Math.exp(-control * dt);
    this.vel[0] += (mx * speed - this.vel[0]) * k;
    this.vel[2] += (mz * speed - this.vel[2]) * k;

    const probe = this.collidesAt(this.pos[0], this.pos[1] - gs * 0.05, this.pos[2]);
    if (probe) this.onGround = true;

    if (input.jump && this.onGround) {
      this.vel[1] = gs * JUMP;
      this.onGround = false;
      input.jump = false;
      this.jumped = true;
    }

    this.vel[1] += -gs * GRAVITY * dt;
    if (this.vel[1] > MAX_FALL) this.vel[1] = MAX_FALL;
    if (this.vel[1] < -MAX_FALL) this.vel[1] = -MAX_FALL;

    const dx = this.vel[0] * dt;
    const dy = this.vel[1] * dt;
    const dz = this.vel[2] * dt;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.18));
    for (let i = 0; i < steps; i++) {
      this.moveAxis(0, dx / steps);
      this.moveAxis(2, dz / steps);
      this.moveAxis(1, dy / steps);
    }

    const hs = Math.hypot(this.vel[0], this.vel[2]);
    this.horizontalSpeed = hs;
    if (this.onGround && hs > 0.6) {
      this.walkPhase += dt * hs * 2.2;
      const step = Math.floor(this.walkPhase / Math.PI);
      if (step !== this.stepCount) {
        this.stepCount = step;
        this.pendingStep = true;
      }
    }
  }
}
