// Raw WebGL2 renderer: a procedural sky, chunked voxel meshes, shardlights with halos,
// block-break motes and a target outline. No 3D library.

import { CHUNK, SX, SZ } from './world.js';
import { buildChunkMesh } from './mesher.js';
import { makeAtlas } from './textures.js';

const FOG = [0.31, 0.195, 0.30];
const SUN = [0.55, 0.30, 0.78];

const BLOCK_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUV;
layout(location = 2) in float aLight;
uniform mat4 uVP;
out vec2 vUV;
out float vLight;
out float vDist;
void main() {
  vec4 p = uVP * vec4(aPos, 1.0);
  gl_Position = p;
  vUV = aUV;
  vLight = aLight;
  vDist = p.w;
}`;

const BLOCK_FS = `#version 300 es
precision highp float;
in vec2 vUV;
in float vLight;
in float vDist;
uniform sampler2D uTex;
uniform vec3 uFog;
uniform float uFogK;
out vec4 outColor;
void main() {
  vec4 tex = texture(uTex, vUV);
  float fog = 1.0 - exp(-pow(vDist * uFogK, 2.0));
  vec3 c = tex.rgb * vLight;
  // the sunset below throws a warm bounce onto every shadowed, downward face
  float warm = smoothstep(0.80, 0.42, vLight);
  c += tex.rgb * vec3(0.17, 0.075, 0.045) * warm;
  outColor = vec4(mix(c, uFog, clamp(fog, 0.0, 0.93)), 1.0);
}`;

const SKY_VS = `#version 300 es
layout(location = 0) in vec2 aNdc;
out vec2 vNdc;
void main() {
  vNdc = aNdc;
  gl_Position = vec4(aNdc, 0.999, 1.0);
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTanFov;
uniform float uAspect;
uniform float uTime;
uniform vec3 uSun;
out vec4 outColor;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec3 dir = normalize(uForward + uRight * (vNdc.x * uAspect * uTanFov) + uUp * (vNdc.y * uTanFov));
  float h = dir.y;
  vec3 horizon = vec3(0.93, 0.48, 0.31);
  vec3 mid = vec3(0.38, 0.21, 0.38);
  vec3 zenith = vec3(0.045, 0.035, 0.105);
  vec3 abyss = vec3(0.032, 0.017, 0.052);
  vec3 col;
  if (h >= 0.0) {
    col = mix(horizon, mid, smoothstep(0.0, 0.15, h));
    col = mix(col, zenith, smoothstep(0.10, 0.68, h));
  } else {
    // start at the very same horizon colour, then sink into the hollow
    col = mix(horizon, abyss, smoothstep(0.0, -0.30, h));
  }

  vec3 sunDir = normalize(uSun);
  float s = max(dot(dir, sunDir), 0.0);
  col += vec3(1.0, 0.64, 0.32) * pow(s, 240.0) * 2.6;
  col += vec3(1.0, 0.42, 0.22) * pow(s, 12.0) * 0.15;

  // a banded companion world, low over the eastern rim
  vec3 pd = normalize(vec3(-0.60, 0.17, 0.78));
  float d = dot(dir, pd);
  float disc = smoothstep(0.9860, 0.9895, d);
  vec3 pc = mix(vec3(0.96, 0.83, 0.65), vec3(0.62, 0.38, 0.42), smoothstep(0.986, 0.998, d));
  col = mix(col, pc, disc * 0.94);
  col += vec3(0.55, 0.34, 0.52) * pow(max(d, 0.0), 26.0) * 0.14;

  // sparse stars, brighter high up and away from the sun
  vec3 cell = floor(dir * 230.0);
  float n = hash13(cell);
  float star = smoothstep(0.9963, 1.0, n) * smoothstep(-0.04, 0.2, h) * (1.0 - disc);
  float twinkle = 0.55 + 0.45 * sin(uTime * 1.6 + n * 60.0);
  col += vec3(0.95, 0.93, 1.0) * star * twinkle;

  // slow aurora ribbons
  float band = sin(dir.x * 3.4 + dir.z * 1.9 + uTime * 0.045 + sin(dir.z * 3.2) * 1.6);
  col += vec3(0.09, 0.30, 0.24) * smoothstep(0.55, 1.0, band) * smoothstep(0.01, 0.42, h) * 0.34;

  outColor = vec4(col, 1.0);
}`;

const GLOW_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aColor;
layout(location = 2) in vec2 aUV;
uniform mat4 uVP;
out vec3 vColor;
out vec2 vUV;
out float vDist;
void main() {
  vec4 p = uVP * vec4(aPos, 1.0);
  gl_Position = p;
  vColor = aColor;
  vUV = aUV;
  vDist = p.w;
}`;

const GLOW_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in vec2 vUV;
in float vDist;
uniform int uMode;
out vec4 outColor;
void main() {
  if (uMode == 1) {
    float d = length(vUV - vec2(0.5)) * 2.0;
    float a = pow(max(0.0, 1.0 - d), 2.4);
    outColor = vec4(vColor * a, a * 0.9);
  } else {
    float fade = 1.0 - 0.35 * smoothstep(30.0, 90.0, vDist);
    outColor = vec4(vColor * fade, 1.0);
  }
}`;

const POINT_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aColor;
layout(location = 2) in float aSize;
uniform mat4 uVP;
out vec3 vColor;
void main() {
  vec4 p = uVP * vec4(aPos, 1.0);
  gl_Position = p;
  gl_PointSize = clamp(aSize * 320.0 / max(p.w, 0.1), 1.0, 26.0);
  vColor = aColor;
}`;

const POINT_FS = `#version 300 es
precision highp float;
in vec3 vColor;
out vec4 outColor;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  outColor = vec4(vColor * (1.0 - d * 0.35), 1.0);
}`;

const LINE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
uniform mat4 uVP;
void main() {
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

const LINE_FS = `#version 300 es
precision highp float;
uniform vec3 uColor;
out vec4 outColor;
void main() {
  outColor = vec4(uColor, 0.55);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`shader: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

function program(gl, vsSource, fsSource) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vsSource));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fsSource));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(p)}`);
  return p;
}

function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

function lookAt(eye, center, up) {
  let zx = eye[0] - center[0];
  let zy = eye[1] - center[1];
  let zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  const out = new Float32Array(16);
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

function multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[r] * b[c * 4] +
        a[4 + r] * b[c * 4 + 1] +
        a[8 + r] * b[c * 4 + 2] +
        a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

const SHARD_TOP = [0, 0.78, 0];
const SHARD_BOTTOM = [0, -0.64, 0];
const SHARD_MIDS = [[0.48, 0.04, 0], [0, 0.04, 0.48], [-0.48, 0.04, 0], [0, 0.04, -0.48]];
const SHARD_TOP_COLOR = [1.0, 0.95, 0.72];
const SHARD_MID_COLOR = [1.0, 0.71, 0.32];
const SHARD_ALT_COLOR = [0.56, 0.90, 0.78];
const SHARD_LOW_COLOR = [0.55, 0.35, 0.62];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Upfall needs WebGL2');
    this.gl = gl;
    this.progBlock = program(gl, BLOCK_VS, BLOCK_FS);
    this.progSky = program(gl, SKY_VS, SKY_FS);
    this.progGlow = program(gl, GLOW_VS, GLOW_FS);
    this.progPoint = program(gl, POINT_VS, POINT_FS);
    this.progLine = program(gl, LINE_VS, LINE_FS);
    this.uBlock = this.uniforms(this.progBlock, ['uVP', 'uTex', 'uFog', 'uFogK']);
    this.uSky = this.uniforms(this.progSky, ['uForward', 'uRight', 'uUp', 'uTanFov', 'uAspect', 'uTime', 'uSun']);
    this.uGlow = this.uniforms(this.progGlow, ['uVP', 'uMode']);
    this.uPoint = this.uniforms(this.progPoint, ['uVP']);
    this.uLine = this.uniforms(this.progLine, ['uVP', 'uColor']);
    this.atlas = makeAtlas();
    this.texture = this.createAtlasTexture();
    this.chunks = new Map();
    this.spareGlow = gl.createBuffer();
    this.sparePoints = gl.createBuffer();
    this.spareLines = gl.createBuffer();
    this.glowVao = this.dynamicVao([3, 3, 2], 32);
    this.pointVao = this.dynamicVao([3, 3, 1], 28);
    this.lineVao = this.dynamicVao([3], 12);
    this.skyVao = gl.createVertexArray();
    gl.bindVertexArray(this.skyVao);
    const skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);
    this.aspect = 1;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  uniforms(prog, names) {
    const gl = this.gl;
    const out = {};
    for (const name of names) out[name] = gl.getUniformLocation(prog, name);
    return out;
  }

  dynamicVao(sizes, strideBytes) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    let offset = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, strideBytes, offset);
      offset += size * 4;
    });
    gl.bindVertexArray(null);
    vao.userBuffer = buffer;
    return vao;
  }

  createAtlasTexture() {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.atlas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  resize() {
    const canvas = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    this.aspect = w / h;
  }

  setWorld(world) {
    const gl = this.gl;
    for (const chunk of this.chunks.values()) {
      gl.deleteVertexArray(chunk.vao);
      gl.deleteBuffer(chunk.vbo);
      gl.deleteBuffer(chunk.ibo);
    }
    this.chunks.clear();
    this.world = world;
    for (let cz = 0; cz < SZ / CHUNK; cz++) {
      for (let cx = 0; cx < SX / CHUNK; cx++) this.buildChunk(cx, cz);
    }
  }

  buildChunk(cx, cz) {
    if (!this.world) return;
    const gl = this.gl;
    const key = `${cx},${cz}`;
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = { vao: gl.createVertexArray(), vbo: gl.createBuffer(), ibo: gl.createBuffer(), count: 0 };
      this.chunks.set(key, chunk);
    }
    const mesh = buildChunkMesh(this.world, cx, cz);
    gl.bindVertexArray(chunk.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, chunk.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, chunk.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 24, 20);
    gl.bindVertexArray(null);
    chunk.count = mesh.indices.length;
  }

  rebuildAround(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    const lx = x % CHUNK;
    const lz = z % CHUNK;
    const xs = [cx];
    const zs = [cz];
    if (lx === 0) xs.push(cx - 1);
    if (lx === CHUNK - 1) xs.push(cx + 1);
    if (lz === 0) zs.push(cz - 1);
    if (lz === CHUNK - 1) zs.push(cz + 1);
    for (const ccx of xs) {
      for (const ccz of zs) {
        if (ccx >= 0 && ccz >= 0 && ccx < SX / CHUNK && ccz < SZ / CHUNK) this.buildChunk(ccx, ccz);
      }
    }
  }

  rebuildAll() {
    for (const key of this.chunks.keys()) {
      const [cx, cz] = key.split(',').map(Number);
      this.buildChunk(cx, cz);
    }
  }

  render(scene) {
    const gl = this.gl;
    this.sceneRef = scene;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.03, 0.02, 0.05, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const eye = scene.eye;
    const forward = scene.forward;
    const up = scene.up;
    let rx = forward[1] * up[2] - forward[2] * up[1];
    let ry = forward[2] * up[0] - forward[0] * up[2];
    let rz = forward[0] * up[1] - forward[1] * up[0];
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;

    const proj = perspective(scene.fov, this.aspect, 0.06, 340);
    const view = lookAt(eye, [eye[0] + forward[0], eye[1] + forward[1], eye[2] + forward[2]], up);
    const vp = multiply(proj, view);
    const tan = Math.tan(scene.fov / 2);

    // sky
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.progSky);
    gl.uniform3fv(this.uSky.uForward, forward);
    gl.uniform3fv(this.uSky.uRight, [rx, ry, rz]);
    gl.uniform3fv(this.uSky.uUp, up);
    gl.uniform1f(this.uSky.uTanFov, tan);
    gl.uniform1f(this.uSky.uAspect, this.aspect);
    gl.uniform1f(this.uSky.uTime, scene.time);
    gl.uniform3fv(this.uSky.uSun, SUN);
    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // blocks
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progBlock);
    gl.uniformMatrix4fv(this.uBlock.uVP, false, vp);
    gl.uniform3fv(this.uBlock.uFog, FOG);
    gl.uniform1f(this.uBlock.uFogK, 0.0105);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(this.uBlock.uTex, 0);
    for (const chunk of this.chunks.values()) {
      if (!chunk.count) continue;
      gl.bindVertexArray(chunk.vao);
      gl.drawElements(gl.TRIANGLES, chunk.count, gl.UNSIGNED_INT, 0);
    }

    this.drawShards(scene);
    this.drawParticles(scene.particles || []);
    this.drawOutline(scene.hit);

    gl.bindVertexArray(null);
  }

  drawShards(scene) {
    const gl = this.gl;
    const shards = scene.shards || [];
    const visible = [];
    for (let i = 0; i < shards.length; i++) {
      const shard = shards[i];
      if (shard.taken) continue;
      visible.push({ shard, i });
    }
    if (visible.length === 0) return;
    const t = scene.time;
    const solid = [];
    const halo = [];
    for (const { shard, i } of visible) {
      const bob = Math.sin(t * 1.7 + i * 1.3) * 0.12;
      const cx = shard.x;
      const cy = shard.y + bob;
      const cz = shard.z;
      const angle = t * 0.9 + i;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const mid = SHARD_MIDS.map(([x, y, z]) => {
        const sx = x * ca - z * sa;
        const sz = x * sa + z * ca;
        return [cx + sx, cy + y, cz + sz];
      });
      const top = [cx, cy + SHARD_TOP[1], cz];
      const bottom = [cx, cy + SHARD_BOTTOM[1], cz];
      const push = (a, b, c, colorA, colorB, colorC) => {
        solid.push(
          ...a, ...colorA, 0, 0,
          ...b, ...colorB, 0, 0,
          ...c, ...colorC, 0, 0,
        );
      };
      for (let k = 0; k < 4; k++) {
        const m1 = mid[k];
        const m2 = mid[(k + 1) % 4];
        const alt = k % 2 === 0 ? SHARD_ALT_COLOR : SHARD_MID_COLOR;
        push(top, m1, m2, SHARD_TOP_COLOR, alt, alt);
        push(bottom, m2, m1, SHARD_LOW_COLOR, alt, alt);
      }

      const size = 1.9 + Math.sin(t * 2.1 + i) * 0.1;
      const right = scene.right;
      const up = scene.up;
      const rightSize = [right[0] * size, right[1] * size, right[2] * size];
      const upSize = [up[0] * size, up[1] * size, up[2] * size];
      const color = [1.0, 0.62, 0.26];
      const h = [cx, cy, cz];
      const addV = (sx, sy) => {
        const p = [
          h[0] + rightSize[0] * sx + upSize[0] * sy,
          h[1] + rightSize[1] * sx + upSize[1] * sy,
          h[2] + rightSize[2] * sx + upSize[2] * sy,
        ];
        halo.push(...p, ...color, (sx + 1) / 2, (sy + 1) / 2);
      };
      addV(-1, -1); addV(1, -1); addV(1, 1);
      addV(-1, -1); addV(1, 1); addV(-1, 1);
    }

    gl.useProgram(this.progGlow);
    gl.uniformMatrix4fv(this.uGlow.uVP, false, this.lastVP(scene));
    gl.uniform1i(this.uGlow.uMode, 0);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.bindVertexArray(this.glowVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowVao.userBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(solid), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, solid.length / 8);

    gl.uniform1i(this.uGlow.uMode, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowVao.userBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(halo), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, halo.length / 8);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  lastVP(scene) {
    const proj = perspective(scene.fov, this.aspect, 0.06, 340);
    const view = lookAt(
      scene.eye,
      [scene.eye[0] + scene.forward[0], scene.eye[1] + scene.forward[1], scene.eye[2] + scene.forward[2]],
      scene.up,
    );
    return multiply(proj, view);
  }

  drawParticles(particles) {
    if (particles.length === 0) return;
    const gl = this.gl;
    const data = [];
    for (const p of particles) {
      const fade = Math.min(1, p.life / 0.3);
      data.push(p.p[0], p.p[1], p.p[2], p.color[0] * fade, p.color[1] * fade, p.color[2] * fade, p.size);
    }
    gl.useProgram(this.progPoint);
    gl.uniformMatrix4fv(this.uPoint.uVP, false, this.lastVP(this.sceneRef));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.bindVertexArray(this.pointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointVao.userBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, particles.length);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  drawOutline(hit) {
    if (!hit) return;
    const gl = this.gl;
    const e = 0.004;
    const x0 = hit.x - e;
    const y0 = hit.y - e;
    const z0 = hit.z - e;
    const x1 = hit.x + 1 + e;
    const y1 = hit.y + 1 + e;
    const z1 = hit.z + 1 + e;
    const c = [
      [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
      [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
    ];
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    const data = [];
    for (const [a, b] of edges) data.push(...c[a], ...c[b]);
    gl.useProgram(this.progLine);
    gl.uniformMatrix4fv(this.uLine.uVP, false, this.lastVP(this.sceneRef));
    gl.uniform3f(this.uLine.uColor, 1.0, 0.76, 0.42);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineVao.userBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.LINES, 0, 24);
    gl.disable(gl.BLEND);
  }
}
