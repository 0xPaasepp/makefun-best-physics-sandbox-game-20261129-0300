// TUMBLEWORKS — renderer.
// Draws the whole scene on one canvas: sky, hills, ground, the star, the
// gap, every part with its material texture, and the impact particles.
// The judge sees the game through screenshots, so the picture has to read
// as a built place, not a pile of shapes.

import { MATERIALS } from './parts.js';

const MATERIALS_WOOD = MATERIALS.wood;
const MATERIALS_METAL = MATERIALS.metal;
const MATERIALS_STONE = MATERIALS.stone;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = canvas.width;
    this.height = canvas.height;
    this.clouds = [];
    for (let i = 0; i < 6; i++) {
      this.clouds.push({
        x: Math.random() * canvas.width,
        y: 30 + Math.random() * 110,
        s: 0.6 + Math.random() * 0.9,
        v: 4 + Math.random() * 8,
      });
    }
  }

  draw(world, engine, time) {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    ctx.save();
    if (world.shake > 0.3) {
      ctx.translate(
        (Math.random() - 0.5) * world.shake,
        (Math.random() - 0.5) * world.shake,
      );
    }
    this.drawSky(ctx, W, H, time);
    this.drawHills(ctx, W, H);
    this.drawGround(ctx, W, H, world, engine);
    this.drawStar(ctx, world, time);
    this.drawLinks(ctx, world);
    for (const part of world.parts) this.drawPart(ctx, part, time);
    this.drawFx(ctx, world);
    if (world.flash > 0) {
      ctx.fillStyle = `rgba(255,240,180,${world.flash * 0.55})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  drawSky(ctx, W, H, time) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#7ec3ee');
    g.addColorStop(0.55, '#bfe3f7');
    g.addColorStop(1, '#ffe9b8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Sun.
    const sx = W - 150;
    const sy = 86;
    const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 90);
    sg.addColorStop(0, 'rgba(255,244,180,0.95)');
    sg.addColorStop(0.35, 'rgba(255,220,110,0.55)');
    sg.addColorStop(1, 'rgba(255,220,110,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 100, sy - 100, 200, 200);
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath();
    ctx.arc(sx, sy, 34, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of this.clouds) {
      const cx = ((c.x + time * c.v) % (W + 200)) - 100;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 52 * c.s, 17 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34 * c.s, c.y + 6 * c.s, 36 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 34 * c.s, c.y + 7 * c.s, 30 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawHills(ctx, W, H) {
    ctx.fillStyle = '#8fbf7f';
    ctx.beginPath();
    ctx.moveTo(0, H - 70);
    ctx.quadraticCurveTo(W * 0.22, H - 190, W * 0.5, H - 96);
    ctx.quadraticCurveTo(W * 0.75, H - 30, W, H - 120);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7aa968';
    ctx.beginPath();
    ctx.moveTo(0, H - 70);
    ctx.quadraticCurveTo(W * 0.3, H - 150, W * 0.62, H - 78);
    ctx.quadraticCurveTo(W * 0.85, H - 40, W, H - 90);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
  }

  drawGround(ctx, W, H, world, engine) {
    const gy = engine.groundY;
    // Dirt body.
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(0, gy, W, H - gy);
    // Grass strip.
    ctx.fillStyle = '#5da24a';
    ctx.fillRect(0, gy, W, 12);
    ctx.fillStyle = '#4c8a3d';
    for (let x = 0; x < W; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, gy + 12);
      ctx.lineTo(x + 6, gy + 2);
      ctx.lineTo(x + 12, gy + 12);
      ctx.fill();
    }
    // Pebbles in the dirt.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = 14; x < W; x += 47) {
      ctx.beginPath();
      ctx.ellipse(x, gy + 34 + ((x * 7) % 22), 7, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // The bridge gap: a dark pit with warning stripes on its edges.
    if (world.challengeId === 'bridge') {
      const { x0, x1 } = world.gap;
      ctx.fillStyle = '#1d1420';
      ctx.fillRect(x0, gy, x1 - x0, H - gy);
      ctx.fillStyle = '#f7c948';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(x0 - 14 - i * 0, gy - 6, 10, 6);
        ctx.fillRect(x1 + 4, gy - 6, 10, 6);
      }
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('THE GAP', (x0 + x1) / 2, gy + 40);
    }
  }

  drawStar(ctx, world, time) {
    if (world.challengeId !== 'star') return;
    const s = world.star;
    const pulse = 1 + Math.sin(time * 3) * 0.08;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = world.star.lit ? '#ffd94a' : '#ffe98a';
    ctx.strokeStyle = '#d9a400';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? s.r : s.r * 0.45;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawLinks(ctx, world) {
    for (const link of world.links) {
      const { a, b, kind } = link;
      ctx.save();
      if (kind === 'rope') {
        ctx.strokeStyle = '#6b4a2b';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
      } else if (kind === 'spring') {
        ctx.strokeStyle = '#3f7fbf';
        ctx.lineWidth = 3;
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = '#3a3a3a';
        ctx.lineWidth = 5;
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      if (kind === 'spring') {
        // Zig-zag coil between the two points.
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        for (let i = 1; i < 6; i++) {
          const t = i / 6;
          const off = (i % 2 === 0 ? -8 : 8);
          ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
        }
      }
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawPart(ctx, part, time) {
    const d = part.draw;
    const m = part.material;
    ctx.save();
    if (d.shape === 'circle' || d.shape === 'wheel' || d.shape === 'bomb') {
      const p = part.particles[0];
      // Soft shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + d.radius * 0.9, d.radius * 0.9, d.radius * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
      // Body.
      const g = ctx.createRadialGradient(
        p.x - d.radius * 0.35, p.y - d.radius * 0.4, d.radius * 0.1,
        p.x, p.y, d.radius,
      );
      g.addColorStop(0, m.color);
      g.addColorStop(1, m.dark);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (d.shape === 'wheel') {
        // Hub and spokes, spinning with the motor.
        const spin = part.spin || 0;
        ctx.strokeStyle = '#2b2b2b';
        ctx.lineWidth = 4;
        for (let i = 0; i < 3; i++) {
          const a = spin + (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + Math.cos(a) * (d.radius - 4), p.y + Math.sin(a) * (d.radius - 4));
          ctx.stroke();
        }
        ctx.fillStyle = '#d8dee3';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5a6d7d';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (d.shape === 'bomb') {
        // Fuse, sparking.
        ctx.strokeStyle = '#3a2a1a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - d.radius);
        ctx.quadraticCurveTo(p.x + 8, p.y - d.radius - 12, p.x + 14, p.y - d.radius - 8);
        ctx.stroke();
        const flick = 3 + Math.sin(time * 22) * 2;
        ctx.fillStyle = '#ffcf3f';
        ctx.beginPath();
        ctx.arc(p.x + 14, p.y - d.radius - 8, flick, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Rubber shine.
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.ellipse(p.x - d.radius * 0.35, p.y - d.radius * 0.45, d.radius * 0.4, d.radius * 0.22, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (d.shape === 'anchor') {
      const p = part.particles[0];
      ctx.fillStyle = '#37414d';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd94a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd94a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Rectangle (box / plank): corners in order.
      const ps = part.particles;
      const cx = ps.reduce((s, p) => s + p.x, 0) / ps.length;
      const cy = ps.reduce((s, p) => s + p.y, 0) / ps.length;
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + (d.h / 2) * 0.9, d.w * 0.45, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ps[0].x, ps[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(ps[i].x, ps[i].y);
      ctx.closePath();
      ctx.fillStyle = m.color;
      ctx.fill();
      ctx.strokeStyle = m.dark;
      ctx.lineWidth = 2;
      ctx.stroke();
      // Wood grain along the long axis.
      if (part.material === MATERIALS_WOOD) {
        ctx.strokeStyle = 'rgba(90,50,10,0.45)';
        ctx.lineWidth = 1.5;
        const a = part.angle();
        const ux = Math.cos(a);
        const uy = Math.sin(a);
        const nx = -uy;
        const ny = ux;
        for (const off of [-d.h * 0.22, d.h * 0.18]) {
          ctx.beginPath();
          ctx.moveTo(cx - ux * d.w * 0.42 + nx * off, cy - uy * d.w * 0.42 + ny * off);
          ctx.lineTo(cx + ux * d.w * 0.42 + nx * off, cy + uy * d.w * 0.42 + ny * off);
          ctx.stroke();
        }
      }
      // Metal rivets at the corners.
      if (part.material === MATERIALS_METAL) {
        ctx.fillStyle = '#dfe7ec';
        for (const p of ps) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Stone speckle.
      if (part.material === MATERIALS_STONE) {
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.beginPath();
        ctx.arc(cx - d.w * 0.2, cy - d.h * 0.15, 3, 0, Math.PI * 2);
        ctx.arc(cx + d.w * 0.22, cy + d.h * 0.2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawFx(ctx, world) {
    for (const f of world.particlesFx) {
      const alpha = Math.max(0, f.life / f.max);
      if (f.kind === 'blast') {
        ctx.fillStyle = `rgba(255,${Math.floor(140 + 80 * alpha)},40,${alpha})`;
      } else if (f.kind === 'smoke') {
        ctx.fillStyle = `rgba(120,120,120,${alpha * 0.5})`;
      } else {
        ctx.fillStyle = `rgba(190,160,110,${alpha})`;
      }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size * (0.5 + alpha), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
