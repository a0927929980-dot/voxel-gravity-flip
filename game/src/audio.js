// Upfall's sound is synthesized at run time: mining thumps, placement ticks, a gravity
// whoosh, shard chimes, and a slow twilight pad. No audio files.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.musicTimer = null;
    this.started = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);

    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * 1.2);
    const buffer = this.ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;

    this.startMusic();
  }

  tone({ freq = 440, to = null, dur = 0.2, type = 'sine', gain = 0.15, delay = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  noise({ freq = 700, q = 1, dur = 0.15, gain = 0.2, delay = 0, type = 'bandpass' }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur);
  }

  mine(pitch = 1) {
    this.noise({ freq: 480 * pitch, q: 1.6, dur: 0.13, gain: 0.22 });
    this.tone({ freq: 96 * pitch, to: 58, dur: 0.1, type: 'triangle', gain: 0.12 });
  }

  place(pitch = 1) {
    this.tone({ freq: 190 * pitch, to: 150, dur: 0.09, type: 'square', gain: 0.055 });
    this.noise({ freq: 1100, q: 3, dur: 0.05, gain: 0.06, type: 'highpass' });
  }

  step(pitch = 1) {
    this.noise({ freq: 320 * pitch, q: 2, dur: 0.06, gain: 0.055, type: 'lowpass' });
  }

  jump() {
    this.tone({ freq: 230, to: 320, dur: 0.12, type: 'triangle', gain: 0.06 });
  }

  flip() {
    this.tone({ freq: 130, to: 720, dur: 0.5, type: 'sine', gain: 0.1 });
    this.tone({ freq: 720, to: 160, dur: 0.45, type: 'triangle', gain: 0.05, delay: 0.12 });
    this.noise({ freq: 600, q: 0.7, dur: 0.55, gain: 0.1, type: 'lowpass' });
  }

  collect() {
    this.tone({ freq: 880, dur: 0.5, type: 'triangle', gain: 0.12 });
    this.tone({ freq: 1320, dur: 0.55, type: 'sine', gain: 0.09, delay: 0.07 });
    this.tone({ freq: 1760, dur: 0.7, type: 'sine', gain: 0.05, delay: 0.14 });
  }

  hurt() {
    this.tone({ freq: 160, to: 48, dur: 0.7, type: 'sawtooth', gain: 0.16 });
    this.noise({ freq: 240, q: 0.6, dur: 0.6, gain: 0.14, type: 'lowpass' });
  }

  click() {
    this.tone({ freq: 520, to: 660, dur: 0.06, type: 'sine', gain: 0.05 });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => this.tone({ freq, dur: 1.1, type: 'triangle', gain: 0.09, delay: i * 0.12 }));
    this.tone({ freq: 261.6, dur: 2.4, type: 'sine', gain: 0.07, delay: 0.1 });
  }

  startMusic() {
    if (!this.ctx || this.started) return;
    this.started = true;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 5);
    bus.connect(this.master);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;
    filter.Q.value = 2.5;
    filter.connect(bus);

    const chord = [55, 82.41, 110, 164.81, 220];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (i - 2) * 4;
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 0.5 : 0.16;
      osc.connect(g).connect(filter);
      osc.start();
    });

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.055;
    lfoGain.gain.value = 170;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();

    const chime = () => {
      if (!this.ctx) return;
      const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      const note = notes[Math.floor(Math.random() * notes.length)];
      this.tone({ freq: note, dur: 2.6, type: 'sine', gain: 0.022 });
      this.tone({ freq: note * 1.5, dur: 2.2, type: 'sine', gain: 0.012, delay: 0.35 });
      this.musicTimer = setTimeout(chime, 4200 + Math.random() * 4200);
    };
    this.musicTimer = setTimeout(chime, 3000);
  }
}
