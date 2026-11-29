// TUMBLEWORKS — input.
// Mouse and keyboard, and the toolbar that picks the tool. The canvas is
// the yard; the DOM toolbar above it is the toolbox. Dragging an existing
// part grabs it with a spring to the cursor; dragging empty ground with a
// part tool places that part (drag to aim a plank).

import { Constraint } from './physics.js';

export const TOOLS = [
  { id: 'ball', key: '1', label: 'Ball', hint: 'Bouncy rubber ball' },
  { id: 'box', key: '2', label: 'Crate', hint: 'Wooden crate' },
  { id: 'plank', key: '3', label: 'Plank', hint: 'Wood beam — drag to aim' },
  { id: 'wheel', key: '4', label: 'Wheel', hint: 'Rolls, motorised in a car' },
  { id: 'car', key: '5', label: 'Car', hint: 'A drivable car' },
  { id: 'rope', key: '6', label: 'Rope', hint: 'Tie two parts together' },
  { id: 'spring', key: '7', label: 'Spring', hint: 'Elastic link' },
  { id: 'bomb', key: '8', label: 'Bomb', hint: 'Click to detonate' },
  { id: 'anchor', key: '9', label: 'Pin', hint: 'Pins a point in place' },
  { id: 'grab', key: '0', label: 'Grab', hint: 'Drag parts around' },
  { id: 'erase', key: 'x', label: 'Erase', hint: 'Click a part to remove it' },
];

export class Input {
  constructor(game, canvas) {
    this.game = game;
    this.canvas = canvas;
    this.tool = 'plank';
    this.mouse = { x: 0, y: 0, down: false, button: 0 };
    this.dragStart = null; // { x, y } where a placement drag began
    this.grabbed = null; // { part, constraint } while dragging a part
    this.linkFrom = null; // first endpoint while placing a rope/spring
    this.aimAngle = 0;
    this.aimLength = 120;
    this.onToolChange = null;
    this.bind(canvas);
  }

  bind(canvas) {
    canvas.addEventListener('mousedown', (e) => this.onDown(e));
    canvas.addEventListener('mousemove', (e) => this.onMove(e));
    canvas.addEventListener('mouseup', (e) => this.onUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mouseleave', () => {
      this.mouse.down = false;
      this.dragStart = null;
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('wheel', (e) => {
      // Scroll wheel sets the plank length while aiming.
      if (this.tool === 'plank') {
        this.aimLength = Math.max(60, Math.min(220, this.aimLength - Math.sign(e.deltaY) * 12));
      }
    }, { passive: true });
  }

  setTool(id) {
    this.tool = id;
    this.linkFrom = null;
    this.releaseGrab();
    if (this.onToolChange) this.onToolChange(id);
  }

  pos(e) {
    const r = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / r.width;
    const scaleY = this.canvas.height / r.height;
    return { x: (e.clientX - r.left) * scaleX, y: (e.clientY - r.top) * scaleY };
  }

  onDown(e) {
    const p = this.pos(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.down = true;
    this.mouse.button = e.button;
    this.game.sounds.ensure();
    const world = this.game.world;

    // Right click always erases.
    if (e.button === 2) {
      const part = world.pickAt(p.x, p.y);
      if (part) {
        world.removePart(part);
        this.game.sounds.pop();
      }
      return;
    }

    if (this.tool === 'erase') {
      const part = world.pickAt(p.x, p.y);
      if (part) world.removePart(part);
      return;
    }

    if (this.tool === 'grab') {
      const part = world.pickAt(p.x, p.y);
      if (part) this.grabPart(part, p);
      return;
    }

    if (this.tool === 'bomb') {
      // Clicking near a bomb detonates it (generous radius: bombs fall
      // fast); clicking empty ground drops one.
      let nearestBomb = null;
      let nearestD = 60;
      for (const part of world.parts) {
        if (part.kind !== 'bomb') continue;
        const c = part.center();
        const d = Math.hypot(c.x - p.x, c.y - p.y);
        if (d < nearestD) {
          nearestD = d;
          nearestBomb = part;
        }
      }
      if (nearestBomb) {
        world.detonate(nearestBomb);
      } else {
        world.spawn('bomb', p.x, p.y);
        this.game.sounds.pop();
      }
      return;
    }

    if (this.tool === 'rope' || this.tool === 'spring') {
      const part = world.pickAt(p.x, p.y);
      if (!part) return;
      const centre = part.center();
      if (!this.linkFrom) {
        this.linkFrom = { part, x: centre.x, y: centre.y };
      } else {
        const from = this.linkFrom;
        if (from.part !== part) {
          const a = from.part.particles[0];
          const b = part.particles[0];
          if (this.tool === 'rope') world.linkRope(a, b);
          else world.linkSpring(a, b);
          this.game.sounds.pop();
        }
        this.linkFrom = null;
      }
      return;
    }

    if (this.tool === 'car') {
      world.spawnCar(p.x, p.y);
      this.game.sounds.pop();
      return;
    }

    // Placement tools start a drag (planks aim by dragging).
    this.dragStart = { x: p.x, y: p.y };
    if (this.tool !== 'plank') {
      this.placeAt(p.x, p.y, 0);
      this.dragStart = null;
    }
  }

  onMove(e) {
    const p = this.pos(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    if (this.dragStart && this.tool === 'plank') {
      const dx = p.x - this.dragStart.x;
      const dy = p.y - this.dragStart.y;
      this.aimAngle = Math.atan2(dy, dx);
      this.aimLength = Math.max(60, Math.min(220, Math.hypot(dx, dy)));
    }
  }

  onUp(e) {
    const p = this.pos(e);
    this.mouse.down = false;
    if (this.dragStart && this.tool === 'plank') {
      const cx = (this.dragStart.x + p.x) / 2;
      const cy = (this.dragStart.y + p.y) / 2;
      this.placeAt(cx, cy, this.aimAngle, this.aimLength);
    }
    this.dragStart = null;
    this.releaseGrab();
  }

  placeAt(x, y, angle = 0, length = 120) {
    const world = this.game.world;
    if (this.tool === 'plank') {
      world.spawn('plank', x, y, { length, angle });
    } else if (this.tool === 'ball') {
      world.spawn('ball', x, y, { radius: 22 });
    } else if (this.tool === 'box') {
      world.spawn('box', x, y, { size: 46 });
    } else if (this.tool === 'wheel') {
      world.spawn('wheel', x, y, { radius: 26 });
    } else if (this.tool === 'anchor') {
      world.spawn('anchor', x, y);
    }
    this.game.sounds.pop();
  }

  grabPart(part, at) {
    // A stiff spring from the part's centre particle to the cursor.
    const anchor = part.particles[0];
    const mouseParticle = this.game.grabMouse;
    mouseParticle.x = at.x;
    mouseParticle.y = at.y;
    mouseParticle.px = at.x;
    mouseParticle.py = at.y;
    const c = new Constraint(anchor, mouseParticle, 'spring', 0.4);
    c.rest = 0;
    this.game.engine.addConstraint(c);
    this.grabbed = { part, constraint: c };
  }

  releaseGrab() {
    if (!this.grabbed) return;
    const cons = this.game.engine.constraints;
    const idx = cons.indexOf(this.grabbed.constraint);
    if (idx >= 0) cons.splice(idx, 1);
    this.grabbed = null;
  }

  updateGrab() {
    if (!this.grabbed) return;
    const m = this.game.grabMouse;
    m.x = this.mouse.x;
    m.y = this.mouse.y;
    m.px = this.mouse.x;
    m.py = this.mouse.y;
  }

  onKey(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const key = e.key.toLowerCase();
    for (const t of TOOLS) {
      if (t.key === key) {
        this.setTool(t.id);
        return;
      }
    }
    if (key === ' ') {
      e.preventDefault();
      this.game.togglePause();
    } else if (key === 'r') {
      this.game.reset();
    } else if (key === 'c') {
      this.game.clearWorld();
    } else if (key === 'g') {
      this.game.toggleGravity();
    } else if (key === 'm') {
      this.game.toggleMute();
    }
  }
}
