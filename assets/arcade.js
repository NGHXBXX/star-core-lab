(() => {
  'use strict';

  const canvas = document.getElementById('arcade-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const WORLD = { w: 1200, h: 675, ground: 610, slingX: 150, slingY: 510 };
  const BALL_RADIUS = 14;
  const MAX_PULL = 110;
  const LAUNCH_POWER = 0.26;
  const STORAGE_KEY = 'hilbert-star-core-progress-v1';

  const S = (x, y, w, h, extra = {}) => ({ x, y, w, h, ...extra });
  const T = (x, y, extra = {}) => ({ x, y, r: 30, visible: true, fake: false, ...extra });
  const D = (x, y, extra = {}) => ({ x, y, r: 26, visible: true, fake: true, ...extra });
  const P = (ax, ay, bx, by, r = 27) => ({ a: { x: ax, y: ay, r }, b: { x: bx, y: by, r } });
  const M = (x, y, r, strength) => ({ x, y, r, strength });
  const TR = (x, y, w, h) => ({ x, y, w, h });
  const L = (id, name, hint, opts = {}) => ({
    id,
    name,
    hint,
    style: 'cosmic',
    shots: 3,
    gravity: 0.55,
    wind: [0, 0],
    target: T(900, 260),
    decoys: [],
    blocks: [],
    portals: [],
    magnets: [],
    trampolines: [],
    switches: [],
    reveal: null,
    bulletTime: false,
    ...opts,
  });

  const LEVELS = [
    L(1, '第一枪', '星核在木墙后面。球弹力小，抬高一点，让它越过墙。', {
      style: 'cosmic',
      target: T(930, 250),
      blocks: [
        S(760, 360, 28, 250),
        S(820, 520, 220, 24),
        S(700, 450, 80, 18),
      ],
    }),

    L(2, '让子弹飞', '飞行中按「念头」：慢镜头 + 拐弯。', {
      style: 'vhs',
      bulletTime: true,
      target: T(980, 210),
      blocks: [
        S(760, 380, 26, 230),
        S(820, 300, 180, 20),
      ],
    }),

    L(3, '仿制品', '这是假的。打中「验真节点」，真星核才会现身。', {
      style: 'zoo',
      target: T(940, 240, { visible: false }),
      decoys: [
        D(940, 320, { label: '仿制品', clue: '这是假的。真品被锁住了，去打验真节点。' }),
      ],
      switches: [
        S(640, 430, 56, 56, { kind: 'switch', label: '验真' }),
      ],
      reveal: { type: 'switch', count: 1, hint: '打中验真节点，真星核才会现身' },
      blocks: [
        S(800, 500, 160, 22),
        S(900, 430, 120, 20),
      ],
    }),

    L(4, '三选一', '三个星核，只有一个是真的。打碎假的，它会给你一句线索。', {
      style: 'wuxia',
      slots: [T(820, 300), T(960, 300), T(1100, 300)],
      visible: true,
      blocks: [
        S(790, 500, 80, 20),
        S(930, 500, 80, 20),
        S(1070, 500, 80, 20),
      ],
    }),

    L(5, '#REF!', '#REF! 不是星核。打中「修复公式」节点，真值才会出现。', {
      style: 'excel',
      target: T(880, 240, { visible: false }),
      decoys: [
        D(880, 320, { label: '#REF!', clue: '#REF! 不是星核。修复公式。' }),
      ],
      switches: [
        S(760, 450, 56, 56, { kind: 'switch', label: '修复公式' }),
      ],
      reveal: { type: 'switch', count: 1, hint: '打中「修复公式」节点，真星核才会出现' },
      blocks: [
        S(840, 500, 200, 22),
      ],
    }),
  ];

  const els = {
    levelNum: document.querySelector('[data-level-num]'),
    levelName: document.querySelector('[data-level-name]'),
    shots: document.querySelector('[data-shots]'),
    status: document.querySelector('[data-status]'),
    hint: document.querySelector('[data-hint]'),
    progressCount: document.querySelector('[data-progress-count]'),
    completedCount: document.querySelector('[data-completed-count]'),
    overlay: document.querySelector('[data-overlay]'),
    overlayKicker: document.querySelector('[data-overlay-kicker]'),
    overlayTitle: document.querySelector('[data-overlay-title]'),
    overlayText: document.querySelector('[data-overlay-text]'),
    overlayMain: document.querySelector('[data-overlay-main]'),
    overlayRetry: document.querySelector('[data-overlay-retry]'),
    levelModal: document.querySelector('[data-level-modal]'),
    levelGrid: document.querySelector('[data-level-grid]'),
    openLevels: document.querySelector('[data-open-levels]'),
    closeLevels: document.querySelector('[data-close-levels]'),
    restart: document.querySelector('[data-restart]'),
    prev: document.querySelector('[data-prev]'),
    next: document.querySelector('[data-next]'),
    idea: document.querySelector('[data-idea]'),
  };

  let currentIndex = 0;
  let level = LEVELS[0];
  let levelTime = 0;
  let shots = 3;
  let woodHits = 0;
  let switchHits = 0;
  let ideaUsed = false;
  let slowFrames = 0;
  let state = 'aim';
  let ball = null;
  let dragging = false;
  let dragPoint = null;
  let portalCooldown = 0;
  let betweenTimer = 0;
  let settleFrames = 0;
  let shotTime = 0;
  let trail = [];
  let particles = [];
  let stars = [];
  let completed = new Set();
  let rafId = 0;
  let lastTime = 0;
  let canvasW = 0;
  let canvasH = 0;
  let scale = 1;
  let DPR = 1;

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    completed = new Set(Array.isArray(saved) ? saved.filter((n) => Number.isInteger(n)) : []);
  } catch (error) {
    completed = new Set();
  }

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const random = (min, max) => min + Math.random() * (max - min);
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

  function setStatus(text) {
    if (els.status) els.status.textContent = text;
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...completed].sort((a, b) => a - b)));
    } catch (error) {
      /* ignore storage failures */
    }
  }

  function updateProgressText() {
    if (els.progressCount) els.progressCount.textContent = String(completed.size);
    if (els.completedCount) els.completedCount.textContent = String(completed.size);
  }

  function updateHUD() {
    if (els.levelNum) els.levelNum.textContent = String(level.id).padStart(2, '0');
    if (els.levelName) els.levelName.textContent = level.name;
    if (els.shots) els.shots.textContent = String(shots);
    if (els.hint) updateHint();
    updateProgressText();
  }

  function updateHint() {
    if (!els.hint) return;
    let text = level.hint;
    if (level.reveal && switchHits < level.reveal.count) {
      text += ` · 验真 ${switchHits}/${level.reveal.count}`;
    }
    els.hint.textContent = text;
  }

  function applyMotion() {
    const t = levelTime;
    for (const block of level.blocks) {
      if (!block.move || !block.sleeping) continue;
      const move = block.move;
      const offset = Math.sin(t * move.speed + (move.phase || 0)) * move.amp;
      if (move.axis === 'x') block.x = block.baseX + offset;
      else block.y = block.baseY + offset;
    }
    if (level.target.move) {
      const move = level.target.move;
      const offset = Math.sin(t * move.speed + (move.phase || 0)) * move.amp;
      if (move.axis === 'x') level.target.x = level.target.baseX + offset;
      else level.target.y = level.target.baseY + offset;
    }
  }

  function hydrateLevel() {
    level = JSON.parse(JSON.stringify(LEVELS[currentIndex]));
    levelTime = 0;
    shots = level.shots;
    state = 'aim';
    dragging = false;
    portalCooldown = 0;
    betweenTimer = 0;
    settleFrames = 0;
    shotTime = 0;
    trail = [];
    particles = [];
    switchHits = 0;
    ideaUsed = false;
    slowFrames = 0;
    level.decoys = level.decoys || [];
    level.switches = level.switches || [];
    level.reveal = level.reveal || null;

    if (level.slots && level.slots.length) {
      const slots = level.slots.map((slot) => ({ ...slot }));
      const realIndex = Math.floor(Math.random() * slots.length);
      if (slots.length === 3) {
        const clues =
          realIndex === 0
            ? ['真品不在中间。', '真品在最左边。']
            : realIndex === 1
              ? ['真品不在两边。', '真品在中间。']
              : ['真品不在中间。', '真品在最右边。'];
        level.target = { ...slots[realIndex], fake: false, visible: true };
        level.decoys = slots
          .filter((_, index) => index !== realIndex)
          .map((slot, index) => ({
            ...slot,
            fake: true,
            visible: true,
            label: '仿制品',
            clue: clues[index] || '真品不在你打的地方。',
          }));
      } else {
        level.target = { ...slots[realIndex], fake: false, visible: !level.hidden };
      }
    }

    level.target = level.target || T(900, 260);
    level.target.fake = false;
    level.target.visible = level.target.visible !== false;
    level.decoys = level.decoys.map((decoy) => ({ ...decoy, fake: true, visible: true }));

    for (const block of level.blocks) {
      block.baseX = block.baseX ?? block.x;
      block.baseY = block.baseY ?? block.y;
      block.wood = block.kind !== 'breakable' && block.kind !== 'switch';
      block.sleeping = true;
      block.vx = 0;
      block.vy = 0;
    }
    for (const sw of level.switches) {
      level.blocks.push({ ...sw, kind: 'switch', wood: false, fixed: true, sleeping: false, vx: 0, vy: 0 });
    }

    level.target.baseX = level.target.x;
    level.target.baseY = level.target.y;
    document.body.dataset.style = level.style || 'cosmic';
    if (els.idea) {
      els.idea.hidden = !level.bulletTime;
      els.idea.disabled = false;
    }

    resetBall();
    updateHUD();
    hideOverlay();
    drawLevelGrid();
  }

  function resetBall() {
    ball = {
      x: WORLD.slingX,
      y: WORLD.slingY,
      vx: 0,
      vy: 0,
      r: BALL_RADIUS,
    };
    state = 'aim';
    woodHits = 0;
    ideaUsed = false;
    slowFrames = 0;
    settleFrames = 0;
    shotTime = 0;
    portalCooldown = 0;
    trail = [];
    setStatus('拖动核心：球弹力小，找结构');
    updateHUD();
  }

  function loadLevel(index, announce = false) {
    currentIndex = clamp(index, 0, LEVELS.length - 1);
    hydrateLevel();
    if (announce) setStatus(`进入第 ${level.id} 关`);
  }

  function showOverlay(kind) {
    if (!els.overlay) return;
    els.overlay.hidden = false;
    if (kind === 'win') {
      els.overlayKicker.textContent = 'LEVEL CLEAR';
      els.overlayTitle.textContent = '星核击碎';
      els.overlayText.textContent =
        currentIndex === LEVELS.length - 1
          ? '五关试玩完成。真假星核都见过了。'
          : '这一关过了。下一关换个风格。';
      els.overlayMain.textContent = currentIndex === LEVELS.length - 1 ? '回到关卡选择' : '下一关';
      els.overlayMain.dataset.action = currentIndex === LEVELS.length - 1 ? 'levels' : 'next';
    } else {
      els.overlayKicker.textContent = 'OUT OF CORES';
      els.overlayTitle.textContent = '核心用完了';
      els.overlayText.textContent = '换个角度，或者再试一次。所有关卡都可以重来。';
      els.overlayMain.textContent = '再试一次';
      els.overlayMain.dataset.action = 'retry';
    }
    if (els.overlayRetry) els.overlayRetry.hidden = kind === 'fail';
  }

  function hideOverlay() {
    if (els.overlay) els.overlay.hidden = true;
  }

  function winLevel() {
    if (state === 'win') return;
    state = 'win';
    completed.add(level.id);
    saveProgress();
    updateProgressText();
    setStatus('命中星核 ✦');
    spawnBurst(level.target.x, level.target.y, '#ffd166', 28);
    drawLevelGrid();
    showOverlay('win');
  }

  function failLevel() {
    if (state === 'fail' || state === 'win') return;
    state = 'fail';
    setStatus('没有核心了');
    showOverlay('fail');
  }

  function missShot() {
    if (state !== 'fly') return;
    state = 'between';
    betweenTimer = 38;
    setStatus(shots > 0 ? '没打中，准备下一发…' : '没打中…');
  }

  function nextShot() {
    if (shots <= 0) {
      failLevel();
      return;
    }
    resetBall();
  }

  function launch() {
    const pull = dist(ball.x, ball.y, WORLD.slingX, WORLD.slingY);
    if (pull < 8 || state !== 'aim') return false;
    ball.vx = (WORLD.slingX - ball.x) * LAUNCH_POWER;
    ball.vy = (WORLD.slingY - ball.y) * LAUNCH_POWER;
    shots -= 1;
    woodHits = 0;
    ideaUsed = false;
    slowFrames = 0;
    if (els.idea) els.idea.disabled = false;
    state = 'fly';
    shotTime = 0;
    settleFrames = 0;
    trail = [];
    updateHUD();
    setStatus('飞行中…');
    return true;
  }

  function spawnBurst(x, y, color, count = 12) {
    for (let i = 0; i < count; i += 1) {
      const angle = random(0, Math.PI * 2);
      const speed = random(1.2, 6.5);
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: random(22, 52),
        maxLife: 52,
        color,
        size: random(1.2, 3.4),
      });
    }
  }

  function circleBlockCollision(block) {
    const closestX = clamp(ball.x, block.x, block.x + block.w);
    const closestY = clamp(ball.y, block.y, block.y + block.h);
    const dx = ball.x - closestX;
    const dy = ball.y - closestY;
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq > ball.r * ball.r) return false;

    let distance = Math.sqrt(distanceSq);
    let nx = 0;
    let ny = -1;
    if (distance > 0.0001) {
      nx = dx / distance;
      ny = dy / distance;
    } else {
      distance = 0.0001;
    }

    const speed = Math.hypot(ball.vx, ball.vy);
    if (block.kind === 'switch') {
      hitSwitch(block);
      return true;
    }
    if (block.kind === 'breakable' && speed > 2.2) {
      const index = level.blocks.indexOf(block);
      if (index >= 0) level.blocks.splice(index, 1);
      spawnBurst(
        block.x + block.w / 2,
        block.y + block.h / 2,
        'rgba(170, 225, 255, 0.85)',
        20
      );
      setStatus('玻璃碎了，找木头');
      return true;
    }

    const overlap = ball.r - distance;
    ball.x += nx * overlap;
    ball.y += ny * overlap;
    const normalVelocity = ball.vx * nx + ball.vy * ny;
    if (normalVelocity < 0) {
      ball.vx -= normalVelocity * 0.55 * nx;
      ball.vy -= normalVelocity * 0.55 * ny;
    }
    ball.vx *= 0.82;
    ball.vy *= 0.82;

    if (block.wood) {
      block.sleeping = false;
      if (!block.verticalOnly) block.vx += nx * 0.55;
      block.vy += ny * 0.3;
      spawnBurst(ball.x, ball.y, 'rgba(255, 205, 140, 0.7)', 7);
      setStatus('打中木头，触发连锁');
    }
    return true;
  }

  function checkBlocks() {
    for (let i = level.blocks.length - 1; i >= 0; i -= 1) {
      circleBlockCollision(level.blocks[i]);
    }
  }

  function checkTrampolines() {
    for (const trampoline of level.trampolines) {
      if (ball.vy <= 0) continue;
      if (ball.x + ball.r < trampoline.x || ball.x - ball.r > trampoline.x + trampoline.w) continue;
      if (ball.y + ball.r < trampoline.y || ball.y - ball.r > trampoline.y + trampoline.h) continue;
      if (ball.y < trampoline.y + trampoline.h * 0.5) {
        ball.y = trampoline.y - ball.r;
        ball.vy = -Math.max(8, Math.abs(ball.vy) * 1.28);
        ball.vx *= 0.92;
        setStatus('弹床把你弹起来了');
        spawnBurst(ball.x, ball.y + ball.r, 'rgba(130, 235, 255, 0.8)', 8);
      }
    }
  }

  function checkPortals() {
    if (portalCooldown > 0) return;
    for (const portal of level.portals) {
      for (const entry of [portal.a, portal.b]) {
        const destination = entry === portal.a ? portal.b : portal.a;
        if (dist(ball.x, ball.y, entry.x, entry.y) <= entry.r + ball.r * 0.35) {
          ball.x = destination.x;
          ball.y = destination.y;
          portalCooldown = 24;
          setStatus('折跃完成');
          spawnBurst(destination.x, destination.y, 'rgba(195, 145, 255, 0.9)', 16);
          return;
        }
      }
    }
  }

  function checkTarget() {
    if (level.target.visible) {
      const dx = ball.x - level.target.x;
      const dy = ball.y - level.target.y;
      const radius = ball.r + level.target.r;
      if (dx * dx + dy * dy <= radius * radius) {
        winLevel();
        return;
      }
    }
    for (let index = level.decoys.length - 1; index >= 0; index -= 1) {
      const decoy = level.decoys[index];
      if (!decoy.visible) continue;
      const dx = ball.x - decoy.x;
      const dy = ball.y - decoy.y;
      const radius = ball.r + decoy.r;
      if (dx * dx + dy * dy <= radius * radius) {
        shatterDecoy(index);
        return;
      }
    }
  }

  function shatterDecoy(index) {
    const decoy = level.decoys.splice(index, 1)[0];
    if (!decoy) return;
    spawnBurst(decoy.x, decoy.y, 'rgba(190, 120, 255, 0.85)', 22);
    setStatus(decoy.clue || '这是假的。');
    if (level.reveal && level.reveal.type === 'decoy') {
      switchHits += 1;
      updateHint();
      if (switchHits >= level.reveal.count) revealTarget();
    }
  }

  function revealTarget() {
    if (level.target.visible) return;
    level.target.visible = true;
    setStatus('真星核出现了 ✦');
    spawnBurst(level.target.x, level.target.y, '#ffd166', 28);
    updateHint();
  }

  function hitSwitch(block) {
    const index = level.blocks.indexOf(block);
    if (index >= 0) level.blocks.splice(index, 1);
    switchHits += 1;
    spawnBurst(block.x + block.w / 2, block.y + block.h / 2, '#8be28b', 18);
    setStatus(
      level.reveal && switchHits >= level.reveal.count
        ? '验真完成，真星核出现了'
        : `验真节点 ${switchHits}/${level.reveal ? level.reveal.count : 1}`
    );
    updateHint();
    if (level.reveal && switchHits >= level.reveal.count) revealTarget();
  }

  function bounceGround() {
    if (ball.y + ball.r <= WORLD.ground) return;
    ball.y = WORLD.ground - ball.r;
    if (ball.vy > 0) ball.vy *= -0.07;
    ball.vx *= 0.82;
    if (Math.abs(ball.vy) < 0.75) ball.vy = 0;
  }

  function wakeAllWood() {
    for (const block of level.blocks) {
      if (block.wood) block.sleeping = false;
    }
  }

  function blockHitsTarget(block) {
    if (!level.target.visible) return false;
    if (Math.hypot(block.vx, block.vy) < 1.2) return false;
    const closestX = clamp(level.target.x, block.x, block.x + block.w);
    const closestY = clamp(level.target.y, block.y, block.y + block.h);
    const dx = level.target.x - closestX;
    const dy = level.target.y - closestY;
    return dx * dx + dy * dy <= level.target.r * level.target.r;
  }

  function blockSupported(block) {
    const bottom = block.y + block.h;
    if (bottom >= WORLD.ground - 0.6) return true;
    for (const other of level.blocks) {
      if (other === block) continue;
      if (
        Math.abs(other.y - bottom) <= 4 &&
        block.x < other.x + other.w &&
        block.x + block.w > other.x
      ) {
        return true;
      }
    }
    return false;
  }

  function updateBlocks(dt) {
    if (state === 'win' || state === 'fail') return;

    for (const block of level.blocks) {
      if (block.fixed) continue;
      if (block.sleeping && !blockSupported(block)) block.sleeping = false;
    }

    const awake = [];
    for (const block of level.blocks) {
      if (block.fixed || block.sleeping) continue;
      block.vy += level.gravity * 0.85 * dt;
      if (!block.verticalOnly) block.x += block.vx * dt;
      block.y += block.vy * dt;

      if (block.y + block.h > WORLD.ground) {
        block.y = WORLD.ground - block.h;
        if (block.vy > 0) block.vy *= -0.5;
        block.vx *= 0.72;
        if (Math.abs(block.vy) < 0.5) block.vy = 0;
      }
      if (block.x < 0) {
        block.x = 0;
        if (block.vx < 0) block.vx *= -0.5;
      }
      if (block.x + block.w > WORLD.w) {
        block.x = WORLD.w - block.w;
        if (block.vx > 0) block.vx *= -0.5;
      }

      if (blockHitsTarget(block)) {
        winLevel();
        return;
      }
      awake.push(block);
    }

    for (let i = 0; i < awake.length; i += 1) {
      for (let j = i + 1; j < awake.length; j += 1) {
        const a = awake[i];
        const b = awake[j];
        if (a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y) continue;
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (overlapX < overlapY) {
          const push = overlapX / 2;
          if (a.x < b.x) {
            a.x -= push;
            b.x += push;
          } else {
            a.x += push;
            b.x -= push;
          }
          const swap = a.vx;
          a.vx = b.vx * 0.85;
          b.vx = swap * 0.85;
        } else {
          const push = overlapY / 2;
          if (a.y < b.y) {
            a.y -= push;
            b.y += push;
          } else {
            a.y += push;
            b.y -= push;
          }
          const swap = a.vy;
          a.vy = b.vy * 0.85;
          b.vy = swap * 0.85;
        }
      }
    }

  }

  function updatePhysics(dt) {
    levelTime += dt / 60;
    applyMotion();
    for (const particle of particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 0.05 * dt;
      particle.life -= dt;
    }
    particles = particles.filter((particle) => particle.life > 0);
    updateBlocks(dt);
    if (state === 'win' || state === 'fail') return;

    if (state === 'between') {
      betweenTimer -= dt;
      if (betweenTimer <= 0) nextShot();
      return;
    }
    if (state !== 'fly') return;

    if (portalCooldown > 0) portalCooldown -= dt;
    shotTime += dt;

    ball.vy += level.gravity * dt;
    ball.vx += level.wind[0] * dt;
    ball.vy += level.wind[1] * dt;

    for (const magnet of level.magnets) {
      const dx = magnet.x - ball.x;
      const dy = magnet.y - ball.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 1 && distance < magnet.r) {
        const force = magnet.strength * (1 - distance / magnet.r);
        ball.vx += (dx / distance) * force * dt;
        ball.vy += (dy / distance) * force * dt;
      }
    }

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    trail.push({ x: ball.x, y: ball.y, life: 24 });
    if (trail.length > 32) trail.shift();
    for (const point of trail) point.life -= dt;

    checkPortals();
    checkBlocks();
    checkTarget();
    if (state !== 'fly') return;
    checkTrampolines();
    bounceGround();

    const speed = Math.hypot(ball.vx, ball.vy);
    const grounded = Math.abs(ball.y + ball.r - WORLD.ground) < 1.2 && speed < 1.2;
    if (grounded) settleFrames += dt;
    else settleFrames = 0;

    if (
      settleFrames > 30 ||
      shotTime > 620 ||
      ball.x < -100 ||
      ball.x > WORLD.w + 100 ||
      ball.y > WORLD.h + 120
    ) {
      missShot();
    }
  }

  function setDrag(point) {
    const dx = point.x - WORLD.slingX;
    const dy = point.y - WORLD.slingY;
    const length = Math.hypot(dx, dy) || 1;
    const ratio = Math.min(1, MAX_PULL / length);
    ball.x = WORLD.slingX + dx * ratio;
    ball.y = WORLD.slingY + dy * ratio;
  }

  function toWorld(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * WORLD.w,
      y: ((event.clientY - rect.top) / rect.height) * WORLD.h,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (state !== 'aim') return;
    const point = toWorld(event);
    if (point.x > WORLD.w * 0.62) return;
    dragging = true;
    setDrag(point);
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    setDrag(toWorld(event));
    event.preventDefault();
  });

  function endDrag(event) {
    if (!dragging) return;
    dragging = false;
    const launched = launch();
    if (!launched) resetBall();
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    event.preventDefault();
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', (event) => {
    if (!dragging) return;
    dragging = false;
    resetBall();
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  });

  function drawTrajectory() {
    if (!dragging || state !== 'aim') return;
    const pull = dist(ball.x, ball.y, WORLD.slingX, WORLD.slingY);
    if (pull < 8) return;
    const vx = (WORLD.slingX - ball.x) * LAUNCH_POWER;
    const vy = (WORLD.slingY - ball.y) * LAUNCH_POWER;
    ctx.save();
    for (let i = 1; i <= 34; i += 1) {
      const t = i * 1.8;
      const x = ball.x + vx * t;
      const y = ball.y + vy * t + 0.5 * level.gravity * t * t + 0.5 * level.wind[1] * t * t;
      if (x > WORLD.w + 20 || y > WORLD.ground) break;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.1, 3.2 - i * 0.055), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(185, 225, 255, ${0.4 - i * 0.01})`;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBackground() {
    ctx.clearRect(0, 0, WORLD.w, WORLD.h);
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD.h);
    sky.addColorStop(0, 'rgba(9, 15, 34, 0)');
    sky.addColorStop(0.7, 'rgba(7, 11, 26, 0.45)');
    sky.addColorStop(1, 'rgba(3, 6, 15, 0.9)');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD.w, WORLD.h);

    for (const star of stars) {
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(190, 212, 255, ${star.a})`;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(0, WORLD.ground);
    ctx.lineTo(WORLD.w, WORLD.ground);
    ctx.strokeStyle = 'rgba(155, 185, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (level.wind[0] !== 0 || level.wind[1] !== 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 220, 255, 0.2)';
      ctx.fillStyle = 'rgba(130, 220, 255, 0.2)';
      ctx.lineWidth = 1;
      const direction = level.wind[0] >= 0 ? 1 : -1;
      for (let y = 90; y < WORLD.ground; y += 92) {
        const start = direction > 0 ? 60 : WORLD.w - 150;
        ctx.beginPath();
        ctx.moveTo(start, y);
        ctx.lineTo(start + 52 * direction, y);
        ctx.lineTo(start + 43 * direction, y - 6);
        ctx.moveTo(start + 52 * direction, y);
        ctx.lineTo(start + 43 * direction, y + 6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawMagnets() {
    for (const magnet of level.magnets) {
      const pulse = 1 + Math.sin(levelTime * 2.2) * 0.04;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(magnet.x, magnet.y, magnet.r * (0.4 + i * 0.26) * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(180, 130, 255, ${0.25 - i * 0.05})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(magnet.x, magnet.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(210, 170, 255, 0.8)';
      ctx.fill();
    }
  }

  function drawPortals() {
    for (const portal of level.portals) {
      for (const [index, end] of [portal.a, portal.b].entries()) {
        ctx.beginPath();
        ctx.arc(end.x, end.y, end.r, 0, Math.PI * 2);
        ctx.strokeStyle = index === 0 ? 'rgba(110, 235, 255, 0.7)' : 'rgba(230, 135, 255, 0.7)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(end.x, end.y, end.r * 0.62, 0, Math.PI * 2);
        ctx.fillStyle = index === 0 ? 'rgba(70, 200, 255, 0.08)' : 'rgba(220, 100, 255, 0.08)';
        ctx.fill();
        ctx.font = '10px monospace';
        ctx.fillStyle = index === 0 ? 'rgba(140, 240, 255, 0.7)' : 'rgba(240, 160, 255, 0.7)';
        ctx.textAlign = 'center';
        ctx.fillText(index === 0 ? 'A' : 'B', end.x, end.y - end.r - 8);
      }
    }
  }

  function drawTrampolines() {
    for (const trampoline of level.trampolines) {
      ctx.save();
      ctx.fillStyle = 'rgba(80, 220, 255, 0.18)';
      ctx.strokeStyle = 'rgba(120, 235, 255, 0.7)';
      ctx.lineWidth = 2;
      const r = 6;
      const { x, y, w, h } = trampoline;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(190, 250, 255, 0.75)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i += 1) {
        const cx = x + w * (0.3 + i * 0.2);
        ctx.beginPath();
        ctx.moveTo(cx - 7, y + h * 0.62);
        ctx.lineTo(cx, y + h * 0.3);
        ctx.lineTo(cx + 7, y + h * 0.62);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawBlocks() {
    for (const block of level.blocks) {
      if (block.kind === 'switch') {
        ctx.save();
        ctx.shadowColor = 'rgba(130, 255, 170, 0.7)';
        ctx.shadowBlur = 14;
        ctx.fillStyle = 'rgba(90, 220, 130, 0.32)';
        ctx.strokeStyle = 'rgba(160, 255, 190, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.fillRect(block.x, block.y, block.w, block.h);
        ctx.strokeRect(block.x, block.y, block.w, block.h);
        ctx.shadowBlur = 0;
        ctx.font = '10px "SF Mono", Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(210, 255, 220, 0.9)';
        ctx.fillText(block.label || '验真', block.x + block.w / 2, block.y - 7);
        ctx.restore();
        continue;
      }
      const breakable = block.kind === 'breakable';
      const wood = Boolean(block.wood);
      const moving = Boolean(block.move);
      ctx.save();
      if (breakable) {
        ctx.fillStyle = 'rgba(120, 205, 255, 0.13)';
        ctx.strokeStyle = 'rgba(160, 230, 255, 0.75)';
        ctx.setLineDash([5, 4]);
      } else if (wood) {
        const gradient = ctx.createLinearGradient(block.x, block.y, block.x, block.y + block.h);
        gradient.addColorStop(0, block.cover ? 'rgba(238, 190, 126, 0.55)' : 'rgba(195, 146, 88, 0.42)');
        gradient.addColorStop(1, 'rgba(112, 76, 46, 0.4)');
        ctx.fillStyle = gradient;
        ctx.strokeStyle = 'rgba(250, 211, 156, 0.62)';
      } else {
        ctx.fillStyle = 'rgba(126, 106, 205, 0.3)';
        ctx.strokeStyle = 'rgba(185, 165, 255, 0.45)';
      }
      ctx.lineWidth = 1.4;
      ctx.fillRect(block.x, block.y, block.w, block.h);
      ctx.strokeRect(block.x, block.y, block.w, block.h);
      if (wood) {
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255, 226, 180, 0.2)';
        ctx.lineWidth = 1;
        for (let x = block.x + 18; x < block.x + block.w - 10; x += 34) {
          ctx.beginPath();
          ctx.moveTo(x, block.y + 4);
          ctx.lineTo(x + 8, block.y + block.h - 4);
          ctx.stroke();
        }
      }
      if (moving) {
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(210, 190, 255, 0.65)';
        ctx.beginPath();
        ctx.moveTo(block.x + block.w / 2 - 7, block.y + block.h / 2);
        ctx.lineTo(block.x + block.w / 2 + 7, block.y + block.h / 2);
        ctx.moveTo(block.x + block.w / 2 - 2, block.y + block.h / 2 - 5);
        ctx.lineTo(block.x + block.w / 2 + 7, block.y + block.h / 2);
        ctx.lineTo(block.x + block.w / 2 - 2, block.y + block.h / 2 + 5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawTarget() {
    if (!level.target.visible) return;
    const target = level.target;
    const pulse = 1 + Math.sin(levelTime * 3.2) * 0.06;
    const r = target.r * pulse;

    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.rotate(levelTime * 0.8);
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 24;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const pointRadius = i % 2 === 0 ? r : r * 0.44;
      const px = Math.cos(angle) * pointRadius;
      const py = Math.sin(angle) * pointRadius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    gradient.addColorStop(0, '#fff7d6');
    gradient.addColorStop(0.45, '#ffd166');
    gradient.addColorStop(1, 'rgba(255, 169, 64, 0.18)');
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 245, 200, 0.78)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(target.x, target.y, r * 2.7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 190, 90, 0.04)';
    ctx.fill();
  }

  function drawDecoys() {
    for (const decoy of level.decoys) {
      if (!decoy.visible) continue;
      const r = decoy.r;
      ctx.save();
      ctx.translate(decoy.x, decoy.y);
      ctx.rotate(Math.sin(levelTime * 1.8) * 0.08);
      ctx.shadowColor = 'rgba(200, 110, 255, 0.8)';
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(120, 60, 180, 0.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(215, 150, 255, 0.85)';
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.2);
      ctx.lineTo(r * 0.5, r * 0.2);
      ctx.moveTo(-r * 0.3, r * 0.5);
      ctx.lineTo(r * 0.3, -r * 0.5);
      ctx.strokeStyle = 'rgba(255, 170, 255, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.font = '11px "SF Mono", Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(230, 180, 255, 0.85)';
      ctx.fillText(decoy.label || '仿制品', decoy.x, decoy.y - r - 12);
      ctx.restore();
    }
  }

  function drawSling() {
    ctx.save();
    ctx.strokeStyle = 'rgba(195, 210, 255, 0.3)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(WORLD.slingX - 16, WORLD.ground);
    ctx.lineTo(WORLD.slingX - 6, WORLD.slingY);
    ctx.moveTo(WORLD.slingX + 16, WORLD.ground);
    ctx.lineTo(WORLD.slingX + 6, WORLD.slingY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(WORLD.slingX - 9, WORLD.slingY);
    ctx.lineTo(ball.x - ball.r * 0.45, ball.y);
    ctx.moveTo(WORLD.slingX + 9, WORLD.slingY);
    ctx.lineTo(ball.x + ball.r * 0.45, ball.y);
    ctx.strokeStyle = 'rgba(205, 220, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(WORLD.slingX, WORLD.slingY, MAX_PULL + 7, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(160, 190, 255, 0.07)';
    ctx.setLineDash([3, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawBall() {
    for (const point of trail) {
      if (point.life <= 0) continue;
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.max(1, (point.life / 24) * 6), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(120, 220, 255, ${Math.max(0, point.life / 24) * 0.2})`;
      ctx.fill();
    }

    ctx.save();
    ctx.shadowColor = '#8ee7ff';
    ctx.shadowBlur = 24;
    const gradient = ctx.createRadialGradient(
      ball.x - ball.r * 0.35,
      ball.y - ball.r * 0.35,
      1,
      ball.x,
      ball.y,
      ball.r
    );
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.4, '#a9ecff');
    gradient.addColorStop(1, '#5178ff');
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles() {
    for (const particle of particles) {
      const alpha = Math.max(0, particle.life / particle.maxLife);
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fillStyle = particle.color.replace(/[\d.]+\)$/, `${alpha})`);
      ctx.fill();
    }
  }

  function draw() {
    if (!canvasW || !canvasH) return;
    drawBackground();
    drawMagnets();
    drawPortals();
    drawTrampolines();
    drawBlocks();
    drawTarget();
    drawDecoys();
    drawTrajectory();
    drawSling();
    drawBall();
    drawParticles();
  }

  function activateIdea() {
    if (!level.bulletTime || state !== 'fly' || ideaUsed) return;
    ideaUsed = true;
    slowFrames = 80;
    ball.vx *= 0.92;
    ball.vy -= 7;
    if (els.idea) els.idea.disabled = true;
    setStatus('让子弹飞一会儿…');
    spawnBurst(ball.x, ball.y, 'rgba(190, 240, 255, 0.85)', 12);
  }

  function frame(now) {
    if (!lastTime) lastTime = now;
    let dt = Math.min(2.2, (now - lastTime) / 16.667 || 1);
    lastTime = now;
    if (slowFrames > 0) {
      dt *= 0.3;
      slowFrames -= 1;
    }
    if (!els.levelModal || els.levelModal.hidden) {
      updatePhysics(dt);
      draw();
    }
    rafId = requestAnimationFrame(frame);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    canvasW = rect.width;
    canvasH = rect.height;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvasW * DPR);
    canvas.height = Math.round(canvasH * DPR);
    scale = (canvasW / WORLD.w) * DPR;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    stars = Array.from({ length: 76 }, () => ({
      x: random(0, WORLD.w),
      y: random(0, WORLD.ground - 20),
      r: random(0.4, 1.6),
      a: random(0.14, 0.58),
    }));
    draw();
  }

  function drawLevelGrid() {
    if (!els.levelGrid) return;
    els.levelGrid.innerHTML = LEVELS.map((item) => {
      const classes = ['level-item'];
      if (item.id === level.id) classes.push('is-current');
      if (completed.has(item.id)) classes.push('is-complete');
      return `<button class="${classes.join(' ')}" type="button" data-level="${item.id}">${String(
        item.id
      ).padStart(2, '0')}</button>`;
    }).join('');
    els.levelGrid.querySelectorAll('[data-level]').forEach((button) => {
      button.addEventListener('click', () => {
        const index = LEVELS.findIndex((item) => item.id === Number(button.dataset.level));
        closeLevels();
        loadLevel(index, true);
      });
    });
  }

  function openLevels() {
    if (!els.levelModal) return;
    els.levelModal.hidden = false;
    drawLevelGrid();
    if (els.levelModal.querySelector('[data-level]')) {
      els.levelModal.querySelector('[data-level]').focus({ preventScroll: true });
    }
  }

  function closeLevels() {
    if (!els.levelModal) return;
    els.levelModal.hidden = true;
  }

  function goNext() {
    if (currentIndex < LEVELS.length - 1) loadLevel(currentIndex + 1, true);
    else openLevels();
  }

  function goPrev() {
    if (currentIndex > 0) loadLevel(currentIndex - 1, true);
  }

  if (els.openLevels) els.openLevels.addEventListener('click', openLevels);
  if (els.closeLevels) els.closeLevels.addEventListener('click', closeLevels);
  if (els.levelModal) {
    els.levelModal.addEventListener('click', (event) => {
      if (event.target === els.levelModal) closeLevels();
    });
  }
  if (els.restart) els.restart.addEventListener('click', () => loadLevel(0, true));
  if (els.idea) els.idea.addEventListener('click', activateIdea);
  if (els.prev) els.prev.addEventListener('click', goPrev);
  if (els.next) els.next.addEventListener('click', goNext);
  if (els.overlayRetry) els.overlayRetry.addEventListener('click', () => loadLevel(currentIndex, true));
  if (els.overlayMain) {
    els.overlayMain.addEventListener('click', () => {
      const action = els.overlayMain.dataset.action;
      if (action === 'next') goNext();
      else if (action === 'levels') openLevels();
      else loadLevel(currentIndex, true);
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.code === 'Space') {
      event.preventDefault();
      activateIdea();
      return;
    }
    if (event.key === 'Escape') {
      closeLevels();
      return;
    }
    if (event.key.toLowerCase() === 'r') {
      loadLevel(currentIndex, true);
      return;
    }
    if (event.key === 'ArrowRight' && !els.levelModal?.hidden) return;
    if (event.key === 'ArrowRight') goNext();
    if (event.key === 'ArrowLeft') goPrev();
  });

  const resizeObserver = new ResizeObserver(() => resize());
  resizeObserver.observe(canvas);

  loadLevel(0);
  resize();
  rafId = requestAnimationFrame(frame);
})();
