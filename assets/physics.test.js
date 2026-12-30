'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const P = require('./physics.js');
function settle(g, limit = 2400) {
  const events = [];
  for (let i = 0; i < limit; i++) {
    g.tick(); events.push(...g.drainEvents());
    if (['aim', 'win', 'fail'].includes(g.state)) return events;
  }
  assert.fail('simulation did not settle within 20 seconds');
}
test('静置 60 秒不坍塌、不自动过关', () => {
  const g = new P.Game(), initial = g.blocks.map(b => [b.id, b.x, b.y]);
  for (let i = 0; i < 7200; i++) g.tick();
  assert.equal(g.state, 'aim');
  assert.deepEqual(g.blocks.map(b => [b.id, b.x, b.y]), initial);
  assert.equal(g.shots, 4);
});
test('真实一发轨迹：弱支撑 → 配重下落 → 护梁断裂 → 星核', () => {
  const g = new P.Game();
  assert.ok(g.launch(22, 72));
  const events = settle(g);
  const ids = events.filter(e => e.type === 'break').map(e => e.id);
  assert.ok(ids.includes('weak')); assert.ok(ids.includes('roof'));
  assert.ok(ids.indexOf('weak') < ids.indexOf('roof'));
  assert.equal(g.state, 'win'); assert.equal(g.stars, 3);
  assert.equal(events.filter(e => e.type === 'win').length, 1);
  assert.ok(g.blocks.find(b => b.id === 'weight').y > 150);
});
test('两发硬拆：完整挡板挡球，第二发破坏后直接命中', () => {
  const g = new P.Game();
  g.launch(0, 65); settle(g);
  assert.equal(g.state, 'aim'); assert.equal(g.core.broken, false);
  assert.equal(g.blocks.find(b => b.id === 'shield').hp, 35);
  g.launch(0, 65); settle(g);
  assert.equal(g.state, 'win'); assert.equal(g.stars, 2);
  assert.equal(g.blocks.find(b => b.id === 'weak').hp, 24);
});
test('直接接触星核没有技能门禁', () => {
  const g = new P.Game();
  g.launch(0, 60);
  g.ball = { x: g.core.x, y: g.core.y, r: 12, vx: 0, vy: 0, age: 0 };
  g.tick(); assert.equal(g.state, 'win');
});
const arena = () => ({ shots: 1, blocks: [], cores: [{ x: 200, y: 100, r: 18 }] });
test('四外边界真实反射，保留能量且每次碰撞只计一次', () => {
  for (const [surface, x, y, vx, vy, axis] of [
    ['left', 13, 300, -600, 0, 'vx'], ['right', 387, 300, 600, 0, 'vx'],
    ['top', 100, 13, 0, -600, 'vy'], ['bottom', 100, 637, 0, 600, 'vy'],
  ]) {
    const g = new P.Game(arena()); g.launch(0, 60);
    Object.assign(g.ball, { x, y, vx, vy });
    g.tick();
    assert.ok(g.ball[axis] * (axis === 'vx' ? vx : vy) < 0, surface);
    assert.ok(Math.abs(g.ball[axis]) > 560, surface);
    assert.equal(g.ball.bounces, 1);
    assert.equal(g.drainEvents().filter(e => e.surface === surface).length, 1);
    g.tick(); assert.equal(g.ball.bounces, 1);
  }
});
test('真实发射连续六次有效回弹，第七次耗散，有限寿命不挂住', () => {
  const g = new P.Game(arena()); assert.ok(g.launch(65, 38));
  let max = 0; const events = [];
  for (let i = 0; i < 2000 && g.state !== 'fail'; i++) {
    g.tick(); if (g.ball) max = Math.max(max, g.ball.bounces);
    events.push(...g.drainEvents());
  }
  assert.equal(max, 6);
  assert.deepEqual(events.filter(e => e.type === 'bounce').map(e => e.count), [1,2,3,4,5,6,7]);
  assert.equal(g.state, 'fail');
  assert.ok(g.shotTime < 13);
  g.reset(); assert.equal(g.ball, null); assert.equal(g.shotTime, 0);
});
test('薄固定面高速防穿透；接触静置不按帧扣反弹次数', () => {
  const l = arena();
  l.blocks = [{ id: 'thin', x: 250, y: 200, w: 2, h: 250, hp: Infinity, kind: 'stone', fixed: true }];
  const g = new P.Game(l); g.launch(0, 60);
  Object.assign(g.ball, { x: 225, y: 300, vx: 1800, vy: 0 });
  g.tick(); g.tick();
  assert.ok(g.ball.x < 238); assert.ok(g.ball.vx < 0); assert.equal(g.ball.bounces, 1);
  const resting = new P.Game(arena()); resting.launch(0, 60);
  Object.assign(resting.ball, { x: 100, y: 638, vx: 0, vy: 0 });
  for (let i = 0; i < 2000; i++) resting.tick();
  assert.equal(resting.state, 'fail');
  assert.equal(resting.drainEvents().filter(e => e.type === 'bounce').length, 0);
});
test('五核逐颗立即击碎，最后一颗前不结算；重置全部恢复', () => {
  const l = arena(); l.cores = [60,130,200,270,340].map(x => ({ x, y: 100, r: 18 }));
  const g = new P.Game(l); g.launch(0,60);
  for (let n = 0; n < 5; n++) {
    Object.assign(g.ball, { x: l.cores[n].x, y: 100, vx: 0, vy: 0 });
    g.tick(); assert.equal(g.cores.filter(c => c.broken).length, n + 1);
    assert.equal(g.state, n === 4 ? 'win' : 'flight');
  }
  g.reset(); assert.deepEqual(g, new P.Game(l));
});
test('四发打空后等待结算，不能重复发射', () => {
  const g = new P.Game();
  for (let i = 0; i < 4; i++) {
    assert.ok(g.launch(65, 40)); assert.equal(g.launch(65, 40), false);
    assert.notEqual(g.state, 'fail'); settle(g);
  }
  assert.equal(g.state, 'fail'); assert.equal(g.shots, 0);
  assert.equal(g.launch(0, 76), false);
});
test('最后一发球消失仍等待下落配重，碎片命中可获胜', () => {
  const g = new P.Game(); g.shots = 1;
  g.launch(65, 40); g.ball = null;
  g.damage(g.blocks.find(b => b.id === 'weak'), 30);
  g.tick(); assert.equal(g.state, 'settling');
  assert.notEqual(g.state, 'fail');
  settle(g); assert.equal(g.state, 'win');
});
test('重置恢复结构、弹药、时间和事件；固定时间步结果一致', () => {
  const g = new P.Game(); g.launch(22, 72); settle(g); g.reset();
  const fresh = new P.Game(); assert.deepEqual(g, fresh);
  const a = new P.Game(), b = new P.Game();
  a.launch(22, 72); b.launch(22, 72);
  for (let i = 0; i < 600; i++) a.advance(1 / 120);
  for (let i = 0; i < 300; i++) b.advance(1 / 60);
  assert.equal(a.state, b.state); assert.deepEqual(a.blocks, b.blocks);
});
test('touch 所有权：多指、取消、短拉、向上拉均不错误扣弹药', () => {
  const g = new P.Game(), a = new P.Aim(g);
  assert.equal(a.begin(1, 200, 565), true);
  assert.equal(a.begin(2, 200, 565), false);
  assert.equal(a.move(2, 220, 637), false);
  assert.equal(a.end(2), false);
  a.move(1, 220, 637); assert.equal(a.cancel(2), false);
  a.cancel(1); assert.equal(a.end(1), false); assert.equal(g.shots, 4);
  a.begin(3, 200, 565); a.move(3, 200, 520); assert.equal(a.end(3), false);
  a.begin(4, 200, 565); a.move(4, 200, 568); assert.equal(a.end(4), false);
  assert.equal(a.begin(5, 200, 565, false), false);
  a.begin(6, 200, 565); a.move(6, 222, 637); assert.ok(a.end(6));
  assert.equal(a.end(6), false); assert.equal(g.shots, 3);
});
test('碎块尺寸始终为正，连锁后能稳定落定', () => {
  const g = new P.Game(); g.launch(22, 72); settle(g);
  for (let i = 0; i < 2400; i++) g.tick();
  assert.ok(g.blocks.every(b => b.w > 0 && b.h > 0 && Number.isFinite(b.x) && Number.isFinite(b.y)));
  assert.ok(g.blocks.every(b => b.fixed || b.sleeping));
});
test('页面重置不叠加关卡按钮监听，取消捕获不发射', () => {
  const elements = new Map();
  const context = new Proxy({}, { get: (_, name) => name === 'createLinearGradient'
    ? () => ({ addColorStop() {} }) : () => {} });
  function element(selector) {
    if (!elements.has(selector)) {
      const handlers = new Map(), captures = new Set();
      elements.set(selector, {
        hidden: true, textContent: '', tagName: 'BUTTON', handlers,
        addEventListener(name, fn) { if (!handlers.has(name)) handlers.set(name, []); handlers.get(name).push(fn); },
        fire(name, e = {}) { for (const fn of handlers.get(name) || []) fn({ preventDefault() {}, target: this, ...e }); },
        setAttribute() {}, focus() {}, getContext: () => context,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 700 }),
        setPointerCapture: id => captures.add(id), hasPointerCapture: id => captures.has(id),
        releasePointerCapture: id => captures.delete(id),
      });
    }
    return elements.get(selector);
  }
  let resets = 0, game;
  class CountGame extends P.Game {
    constructor() { super(); game = this; }
    reset(level) { resets++; return super.reset(level); }
  }
  const document = element('document');
  document.querySelector = element;
  document.body = { prepend() {} };
  document.createElement = tag => ({ ...element(tag), append() {}, style: {}, getContext: () => new Proxy(context, {
    get: (target, name) => name === "createImageData" ? (w, h) => ({ data: new Uint8ClampedArray(w*h*4) })
      : name === "createRadialGradient" ? target.createLinearGradient : target[name],
  }) });
  document.getElementById = () => element('canvas');
  const window = element('window');
  window.matchMedia = () => ({ matches: false }); window.devicePixelRatio = 1;
  const sandbox = { document, window, innerWidth: 400, innerHeight: 700, CoreLevels: require('./levels.js'), CorePhysics: { ...P, Game: CountGame },
    localStorage: { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } },
    ResizeObserver: class { observe() {} }, requestAnimationFrame() {} };
  vm.runInNewContext(readFileSync(require.resolve('./arcade.js'), 'utf8'), sandbox);
  const level = element('[data-level-grid]');
  for (let i = 0; i < 10; i++) element('[data-restart]').fire('click');
  assert.equal(level.handlers.get('click').length, 1);
  const before = resets;
  level.fire('click', { target: { closest: () => ({ dataset: { level: '50' } }) } });
  assert.equal(resets, before + 1); assert.equal(game.level.id, 50);
  level.fire('click', { target: { closest: () => ({ dataset: { level: '1' } }) } });
  const canvas = element('canvas');
  canvas.fire('pointerdown', { pointerId: 1, clientX: 200, clientY: 565, pointerType: 'touch', isPrimary: true });
  canvas.fire('pointermove', { pointerId: 1, clientX: 222, clientY: 637 });
  canvas.fire('pointercancel', { pointerId: 1 });
  canvas.fire('pointerup', { pointerId: 1, clientX: 222, clientY: 637 });
  assert.equal(game.shots, 4);
  canvas.fire('pointerdown', { pointerId: 2, clientX: 200, clientY: 565, pointerType: 'touch', isPrimary: true });
  canvas.fire('pointermove', { pointerId: 2, clientX: 222, clientY: 637 });
  level.fire('click', { target: { closest: () => ({ dataset: { level: '34' } }) } });
  canvas.fire('pointerup', { pointerId: 2, clientX: 222, clientY: 637 });
  assert.equal(game.used, 0); assert.equal(game.level.id, 34);
  const next = element('[data-next]');
  assert.equal(next.handlers.get('click').length, 1);
  next.fire('click'); assert.equal(game.level.id, 34);
  game.state = 'win'; next.fire('click'); assert.equal(game.level.id, 35);
  next.fire('click'); assert.equal(game.level.id, 35);
  level.fire('click', { target: { closest: () => ({ dataset: { level: '50' } }) } });
  game.state = 'win'; next.fire('click'); assert.equal(game.level.id, 50);
});
test('横移屏障只拦截出膛球，扣一发并允许重试', () => {
  const g = new P.Game();
  for (let i = 0; i < 245; i++) g.tick();
  g.launch(22, 72);
  assert.equal(settle(g).filter(e => e.type === 'absorbed').length, 1);
  assert.equal(g.state, 'aim');
  assert.equal(g.shots, 3);
  assert.equal(g.blocks.find(b => b.id === 'weak').hp, 24);
  g.launch(0, 60);
  Object.assign(g.ball, { x: 100, y: 470, vy: 500 });
  g.tick();
  assert.ok(g.ball.cleared);
  Object.assign(g.ball, { x: g.shields[0].x + 20, y: 505 });
  g.tick();
  assert.ok(g.ball);
});
test('各关屏障全程留在场内，双屏障之间可通过整颗球', () => {
  for (const level of require('./levels').levels) {
    const g = new P.Game(level);
    for (let i = 0; i < 600; i++) {
      g.tick();
      for (const s of g.shields) assert.ok(s.x >= 0 && s.x + s.w <= P.WORLD.w);
      const [a, b] = g.shields;
      if (b) assert.ok(b.x - (a.x + a.w) > 24);
    }
  }
});
