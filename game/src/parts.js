// TUMBLEWORKS — parts.
// Every thing the player can spawn is built here from the engine's
// particles and constraints, plus a draw description the renderer reads.
// A part owns its particles so the world can move or delete it as one thing.

import { Particle, Constraint, Edge } from './physics.js';

let nextId = 1;

// Materials: how a part looks and how it bounces and slides.
export const MATERIALS = {
  rubber: { name: 'Rubber', color: '#e2483d', dark: '#a92c24', restitution: 0.75, friction: 0.6 },
  wood: { name: 'Wood', color: '#c98f4a', dark: '#8a5a24', restitution: 0.15, friction: 0.5 },
  metal: { name: 'Steel', color: '#8fa3b5', dark: '#5a6d7d', restitution: 0.3, friction: 0.25 },
  stone: { name: 'Stone', color: '#9a938a', dark: '#6e675f', restitution: 0.05, friction: 0.7 },
  glass: { name: 'Glass', color: '#9fd8e8', dark: '#5fa8bf', restitution: 0.4, friction: 0.15 },
};

function makeParticle(engine, x, y, invMass, radius, material) {
  const p = new Particle(x, y, invMass, radius);
  p.friction = material.friction;
  p.restitution = material.restitution;
  engine.addParticle(p);
  return p;
}

// A rigid rectangle: four corner particles, edges and both diagonals.
function rigidRect(engine, cx, cy, w, h, angle, material, density) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const hw = w / 2;
  const hh = h / 2;
  const corners = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([lx, ly]) => {
    const x = cx + lx * cos - ly * sin;
    const y = cy + lx * sin + ly * cos;
    // Corner particles carry a small radius so rigid bodies can stack:
    // the corners collide as little circles, which is what holds a tower
    // of crates up. Without it, boxes pass straight through each other.
    // The radius is small on purpose: a big one makes neighbouring boxes
    // overlap at spawn and the stack blows apart.
    return makeParticle(engine, x, y, density, 2, material);
  });
  const cons = [];
  const pairs = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [0, 2],
    [1, 3],
  ];
  for (const [i, j] of pairs) {
    cons.push(engine.addConstraint(new Constraint(corners[i], corners[j])));
  }
  const edges = [];
  for (let i = 0; i < 4; i++) {
    edges.push(engine.addEdge(new Edge(corners[i], corners[(i + 1) % 4], 2)));
  }
  return { particles: corners, constraints: cons, edges };
}

export class Part {
  constructor(kind, material, particles, constraints, edges, draw) {
    this.id = nextId++;
    this.kind = kind; // 'ball' | 'box' | 'plank' | 'wheel' | 'bomb' | 'anchor'
    this.material = material;
    this.particles = particles;
    this.constraints = constraints;
    this.edges = edges;
    this.draw = draw; // { shape, ... } the renderer reads
    this.dead = false;
    this.motor = 0; // wheels only: spin speed the motor drives
    this.bornAt = 0;
  }

  center() {
    let x = 0;
    let y = 0;
    for (const p of this.particles) {
      x += p.x;
      y += p.y;
    }
    return { x: x / this.particles.length, y: y / this.particles.length };
  }

  // Rough speed of the part's centre, for impact sounds and scoring.
  speed() {
    const c = this.center();
    let vx = 0;
    let vy = 0;
    for (const p of this.particles) {
      vx += p.x - p.px;
      vy += p.y - p.py;
    }
    return Math.hypot(vx, vy);
  }

  // Angle of the part (planks and boxes), from its first two corners.
  angle() {
    if (this.particles.length < 2) return 0;
    const a = this.particles[0];
    const b = this.particles[1];
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
}

export function makeBall(engine, x, y, radius = 22, material = MATERIALS.rubber) {
  const invMass = 1 / (radius * radius * 0.001 + 0.5);
  const p = makeParticle(engine, x, y, invMass, radius, material);
  return new Part('ball', material, [p], [], [], { shape: 'circle', radius });
}

export function makeBox(engine, x, y, size = 46, material = MATERIALS.wood) {
  const density = 1 / (size * size * 0.002 + 0.5);
  const { particles, constraints, edges } = rigidRect(
    engine, x, y, size, size, 0, material, density,
  );
  return new Part('box', material, particles, constraints, edges, {
    shape: 'rect', w: size, h: size,
  });
}

export function makePlank(engine, x, y, length = 120, angle = 0, material = MATERIALS.wood) {
  const thickness = 14;
  const density = 1 / (length * 0.004 + 0.5);
  const { particles, constraints, edges } = rigidRect(
    engine, x, y, length, thickness, angle, material, density,
  );
  return new Part('plank', material, particles, constraints, edges, {
    shape: 'rect', w: length, h: thickness,
  });
}

export function makeWheel(engine, x, y, radius = 26, motor = 0) {
  const material = MATERIALS.rubber;
  const invMass = 1 / (radius * radius * 0.001 + 0.4);
  const p = makeParticle(engine, x, y, invMass, radius, material);
  const part = new Part('wheel', material, [p], [], [], {
    shape: 'wheel', radius,
  });
  part.motor = motor;
  part.spin = 0; // visual rotation, advanced by the world
  return part;
}

export function makeBomb(engine, x, y) {
  const material = MATERIALS.metal;
  const invMass = 1 / 1.2;
  const p = makeParticle(engine, x, y, invMass, 16, material);
  return new Part('bomb', material, [p], [], [], { shape: 'bomb', radius: 16 });
}

export function makeAnchor(engine, x, y) {
  const p = makeParticle(engine, x, y, 0, 6, MATERIALS.metal);
  return new Part('anchor', MATERIALS.metal, [p], [], [], {
    shape: 'anchor', radius: 6,
  });
}

// A rope between two points in the world. Returns the constraint and a
// drawable record; the caller keeps both and removes them together.
export function makeRope(engine, a, b) {
  const c = engine.addConstraint(new Constraint(a, b, 'rope'));
  return { constraint: c, a, b };
}

export function makeSpring(engine, a, b, stiffness = 0.12) {
  const c = engine.addConstraint(new Constraint(a, b, 'spring', stiffness));
  return { constraint: c, a, b };
}

// Delete a part from the engine: its particles, constraints and edges go.
export function destroyPart(engine, part) {
  engine.removeParticles(part.particles);
  part.dead = true;
}
