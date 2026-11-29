// DOM interface: shard goal, score, clock, gravity state, hotbar, toasts and the
// title / pause / end screens.

import { BLOCKS, HOTBAR } from './blocks.js';
import { drawTileIcon } from './textures.js';

const $ = (id) => document.getElementById(id);

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export class Hud {
  constructor(atlas) {
    this.atlas = atlas;
    this.slots = [];
    this.lastScore = 0;
    this.toastTimer = null;
    this.pips = [];
    this.build();
  }

  build() {
    const hotbar = $('hotbar');
    hotbar.innerHTML = '';
    HOTBAR.forEach((id, index) => {
      const def = BLOCKS[id];
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.title = def.name;
      const key = document.createElement('span');
      key.className = 'key';
      key.textContent = String(index + 1);
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      drawTileIcon(canvas, def.top, this.atlas);
      const count = document.createElement('span');
      count.className = 'count';
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = def.name.toUpperCase();
      slot.append(key, canvas, count, name);
      hotbar.append(slot);
      this.slots.push({ el: slot, count, id });
    });

    const pips = $('pips');
    pips.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const pip = document.createElement('i');
      pips.append(pip);
      this.pips.push(pip);
    }
  }

  showTitle() {
    $('title-screen').classList.remove('hidden');
    $('pause-screen').classList.add('hidden');
    $('end-screen').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('crosshair').classList.add('hidden');
    $('toasts').classList.add('hidden');
  }

  showPlaying() {
    $('title-screen').classList.add('hidden');
    $('pause-screen').classList.add('hidden');
    $('end-screen').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('crosshair').classList.remove('hidden');
    $('toasts').classList.remove('hidden');
  }

  showPause() {
    $('pause-screen').classList.remove('hidden');
    $('crosshair').classList.add('hidden');
  }

  hidePause() {
    $('pause-screen').classList.add('hidden');
    $('crosshair').classList.remove('hidden');
  }

  showEnd(kind, data) {
    const screen = $('end-screen');
    if (kind === 'won') {
      $('end-kicker').textContent = 'ALL SIX RECOVERED';
      $('end-title').textContent = 'THE SKY REMEMBERS';
      $('end-copy').textContent = 'Every shardlight is home. The hollow settles, and the islands hold their breath for the next descent.';
    } else {
      $('end-kicker').textContent = 'RUN OVER';
      $('end-title').textContent = data.reason ?? 'SWALLOWED BY THE VOID';
      $('end-copy').textContent = data.copy ?? 'The hollow is quiet, and very far below.';
    }
    $('end-score').textContent = String(Math.round(data.score));
    $('end-shards').textContent = `${data.collected} / 6`;
    $('end-time').textContent = formatTime(data.elapsed);
    $('end-blocks').textContent = String(data.blocks);
    screen.classList.remove('hidden');
    $('crosshair').classList.add('hidden');
    $('pause-screen').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('toasts').classList.add('hidden');
  }

  hideEnd() {
    $('end-screen').classList.add('hidden');
  }

  update(state) {
    $('shard-count').textContent = `${state.collected} / 6`;
    this.pips.forEach((pip, i) => pip.classList.toggle('lit', i < state.collected));
    if (state.score !== this.lastScore) {
      $('score').textContent = String(Math.round(state.score));
      const line = document.querySelector('.score-line');
      line.classList.remove('bump');
      void line.offsetWidth;
      line.classList.add('bump');
      this.lastScore = state.score;
    }
    $('timer').textContent = formatTime(state.elapsed);
    const pill = $('gravity-pill');
    const flipped = state.gravitySign < 0;
    pill.classList.toggle('flipped', flipped);
    $('gravity-text').textContent = flipped ? 'GRAVITY INVERTED' : 'GRAVITY HELD';
    pill.querySelector('.arrow').textContent = '↓';

    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      const count = state.inventory[slot.id] ?? 0;
      slot.count.textContent = String(count);
      slot.el.classList.toggle('selected', i === state.selected);
      slot.el.classList.toggle('empty', count <= 0);
    }
  }

  toast(text, cold = false) {
    const el = $('toast');
    el.textContent = text;
    el.classList.toggle('cold', cold);
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
  }

  flash() {
    const el = $('flash');
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }
}
