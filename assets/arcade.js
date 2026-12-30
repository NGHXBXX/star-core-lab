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
  const backdrop = space();
  const hint = '避开红色屏障，击碎所有金色星核';
  const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  function cancel() {
    const id = aim.id;
    aim.cancel();
    if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function reset() {
    cancel(); game.reset(levels[current]); particles = []; trail = []; resultShown = false;
    overlay.hidden = true;
    panel.hidden = true;
    levelToggle.setAttribute('aria-expanded', 'false');
    status.textContent = hint;
    last = 0;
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
  document.addEventListener('pointerdown', e => {
    if (!panel.hidden && !panel.contains(e.target) && !levelToggle.contains(e.target)) {
      panel.hidden = true; levelToggle.setAttribute('aria-expanded', 'false');
    }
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
    const color = e.type === 'absorbed' ? '#ff607b' : e.type === 'win' || e.type === 'core' ? '#ffd166' : e.kind === 'weak' ? '#ff9868' : '#c3a076';
    for (let i = 0; i < (reduced ? 4 : e.type === 'win' ? 36 : 12); i++) {
      const angle = Math.PI * 2 * i / 12;
      particles.push({ x: e.x, y: e.y, vx: Math.cos(angle) * (40 + i * 3),
        vy: Math.sin(angle) * 90, life: 0.7, color });
    }
    particles = particles.slice(-160);
  }
  function events() {
    for (const e of game.drainEvents()) {
      if (['break', 'hit', 'core', 'win', 'absorbed'].includes(e.type)) burst(e);
      if (e.type === 'hit') status.textContent = '命中';
      if (e.type === 'bounce') status.textContent = `回弹 ${Math.min(e.count, 6)} / 6`;
      if (e.type === 'break') status.textContent = '结构破裂';
      if (e.type === 'core') status.textContent = `星核 ${game.cores.filter(c => c.broken).length} / ${game.cores.length}`;
      if (e.type === 'absorbed') status.textContent = '被屏障吸收 · 等空隙移过来再松手';
      if (e.type === 'ready') {
        trail = [];
        status.textContent = status.textContent.startsWith('被屏障') ? '等红色屏障移开再松手' : hint;
      }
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
    for (let i = 1; i < 185; i++) {
      const t = reduced ? 0 : game.time;
      ctx.globalAlpha = .4 + .22*Math.sin(i*4.3+t*1.3);
      circle((i*i*13.71+26)%400, (i*157.26+t*(1+i%3)*.42)%650, i%9 ? .62 : 1.2, '#bfd7ff');
    }
    ctx.globalAlpha = 1;
    scenery(theme);
    ctx.strokeStyle = '#a7cdff55'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0,W.ground); ctx.lineTo(W.w,W.ground); ctx.stroke();
    for (let y = 35; y < W.ground; y+=25) {
      const length = y%100 === 35 ? 9 : 4;
      ctx.fillStyle = '#abcfff65';
      ctx.fillRect(0,y,length,1); ctx.fillRect(W.w-length,y,length,1);
    }
    if (game.state === 'aim' || (game.ball && !game.ball.cleared)) {
      const s = game.level.shield;
      ctx.save(); ctx.strokeStyle = '#fa89955c'; ctx.setLineDash([3,6]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0,s.y+s.h/2); ctx.lineTo(current ? W.w : 230,s.y+s.h/2); ctx.stroke();
      ctx.restore();
      for (const b of game.shields) {
        ctx.save(); ctx.shadowColor = '#ff265f'; ctx.shadowBlur = 14;
        ctx.fillStyle = '#ff365f'; ctx.fillRect(b.x,b.y,b.w,b.h);
        ctx.shadowBlur = 0; ctx.fillStyle = '#ffecdf'; ctx.fillRect(b.x,b.y+4,b.w,2);
        for (const x of [b.x,b.x+b.w-3]) ctx.fillRect(x,b.y-2,3,b.h+4);
        ctx.restore();
      }
    }
    for (const b of game.blocks) {
      const metal = b.kind === 'weight', stone = b.fixed;
      const material = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      material.addColorStop(0, stone ? '#386294' : metal ? '#7066b6' : b.kind === 'weak' ? '#df934e' : '#ae7861');
      material.addColorStop(.42, stone ? '#19385e' : metal ? '#38346d' : '#6c4438');
      material.addColorStop(1, stone ? '#102348' : metal ? '#15173e' : '#352133');
      ctx.fillStyle = material;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.strokeStyle = stone ? '#79dfff' : metal ? '#bcafff' : '#ffcf92'; ctx.lineWidth = 1.4;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      if (stone) {
        ctx.strokeStyle = 'rgba(210, 235, 255, .7)'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x + 3, b.y + 3);
        ctx.lineTo(b.x + b.w - 3, b.y + 3); ctx.stroke();
        ctx.fillStyle = '#74cbef';
        for (const u of [b.x+3,b.x+b.w-6]) for (const v of [b.y+3,b.y+b.h-6]) ctx.fillRect(u,v,3,3);
        ctx.fillStyle = '#8cdcfa60';
        const tall = b.h > b.w;
        for (let n = 14; n < Math.max(b.w,b.h)-10; n+=12) {
          if (tall) ctx.fillRect(b.x+3,b.y+n,b.w-6,1);
          else ctx.fillRect(b.x+n,b.y+5,1,b.h-8);
        }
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
        const cx = b.x + b.w/2, cy = b.y + b.h/2;
        for (const dy of [-4,2]) {
          ctx.moveTo(cx-6,cy+dy-2); ctx.lineTo(cx,cy+dy+3); ctx.lineTo(cx+6,cy+dy-2);
        }
        ctx.stroke();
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
      ctx.save();
      const spin = reduced ? .2 : game.time*.65;
      ctx.strokeStyle = '#ffdb8ccc'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0,0,core.r,0,Math.PI*2); ctx.stroke();
      ctx.rotate(spin);
      ctx.beginPath(); ctx.ellipse(0,0,core.r*1.48,core.r*.6,0,0,Math.PI*2); ctx.stroke();
      circle(core.r*1.48,0,2.3,'#fff6c8');
      ctx.restore();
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
      circle(core.x, core.y, core.r * 1.62, 'rgba(255, 190, 90, .06)');
    }
    const x = W.slingX + aim.dx, y = W.slingY + aim.dy;
    ctx.strokeStyle = '#63c3ff88'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(200,638,47,7,0,0,Math.PI*2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(200,638,29,4,0,0,Math.PI*2); ctx.stroke();
    ctx.strokeStyle = '#95d9ffb0'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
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
        for (let i = 1; i <= game.level.guide; i++) {
          const t = i * .025;
          const px = x - aim.dx * POWER * t, py = y - aim.dy * POWER * t + GRAVITY * t * t / 2;
          if (px < 12 || px > W.w - 12 || py < 12 || py > W.ground - 12) break;
          if (game.blocks.some(b => CorePhysics.contact({ x: px, y: py, r: 12 }, b))) break;
          circle(px, py, 2.2, '#bbf4ff');
        }
        label(`力度 ${Math.round(Math.hypot(aim.dx, aim.dy) / 76 * 100)}%`, 290, 620);
      }
    }
    for (let i = 0; i < trail.length; i++) {
      const k = (i+1)/trail.length;
      ctx.globalAlpha = k*.62;
      circle(trail[i].x,trail[i].y,1+6*k,'#7ee4ff');
    }
    ctx.globalAlpha = 1;
    if (game.ball) orb(game.ball.x, game.ball.y, game.ball.r);
    for (const p of particles) { ctx.globalAlpha = p.life / .7; circle(p.x, p.y, 2.5, p.color); }
    ctx.globalAlpha = 1;
  }
  function scenery(t) {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.font = '12px Menlo, monospace'; ctx.fillStyle = '#a1dbff';
    ctx.fillText('SECTOR  ' + String(current+1).padStart(2,'0') + '   /   50', 24, 34);
    ctx.font = 'bold 22px "Songti SC", serif'; ctx.fillStyle = '#f3f6ff';
    ctx.fillText(game.level.name, 24, 64);
    ctx.textAlign = 'right'; ctx.font = '14px "PingFang SC", sans-serif'; ctx.fillStyle = '#ffe0a0';
    ctx.fillText('✦  星核   ' + game.cores.filter(c=>c.broken).length + ' / ' + game.cores.length, 374, 43);
    label(t.name + '   ·   ' + t.phrase, 200, 680, t.accent);
    ctx.restore();
  }
  function orb(x, y, r) {
    const fill = ctx.createRadialGradient(x - r * .35, y - r * .4, 1, x, y, r) || ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    fill.addColorStop(0, '#ffffff'); fill.addColorStop(.4, '#a9ecff'); fill.addColorStop(1, '#5178ff');
    ctx.save(); ctx.shadowColor = '#8ee7ff'; ctx.shadowBlur = 24;
    circle(x, y, r, fill);
    ctx.strokeStyle = 'rgba(255, 255, 255, .75)'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
  }
  // Bake the planet and rings once. Only the foreground stars move each frame.
  function space() {
    const layer = document.createElement('div');
    layer.className = 'stellar-backdrop';
    layer.setAttribute('aria-hidden', 'true');
    const planet = document.createElement('canvas'), dust = document.createElement('canvas');
    planet.className = 'saturn'; dust.className = 'dust';
    layer.append(dust, planet); document.body.prepend(layer);
    let seed = 48301;
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    planet.width = 1280; planet.height = 860;
    const p = planet.getContext('2d');
    p.translate(640, 430); p.rotate(-.38);
    const glow = p.createRadialGradient(0, 0, 258, 0, 0, 385);
    glow.addColorStop(0, '#75cfff77'); glow.addColorStop(.12, '#587dff2b'); glow.addColorStop(1, '#325bff00');
    p.fillStyle = glow; p.fillRect(-400, -400, 800, 800);
    function rings(start) {
      p.save(); p.scale(1, .22);
      for (let i = 320; i < 625; i++) {
        const brightness = i < 365 ? .09 : i < 482 ? .58 : i < 496 ? .04 : i < 570 ? .3 : i === 604 ? .75 : .04;
        p.globalAlpha = brightness * (.25 + random() * .75) * (.85 + .15 * Math.sin(i / 4));
        p.strokeStyle = i < 435 ? '#b7d9ff' : '#ffe1bd';
        p.lineWidth = 1.55;
        p.beginPath(); p.arc(0, 0, i, start, start + Math.PI); p.stroke();
      }
      p.restore();
    }
    rings(Math.PI);
    const sphere = document.createElement('canvas');
    sphere.width = sphere.height = 540;
    const s = sphere.getContext('2d'), pixels = s.createImageData(540, 540);
    for (let j = 0; j < 540; j++) for (let i = 0; i < 540; i++) {
      const x = (i - 269.5) / 270, y = (j - 269.5) / 270;
      const z2 = 1 - x*x - y*y;
      if (z2 < 0) continue;
      const z = Math.sqrt(z2);
      const lat = (y - z*.22) * 90 + .45*Math.sin(8*x+6*y) + .12*Math.cos(40*x-18*y);
      const bands = .86 + .07*Math.sin(lat) + .09*Math.cos(lat*.37) + .04*Math.cos(3.9*lat) + .08*random();
      const sun = Math.max(0, .68*y - .71*x - .34*z);
      const halo = Math.pow(1-z, 3) * (sun + .12);
      const light = Math.pow(sun, .65) * bands * (lat > 65 && lat < 74 ? .78 : 1);
      const k = (540*j+i)*4;
      pixels.data[k] = 6 + light*148 + 160*halo + 12*sun*Math.cos(lat*.31);
      pixels.data[k+1] = 10 + light*188 + 213*halo;
      pixels.data[k+2] = 29 + light*234 + 255*halo + 12*(1-z);
      pixels.data[k+3] = 255;
    }
    s.putImageData(pixels, 0, 0);
    p.drawImage(sphere, -270, -270); rings(0);
    const d = dust.getContext('2d');
    const points = Array.from({ length: 310 }, () => [random(), random(), random(), random()*6.28]);
    let x = 0, y = 0, tx = 0, ty = 0, painted = -100;
    function size() {
      dust.width = innerWidth; dust.height = innerHeight; painted = -100;
    }
    size(); window.addEventListener('resize', size);
    if (!reduced) window.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5;
    });
    return now => {
      if ((reduced && painted >= 0) || now - painted < 40) return;
      painted = now; x += (tx - x) * .16; y += (ty - y) * .16;
      planet.style.transform = `translate(calc(-50% + ${x*13}px),calc(-50% + ${y*9}px))`;
      d.clearRect(0, 0, dust.width, dust.height);
      for (const [a, b, depth, phase] of points) {
        const u = a*dust.width+x*depth*26, v = b*dust.height+y*depth*24;
        const r = .35 + depth**5 * 1.22;
        d.globalAlpha = .58 + .34 * Math.sin(phase+now*.001);
        d.fillStyle = phase > 5 ? '#ffe4bc' : '#d4eeff';
        d.beginPath(); d.arc(u, v, r, 0, Math.PI*2); d.fill();
        if (depth > .975) {
          d.globalAlpha *= .65;
          d.fillRect(u-.5,v-5,1,10); d.fillRect(u-4,v-.5,8,1);
        }
      }
    };
  }
  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(canvas.width / W.w, 0, 0, canvas.height / W.h, 0, 0); draw();
  }
  function frame(now) {
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    if (!paused && panel.hidden) {
      if (!resultShown) { game.advance(dt); events(); }
      if (!resultShown && game.ball && !reduced) {
        trail.push({ x: game.ball.x, y: game.ball.y }); trail = trail.slice(-24);
      }
      for (const p of particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 150 * dt; }
      particles = particles.filter(p => p.life > 0);
    }
    if (!paused) {
      backdrop(now);
      if (panel.hidden) draw();
    }
    requestAnimationFrame(frame);
  }
  new ResizeObserver(resize).observe(canvas);
  reset(); resize(); requestAnimationFrame(frame);
})();
