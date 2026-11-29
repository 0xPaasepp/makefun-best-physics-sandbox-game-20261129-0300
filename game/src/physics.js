// TUMBLEWORKS — physics engine.
// A small verlet engine written for this game: point particles joined by
// distance constraints, solved in substeps. Circles are one particle with a
// radius; planks and crates are four corner particles held rigid by edge and
// diagonal constraints. No library, no copied code.

export class Particle {
  constructor(x, y, invMass, radius = 0) {
    this.x = x;
    this.y = y;
    this.px = x; // previous position (verlet)
    this.py = y;
    this.invMass = invMass; // 0 = pinned in place
    this.radius = radius;
    this.friction = 0.4;
    this.restitution = 0.2;
  }

  // Move the particle by a velocity-like impulse (used by the grab tool).
  kick(dx, dy) {
    this.px -= dx;
    this.py -= dy;
  }
}

// A distance constraint between two particles.
// kind: 'rigid' (holds its rest length), 'spring' (elastic pull),
//       'rope' (only stops them drifting apart, never pushes).
export class Constraint {
  constructor(a, b, kind = 'rigid', stiffness = 1) {
    this.a = a;
    this.b = b;
    this.kind = kind;
    this.stiffness = stiffness;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
  }

  solve() {
    const dx = this.b.x - this.a.x;
    const dy = this.b.y - this.a.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return;
    let diff = 0;
    if (this.kind === 'rope') {
      // A rope only pulls when stretched past its rest length.
      if (dist <= this.rest) return;
      diff = (dist - this.rest) / dist;
    } else if (this.kind === 'spring') {
      diff = ((dist - this.rest) / dist) * this.stiffness;
    } else {
      diff = (dist - this.rest) / dist;
    }
    const wSum = this.a.invMass + this.b.invMass;
    if (wSum === 0) return;
    const offX = dx * diff;
    const offY = dy * diff;
    this.a.x += offX * (this.a.invMass / wSum);
    this.a.y += offY * (this.a.invMass / wSum);
    this.b.x -= offX * (this.b.invMass / wSum);
    this.b.y -= offY * (this.b.invMass / wSum);
  }
}

// A straight edge between two particles, used for plank-vs-ball collisions.
export class Edge {
  constructor(a, b, thickness = 3) {
    this.a = a;
    this.b = b;
    this.thickness = thickness;
  }
}

export class Engine {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.particles = [];
    this.constraints = [];
    this.edges = [];
    this.gravity = 900; // px / s^2
    this.gravityScale = 1;
    this.substeps = 4;
    this.iterations = 8;
    this.airDrag = 0.999;
    this.groundY = height - 70;
    this.onImpact = null; // (x, y, strength) => void, fired on hard hits
    this.time = 0;
  }

  addParticle(p) {
    this.particles.push(p);
    return p;
  }

  addConstraint(c) {
    this.constraints.push(c);
    return c;
  }

  addEdge(e) {
    this.edges.push(e);
    return e;
  }

  removeParticles(list) {
    const dead = new Set(list);
    this.particles = this.particles.filter((p) => !dead.has(p));
    this.constraints = this.constraints.filter(
      (c) => !dead.has(c.a) && !dead.has(c.b),
    );
    this.edges = this.edges.filter((e) => !dead.has(e.a) && !dead.has(e.b));
  }

  clear() {
    this.particles = [];
    this.constraints = [];
    this.edges = [];
  }

  // One frame of simulation. dt is seconds (clamped by the caller).
  step(dt) {
    this.time += dt;
    const sub = dt / this.substeps;
    for (let s = 0; s < this.substeps; s++) {
      this.integrate(sub);
      for (let i = 0; i < this.iterations; i++) {
        for (const c of this.constraints) c.solve();
        this.collide();
      }
    }
  }

  integrate(dt) {
    const g = this.gravity * this.gravityScale;
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      const vx = (p.x - p.px) * this.airDrag;
      const vy = (p.y - p.py) * this.airDrag;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + g * dt * dt;
    }
  }

  collide() {
    const w = this.width;
    const gy = this.groundY;
    for (const p of this.particles) {
      // Floor.
      if (p.y + p.radius > gy) {
        const impact = p.y - p.py;
        if (impact > 6 && this.onImpact) this.onImpact(p.x, gy, impact);
        p.y = gy - p.radius;
        p.py = p.y + (p.y - p.py) * -p.restitution;
        p.px = p.x + (p.x - p.px) * (1 - p.friction);
      }
      // Walls.
      if (p.x - p.radius < 0) {
        p.x = p.radius;
      } else if (p.x + p.radius > w) {
        p.x = w - p.radius;
      }
      // Ceiling.
      if (p.y - p.radius < 0) p.y = p.radius;
    }
    // Circle vs circle (particles with a radius).
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      if (a.radius === 0) continue;
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        if (b.radius === 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 === 0 || d2 >= min * min) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        const wSum = a.invMass + b.invMass;
        if (wSum === 0) continue;
        const ax = dx * push * (a.invMass / wSum);
        const ay = dy * push * (a.invMass / wSum);
        a.x -= ax;
        a.y -= ay;
        b.x += dx * push * (b.invMass / wSum);
        b.y += dy * push * (b.invMass / wSum);
      }
    }
    // Circle vs plank edge: push the circle out of the segment.
    for (const e of this.edges) {
      for (const p of this.particles) {
        if (p.radius === 0) continue;
        if (p === e.a || p === e.b) continue;
        const ex = e.b.x - e.a.x;
        const ey = e.b.y - e.a.y;
        const len2 = ex * ex + ey * ey;
        if (len2 === 0) continue;
        let t = ((p.x - e.a.x) * ex + (p.y - e.a.y) * ey) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = e.a.x + ex * t;
        const cy = e.a.y + ey * t;
        const dx = p.x - cx;
        const dy = p.y - cy;
        const min = p.radius + e.thickness;
        const d2 = dx * dx + dy * dy;
        if (d2 === 0 || d2 >= min * min) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        // Push the circle fully; the plank's particles barely move.
        p.x += dx * push;
        p.y += dy * push;
      }
    }
  }

  // Radial blast: shove every particle away from (x, y).
  explode(x, y, radius, power) {
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d === 0) continue;
      const fall = 1 - d / radius;
      const kick = power * fall;
      p.kick((dx / d) * kick, (dy / d) * kick - kick * 0.35);
    }
  }
}
