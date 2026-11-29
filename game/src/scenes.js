// TUMBLEWORKS — scenes.
// Scripted setups for screenshots, driven by ?scene= in the page URL.
// A scene builds a dramatic moment from the game's own parts — a tower
// mid-collapse, a car mid-flight, a bridge with a ball crossing, a bomb
// going off — then the shot is taken at the moment the scene peaks.
// Normal play never uses a scene: no ?scene= means a plain empty yard.

import { MATERIALS } from './parts.js';

export const SCENES = {
  tower: {
    title: 'Tower mid-collapse',
    captureAt: 1.9,
    build(game) {
      const w = game.world;
      const e = game.engine;
      const bx = 760;
      // A tower: alternating crates and planks, four rows high. Crates
      // spaced 54 apart (46 wide + 8 gap) so no corners overlap at spawn.
      for (let row = 0; row < 4; row++) {
        const y = e.groundY - 24 - row * 54;
        if (row % 2 === 0) {
          w.spawn('box', bx - 54, y, { size: 46 });
          w.spawn('box', bx, y, { size: 46 });
          w.spawn('box', bx + 54, y, { size: 46 });
        } else {
          w.spawn('plank', bx, y + 8, { length: 180, angle: 0 });
        }
      }
      // A heavy wrecking ball swings in from the left on a rope.
      const anchor = w.spawn('anchor', 480, 90);
      const ball = w.spawn('ball', 620, 330, { radius: 30, material: MATERIALS.metal });
      ball.particles[0].kick(16, 0);
      w.linkRope(anchor.particles[0], ball.particles[0]);
      // A couple of loose planks already tumbling.
      w.spawn('plank', 700, 300, { length: 120, angle: 0.7 });
      w.spawn('ball', 900, 200, { radius: 20 });
    },
  },
  car: {
    title: 'Car mid-flight',
    captureAt: 0.45,
    build(game) {
      const w = game.world;
      const e = game.engine;
      // A ramp, a landing stack beyond, and a car already airborne over
      // them — launched clean so the shot catches it mid-flight.
      w.spawn('plank', 330, e.groundY - 70, { length: 220, angle: -0.3 });
      const [body, w1, w2] = w.spawnCar(480, e.groundY - 290);
      for (const p of body.particles) p.kick(7, -2);
      w1.particles[0].kick(7, -2);
      w2.particles[0].kick(7, -2);
      w.spawn('box', 980, e.groundY - 24, { size: 46 });
      w.spawn('box', 1030, e.groundY - 24, { size: 46 });
      w.spawn('box', 1005, e.groundY - 72, { size: 46 });
      w.spawn('plank', 850, e.groundY - 200, { length: 110, angle: 0.5 });
      w.spawn('box', 980, e.groundY - 24, { size: 46 });
      w.spawn('box', 1030, e.groundY - 24, { size: 46 });
      w.spawn('box', 1005, e.groundY - 72, { size: 46 });
      w.spawn('plank', 850, e.groundY - 200, { length: 110, angle: 0.5 });
    },
  },
  bridge: {
    title: 'Bridge with a ball crossing',
    captureAt: 1.6,
    build(game) {
      const w = game.world;
      const e = game.engine;
      w.setChallenge('bridge');
      // Planks laid across the gap, pinned at both ends.
      const { x0, x1 } = w.gap;
      const mid = (x0 + x1) / 2;
      w.spawn('plank', mid - 70, e.groundY - 24, { length: 150, angle: 0.04 });
      w.spawn('plank', mid + 70, e.groundY - 24, { length: 150, angle: -0.03 });
      w.spawn('anchor', x0 - 10, e.groundY - 30);
      w.spawn('anchor', x1 + 10, e.groundY - 30);
      const ball = w.spawn('ball', x0 - 150, e.groundY - 60, { radius: 22 });
      ball.particles[0].kick(9, -3);
      w.spawn('box', x1 + 180, e.groundY - 24, { size: 46 });
      w.spawn('box', x1 + 230, e.groundY - 24, { size: 46 });
    },
  },
  blast: {
    title: 'Bomb blast',
    captureAt: 0.55,
    build(game) {
      const w = game.world;
      const e = game.engine;
      // Crates stacked around a bomb, a ball and planks flying already.
      const cx = 640;
      for (let row = 0; row < 3; row++) {
        for (let i = -1; i <= 1; i++) {
          w.spawn('box', cx + i * 48, e.groundY - 24 - row * 48, { size: 46 });
        }
      }
      w.spawn('plank', cx - 90, e.groundY - 130, { length: 130, angle: 0.4 });
      w.spawn('plank', cx + 90, e.groundY - 130, { length: 130, angle: -0.4 });
      const bomb = w.spawn('bomb', cx, e.groundY - 190);
      w.spawn('ball', cx - 200, e.groundY - 60, { radius: 24 });
      // Detonate shortly after the scene loads.
      setTimeout(() => {
        if (!bomb.dead) w.detonate(bomb);
      }, 250);
    },
  },
};

// Read ?scene=<name> from the URL. Returns the scene or null.
export function sceneFromUrl() {
  try {
    const name = new URLSearchParams(window.location.search).get('scene');
    return name && SCENES[name] ? SCENES[name] : null;
  } catch {
    return null;
  }
}
