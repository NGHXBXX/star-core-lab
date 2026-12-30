'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Game, WORLD, MAX_PULL } = require('./physics.js');
const { levels, themes } = require('./levels.js');
function settle(g) {
  for (let i = 0; i < 3600; i++) {
    g.tick();
    if (['aim', 'win', 'fail'].includes(g.state)) return;
  }
  assert.fail(`level ${g.level.id}: shot did not settle`);
}
function timedLaunch(g, [dx, dy, wait = 0]) {
  for (let i = 0; i < wait; i++) g.tick();
  return g.launch(dx, dy);
}
function replay(level, shots) {
  const g = new Game(level);
  for (const shot of shots) {
    assert.ok(timedLaunch(g, shot), `level ${level.id}: invalid shot`);
    settle(g);
    if (g.state === 'win') break;
  }
  return g;
}
function score(g) {
  return g.cores.filter(c => c.broken).length * 10000 +
    g.level.blocks.reduce((sum, b) => {
      if (b.fixed) return sum;
      const current = g.blocks.find(o => o.id === b.id);
      return sum + (current ? b.hp - current.hp : b.hp + 50) * (b.kind === 'weight' ? .01 : 1);
    }, 0);
}
function search(level) {
  let shots = [];
  for (let n = 0; n < level.shots; n++) {
    let best = null, bestScore = -Infinity;
    for (let power = 32; power <= 76; power += 2) {
      for (let angle = -80; angle <= 80; angle += 1) {
        const rad = angle * Math.PI / 180;
        const shot = [Number((Math.sin(rad) * power).toFixed(4)), Number((Math.cos(rad) * power).toFixed(4))];
        shot.push(level.solution[n]?.[2] || 0);
        const g = replay(level, [...shots, shot]);
        if (g.state === 'win') return [...shots, shot];
        const s = score(g);
        if (s > bestScore) { bestScore = s; best = shot; }
      }
    }
    shots.push(best);
  }
  assert.fail(`level ${level.id}: no finite-ammo solution found`);
}
test('50 configurations: bounds, unique structures, themes and static stability', () => {
  assert.equal(levels.length, 50); assert.equal(themes.length, 10);
  assert.equal(new Set(levels.map(l => JSON.stringify([l.blocks, l.cores]))).size, 50);
  for (const l of levels) {
    assert.ok(l.shots >= 1 && l.shots <= 7);
    assert.ok(l.cores.length >= 1 && l.cores.length <= 5);
    assert.equal(new Set(l.blocks.map(b => b.id)).size, l.blocks.length);
    for (const b of l.blocks) {
      assert.ok(b.w > 0 && b.h > 0 && b.x >= 0 && b.y >= 0 && b.x + b.w <= WORLD.w && b.y + b.h <= WORLD.ground, `${l.id}: ${b.id}`);
      assert.ok(b.hp > 0);
    }
    for (const c of l.cores) assert.ok(c.r > 0 && c.x - c.r >= 0 && c.x + c.r <= WORLD.w && c.y - c.r >= 0 && c.y + c.r <= WORLD.ground);
    const g = new Game(l), initial = g.blocks.map(b => [b.id, b.x, b.y]);
    for (let i = 0; i < 7200; i++) g.tick();
    assert.equal(g.state, 'aim', `level ${l.id} auto won`);
    assert.deepEqual(g.blocks.map(b => [b.id, b.x, b.y]), initial, `level ${l.id} collapsed`);
    assert.ok(g.cores.every(c => !c.broken));
  }
});
test('bank routes are physical: opening single banks and later five/six-impact trajectories', () => {
  for (const id of [2,3,4,5,7,10,11,16,18,24,29,41,49]) {
    const l = levels[id - 1], g = new Game(l);
    timedLaunch(g, l.solution[0]);
    let impacts = 0;
    for (let t = 0; t < 2000; t++) {
      g.tick();
      impacts += g.drainEvents().filter(e => e.type === 'bounce').length;
      if (['aim', 'win', 'fail'].includes(g.state)) break;
    }
    assert.equal(g.state, 'win', `bank route ${id}`);
    assert.ok(impacts === (id <= 5 ? 1 : id === 7 || id === 10 ? 5 : 6), `bank count ${id}: ${impacts}`);
  }
});
for (const level of levels) {
  test(`level ${level.id}: real launches, finite ammo, recorded physical solution`, () => {
    const solution = process.env.SEARCH_SOLUTIONS ? search(level) : level.solution;
    assert.ok(solution.length > 0 && solution.length <= level.shots);
    for (const [dx, dy] of solution) assert.ok(Math.hypot(dx, dy) <= MAX_PULL + .001);
    const g = replay(level, solution);
    assert.equal(g.state, 'win');
    assert.ok(g.cores.every(c => c.broken));
    if (process.env.SEARCH_SOLUTIONS) console.log(`SOLUTION ${level.id} ${JSON.stringify(solution)}`);
  });
}
for (const id of [14, 27, 34, 39, 42, 47, 50]) {
  test(`hard regression ${id}: partial cores do not finish; reset replays identically`, () => {
    const l = levels[id - 1], g = new Game(l);
    // These maps now have bank-shot shortcuts; retain a real partial-hit shot
    // rather than assuming the optimal recorded solution must take two shots.
    const first = l.partial || l.solution[0];
    assert.ok(timedLaunch(g, first)); settle(g);
    assert.notEqual(g.state, 'win');
    assert.ok(g.cores.some(c => c.broken), 'partial shot must really break a core');
    assert.ok(g.cores.some(c => !c.broken));
    const initial = new Game(l);
    g.reset();
    assert.deepEqual(g, initial);
    const a = replay(l, l.solution), b = replay(l, l.solution);
    assert.equal(a.state, 'win');
    assert.deepEqual(a.blocks, b.blocks);
  });
}
module.exports = { replay, settle };
