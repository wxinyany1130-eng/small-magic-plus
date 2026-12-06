// Keyboard, mouse, touch/virtual controls and gamepad, read once a frame into one plain state.
//   move: {x, y} (x right, y forward, length 0..1), walk, sprint, strafe (held),
//   jump (pressed this frame), look: {x, y} (radians this frame), zoom (wheel steps this frame)
import * as THREE from 'three';

export class Input {
  constructor(el, { pads = true } = {}) {
    this.el = el;
    this.pads = pads; // off in headless checks: this PC's real gamepad shows up in headless browsers too
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, wheel: 0, left: false, right: false, drag: false };
    this.pointerNdc = { x: 0, y: 0, active: false };
    this.leftLook = false;
    this.walkToggle = false;
    this.pad = { a: false, l3: false, sprint: false, lb: false, rb: false, start: false, any: false, b: false, x: false, y: false, r3: false };
    this.padLook = 1;    // how fast the right stick turns the view, as a part of how it was made
    this.hush = false;   // buttons held from before (a menu was up) do nothing until all are let go
    this.sensitivity = 0.0022;
    this.override = null; // scripted input for captures
    this.lockable = true;
    this.virtual = {
      moveX: 0,
      moveY: 0,
      lookX: 0,
      lookY: 0,
      sprint: false,
      jumpHeld: false,
      jumpQueued: false,
      dashQueued: false,
      resetQueued: false,
      viewQueued: false,
      any: false,
    };
    this._aimVec = new THREE.Vector3();
    let lastClientX = null, lastClientY = null;

    const updateNdc = (e) => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      if (nx >= -1 && nx <= 1 && ny >= -1 && ny <= 1) {
        this.pointerNdc.x = nx;
        this.pointerNdc.y = ny;
        this.pointerNdc.active = true;
      }
    };

    const typing = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    const down = (e) => {
      if (typing()) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab', 'AltLeft', 'AltRight'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (e.code === 'CapsLock') this.walkToggle = !this.walkToggle;
    };
    const up = (e) => this.keys.delete(e.code);
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.left = false;
      this.mouse.right = false;
      this.virtual.moveX = 0;
      this.virtual.moveY = 0;
      this.virtual.sprint = false;
      this.virtual.jumpHeld = false;
      lastClientX = lastClientY = null;
    });
    el.addEventListener('mousedown', (e) => {
      updateNdc(e);
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) this.mouse.right = true;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
      if (!this.mouse.left && !this.mouse.right) lastClientX = lastClientY = null;
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === el) {
        this.mouse.x += e.movementX;
        this.mouse.y += e.movementY;
        return;
      }
      updateNdc(e);
      if (this.mouse.right || (this.leftLook && this.mouse.left)) {
        const dx = lastClientX !== null ? (e.clientX - lastClientX) : e.movementX;
        const dy = lastClientY !== null ? (e.clientY - lastClientY) : e.movementY;
        this.mouse.x += dx;
        this.mouse.y += dy;
        lastClientX = e.clientX;
        lastClientY = e.clientY;
      }
    });
    el.addEventListener('wheel', (e) => { this.mouse.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }

  getAimRay(camera, outDir) {
    if (!this.pointerNdc.active || document.pointerLockElement === this.el) return false;
    this._aimVec.set(this.pointerNdc.x, this.pointerNdc.y, 0.5).unproject(camera);
    outDir.copy(this._aimVec).sub(camera.position).normalize();
    return true;
  }

  read(dt) {
    if (this.override) return this.override(dt);
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const vx = this.virtual.moveX, vy = this.virtual.moveY;
    const vLen = Math.hypot(vx, vy);
    if (vLen > 0.01) {
      x += vx;
      y += vy;
    }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }

    const s = {
      move: { x, y },
      walk: this.walkToggle !== (k.has('AltLeft') || k.has('AltRight')),
      sprint: k.has('ShiftLeft') || k.has('ShiftRight') || this.virtual.sprint,
      strafe: (this.mouse.right && document.pointerLockElement === this.el) || k.has('KeyF'),
      jump: this.pressed.has('Space') || this.virtual.jumpQueued,
      jumpHeld: k.has('Space') || this.virtual.jumpHeld,
      // (the sandbox: Shift pressed is a dash, and held on is a sprint; a duel reads its own keys)
      dash: this.pressed.has('ShiftLeft') || this.pressed.has('ShiftRight') || this.virtual.dashQueued,
      reset: this.virtual.resetQueued,
      resetHold: 0,
      look: {
        x: this.mouse.x * this.sensitivity + this.virtual.lookX,
        y: this.mouse.y * this.sensitivity + this.virtual.lookY,
      },
      zoom: this.mouse.wheel,
      device: (vLen > 0.01 || this.virtual.any || Math.abs(this.virtual.lookX) + Math.abs(this.virtual.lookY) > 0) ? 'touch' : 'keyboard',
      // (from a pad only: the cast held, a step to the next spell or the last, pause pressed, any button down;
      // the view changed; and the duel's own buttons, `duel`: fire, ward and frost held, the rest pressed this frame)
      cast: null, spell: 0, pause: false, any: this.virtual.any, view: this.virtual.viewQueued, duel: null,
    };
    this.mouse.x = this.mouse.y = this.mouse.wheel = 0;
    this.virtual.lookX = this.virtual.lookY = 0;
    this.virtual.jumpQueued = false;
    this.virtual.dashQueued = false;
    this.virtual.resetQueued = false;
    this.virtual.viewQueued = false;
    this.virtual.any = false;
    this.pressed.clear();

    // gamepad: left stick moves (its tilt sets the speed), right stick looks, pressing the left stick sprints, the
    // bottom button jumps, the right trigger casts, the shoulders change spell, Start pauses
    const pad = this.pads ? [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected) : null;
    if (pad) {
      const dz = (v) => (Math.abs(v) < 0.15 ? 0 : Math.sign(v) * (Math.abs(v) - 0.15) / 0.85);
      let px = dz(pad.axes[0] ?? 0), py = -dz(pad.axes[1] ?? 0);
      const pl = Math.hypot(px, py);
      if (pl > 1) { px /= pl; py /= pl; }
      const btn = (i) => !!pad.buttons[i]?.pressed;
      if (pl > 0.01) { s.move = { x: px, y: py }; s.device = 'pad'; s.walk = false; }
      const rx = dz(pad.axes[2] ?? 0), ry = dz(pad.axes[3] ?? 0);
      s.look.x += rx * Math.abs(rx) * 3.2 * dt * this.padLook;
      s.look.y += ry * Math.abs(ry) * 2.2 * dt * this.padLook;
      // (buttons that were down when a menu went: nothing is made of them until every one is let go)
      const held = pad.buttons.some((b, i) => i !== 16 && (b.pressed || b.value > 0.4));
      if (this.hush && !held) this.hush = false;
      if (this.hush) { s.any = true; if (rx || ry || pl > 0.01) s.device = 'pad'; return s; }
      if (btn(10) && !this.pad.l3) this.pad.sprint = !this.pad.sprint;
      if (pl < 0.2) this.pad.sprint = false;
      if (this.pad.sprint) s.sprint = true;
      s.cast = (pad.buttons[7]?.value ?? 0) > 0.4;
      if (btn(5) && !this.pad.rb) s.spell = 1; else if (btn(4) && !this.pad.lb) s.spell = -1;
      if (btn(9) && !this.pad.start) s.pause = true;
      s.any = pad.buttons.some((b, i) => i !== 16 && b.pressed) || s.any;
      this.pad.rb = btn(5); this.pad.lb = btn(4); this.pad.start = btn(9);
      if (btn(0) && !this.pad.a) s.jump = true;
      if (btn(0)) s.jumpHeld = true;
      if ((pad.buttons[6]?.value ?? 0) > 0.4) s.strafe = true;
      if (btn(12)) s.zoom -= 4 * dt;
      if (btn(13)) s.zoom += 4 * dt;
      // A duel: the right trigger is a dash, the left the ward; the right shoulder is fire (let go at once,
      // lightning), the left frost while held; of the four on the right, the left one a wall and the top one an explosion.
      const rt = (pad.buttons[7]?.value ?? 0) > 0.4;
      s.duel = { fire: btn(5), ward: (pad.buttons[6]?.value ?? 0) > 0.4, frost: btn(4), dash: rt && !this.pad.rt, wall: btn(2) && !this.pad.x, blast: btn(3) && !this.pad.y };
      // (the top one of the four, held for half a second: everything is put back as it was. Once a hold.)
      this.pad.yFor = btn(3) ? (this.pad.yFor ?? 0) + dt : 0;
      if (this.pad.yFor >= 0.5 && !this.pad.yDone) { s.reset = true; this.pad.yDone = true; }
      s.resetHold = this.pad.yDone ? 0 : Math.min(1, this.pad.yFor / 0.5);
      // (the right one of the four: a dash, in the sandbox)
      if (btn(1) && !this.pad.b) s.dash = true;
      this.pad.b = btn(1);
      if (!btn(3)) this.pad.yDone = false;
      if (btn(11) && !this.pad.r3) s.view = true;
      this.pad.rt = rt; this.pad.x = btn(2); this.pad.y = btn(3); this.pad.r3 = btn(11);
      this.pad.a = btn(0); this.pad.l3 = btn(10);
      if (rx || ry || pl > 0.01 || s.any) s.device = 'pad';
    }
    return s;
  }
}
