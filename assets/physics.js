/* Deterministic, axis-aligned destruction simulation; no external dependencies. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./levels.js'));
  else root.CorePhysics = factory(root.CoreLevels);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (catalogue) {
  'use strict';
  const WORLD = Object.freeze({ w: 400, h: 700, ground: 650, slingX: 200, slingY: 565 });
  const GRAVITY = 650;
  const STEP = 1 / 120;
  const MAX_PULL = 76;
  const POWER = 12;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function contact(circle, rect) {
    const dx = circle.x - clamp(circle.x, rect.x, rect.x + rect.w);
    const dy = circle.y - clamp(circle.y, rect.y, rect.y + rect.h);
    const d = Math.hypot(dx, dy);
    if (d >= circle.r) return null;
    if (d > 0.00001) return { nx: dx / d, ny: dy / d, depth: circle.r - d };
    const sides = [
      [circle.x - rect.x, -1, 0], [rect.x + rect.w - circle.x, 1, 0],
      [circle.y - rect.y, 0, -1], [rect.y + rect.h - circle.y, 0, 1],
    ].sort((a, b) => a[0] - b[0]);
    return { nx: sides[0][1], ny: sides[0][2], depth: circle.r + sides[0][0] };
  }
  function block(id, x, y, w, h, hp, kind, fixed = false) {
    return { id, x, y, w, h, hp, maxHp: hp, kind, fixed, vx: 0, vy: 0, sleeping: true, dead: false };
  }
  class Game {
    constructor(level = catalogue.levels[0]) { this.reset(level); }
    reset(level = this.level || catalogue.levels[0]) {
      this.level = level;
      this.blocks = level.blocks.map(b => block(b.id, b.x, b.y, b.w, b.h, b.hp, b.kind, b.fixed));
      this.cores = level.cores.map(c => ({ ...c, broken: false }));
      this.core = this.cores[0];
      this.shields = level.shield ? level.shield.centers.map(center => ({
        center, w: level.shield.width, h: level.shield.h, y: level.shield.y,
      })) : [];
      this.ball = null;
      this.shots = level.shots;
      this.used = 0;
      this.state = 'aim';
      this.events = [];
      this.time = 0;
      this.moveShields();
      this.quiet = 0;
      this.shotTime = 0;
      this.accumulator = 0;
      this.serial = 0;
      return this;
    }
    get stars() { return this.state === 'win' ? (this.used <= 1 ? 3 : this.used <= 2 ? 2 : 1) : 0; }
    launch(dx, dy) {
      if (this.state !== 'aim' || this.shots <= 0) return false;
      dy = Math.max(0, dy);
      const length = Math.hypot(dx, dy);
      if (length < 10 || dy < 6) return false;
      const ratio = Math.min(1, MAX_PULL / length);
      dx *= ratio; dy *= ratio;
      this.ball = { x: WORLD.slingX + dx, y: WORLD.slingY + dy, r: 12,
        vx: -dx * POWER, vy: -dy * POWER, age: 0, bounces: 0, idle: 0 };
      this.shots--; this.used++;
      this.state = 'flight'; this.quiet = 0; this.shotTime = 0;
      this.events.push({ type: 'launch' });
      return true;
    }
    supported(b) {
      if (b.y + b.h >= WORLD.ground - 0.1) return true;
      return this.blocks.some(o => o !== b && !o.dead && o.sleeping &&
        Math.abs(b.y + b.h - o.y) < 0.4 && b.x < o.x + o.w && b.x + b.w > o.x);
    }
    damage(b, amount) {
      if (b.fixed || b.dead || amount <= 0) return;
      b.hp -= amount;
      this.events.push({ type: 'hit', x: b.x + b.w / 2, y: b.y + b.h / 2, kind: b.kind });
      if (b.hp > 0) return;
      b.dead = true;
      this.events.push({ type: 'break', id: b.id, x: b.x + b.w / 2, y: b.y + b.h / 2, kind: b.kind });
      if (b.kind === 'debris') return;
      // Real colliding pieces, not just a decorative burst.
      const n = b.kind === 'wood' && b.w > 60 ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const w = b.w / n;
        const piece = block(`piece-${this.serial++}`, b.x + i * w, b.y, w - 1,
          Math.min(b.h, 18), 15, 'debris');
        piece.vx = b.vx + (i - (n - 1) / 2) * 24;
        piece.vy = Math.max(35, b.vy * 0.6);
        piece.sleeping = false;
        this.blocks.push(piece);
      }
    }
    win(x, y, core = this.core) {
      if (core.broken || this.state === 'fail') return;
      core.broken = true;
      const complete = this.cores.every(c => c.broken);
      if (complete) this.state = 'win';
      this.events.push({ type: complete ? 'win' : 'core', x, y });
    }
    rebound(ball, nx, ny, normal, surface) {
      if (!this.ball || normal >= 0) return;
      ball.vx -= normal * 1.96 * nx;
      ball.vy -= normal * 1.96 * ny;
      // Count impacts, not persistent overlap or gravity resting on a surface.
      if (normal < -60) {
        ball.bounces = (ball.bounces || 0) + 1;
        this.events.push({ type: 'bounce', x: ball.x, y: ball.y, surface, count: ball.bounces });
        if (ball.bounces > 6) this.ball = null;
      }
    }
    moveShields() {
      const s = this.level.shield;
      if (!s) return;
      const offset = s.travel * Math.sin(this.time * 2 * Math.PI / s.period + s.phase);
      for (const rect of this.shields) rect.x = rect.center + offset - rect.w / 2;
    }
    tick() {
      const dt = STEP;
      this.time += dt;
      if (this.state === 'fail') return;
      this.moveShields();
      // Iterate until the whole unsupported stack wakes, independent of array order.
      for (let pass = 0; pass < this.blocks.length; pass++) {
        let changed = false;
        for (const b of this.blocks) {
          if (!b.dead && !b.fixed && b.sleeping && !this.supported(b)) {
            b.sleeping = false; changed = true;
          }
        }
        if (!changed) break;
      }
      for (const b of [...this.blocks]) {
        if (b.fixed || b.dead || b.sleeping) continue;
        const oldBottom = b.y + b.h;
        b.vy += GRAVITY * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        b.x = clamp(b.x, 0, WORLD.w - b.w);
        for (const c of this.cores) {
          if (!c.broken && Math.hypot(b.vx, b.vy) > 35 && contact(c, b)) this.win(c.x, c.y, c);
        }
        // Moving pieces collide with both resting and moving bodies.
        for (const o of [...this.blocks]) {
          if (o === b || o.dead || b.dead) continue;
          if (b.x + b.w <= o.x || b.x >= o.x + o.w ||
              b.y + b.h <= o.y || b.y >= o.y + o.h) continue;
          if (oldBottom <= o.y + 3 && b.vy > o.vy) {
            const speed = b.vy - o.vy;
            const impact = speed * (b.kind === 'weight' ? 0.9 : 0.18);
            if (speed > 70) this.damage(o, impact);
            if (o.dead) { b.vy *= 0.78; continue; }
            b.y = o.y - b.h;
            b.vy = 0; b.vx *= 0.65;
            if (o.sleeping && Math.abs(b.vx) < 8) { b.vx = 0; b.sleeping = true; }
          } else {
            const left = b.x + b.w - o.x, right = o.x + o.w - b.x;
            const top = b.y + b.h - o.y, bottom = o.y + o.h - b.y;
            const depth = Math.min(left, right, top, bottom);
            if (depth === left || depth === right) {
              b.x += depth === left ? -left : right;
              b.vx *= -0.15;
            } else if (depth === bottom) {
              b.y += bottom; b.vy = Math.max(0, b.vy);
            } else {
              b.y -= top; b.vy = 0;
            }
          }
        }
        if (b.y + b.h >= WORLD.ground) {
          b.y = WORLD.ground - b.h; b.vy = 0; b.vx *= 0.8;
          if (Math.abs(b.vx) < 8) { b.vx = 0; b.sleeping = true; }
        }
      }
      const ball = this.ball;
      if (ball) {
        ball.age += dt;
        ball.vy += GRAVITY * dt;
        // Travel at most four pixels per collision sample, including thin boards.
        const samples = Math.max(1, Math.ceil(Math.hypot(ball.vx, ball.vy) * dt / 4));
        for (let sample = 0; sample < samples && this.ball; sample++) {
        ball.x += ball.vx * dt / samples; ball.y += ball.vy * dt / samples;
        for (const [surface, nx, ny, depth] of [
          ['left', 1, 0, ball.r - ball.x],
          ['right', -1, 0, ball.x + ball.r - WORLD.w],
          ['top', 0, 1, ball.r - ball.y],
          ['bottom', 0, -1, ball.y + ball.r - WORLD.ground],
        ]) {
          if (depth <= 0) continue;
          ball.x += nx * (depth + 0.01); ball.y += ny * (depth + 0.01);
          this.rebound(ball, nx, ny, ball.vx * nx + ball.vy * ny, surface);
        }
        if (!this.ball) break;
        // Once through the exit, a bank shot can cross the rail freely.
        if (this.level.shield && ball.y + ball.r < this.level.shield.y) ball.cleared = true;
        if (!ball.cleared && this.shields.some(rect => contact(ball, rect))) {
          this.events.push({ type: 'absorbed', x: ball.x, y: ball.y });
          this.ball = null;
          break;
        }
        for (const b of [...this.blocks]) {
          if (b.dead) continue;
          const hit = contact(ball, b);
          if (!hit) continue;
          const normal = (ball.vx - b.vx) * hit.nx + (ball.vy - b.vy) * hit.ny;
          if (normal < -35) this.damage(b, Math.min(65, -normal * 0.11));
          // Even a broken board absorbs momentum; no shooting through intact bodies.
          if (b.dead) { ball.vx *= 0.68; ball.vy *= 0.68; continue; }
          ball.x += hit.nx * (hit.depth + 0.01);
          ball.y += hit.ny * (hit.depth + 0.01);
          if (normal < 0) {
            if (b.fixed) {
              this.rebound(ball, hit.nx, hit.ny, normal, b.id);
              if (!this.ball) break;
              continue;
            }
            ball.vx -= normal * 1.12 * hit.nx;
            ball.vy -= normal * 1.12 * hit.ny;
            ball.vx *= 0.88; ball.vy *= 0.88;
          }
        }
        for (const c of this.cores) {
          if (this.ball && !c.broken && Math.hypot(ball.x - c.x, ball.y - c.y) < ball.r + c.r) this.win(c.x, c.y, c);
        }
        }
        ball.idle = Math.hypot(ball.vx, ball.vy) < 45 ? (ball.idle || 0) + dt : 0;
        if (ball.age > 12 || ball.idle > 0.8) {
          this.ball = null;
        }
      }
      this.blocks = this.blocks.filter(b => !b.dead);
      if (this.state === 'flight' || this.state === 'settling') {
        this.shotTime += dt;
        if (!this.ball) this.state = 'settling';
        const moving = this.ball || this.blocks.some(b => !b.fixed && !b.sleeping);
        this.quiet = moving ? 0 : this.quiet + dt;
        // Failure waits for the entire structure, not just the projectile.
        if (this.quiet >= 0.6) {
          this.state = this.shots > 0 ? 'aim' : 'fail';
          this.events.push({ type: this.state === 'fail' ? 'fail' : 'ready' });
        }
      }
    }
    advance(seconds) {
      this.accumulator += clamp(seconds, 0, 0.1);
      while (this.accumulator >= STEP) { this.tick(); this.accumulator -= STEP; }
    }
    drainEvents() { const events = this.events; this.events = []; return events; }
  }
  // Shared input state makes cancellation and ownership testable without a browser.
  class Aim {
    constructor(game) { this.game = game; this.cancel(); }
    begin(id, x, y, primary = true) {
      if (!primary || this.id !== null || this.game.state !== 'aim' ||
          Math.hypot(x - WORLD.slingX, y - WORLD.slingY) > 44) return false;
      this.id = id; this.move(id, x, y); return true;
    }
    move(id, x, y) {
      if (id !== this.id || this.id === null) return false;
      const dx = x - WORLD.slingX, dy = Math.max(0, y - WORLD.slingY);
      const ratio = Math.min(1, MAX_PULL / (Math.hypot(dx, dy) || 1));
      this.dx = dx * ratio; this.dy = dy * ratio; return true;
    }
    end(id) {
      if (id !== this.id || this.id === null) return false;
      const dx = this.dx, dy = this.dy;
      this.cancel(); return this.game.launch(dx, dy);
    }
    cancel(id = this.id) {
      if (this.id !== undefined && id !== this.id) return false;
      this.id = null; this.dx = 0; this.dy = 0; return true;
    }
  }
  return { Game, Aim, WORLD, GRAVITY, STEP, MAX_PULL, POWER, contact };
});
