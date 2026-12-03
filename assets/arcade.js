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
  const T = (x, y, extra = {}) => ({ x, y, r: 30, ...extra });
  const P = (ax, ay, bx, by, r = 27) => ({ a: { x: ax, y: ay, r }, b: { x: bx, y: by, r } });
  const M = (x, y, r, strength) => ({ x, y, r, strength });
  const TR = (x, y, w, h) => ({ x, y, w, h });
  const L = (id, name, hint, opts = {}) => ({
    id,
    name,
    hint,
    shots: 3,
    gravity: 0.55,
    wind: [0, 0],
    target: T(900, 260),
    blocks: [],
    portals: [],
    magnets: [],
    trampolines: [],
    ...opts,
  });

  const LEVELS = [
    L(1, '第一次发射', '星核在木塔上；打塌木塔让它掉下来。'),
    L(2, '越过山丘', '低处的方块只是风景。', {
      target: T(900, 240),
      blocks: [S(620, 500, 340, 26)],
    }),
    L(3, '高塔', '从塔顶上方绕过去。', {
      target: T(900, 190),
      blocks: [S(780, 370, 240, 26), S(820, 300, 160, 24)],
    }),
    L(4, '窄门', '从两根柱子之间穿过去。', {
      target: T(980, 320),
      blocks: [S(700, 430, 28, 180), S(820, 430, 28, 180)],
    }),
    L(5, '风起', '风会替你多飞一段。', {
      target: T(1000, 260),
      wind: [0.012, 0],
    }),
    L(6, '逆风', '逆风时，把角度抬高。', {
      target: T(900, 280),
      wind: [-0.018, 0],
    }),
    L(7, '轻一点', '这里的重力很轻。', {
      target: T(1000, 220),
      gravity: 0.28,
    }),
    L(8, '重一点', '这里的重力很重。', {
      target: T(900, 300),
      gravity: 0.65,
    }),
    L(9, '弹床', '借弹床把核心送上去。', {
      target: T(950, 150),
      trampolines: [TR(650, 500, 240, 24)],
    }),
    L(10, '双弹床', '两次反弹，够不够？', {
      target: T(1020, 160),
      trampolines: [TR(520, 500, 180, 22), TR(780, 430, 180, 22)],
    }),
    L(11, '门 I', '门后才是靶场。', {
      target: T(1000, 240),
      portals: [P(600, 400, 930, 330)],
    }),
    L(12, '门 II', '先穿过上面的门。', {
      target: T(980, 180),
      portals: [P(620, 430, 960, 280)],
    }),
    L(13, '门后', '别被门的位置骗了。', {
      target: T(860, 430),
      portals: [P(620, 380, 840, 500)],
    }),
    L(14, '环形门', '门是双向的。', {
      target: T(1000, 350),
      portals: [P(650, 500, 950, 420)],
    }),
    L(15, '折跃', '让核心折跃一次。', {
      target: T(900, 200),
      portals: [P(600, 360, 940, 260)],
    }),
    L(16, '门与塔', '先穿门，再越塔。', {
      target: T(980, 220),
      blocks: [S(760, 350, 200, 26)],
      portals: [P(620, 400, 950, 310)],
    }),
    L(17, '错位', '门的两端不在同一高度。', {
      target: T(1000, 300),
      portals: [P(600, 300, 960, 300)],
    }),
    L(18, '双门', '两对门，选一条路。', {
      target: T(1000, 200),
      portals: [P(600, 420, 940, 480), P(700, 300, 980, 260)],
    }),
    L(19, '穿墙', '墙后面有门。', {
      target: T(900, 300),
      blocks: [S(780, 300, 30, 250)],
      portals: [P(600, 420, 930, 360)],
    }),
    L(20, '最后一扇门', '门会把你送到星核旁边。', {
      target: T(980, 260),
      portals: [P(620, 400, 960, 300)],
    }),
    L(21, '磁场', '磁场会改变轨迹。', {
      target: T(900, 260),
      magnets: [M(750, 350, 180, 0.65)],
    }),
    L(22, '绕行', '让磁力帮你拐弯。', {
      target: T(980, 220),
      magnets: [M(800, 400, 220, 0.8)],
    }),
    L(23, '引力井', '靠近，再被甩出去。', {
      target: T(1000, 300),
      magnets: [M(850, 420, 240, 0.9)],
    }),
    L(24, '双星', '两个磁场，别被吸住。', {
      target: T(950, 200),
      magnets: [M(720, 360, 170, 0.6), M(900, 400, 170, 0.7)],
    }),
    L(25, '磁暴', '磁力比平时更强。', {
      target: T(1000, 260),
      magnets: [M(850, 350, 260, 1.1)],
    }),
    L(26, '磁铁与塔', '先绕过塔，再靠近星核。', {
      target: T(980, 220),
      blocks: [S(760, 500, 220, 26)],
      magnets: [M(820, 380, 200, 0.8)],
    }),
    L(27, '吸过去', '星核就在磁力尽头。', {
      target: T(900, 320),
      magnets: [M(800, 420, 200, 0.9)],
    }),
    L(28, '反弹', '磁力也能当弹弓。', {
      target: T(1000, 180),
      magnets: [M(800, 300, 200, 0.7)],
    }),
    L(29, '弯曲', '直线在这里不存在。', {
      target: T(1000, 280),
      magnets: [M(850, 400, 260, 0.8)],
    }),
    L(30, '黑洞', '别靠得太近。', {
      target: T(1020, 300),
      magnets: [M(900, 400, 180, 1.4)],
    }),
    L(31, '移动靶', '星核在动，等它慢下来。', {
      target: T(900, 240, { move: { axis: 'x', amp: 70, speed: 1.2, phase: 0 } }),
    }),
    L(32, '移动墙', '墙会上下移动。', {
      target: T(980, 240),
      blocks: [S(800, 360, 160, 24, { move: { axis: 'y', amp: 60, speed: 1.1, phase: 0 } })],
    }),
    L(33, '电梯', '看准电梯的高度。', {
      target: T(950, 220),
      blocks: [S(780, 400, 180, 24, { move: { axis: 'y', amp: 70, speed: 1.2, phase: 0.6 } })],
    }),
    L(34, '钟摆', '在摆动中找空隙。', {
      target: T(1000, 260),
      blocks: [S(820, 380, 140, 24, { move: { axis: 'x', amp: 100, speed: 1.1, phase: 0 } })],
    }),
    L(35, '弹簧阵', '连续的弹床。', {
      target: T(1000, 150),
      trampolines: [TR(520, 500, 180, 22), TR(780, 430, 180, 22)],
    }),
    L(36, '弹床与门', '弹起来，再进门。', {
      target: T(1000, 180),
      trampolines: [TR(650, 500, 220, 24)],
      portals: [P(700, 350, 960, 280)],
    }),
    L(37, '弹床与磁铁', '反弹后让磁场接管。', {
      target: T(980, 200),
      trampolines: [TR(600, 500, 220, 24)],
      magnets: [M(850, 350, 180, 0.6)],
    }),
    L(38, '移动的星核', '它会左右逃。', {
      target: T(900, 260, { move: { axis: 'x', amp: 100, speed: 1.6, phase: 1 } }),
    }),
    L(39, '窄缝', '从移动的缝隙里过去。', {
      target: T(980, 260),
      blocks: [
        S(760, 360, 140, 24, { move: { axis: 'y', amp: 50, speed: 1.4, phase: 0 } }),
        S(900, 320, 140, 24, { move: { axis: 'y', amp: 60, speed: 1.2, phase: 1.4 } }),
      ],
    }),
    L(40, '动态迷宫', '门、墙、靶都在动。', {
      target: T(1000, 220, { move: { axis: 'y', amp: 35, speed: 1.1, phase: 0.3 } }),
      portals: [P(620, 400, 950, 300)],
      blocks: [S(780, 500, 200, 26, { move: { axis: 'x', amp: 60, speed: 1.3, phase: 0 } })],
    }),
    L(41, '风与门', '风把你吹进门。', {
      target: T(1000, 240),
      wind: [0.018, 0],
      portals: [P(620, 420, 960, 320)],
    }),
    L(42, '磁与风', '风会干扰磁场。', {
      target: T(980, 260),
      wind: [0.016, 0],
      magnets: [M(800, 380, 180, 0.7)],
    }),
    L(43, '门与床', '先弹，再折跃。', {
      target: T(1000, 160),
      trampolines: [TR(600, 500, 220, 24)],
      portals: [P(750, 380, 970, 260)],
    }),
    L(44, '三重奏', '风、磁、门一起上。', {
      target: T(1000, 220),
      wind: [0.012, 0],
      magnets: [M(810, 390, 180, 0.65)],
      portals: [P(620, 420, 960, 300)],
    }),
    L(45, '反向风', '这次风从右边来。', {
      target: T(900, 280),
      wind: [-0.02, 0],
    }),
    L(46, '低重力门', '轻重力下的门。', {
      target: T(1000, 200),
      gravity: 0.3,
      portals: [P(620, 430, 960, 300)],
    }),
    L(47, '移动靶与磁', '追着星核，还要绕开磁井。', {
      target: T(950, 240, { move: { axis: 'x', amp: 70, speed: 1.3, phase: 0 } }),
      magnets: [M(820, 400, 180, 0.7)],
    }),
    L(48, '玻璃墙', '先打碎玻璃。', {
      target: T(960, 300),
      blocks: [S(820, 260, 30, 160, { kind: 'breakable' }), S(860, 260, 30, 160, { kind: 'breakable' })],
    }),
    L(49, '玻璃和门', '门后还有一层玻璃。', {
      target: T(1000, 260),
      portals: [P(620, 420, 940, 300)],
      blocks: [S(900, 240, 30, 160, { kind: 'breakable' })],
    }),
    L(50, '最后一关', '所有奇怪的东西都来了。', {
      target: T(1000, 240),
      wind: [0.01, 0],
      magnets: [M(800, 400, 180, 0.6)],
      portals: [P(620, 420, 960, 300)],
      trampolines: [TR(600, 500, 220, 20)],
      blocks: [
        S(760, 360, 160, 24, { move: { axis: 'y', amp: 50, speed: 1.2, phase: 0 } }),
        S(900, 240, 30, 150, { kind: 'breakable' }),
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
  };

  let currentIndex = 0;
  let level = LEVELS[0];
  let levelTime = 0;
  let shots = 3;
  let woodHits = 0;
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
    if (els.hint) els.hint.textContent = level.hint;
    updateProgressText();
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
    for (const block of level.blocks) {
      block.baseX = block.baseX ?? block.x;
      block.baseY = block.baseY ?? block.y;
      block.wood = block.kind !== 'breakable';
      block.sleeping = true;
      block.vx = 0;
      block.vy = 0;
    }
    level.target.baseX = level.target.x;
    level.target.baseY = level.target.y;
    level.target.vy = 0;

    if (level.target.move) {
      const coverWidth = 240;
      level.blocks.push({
        x: level.target.baseX - coverWidth / 2,
        y: level.target.baseY - 84,
        w: coverWidth,
        h: 18,
        kind: 'wood',
        wood: true,
        cover: true,
        verticalOnly: true,
        sleeping: true,
        vx: 0,
        vy: 0,
      });
    } else {
      const tx = level.target.baseX;
      const starBottom = level.target.baseY + level.target.r;
      const towerHeight = WORLD.ground - starBottom;
      const rows = Math.max(2, Math.min(4, Math.round(towerHeight / 90)));
      const rowH = towerHeight / rows;
      for (let i = 0; i < rows; i += 1) {
        level.blocks.push({
          x: tx - 34,
          y: starBottom + i * rowH,
          w: 68,
          h: rowH - 1,
          kind: 'wood',
          wood: true,
          sleeping: true,
          vx: 0,
          vy: 0,
        });
      }
    }

    applyMotion();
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
    settleFrames = 0;
    shotTime = 0;
    portalCooldown = 0;
    trail = [];
    setStatus('拖动核心：球弹力小，先找木头');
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
          ? '50 关全部完成。你已经把奇怪的方式都试了一遍。'
          : '这一关过了。下一关会有新的奇怪东西。';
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
    for (const block of level.blocks) block.chainTouched = false;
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
    const dx = ball.x - level.target.x;
    const dy = ball.y - level.target.y;
    const radius = ball.r + level.target.r;
    if (dx * dx + dy * dy <= radius * radius) {
      winLevel();
    }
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

  function targetSupported() {
    const bottom = level.target.y + level.target.r;
    if (bottom >= WORLD.ground - 0.6) return true;
    for (const block of level.blocks) {
      if (
        Math.abs(block.y - bottom) <= 5 &&
        level.target.x > block.x - 6 &&
        level.target.x < block.x + block.w + 6
      ) {
        return true;
      }
    }
    return false;
  }

  function updateBlocks(dt) {
    if (state === 'win' || state === 'fail') return;

    for (const block of level.blocks) {
      if (block.sleeping && !blockSupported(block)) block.sleeping = false;
    }

    const awake = [];
    for (const block of level.blocks) {
      if (block.sleeping) continue;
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

    if (!level.target.move) {
      if (targetSupported()) {
        level.target.vy = 0;
      } else {
        level.target.vy += level.gravity * 0.9 * dt;
        level.target.y += level.target.vy * dt;
        if (level.target.y + level.target.r >= WORLD.ground) {
          level.target.y = WORLD.ground - level.target.r;
          winLevel();
          return;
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
    drawTrajectory();
    drawSling();
    drawBall();
    drawParticles();
  }

  function frame(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min(2.2, (now - lastTime) / 16.667 || 1);
    lastTime = now;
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
