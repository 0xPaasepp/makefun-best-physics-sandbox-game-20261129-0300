// TUMBLEWORKS — world.
// Holds every part, the ground profile, the challenges and the score.
// A challenge is a small goal on top of free play: bridge a gap, knock a
// tower down, or get a ball to the star. Completing one banks points and
// shows a banner; free play never blocks the player.

import {
  MATERIALS,
  makeBall,
  makeBox,
  makePlank,
  makeWheel,
  makeBomb,
  makeAnchor,
  makeRope,
  makeSpring,
  destroyPart,
} from './parts.js';
import { Constraint } from './physics.js';

export const CHALLENGES = [
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    blurb: 'Span the gap with planks and roll a ball across.',
    icon: '🌉',
  },
  {
    id: 'knockdown',
    name: 'Knockdown',
    blurb: 'Topple the crate tower. Bombs and balls both count.',
    icon: '💥',
  },
  {
    id: 'star',
    name: 'Reach the Star',
    blurb: 'Get any ball to touch the star up high.',
    icon: '⭐',
  },
  {
    id: 'free',
    name: 'Free Play',
    blurb: 'No goal. Build, break, repeat.',
    icon: '🛠️',
  },
];

export class World {
  constructor(engine, width, height) {
    this.engine = engine;
    this.width = width;
    this.height = height;
    this.parts = [];
    this.links = []; // { constraint, a, b, kind: 'rope' | 'spring' }
    this.particlesFx = []; // dust / sparks / smoke, drawn by the renderer
    this.challengeId = 'free';
    this.score = 0;
    this.bestCombo = 0;
    this.challengeDone = false;
    this.banner = null; // { text, until }
    this.star = { x: width - 180, y: 170, r: 26, lit: false };
    this.gap = { x0: width * 0.46, x1: width * 0.62 };
    this.towerBuilt = false;
    this.shake = 0;
    this.flash = 0;
    this.time = 0;
    this.onEvent = null; // (name, data) => void — sounds and UI
    this.onChallengeComplete = null;
  }

  emit(name, data) {
    if (this.onEvent) this.onEvent(name, data);
  }

  showBanner(text, seconds = 2.5) {
    this.banner = { text, until: this.time + seconds };
  }

  addPart(part) {
    part.bornAt = this.time;
    this.parts.push(part);
    return part;
  }

  spawn(kind, x, y, opts = {}) {
    const e = this.engine;
    let part = null;
    if (kind === 'ball') part = makeBall(e, x, y, opts.radius || 22, opts.material || MATERIALS.rubber);
    else if (kind === 'box') part = makeBox(e, x, y, opts.size || 46, opts.material || MATERIALS.wood);
    else if (kind === 'plank') part = makePlank(e, x, y, opts.length || 120, opts.angle || 0, opts.material || MATERIALS.wood);
    else if (kind === 'wheel') part = makeWheel(e, x, y, opts.radius || 26, opts.motor || 0);
    else if (kind === 'bomb') part = makeBomb(e, x, y);
    else if (kind === 'anchor') part = makeAnchor(e, x, y);
    if (part) this.addPart(part);
    return part;
  }

  // A drivable car: a plank body on two motor wheels, axles as constraints.
  // y is the ground level the wheels rest on; the body sits just above
  // them, and each axle joins a wheel to the body's nearest bottom corner,
  // so the rest length matches the geometry instead of fighting it.
  spawnCar(x, y) {
    const e = this.engine;
    const body = makePlank(e, x, y - 58, 110, 0, MATERIALS.metal);
    const w1 = makeWheel(e, x - 36, y - 24, 24, 1);
    const w2 = makeWheel(e, x + 36, y - 24, 24, 1);
    this.addPart(body);
    this.addPart(w1);
    this.addPart(w2);
    // Axles: hold each wheel under the body, loose enough to roll.
    for (const [wheel, corner] of [[w1, 3], [w2, 2]]) {
      const axle = e.addConstraint(
        new Constraint(wheel.particles[0], body.particles[corner], 'rigid'),
      );
      this.links.push({ constraint: axle, a: wheel.particles[0], b: body.particles[corner], kind: 'axle' });
    }
    return [body, w1, w2];
  }

  linkRope(a, b) {
    const link = makeRope(this.engine, a, b);
    link.kind = 'rope';
    this.links.push(link);
    return link;
  }

  linkSpring(a, b) {
    const link = makeSpring(this.engine, a, b);
    link.kind = 'spring';
    this.links.push(link);
    return link;
  }

  removePart(part) {
    destroyPart(this.engine, part);
    this.parts = this.parts.filter((p) => p !== part);
    this.links = this.links.filter(
      (l) => !part.particles.includes(l.a) && !part.particles.includes(l.b),
    );
  }

  clear() {
    for (const p of [...this.parts]) this.removePart(p);
    this.links = [];
    this.particlesFx = [];
    this.score = 0;
    this.challengeDone = false;
    this.towerBuilt = false;
    this.star.lit = false;
    this.setupChallenge(this.challengeId);
  }

  // Ground height at x: flat, except the bridge challenge's gap.
  groundAt(x) {
    if (this.challengeId === 'bridge' && x > this.gap.x0 && x < this.gap.x1) {
      return this.height + 400; // no floor in the gap: things fall through
    }
    return this.engine.groundY;
  }

  setChallenge(id) {
    this.challengeId = id;
    this.clear();
  }

  // Build the starting scene for a challenge.
  setupChallenge(id) {
    const e = this.engine;
    if (id === 'bridge') {
      // A ramp on the left, a landing on the right, one ball waiting.
      this.spawn('plank', this.gap.x0 - 90, e.groundY - 60, { length: 130, angle: -0.35 });
      this.spawn('ball', this.gap.x0 - 190, e.groundY - 120, { radius: 22 });
      this.spawn('plank', this.gap.x1 + 110, e.groundY - 40, { length: 120, angle: 0 });
      this.showBanner('Bridge the gap — planks, then roll the ball across!');
    } else if (id === 'knockdown') {
      // A crate tower on the right; the player gets bombs and balls.
      const bx = this.width - 260;
      // Crates spaced 54 apart (46 wide + 8 gap) so no corners overlap
      // at spawn; rows 54 apart for the same reason.
      for (let row = 0; row < 4; row++) {
        const n = 4 - row;
        for (let i = 0; i < n; i++) {
          this.spawn('box', bx + (i - (n - 1) / 2) * 54, e.groundY - 24 - row * 54, { size: 46 });
        }
      }
      this.spawn('bomb', 180, e.groundY - 60, {});
      this.spawn('bomb', 260, e.groundY - 60, {});
      this.spawn('ball', 340, e.groundY - 90, { radius: 26 });
      this.towerBuilt = true;
      // Remember where each crate started: a crate counts as "down" only
      // when it has moved away from its starting spot or tipped over —
      // the bottom row sits on the ground by design and is not "down".
      this.towerStart = new Map();
      for (const p of this.parts) {
        if (p.kind === 'box') {
          const c = p.center();
          this.towerStart.set(p, { x: c.x, y: c.y });
        }
      }
      this.showBanner('Knock the tower down!');
    } else if (id === 'star') {
      this.spawn('ball', 200, e.groundY - 60, { radius: 22 });
      this.spawn('plank', 420, e.groundY - 90, { length: 150, angle: -0.5 });
      this.spawn('box', 620, e.groundY - 24, { size: 46 });
      this.showBanner('Get a ball to the star!');
    }
    // 'free' starts empty: a blank yard to build in.
  }

  // Explode a bomb part: blast, particles, shake, score.
  detonate(bomb) {
    const c = bomb.center();
    this.engine.explode(c.x, c.y, 260, 26);
    this.shake = 14;
    this.flash = 0.5;
    this.spawnFx(c.x, c.y, 'blast', 42);
    this.emit('explosion', { x: c.x, y: c.y });
    this.removePart(bomb);
    this.score += 5;
  }

  spawnFx(x, y, kind, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * (kind === 'blast' ? 320 : 120);
      this.particlesFx.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        life: 0.5 + Math.random() * 0.7,
        max: 1.2,
        size: 2 + Math.random() * 5,
        kind,
      });
    }
    if (this.particlesFx.length > 500) {
      this.particlesFx.splice(0, this.particlesFx.length - 500);
    }
  }

  // Motor wheels push the car along when they touch the ground.
  driveMotors(dt) {
    for (const part of this.parts) {
      if (part.kind !== 'wheel' || !part.motor) continue;
      const p = part.particles[0];
      const onGround = p.y + p.radius >= this.engine.groundY - 2;
      if (!onGround) continue;
      const force = 2600 * part.motor * dt;
      p.kick(force * 0.02, 0);
      part.spin += 6 * dt;
    }
  }

  // One frame: physics, motors, fx, challenge checks.
  update(dt) {
    this.time += dt;
    this.engine.step(dt);
    this.driveMotors(dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 30);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.4);
    for (const fx of this.particlesFx) {
      fx.life -= dt;
      fx.x += fx.vx * dt;
      fx.y += fx.vy * dt;
      fx.vy += 300 * dt;
      fx.vx *= 0.98;
    }
    this.particlesFx = this.particlesFx.filter((f) => f.life > 0);
    this.checkChallenge();
  }

  checkChallenge() {
    if (this.challengeDone) return;
    if (this.challengeId === 'bridge') {
      // A ball that made it past the gap's far edge wins.
      for (const p of this.parts) {
        if (p.kind !== 'ball') continue;
        const c = p.center();
        if (c.x > this.gap.x1 + 40 && c.y < this.engine.groundY + 10) {
          this.complete('Bridge built! +150');
        }
      }
    } else if (this.challengeId === 'knockdown') {
      if (!this.towerBuilt) return;
      // Count crates that have fallen or tipped far from where they started.
      let down = 0;
      let total = 0;
      for (const p of this.parts) {
        if (p.kind !== 'box') continue;
        total++;
        const c = p.center();
        const start = this.towerStart ? this.towerStart.get(p) : null;
        const tipped = Math.abs(p.angle()) > 0.5;
        const moved = start
          ? Math.hypot(c.x - start.x, c.y - start.y) > 60
          : false;
        if (tipped || moved) down++;
      }
      if (total > 0 && down >= Math.ceil(total * 0.6)) {
        this.complete('Tower down! +150');
      }
    } else if (this.challengeId === 'star') {
      for (const p of this.parts) {
        if (p.kind !== 'ball') continue;
        const c = p.center();
        const d = Math.hypot(c.x - this.star.x, c.y - this.star.y);
        if (d < this.star.r + 24) {
          this.star.lit = true;
          this.complete('Star reached! +150');
        }
      }
    }
  }

  complete(text) {
    this.challengeDone = true;
    this.score += 150;
    this.showBanner(text + '  —  Nice building!', 4);
    this.emit('win', {});
    if (this.onChallengeComplete) this.onChallengeComplete(this.challengeId);
  }

  // Parts under a point, nearest first (for grab / delete).
  pickAt(x, y, maxDist = 34) {
    const hits = [];
    for (const part of this.parts) {
      const c = part.center();
      const d = Math.hypot(c.x - x, c.y - y);
      const reach = part.draw.shape === 'circle' || part.draw.shape === 'wheel' || part.draw.shape === 'bomb'
        ? (part.draw.radius || 20) + 8
        : Math.max(part.draw.w || 40, part.draw.h || 40) / 2 + 6;
      if (d < Math.max(reach, maxDist)) hits.push({ part, d });
    }
    hits.sort((a, b) => a.d - b.d);
    return hits.length ? hits[0].part : null;
  }
}
