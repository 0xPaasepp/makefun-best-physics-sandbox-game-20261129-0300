// TUMBLEWORKS — main.
// Boots the game: engine, world, renderer, input, sound, the DOM toolbar
// and the challenge picker. Runs the fixed-step loop and keeps the HUD
// (score, parts, challenge) in step with the world.

import { Engine, Particle } from './physics.js';
import { World, CHALLENGES } from './world.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';
import { Input, TOOLS } from './input.js';
import { sceneFromUrl } from './scenes.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.engine = new Engine(canvas.width, canvas.height);
    this.world = new World(this.engine, canvas.width, canvas.height);
    this.renderer = new Renderer(canvas);
    this.sounds = new SoundBank();
    this.input = new Input(this, canvas);
    // A massless particle the grab tool moves with the cursor.
    this.grabMouse = new Particle(0, 0, 0, 0);
    this.paused = false;
    this.gravityOn = true;
    this.lastTime = 0;
    this.fps = 60;
    this.frames = 0;
    this.fpsAt = 0;
    this.scene = null;
    this.sceneAt = 0;
    this.running = false;

    this.world.onEvent = (name, data) => this.onWorldEvent(name, data);
    this.engine.onImpact = (x, y, strength) => this.onImpact(x, y, strength);
    this.buildToolbar();
    this.buildChallenges();
    this.bindButtons();
  }

  onWorldEvent(name, data) {
    if (name === 'explosion') this.sounds.explosion();
    else if (name === 'win') this.sounds.win();
  }

  onImpact(x, y, strength) {
    if (strength < 9) return;
    this.world.spawnFx(x, y - 4, 'dust', Math.min(10, Math.floor(strength / 3)));
    this.sounds.thud(strength);
  }

  buildToolbar() {
    const bar = document.getElementById('toolbar');
    bar.innerHTML = '';
    for (const tool of TOOLS) {
      const btn = document.createElement('button');
      btn.className = 'tool';
      btn.dataset.tool = tool.id;
      btn.title = `${tool.label} — ${tool.hint} (key ${tool.key})`;
      btn.innerHTML = `<span class="tool-name">${tool.label}</span><span class="tool-key">${tool.key}</span>`;
      btn.addEventListener('click', () => {
        this.sounds.ensure();
        this.input.setTool(tool.id);
        this.markTool();
      });
      bar.appendChild(btn);
    }
    this.input.onToolChange = () => this.markTool();
    this.markTool();
  }

  markTool() {
    for (const btn of document.querySelectorAll('#toolbar .tool')) {
      btn.classList.toggle('active', btn.dataset.tool === this.input.tool);
    }
    const hint = TOOLS.find((t) => t.id === this.input.tool);
    const hintEl = document.getElementById('tool-hint');
    if (hintEl && hint) hintEl.textContent = `${hint.label}: ${hint.hint}`;
  }

  buildChallenges() {
    const wrap = document.getElementById('challenges');
    wrap.innerHTML = '';
    for (const c of CHALLENGES) {
      const btn = document.createElement('button');
      btn.className = 'challenge';
      btn.dataset.id = c.id;
      btn.innerHTML = `<span class="ch-icon">${c.icon}</span><span class="ch-name">${c.name}</span><span class="ch-blurb">${c.blurb}</span>`;
      btn.addEventListener('click', () => {
        this.sounds.ensure();
        this.world.setChallenge(c.id);
        this.markChallenge();
      });
      wrap.appendChild(btn);
    }
    this.markChallenge();
  }

  markChallenge() {
    for (const btn of document.querySelectorAll('#challenges .challenge')) {
      btn.classList.toggle('active', btn.dataset.id === this.world.challengeId);
    }
    const c = CHALLENGES.find((x) => x.id === this.world.challengeId);
    const title = document.getElementById('challenge-title');
    if (title && c) title.textContent = `${c.icon} ${c.name} — ${c.blurb}`;
  }

  bindButtons() {
    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => {
        this.sounds.ensure();
        fn();
      });
    };
    bind('btn-pause', () => this.togglePause());
    bind('btn-reset', () => this.reset());
    bind('btn-clear', () => this.clearWorld());
    bind('btn-gravity', () => this.toggleGravity());
    bind('btn-mute', () => this.toggleMute());
    bind('btn-car', () => {
      this.world.spawnCar(this.canvas.width / 2, this.engine.groundY);
      this.sounds.pop();
    });
  }

  togglePause() {
    this.paused = !this.paused;
    const btn = document.getElementById('btn-pause');
    if (btn) btn.textContent = this.paused ? '▶ Resume' : '⏸ Pause';
  }

  reset() {
    this.world.setChallenge(this.world.challengeId);
  }

  clearWorld() {
    this.world.clear();
  }

  toggleGravity() {
    this.gravityOn = !this.gravityOn;
    this.engine.gravityScale = this.gravityOn ? 1 : 0;
    const btn = document.getElementById('btn-gravity');
    if (btn) btn.textContent = this.gravityOn ? '🌍 Gravity: On' : '🌍 Gravity: Off';
  }

  toggleMute() {
    this.sounds.setMuted(!this.sounds.muted);
    const btn = document.getElementById('btn-mute');
    if (btn) btn.textContent = this.sounds.muted ? '🔇 Muted' : '🔊 Sound: On';
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.scene = sceneFromUrl();
    if (this.scene) {
      this.scene.build(this);
      this.sceneAt = performance.now();
      document.getElementById('challenge-title').textContent =
        `📸 ${this.scene.title} — TUMBLEWORKS`;
    } else {
      this.world.setupChallenge(this.world.challengeId);
    }
    const loop = (now) => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      const dt = Math.min(0.033, (now - this.lastTime) / 1000 || 0.016);
      this.lastTime = now;
      this.frames++;
      if (now - this.fpsAt > 1000) {
        this.fps = this.frames;
        this.frames = 0;
        this.fpsAt = now;
      }
      if (!this.paused) {
        this.input.updateGrab();
        this.world.update(dt);
      }
      this.renderer.draw(this.world, this.engine, now / 1000);
      this.drawHud();
    };
    this.lastTime = performance.now();
    this.fpsAt = this.lastTime;
    requestAnimationFrame(loop);
  }

  drawHud() {
    const score = document.getElementById('hud-score');
    if (score) score.textContent = `⭐ Score ${this.world.score}`;
    const parts = document.getElementById('hud-parts');
    if (parts) parts.textContent = `🧱 Parts ${this.world.parts.length}`;
    const fps = document.getElementById('hud-fps');
    if (fps) fps.textContent = `⚡ ${this.fps} fps`;
    const banner = document.getElementById('banner');
    if (banner) {
      const b = this.world.banner;
      if (b && this.world.time < b.until) {
        banner.textContent = b.text;
        banner.style.display = 'block';
      } else {
        banner.style.display = 'none';
      }
    }
  }
}

// Boot when the page loads. Exposes the game for the screenshot scenes
// and for anyone poking at it in the console.
window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game');
  const game = new Game(canvas);
  window.TUMBLEWORKS = game;
  game.start();
});
