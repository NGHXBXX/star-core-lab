(() => {
  'use strict';
  const canvas = document.getElementById('arcade-canvas');
  if (!canvas || !globalThis.CorePhysics) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { Game, Aim, WORLD: W, POWER, GRAVITY } = CorePhysics;
  const { levels, themes } = CoreLevels;
  const game = new Game();
  const aim = new Aim(game);
  const $ = s => document.querySelector(s);
  const overlay = $('[data-overlay]');
  const status = $('[data-status]');
  const panel = $('#level-panel');
  const levelToggle = $('[data-open-levels]');
  const key = 'star-core-50-best-v1';
  let records = {}, current = 0, particles = [], trail = [], last = 0, resultShown = false;
  let paused = false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  try {
    const stored = JSON.parse(localStorage.getItem(key) || '{}');
    for (const l of levels) if ([1, 2, 3].includes(stored[l.id])) records[l.id] = stored[l.id];
    const old = Number(localStorage.getItem('star-core-level1-best-v2'));
    if ([1, 2, 3].includes(old)) records[1] = Math.max(records[1] || 0, old);
  } catch (_) { /* optional storage */ }
  const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  function cancel() {
    const id = aim.id;
    aim.cancel();
    if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function reset() {
    cancel(); game.reset(levels[current]); particles = []; trail = []; resultShown = false;
    overlay.hidden = true;
    status.textContent = '';
    hud();
  }
  function hud() {
    $('[data-shots]').textContent = String(game.shots);
    $('.ammo-dots').textContent = '●'.repeat(game.shots) + '○'.repeat(game.used);
    $('[data-total]').textContent = ` / ${game.level.shots}`;
    $('[data-best]').textContent = stars(records[game.level.id] || 0);
    levelToggle.textContent = `第 ${current + 1} / 50 关`;
    $('[data-progress]').textContent = `已击碎 ${Object.keys(records).length} / 50`;
    $('[data-level-grid]').innerHTML = levels.map((l, i) =>
      `${i % 5 === 0 ? `<p class="level-heading">${themes[l.theme].name}</p>` : ''}<button class="arcade-button" data-level="${l.id}" aria-current="${i === current}" title="${l.name}">${l.id}<small>${stars(records[l.id] || 0)}</small></button>`).join('');
  }
  function point(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * W.w / rect.width, y: (e.clientY - rect.top) * W.h / rect.height };
  }
  canvas.addEventListener('pointerdown', e => {
    if (paused || !panel.hidden || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const p = point(e);
    if (!aim.begin(e.pointerId, p.x, p.y, e.isPrimary !== false)) return;
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    const p = point(e);
    if (aim.move(e.pointerId, p.x, p.y)) e.preventDefault();
  });
  canvas.addEventListener('pointerup', e => {
    if (e.pointerId !== aim.id) return;
    const p = point(e); aim.move(e.pointerId, p.x, p.y);
    const launched = aim.end(e.pointerId);
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (launched) { trail = []; status.textContent = '飞行中'; hud(); }
    e.preventDefault();
  });
  for (const name of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, e => { if (e.pointerId === aim.id) cancel(); });
  }
  window.addEventListener('blur', cancel);
  document.addEventListener('visibilitychange', () => {
    cancel(); paused = document.hidden; last = 0;
  });
  $('[data-restart]').addEventListener('click', reset);
  $('[data-overlay-retry]').addEventListener('click', reset);
  levelToggle.addEventListener('click', () => {
    cancel(); panel.hidden = !panel.hidden;
    levelToggle.setAttribute('aria-expanded', String(!panel.hidden));
  });
  // Delegated selection; reset and grid rendering never add listeners.
  $('[data-level-grid]').addEventListener('click', e => {
    const button = e.target.closest('[data-level]');
    if (!button) return;
    const index = Number(button.dataset.level) - 1;
    if (!Number.isInteger(index) || !levels[index]) return;
    current = index;
    panel.hidden = true; levelToggle.setAttribute('aria-expanded', 'false'); reset();
  });
  $('[data-next]').addEventListener('click', () => {
    if (game.state !== 'win' || current >= levels.length - 1) return;
    current++; reset();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { cancel(); panel.hidden = true; levelToggle.setAttribute('aria-expanded', 'false'); }
    if (e.key.toLowerCase() === 'r' && !e.repeat && !/INPUT|TEXTAREA/.test(e.target.tagName)) reset();
  });
  function burst(e) {
    const color = e.type === 'win' ? '#ffd166' : e.kind === 'weak' ? '#ff9868' : '#c3a076';
    for (let i = 0; i < (reduced ? 4 : e.type === 'win' ? 36 : 12); i++) {
      const angle = Math.PI * 2 * i / 12;
      particles.push({ x: e.x, y: e.y, vx: Math.cos(angle) * (40 + i * 3),
        vy: Math.sin(angle) * 90, life: 0.7, color });
    }
    particles = particles.slice(-160);
  }
  function events() {
    for (const e of game.drainEvents()) {
      if (['break', 'hit', 'core', 'win'].includes(e.type)) burst(e);
      if (e.type === 'hit') status.textContent = '命中';
      if (e.type === 'bounce') status.textContent = `回弹 ${Math.min(e.count, 6)} / 6`;
      if (e.type === 'break') status.textContent = '结构破裂';
      if (e.type === 'core') status.textContent = `星核 ${game.cores.filter(c => c.broken).length} / ${game.cores.length}`;
      if (e.type === 'ready') status.textContent = '';
    }
    if ((game.state === 'win' || game.state === 'fail') && !resultShown) {
      resultShown = true; cancel();
      if (game.state === 'win') {
        records[game.level.id] = Math.max(records[game.level.id] || 0, game.stars);
        try { localStorage.setItem(key, JSON.stringify(records)); } catch (_) { /* still playable */ }
      }
      $('[data-result-stars]').textContent = stars(game.stars);
      $('[data-overlay-title]').textContent = game.state === 'win' ? (current === 49 ? '星海落幕' : '星核击碎') : '弹药用完了';
      $('[data-overlay-text]').textContent = game.state === 'win'
        ? (current === 49 ? `第 50 关完成 · 已击碎 ${Object.keys(records).length} / 50` : `用了 ${game.used} 发`)
        : '换个角度，再来一次。';
      $('[data-next]').hidden = game.state !== 'win' || current === 49;
      status.textContent = game.state === 'win' ? `击碎成功 · ${game.stars} 星` : '这次没击碎，再来一局';
      overlay.hidden = false; hud();
      $('[data-overlay-retry]').focus({ preventScroll: true });
    }
  }
  function circle(x, y, r, color) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  }
  function label(text, x, y, color = '#c0cee3') {
    ctx.font = '13px "PingFang SC", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  function draw() {
    ctx.clearRect(0, 0, W.w, W.h);
    const theme = themes[game.level.theme];
    ctx.fillStyle = theme.sky; ctx.fillRect(0, 0, W.w, W.h);
    const sky = ctx.createLinearGradient(0, 0, 0, W.h);
    sky.addColorStop(0, 'rgba(9, 15, 34, 0)'); sky.addColorStop(.7, 'rgba(7, 11, 26, .45)'); sky.addColorStop(1, 'rgba(3, 6, 15, .9)');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W.w, W.h);
    for (let i = 0; i < 76; i++) circle((i * 97 + 17) % W.w, (i * 71 + 29) % (W.ground - 20), i % 5 === 0 ? 1.3 : .6, i % 5 === 0 ? 'rgba(190, 212, 255, .58)' : 'rgba(190, 212, 255, .24)');
    scenery(theme);
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, W.w - 3, W.ground - 3);
    ctx.fillStyle = 'rgba(155, 185, 255, .28)'; ctx.fillRect(0, W.ground, W.w, 1);
    for (const b of game.blocks) {
      const metal = b.kind === 'weight', stone = b.fixed;
      const material = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      material.addColorStop(0, metal || stone ? 'rgba(126, 106, 205, .3)' : b.kind === 'weak' ? 'rgba(238, 190, 126, .55)' : 'rgba(195, 146, 88, .42)');
      material.addColorStop(1, metal || stone ? 'rgba(126, 106, 205, .3)' : 'rgba(112, 76, 46, .4)');
      ctx.fillStyle = material;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.strokeStyle = metal || stone ? theme.accent : 'rgba(250, 211, 156, .62)'; ctx.lineWidth = 1.4;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      if (stone) {
        ctx.strokeStyle = 'rgba(210, 235, 255, .7)'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x + 3, b.y + 3);
        ctx.lineTo(b.x + b.w - 3, b.y + 3); ctx.stroke();
      }
      ctx.save();
      if (!metal && !stone) {
        ctx.strokeStyle = 'rgba(255, 226, 180, .2)'; ctx.lineWidth = 1;
        for (let x = b.x + 18; x < b.x + b.w - 10; x += 34) {
          ctx.beginPath(); ctx.moveTo(x, b.y + 4);
          ctx.lineTo(x + 8, b.y + b.h - 4); ctx.stroke();
        }
      }
      ctx.restore();
      if (metal) {
        ctx.strokeStyle = 'rgba(210, 190, 255, .65)'; ctx.lineWidth = 1.4; ctx.beginPath();
        ctx.moveTo(b.x + 30, b.y + 23); ctx.lineTo(b.x + 35, b.y + 32); ctx.lineTo(b.x + 40, b.y + 23); ctx.stroke();
      }
      if (b.hp < b.maxHp) {
        ctx.strokeStyle = '#382b28'; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(b.x + b.w * .25, b.y); ctx.lineTo(b.x + b.w * .5, b.y + b.h * .5);
        ctx.lineTo(b.x + b.w * .35, b.y + b.h); ctx.stroke();
      }
    }
    for (const core of game.cores) {
      if (core.broken) continue;
      ctx.save(); ctx.translate(core.x, core.y);
      ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 24; ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? core.r * .44 : core.r;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      const gold = ctx.createRadialGradient(0, 0, 0, 0, 0, core.r) || ctx.createLinearGradient(-20, -23, 18, 23);
      gold.addColorStop(0, '#fff7d6'); gold.addColorStop(.45, '#ffd166'); gold.addColorStop(1, 'rgba(255, 169, 64, .18)');
      ctx.fillStyle = gold; ctx.fill(); ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 245, 200, .78)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
      circle(core.x, core.y, core.r * 2.7, 'rgba(255, 190, 90, .04)');
    }
    const x = W.slingX + aim.dx, y = W.slingY + aim.dy;
    ctx.strokeStyle = 'rgba(195, 210, 255, .3)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(200, 640); ctx.lineTo(200, 593); ctx.lineTo(181, 560);
    ctx.moveTo(200, 593); ctx.lineTo(219, 560); ctx.stroke();
    if (game.state === 'aim') {
      ctx.strokeStyle = 'rgba(205, 220, 255, .5)'; ctx.lineWidth = 1.5; ctx.beginPath();
      ctx.moveTo(181, 560); ctx.lineTo(x, y); ctx.lineTo(219, 560); ctx.stroke();
      orb(x, y, 12);
      if (aim.id === null) {
        ctx.strokeStyle = '#85dbe44d'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 25, 0, Math.PI * 2); ctx.stroke();
      }
      if (aim.id !== null && aim.dy >= 6) {
        // Same initial position and gravity as launch; short guide, not a promised path through walls.
        for (let i = 1; i <= 18; i++) {
          const t = i * .025;
          const px = x - aim.dx * POWER * t, py = y - aim.dy * POWER * t + GRAVITY * t * t / 2;
          if (px < 12 || px > W.w - 12 || py < 12 || py > W.ground - 12) break;
          if (game.blocks.some(b => CorePhysics.contact({ x: px, y: py, r: 12 }, b))) break;
          circle(px, py, 2, '#91bbcf');
        }
        label(`力度 ${Math.round(Math.hypot(aim.dx, aim.dy) / 76 * 100)}%`, 290, 620);
      }
    }
    for (const p of trail) circle(p.x, p.y, 2, '#4d8aa0');
    if (game.ball) orb(game.ball.x, game.ball.y, game.ball.r);
    for (const p of particles) { ctx.globalAlpha = p.life / .7; circle(p.x, p.y, 2.5, p.color); }
    ctx.globalAlpha = 1;
  }
  function scenery(t) {
    ctx.save(); ctx.strokeStyle = t.accent; ctx.fillStyle = t.accent; ctx.globalAlpha = .16; ctx.lineWidth = 1;
    const line = (x, y, a, b) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(a, b); ctx.stroke(); };
    switch (t.motif) {
      case 'orbit': ctx.beginPath(); ctx.ellipse(300, 110, 90, 28, -.5, 0, Math.PI * 2); ctx.stroke(); break;
      case 'vhs': for (let y = 80; y < 500; y += 8) line(20, y, 380, y); label('PLAY ▷ 00:50', 290, 115, t.accent); break;
      case 'zoo': for (let x = 40; x < 400; x += 70) { circle(x, 125, 14, t.accent); circle(x - 10, 110, 7, t.accent); circle(x + 10, 110, 7, t.accent); } break;
      case 'ink': for (let i = 0; i < 5; i++) { line(0, 220 + i * 7, 100, 100 + i * 9); line(100, 100 + i * 9, 270, 240); } break;
      case 'sheet': for (let x = 20; x < 400; x += 45) line(x, 90, x, 510); for (let y = 90; y < 510; y += 30) line(20, y, 380, y); break;
      case 'neon': for (let i = 0; i < 4; i++) ctx.strokeRect(30 + i * 15, 90 + i * 15, 340 - i * 30, 390 - i * 30); break;
      case 'site': for (let x = 0; x < 400; x += 30) line(x, 95, x + 25, 120); ctx.strokeRect(25, 90, 350, 35); break;
      case 'office': for (let x = 40; x < 380; x += 85) { ctx.strokeRect(x, 100, 60, 42); line(x + 30, 142, x + 30, 155); } break;
      case 'stage': for (let x = 20; x < 400; x += 20) line(x, 80, x + (x < 200 ? -30 : 30), 240); break;
      case 'abstract': for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(200, 160, 30 + i * 15, i, i + 3); ctx.stroke(); } break;
    }
    ctx.globalAlpha = .6; label(t.phrase, 200, 46, t.accent);
    ctx.globalAlpha = .45; label(game.level.name, 200, 68, t.accent); ctx.restore();
  }
  function orb(x, y, r) {
    const fill = ctx.createRadialGradient(x - r * .35, y - r * .4, 1, x, y, r) || ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    fill.addColorStop(0, '#ffffff'); fill.addColorStop(.4, '#a9ecff'); fill.addColorStop(1, '#5178ff');
    ctx.save(); ctx.shadowColor = '#8ee7ff'; ctx.shadowBlur = 24;
    circle(x, y, r, fill);
    ctx.strokeStyle = 'rgba(255, 255, 255, .75)'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
  }
  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(canvas.width / W.w, 0, 0, canvas.height / W.h, 0, 0); draw();
  }
  function frame(now) {
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    if (!paused && panel.hidden) {
      game.advance(dt); events();
      if (game.ball && !reduced) {
        trail.push({ x: game.ball.x, y: game.ball.y }); trail = trail.slice(-24);
      }
      for (const p of particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 150 * dt; }
      particles = particles.filter(p => p.life > 0);
    }
    draw(); requestAnimationFrame(frame);
  }
  new ResizeObserver(resize).observe(canvas);
  reset(); resize(); requestAnimationFrame(frame);
})();
