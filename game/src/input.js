// Keyboard + pointer-lock mouse. One-shot key presses are queued for the game loop.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = [];
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
    this.mineQueued = false;
    this.placeQueued = false;
    this.locked = false;
    this.onLockChange = null;

    window.addEventListener('keydown', (event) => {
      if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
      if (!event.repeat) this.pressed.push(event.code);
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());

    document.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.mouseDX += event.movementX || 0;
      this.mouseDY += event.movementY || 0;
    });
    document.addEventListener('mousedown', (event) => {
      if (!this.locked) return;
      if (event.button === 0) this.mineQueued = true;
      if (event.button === 2) this.placeQueued = true;
    });
    document.addEventListener('contextmenu', (event) => event.preventDefault());
    window.addEventListener('wheel', (event) => {
      this.wheel += Math.sign(event.deltaY);
    }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  requestLock() {
    try {
      const result = this.canvas.requestPointerLock();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch {
      // pointer lock can be refused outside a user gesture; keyboard play still works
    }
  }

  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  movement() {
    const out = {
      forward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      back: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      jump: this.keys.has('Space'),
    };
    return out;
  }

  takeLook() {
    const out = [this.mouseDX, this.mouseDY];
    this.mouseDX = 0;
    this.mouseDY = 0;
    return out;
  }

  takeWheel() {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }

  takeMine() {
    const m = this.mineQueued;
    this.mineQueued = false;
    return m;
  }

  takePlace() {
    const p = this.placeQueued;
    this.placeQueued = false;
    return p;
  }

  takePressed() {
    const out = this.pressed;
    this.pressed = [];
    return out;
  }
}
