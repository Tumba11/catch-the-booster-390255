/* Chopsticks visual renderer. Drawing only: no physics, controls, or tuning. */
(function (root) {
  'use strict';

  const NAVY = '#0B1220';
  const WHITE = '#F4F6F8';
  const STEEL = '#B7C0CC';
  const DUSK = '#24344F';
  const AMBER = '#E0A060';

  let G = null;
  let smokeSprite = null;
  let tilePattern = null;
  let smokeSheet = null;
  let duskImg = null;
  let puffSprites = null;
  let warmPuffs = null;

  function loadArt() {
    if (smokeSheet || typeof Image === 'undefined') return;
    smokeSheet = new Image();
    duskImg = new Image();
    smokeSheet.onload = preparePuffs;
    smokeSheet.src = 'art/smoke-puffs.webp';
    duskImg.src = 'art/dusk-backdrop.webp';
  }

  function preparePuffs() {
    if (!smokeSheet || !smokeSheet.naturalWidth) return;
    puffSprites = [];
    warmPuffs = [];
    for (let i = 0; i < 4; i++) {
      const sx = (i % 2) * 512, sy = Math.floor(i / 2) * 512;
      const base = document.createElement('canvas');
      base.width = 512; base.height = 512;
      const b = base.getContext('2d');
      b.drawImage(smokeSheet, sx, sy, 512, 512, 0, 0, 512, 512);
      puffSprites.push(base);
      const warm = document.createElement('canvas');
      warm.width = 512; warm.height = 512;
      const w = warm.getContext('2d');
      w.drawImage(base, 0, 0);
      w.globalCompositeOperation = 'source-atop';
      const g = w.createRadialGradient(256, 300, 16, 256, 270, 250);
      g.addColorStop(0, 'rgba(255, 214, 150, 0.62)');
      g.addColorStop(0.45, 'rgba(224, 160, 96, 0.28)');
      g.addColorStop(1, 'rgba(224, 160, 96, 0)');
      w.fillStyle = g;
      w.fillRect(0, 0, 512, 512);
      warmPuffs.push(warm);
    }
  }

  function attach(env) { G = env; loadArt(); }
  function ctx() { return G.ctx(); }
  function size() { return G.size(); }
  function S() { return G.S; }
  function clamp(v, a, b) { return G.clamp(v, a, b); }
  function lerp(a, b, t) { return G.lerp(a, b, t); }

  function ensureSprites() {
    if (smokeSprite) return;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const k = c.getContext('2d');
    const lobes = [
      [64, 66, 58, 0.42],
      [46, 58, 36, 0.34],
      [82, 60, 34, 0.32],
      [58, 44, 28, 0.28],
      [74, 78, 30, 0.26],
    ];
    for (let i = 0; i < lobes.length; i++) {
      const [lx, ly, lr, la] = lobes[i];
      const g = k.createRadialGradient(lx, ly, 2, lx, ly, lr);
      g.addColorStop(0, 'rgba(244,246,248,' + la + ')');
      g.addColorStop(0.4, 'rgba(196,204,214,' + (la * 0.55) + ')');
      g.addColorStop(0.75, 'rgba(36,52,79,' + (la * 0.18) + ')');
      g.addColorStop(1, 'rgba(11,18,32,0)');
      k.fillStyle = g;
      k.fillRect(0, 0, 128, 128);
    }
    const warm = k.createRadialGradient(64, 70, 2, 64, 70, 36);
    warm.addColorStop(0, 'rgba(255,236,210,0.28)');
    warm.addColorStop(0.55, 'rgba(224,160,96,0.12)');
    warm.addColorStop(1, 'rgba(224,160,96,0)');
    k.fillStyle = warm;
    k.fillRect(0, 0, 128, 128);
    smokeSprite = c;

    const t = document.createElement('canvas');
    t.width = 28; t.height = 32;
    const p = t.getContext('2d');
    p.fillStyle = '#12161c';
    p.fillRect(0, 0, 28, 32);
    p.strokeStyle = 'rgba(183,192,204,0.22)';
    p.lineWidth = 1;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 3; col++) {
        const x = col * 10 + (row % 2) * 5;
        const y = row * 9;
        hex(p, x + 5, y + 5, 4.2);
        p.stroke();
      }
    }
    tilePattern = t;
  }

  function hex(k, x, y, r) {
    k.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + i * Math.PI / 3;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) k.moveTo(px, py); else k.lineTo(px, py);
    }
    k.closePath();
  }

  function drawSky(alt, opts) {
    opts = opts || {};
    const { W, H } = size();
    const c = ctx();
    const k = clamp(alt / 70000, 0, 1);
    const horizon = opts.horizon == null ? 0.78 : opts.horizon;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, NAVY);
    g.addColorStop(0.38, lerpColor('#0B1220', '#152238', 0.35 + k * 0.2));
    g.addColorStop(horizon, lerpColor(DUSK, '#10192b', k));
    if (alt < 6000) {
      const dusk = 1 - alt / 6000;
      g.addColorStop(0.86, lerpColor('#2a3a52', NAVY, k));
      g.addColorStop(1, lerpColor('#8a6754', '#1a2434', 1 - dusk * 0.7));
    } else {
      g.addColorStop(1, lerpColor('#1a2a44', NAVY, 0.35 + k * 0.5));
    }
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    const stars = G.stars || [];
    const sa = clamp((alt - 8000) / 28000, 0.08, 1);
    const par = (opts.parallax || 0) * 18;
    c.fillStyle = WHITE;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      if (s.r < 0.7 && i % 3) continue;
      c.globalAlpha = sa * (0.35 + 0.45 * s.a) * (alt < 12000 ? 0.35 : 1);
      c.fillRect(s.x * W + par * (0.2 + s.a), s.y * H * 0.72 + par * 0.15, s.r, s.r);
    }
    c.globalAlpha = 1;

    if (alt < 22000) {
      const haze = c.createLinearGradient(0, H * 0.55, 0, H);
      haze.addColorStop(0, 'rgba(36,52,79,0)');
      haze.addColorStop(1, 'rgba(36,52,79,' + (0.28 * (1 - alt / 22000)) + ')');
      c.fillStyle = haze;
      c.fillRect(0, H * 0.55, W, H * 0.45);
    }
  }

  function drawTitleSky() {
    const { W, H } = size();
    const c = ctx();
    loadArt();
    c.fillStyle = NAVY;
    c.fillRect(0, 0, W, H);
    if (!duskImg || !duskImg.complete || !duskImg.naturalWidth) return;
    const lay = padLayout();
    const horizonPx = 1656;
    const scale = Math.max(W / 1080, lay.gy / horizonPx, (H - lay.gy + 8) / (1920 - horizonPx));
    const drawW = 1080 * scale;
    const drawH = 1920 * scale;
    const x = (W - drawW) / 2;
    const y = lay.gy - horizonPx * scale;
    c.drawImage(duskImg, x, y, drawW, drawH);
  }

  function lerpColor(a, b, t) {
    const pa = hexToRgb(a), pb = hexToRgb(b);
    const r = Math.round(lerp(pa[0], pb[0], t));
    const g = Math.round(lerp(pa[1], pb[1], t));
    const bl = Math.round(lerp(pa[2], pb[2], t));
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }
  function hexToRgb(h) {
    const n = h.replace('#', '');
    return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
  }

  function drawEarthLimb(alt) {
    const k = clamp((alt - 16000) / 42000, 0, 1);
    if (k <= 0) return;
    const { W, H } = size();
    const c = ctx();
    const R = W * 2.35;
    const cy = H + R - lerp(H * 0.02, H * 0.30, k);
    c.save();
    c.beginPath();
    c.arc(W / 2, cy, R, Math.PI * 1.08, Math.PI * 1.92);
    c.strokeStyle = 'rgba(244,246,248,' + (0.55 + 0.35 * k) + ')';
    c.lineWidth = 1.4;
    c.stroke();
    c.beginPath();
    c.arc(W / 2, cy, R + 7, Math.PI * 1.1, Math.PI * 1.9);
    c.strokeStyle = 'rgba(183,192,204,' + (0.18 * k) + ')';
    c.lineWidth = 6;
    c.stroke();
    c.fillStyle = '#070b12';
    c.beginPath();
    c.arc(W / 2, cy, R - 1, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function steelGradient(x, w) {
    const c = ctx();
    const g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#10161e');
    g.addColorStop(0.07, '#4e5966');
    g.addColorStop(0.16, '#d5dee8');
    g.addColorStop(0.26, '#ffffff');
    g.addColorStop(0.34, '#eef3f8');
    g.addColorStop(0.46, '#c5ced8');
    g.addColorStop(0.58, '#7d8794');
    g.addColorStop(0.76, '#343e4c');
    g.addColorStop(1, '#0b1016');
    return g;
  }

  function polishSteel(w, h) {
    const c = ctx();
    const sky = c.createLinearGradient(0, -h, 0, 0);
    sky.addColorStop(0, 'rgba(186,214,255,0.34)');
    sky.addColorStop(0.28, 'rgba(244,246,248,0.08)');
    sky.addColorStop(0.62, 'rgba(183,192,204,0.02)');
    sky.addColorStop(0.82, 'rgba(224,160,96,0.20)');
    sky.addColorStop(1, 'rgba(11,18,32,0.16)');
    c.fillStyle = sky;
    c.fillRect(-w / 2, -h, w, h);

    const rim = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    rim.addColorStop(0, 'rgba(186,214,255,0.18)');
    rim.addColorStop(0.22, 'rgba(255,255,255,0)');
    rim.addColorStop(0.78, 'rgba(255,255,255,0)');
    rim.addColorStop(1, 'rgba(244,246,248,0.22)');
    c.fillStyle = rim;
    c.fillRect(-w / 2, -h, w, h);
  }

  function drawBooster(sc, o) {
    o = o || {};
    ensureSprites();
    const c = ctx();
    const w = 9 * sc, h = 71 * sc;
    const fins = o.fins || G.fins();
    c.save();
    c.fillStyle = steelGradient(-w / 2, w);
    c.fillRect(-w / 2, -h, w, h);
    polishSteel(w, h);

    const spec = c.createLinearGradient(-w * 0.22, 0, w * 0.08, 0);
    spec.addColorStop(0, 'rgba(255,255,255,0)');
    spec.addColorStop(0.45, 'rgba(255,255,255,0.72)');
    spec.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = spec;
    c.fillRect(-w * 0.22, -h, w * 0.3, h);

    const soot = c.createLinearGradient(0, -h * 0.28, 0, 0);
    soot.addColorStop(0, 'rgba(11,18,32,0)');
    soot.addColorStop(0.55, 'rgba(18,16,14,0.28)');
    soot.addColorStop(1, 'rgba(12,10,9,0.72)');
    c.fillStyle = soot;
    c.fillRect(-w / 2, -h * 0.28, w, h * 0.28);

    if (o.burn) {
      const belly = c.createLinearGradient(0, 0, 0, -16 * sc);
      belly.addColorStop(0, 'rgba(224,160,96,0.38)');
      belly.addColorStop(0.45, 'rgba(244,246,248,0.12)');
      belly.addColorStop(1, 'rgba(224,160,96,0)');
      c.fillStyle = belly;
      c.fillRect(-w / 2, -16 * sc, w, 16 * sc);
    }

    c.strokeStyle = 'rgba(11,18,32,0.34)';
    c.lineWidth = Math.max(0.6, sc * 0.11);
    for (let i = 1; i < 18; i++) {
      const y = -h * i / 18;
      c.beginPath(); c.moveTo(-w / 2, y); c.lineTo(w / 2, y); c.stroke();
    }
    c.strokeStyle = 'rgba(244,246,248,0.16)';
    c.lineWidth = Math.max(0.5, sc * 0.07);
    for (let i = 1; i < 5; i++) {
      const x = -w / 2 + w * i / 5;
      c.beginPath(); c.moveTo(x, -h); c.lineTo(x, 0); c.stroke();
    }

    c.fillStyle = 'rgba(255,255,255,0.72)';
    c.fillRect(-w * 0.30, -h, Math.max(1.1, sc * 0.16), h);

    if (o.fuel != null) {
      c.fillStyle = 'rgba(183,192,204,0.16)';
      c.fillRect(-w / 2 + sc, -h * 0.95 * o.fuel, w - 2 * sc, h * 0.95 * o.fuel);
    }
    if (o.walls) {
      c.strokeStyle = o.glowWalls ? WHITE : 'rgba(183,192,204,0.7)';
      c.lineWidth = { thin: 0.8, std: 1.6, thick: 3.2 }[o.walls] || 1.6;
      c.strokeRect(-w / 2, -h, w, h);
    }

    c.fillStyle = '#3a4452';
    c.fillRect(-w / 2 - sc * 0.55, -h * 0.78, sc * 0.55, h * 0.62);
    c.fillRect(w / 2, -h * 0.78, sc * 0.55, h * 0.62);

    c.fillStyle = '#1a212c';
    c.fillRect(-w / 2, -h - 2.1 * sc, w, 2.1 * sc);
    c.fillStyle = '#8b95a3';
    for (let i = 0; i < 6; i++) c.fillRect(-w / 2 + (i + 0.28) * w / 6, -h - 1.7 * sc, w / 13, 1.15 * sc);

    const big = fins.big ? 1.45 : 1;
    const fw = 4.2 * sc * big, fh = 3.2 * sc * big;
    const fy = -h + (fins.big ? 9 : 3) * sc;
    drawGridFin(-w / 2 - fw, fy, fw, fh, fins.n >= 2, o.glowFins);
    drawGridFin(w / 2, fy, fw, fh, fins.n >= 2, o.glowFins);
    if (fins.n >= 3) drawGridFin(-fw * 0.35, fy, fw * 0.7, fh, true, o.glowFins);

    c.fillStyle = WHITE;
    c.fillRect(-w / 2 - sc * 1.15, -64 * sc, sc * 1.15, sc * 0.9);
    c.fillRect(w / 2, -64 * sc, sc * 1.15, sc * 0.9);

    drawEngineBell(-w * 0.28, 0, sc * 1.15);
    drawEngineBell(0, 0, sc * 1.25);
    drawEngineBell(w * 0.28, 0, sc * 1.15);
    c.restore();
  }

  function drawGridFin(x, y, fw, fh, show, glow) {
    if (!show) return;
    const c = ctx();
    c.fillStyle = '#2a3340';
    c.fillRect(x, y, fw, fh);
    c.strokeStyle = glow ? WHITE : STEEL;
    c.lineWidth = Math.max(0.6, Math.abs(fw) * 0.04);
    c.strokeRect(x, y, fw, fh);
    c.beginPath();
    for (let i = 1; i < 4; i++) {
      c.moveTo(x + fw * i / 4, y);
      c.lineTo(x + fw * i / 4, y + fh);
    }
    c.stroke();
    c.fillStyle = 'rgba(244,246,248,0.28)';
    c.fillRect(x, y, fw, Math.max(0.6, fh * 0.08));
  }

  function drawEngineBell(x, y, r) {
    const c = ctx();
    c.fillStyle = '#1b222c';
    c.beginPath();
    c.moveTo(x - r * 0.7, y - r * 0.2);
    c.lineTo(x - r, y + r * 0.85);
    c.lineTo(x + r, y + r * 0.85);
    c.lineTo(x + r * 0.7, y - r * 0.2);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(183,192,204,0.45)';
    c.lineWidth = Math.max(0.5, r * 0.08);
    c.stroke();
  }

  function drawShip(sc, o) {
    o = o || {};
    ensureSprites();
    const c = ctx();
    const w = 9 * sc, h = 52 * sc;
    const shield = o.shield || G.shield();
    c.save();
    c.beginPath();
    c.moveTo(-w / 2, 0);
    c.lineTo(-w / 2, -h + 14 * sc);
    c.quadraticCurveTo(-w / 2, -h, 0, -h);
    c.quadraticCurveTo(w / 2, -h, w / 2, -h + 14 * sc);
    c.lineTo(w / 2, 0);
    c.closePath();
    c.fillStyle = steelGradient(-w / 2, w);
    c.fill();
    c.save();
    c.clip();
    polishSteel(w, h);
    c.restore();
    const shipSpec = c.createLinearGradient(-w * 0.1, 0, w * 0.28, 0);
    shipSpec.addColorStop(0, 'rgba(255,255,255,0)');
    shipSpec.addColorStop(0.5, 'rgba(255,255,255,0.42)');
    shipSpec.addColorStop(1, 'rgba(255,255,255,0)');
    c.save(); c.clip();
    c.fillStyle = shipSpec;
    c.fillRect(-w * 0.1, -h, w * 0.38, h);
    c.restore();

    if (shield !== 'none') {
      c.save();
      c.clip();
      const pat = c.createPattern(tilePattern, 'repeat');
      c.globalAlpha = shield === 'thin' ? 0.5 : shield === 'heavy' ? 0.98 : 0.9;
      c.fillStyle = pat || '#12161c';
      c.fillRect(-w / 2, -h + 8 * sc, w * 0.52, h - 8 * sc);
      c.restore();
    }

    c.strokeStyle = 'rgba(244,246,248,0.7)';
    c.lineWidth = Math.max(1, sc * 0.16);
    c.beginPath();
    c.moveTo(w / 2 - sc * 0.15, -h + 14 * sc);
    c.lineTo(w / 2 - sc * 0.15, -2 * sc);
    c.stroke();

    const bellyLight = c.createLinearGradient(0, 0, 0, -10 * sc);
    bellyLight.addColorStop(0, 'rgba(224,160,96,0.0)');
    bellyLight.addColorStop(1, 'rgba(224,160,96,0)');
    c.fillStyle = 'rgba(11,18,32,0.28)';
    c.fillRect(-w / 2, -8 * sc, w, 8 * sc);

    if (o.sats) {
      c.fillStyle = 'rgba(11,18,32,0.55)';
      c.fillRect(w * 0.06, -h * 0.72, w * 0.36, h * 0.3);
      c.fillStyle = STEEL;
      const rows = Math.min(30, Math.ceil(o.sats / 2));
      for (let i = 0; i < rows; i++) c.fillRect(w * 0.08, -h * 0.72 + (i + 0.5) * h * 0.3 / rows, w * 0.32, Math.max(1, h * 0.3 / rows * 0.5));
    }
    if (o.glow) {
      c.strokeStyle = 'rgba(244,246,248,' + o.glow + ')';
      c.lineWidth = 2;
      c.stroke();
    }

    drawFlap(-w / 2, -3 * sc, -1, sc, 3.2, 12, 16);
    drawFlap(w / 2, -3 * sc, 1, sc, 3.2, 12, 16);
    drawFlap(-w / 2, -h + 16 * sc, -1, sc, 2.0, 7, 10);
    drawFlap(w / 2, -h + 16 * sc, 1, sc, 2.0, 7, 10);
    c.restore();
  }

  function drawFlap(x, y, dir, sc, out, h1, h2) {
    const c = ctx();
    c.fillStyle = '#1c2430';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + dir * out * sc, y + sc);
    c.lineTo(x + dir * out * sc, y - h1 * sc);
    c.lineTo(x, y - h2 * sc);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(183,192,204,0.55)';
    c.lineWidth = Math.max(0.6, sc * 0.12);
    c.stroke();
  }

  function drawFlame(sc, power, altK, width, tightBurn) {
    if (power <= 0) return;
    const c = ctx();
    const landing = !!tightBurn;
    const tight = 1 - clamp(altK, 0, 1);
    const flick = 0.96 + Math.random() * 0.08;
    const len = sc * (landing ? 10 + 16 * power : 34 + 28 * power) * (landing ? 1 : 1 + altK * 1.15) * flick;
    const wd = sc * (width || 7) * (landing ? 0.72 : 1.05 + altK * 1.2);
    c.save();
    c.globalCompositeOperation = 'lighter';

    const sheath = c.createLinearGradient(0, 0, 0, len);
    sheath.addColorStop(0, 'rgba(186,214,255,' + (landing ? 0.18 : 0.28) + ')');
    sheath.addColorStop(0.35, 'rgba(224,160,96,' + (0.16 + 0.1 * tight) + ')');
    sheath.addColorStop(0.7, 'rgba(186,206,230,0.10)');
    sheath.addColorStop(1, 'rgba(186,206,230,0)');
    c.fillStyle = sheath;
    c.beginPath();
    c.moveTo(-wd * 0.72, 0);
    c.quadraticCurveTo(-wd * (0.95 + altK * 0.7), len * 0.42, 0, len);
    c.quadraticCurveTo(wd * (0.95 + altK * 0.7), len * 0.42, wd * 0.72, 0);
    c.fill();

    const outer = c.createLinearGradient(0, 0, 0, len * 0.92);
    outer.addColorStop(0, 'rgba(224,160,96,' + (0.95) + ')');
    outer.addColorStop(0.22, 'rgba(224,160,96,0.78)');
    outer.addColorStop(0.55, 'rgba(224,160,96,0.34)');
    outer.addColorStop(1, 'rgba(224,160,96,0)');
    c.fillStyle = outer;
    c.beginPath();
    c.moveTo(-wd * 0.48, 0);
    c.quadraticCurveTo(-wd * (0.62 + altK * 0.5), len * 0.4, 0, len * 0.92);
    c.quadraticCurveTo(wd * (0.62 + altK * 0.5), len * 0.4, wd * 0.48, 0);
    c.fill();

    const body = c.createLinearGradient(0, 0, 0, len * 0.78);
    body.addColorStop(0, 'rgba(255,255,255,0.98)');
    body.addColorStop(0.12, 'rgba(214,232,255,0.9)');
    body.addColorStop(0.32, 'rgba(224,160,96,0.78)');
    body.addColorStop(0.68, 'rgba(224,160,96,0.22)');
    body.addColorStop(1, 'rgba(224,160,96,0)');
    c.fillStyle = body;
    c.beginPath();
    c.moveTo(-wd * 0.26, 0);
    c.quadraticCurveTo(-wd * 0.3, len * 0.34, 0, len * 0.76);
    c.quadraticCurveTo(wd * 0.3, len * 0.34, wd * 0.26, 0);
    c.fill();

    const core = c.createLinearGradient(0, 0, 0, len * (landing ? 0.42 : 0.7));
    core.addColorStop(0, 'rgba(255,255,255,1)');
    core.addColorStop(0.18, 'rgba(230,242,255,0.98)');
    core.addColorStop(0.55, 'rgba(186,214,255,0.72)');
    core.addColorStop(1, 'rgba(186,214,255,0)');
    c.fillStyle = core;
    c.beginPath();
    c.moveTo(-wd * 0.09, 0);
    c.lineTo(-wd * 0.07, len * (landing ? 0.28 : 0.42));
    c.lineTo(0, len * (landing ? 0.4 : 0.68));
    c.lineTo(wd * 0.07, len * (landing ? 0.28 : 0.42));
    c.lineTo(wd * 0.09, 0);
    c.closePath();
    c.fill();

    if (!landing) {
      c.save();
      c.beginPath();
      c.moveTo(-wd * 0.09, 0);
      c.lineTo(-wd * 0.07, len * 0.42);
      c.lineTo(0, len * 0.68);
      c.lineTo(wd * 0.07, len * 0.42);
      c.lineTo(wd * 0.09, 0);
      c.closePath();
      c.clip();
      c.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 9; i++) {
        const y = len * (0.06 + i * 0.065);
        c.fillStyle = i % 2 ? 'rgba(186,214,255,0.16)' : 'rgba(255,255,255,0.10)';
        c.fillRect(-wd * 0.1, y, wd * 0.2, Math.max(1.1, len * 0.018));
      }
      c.restore();
      c.globalCompositeOperation = 'lighter';
    }

    const nozzle = c.createRadialGradient(0, sc * 0.8, 0, 0, sc * 1.6, wd * 0.42);
    nozzle.addColorStop(0, 'rgba(255,255,255,0.98)');
    nozzle.addColorStop(0.4, 'rgba(214,232,255,0.7)');
    nozzle.addColorStop(1, 'rgba(186,214,255,0)');
    c.fillStyle = nozzle;
    c.beginPath();
    c.ellipse(0, sc * (landing ? 1.6 : 2.2), wd * 0.2, sc * (landing ? 3.2 : 6.4) * power, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function engineLight(x, y, power, radius) {
    if (power <= 0) return;
    const c = ctx();
    c.save();
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, 'rgba(255,255,255,' + (0.34 * power) + ')');
    g.addColorStop(0.22, 'rgba(224,160,96,' + (0.28 * power) + ')');
    g.addColorStop(1, 'rgba(224,160,96,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawLatticeArm(x0, y, len, sc) {
    const c = ctx();
    const h = 5.2 * sc;
    c.strokeStyle = 'rgba(183,192,204,0.55)';
    c.lineWidth = Math.max(0.7, sc * 0.18);
    c.beginPath();
    c.moveTo(x0, y - h / 2); c.lineTo(x0 + len, y - h / 2);
    c.moveTo(x0, y + h / 2); c.lineTo(x0 + len, y + h / 2);
    c.stroke();
    const bays = Math.max(3, Math.round(len / (4.2 * sc)));
    c.beginPath();
    for (let i = 0; i < bays; i++) {
      const xa = x0 + len * i / bays, xb = x0 + len * (i + 1) / bays;
      c.moveTo(xa, y - h / 2); c.lineTo(xb, y + h / 2);
      c.moveTo(xa, y + h / 2); c.lineTo(xb, y - h / 2);
    }
    c.stroke();
  }

  let lastPadArms = null;

  function padArmState() { return lastPadArms; }

  function drawTowerSide(bx, by, sc, armsOpen, rocketX) {
    const c = ctx();
    const tw = 14 * sc, th = 146 * sc;
    c.save();
    c.fillStyle = '#080d14';
    c.fillRect(bx - tw / 2 + 1.4 * sc, by - th, tw, th);
    c.fillStyle = '#0b1119';
    c.fillRect(bx - tw / 2, by - th, tw, th);
    c.fillStyle = '#141c28';
    c.fillRect(bx - tw / 2, by - th, 1.8 * sc, th);
    c.fillRect(bx + tw / 2 - 1.8 * sc, by - th, 1.8 * sc, th);
    c.strokeStyle = 'rgba(120,132,148,0.38)';
    c.lineWidth = Math.max(0.55, sc * 0.16);
    const n = 24;
    for (let i = 0; i < n; i++) {
      const y0 = by - th * i / n, y1 = by - th * (i + 1) / n;
      c.beginPath();
      c.moveTo(bx - tw / 2, y0); c.lineTo(bx + tw / 2, y1);
      c.moveTo(bx + tw / 2, y0); c.lineTo(bx - tw / 2, y1);
      c.stroke();
      c.beginPath();
      c.moveTo(bx - tw / 2, y0); c.lineTo(bx + tw / 2, y0);
      c.stroke();
      if (i % 2 === 0) {
        c.beginPath();
        c.moveTo(bx - tw * 0.18, y0); c.lineTo(bx - tw * 0.18, y1);
        c.moveTo(bx + tw * 0.18, y0); c.lineTo(bx + tw * 0.18, y1);
        c.stroke();
      }
    }
    c.strokeStyle = 'rgba(183,192,204,0.28)';
    c.strokeRect(bx - tw / 2, by - th, tw, th);
    c.fillStyle = '#121924';
    c.fillRect(bx - tw / 2 - 1.2 * sc, by - th - 3 * sc, tw + 2.4 * sc, 3.2 * sc);
    drawLatticeArm(bx + tw / 2, by - 112 * sc, 16 * sc, sc);
    if (armsOpen != null) drawPadArms(bx, by, sc, rocketX == null ? bx + 22 * sc : rocketX, 'back');
    c.restore();
  }

  function drawPadJaw(x, y, sc, face) {
    const c = ctx();
    const w = 2.6 * sc, h = 11.4 * sc;
    const jx = face > 0 ? x : x - w;
    c.fillStyle = '#d5dde6';
    c.fillRect(jx, y - h / 2, w, h);
    c.fillStyle = '#8b95a3';
    c.fillRect(jx + 0.6 * sc, y - h / 2 + 1.6 * sc, 1.2 * sc, h - 3.2 * sc);
  }

  function drawPadArms(bx, by, sc, rocketX, layer) {
    const c = ctx();
    const tw = 14 * sc;
    const towerLeft = bx - tw / 2;
    const towerRight = bx + tw / 2;
    const ay = by - 84 * sc;
    const open = 5.8 * sc;
    const start = towerRight - 0.6 * sc;
    const leftJaw = rocketX - open;
    const rightJaw = rocketX + open;
    const farY = ay - 1.15 * sc;
    const nearY = ay + 1.15 * sc;
    const reach = rightJaw + 2.6 * sc - start;
    lastPadArms = {
      towerLeft,
      towerRight,
      ay,
      rocketX,
      minX: start,
      maxX: rightJaw + 2.6 * sc,
      leftJaw,
      rightJaw,
      farY,
      nearY,
    };
    if (reach < 4) return;
    c.save();
    if (layer !== 'front') {
      c.fillStyle = '#121a26';
      c.fillRect(towerRight - 1.4 * sc, ay - 6.4 * sc, 3.4 * sc, 12.8 * sc);
      c.fillStyle = '#1a2432';
      c.fillRect(towerRight - 0.4 * sc, ay - 5.2 * sc, 2.2 * sc, 10.4 * sc);
      drawArmBeam(start, farY, reach, sc * 0.92, 1);
      drawArmBeam(start, nearY, reach, sc, 1);
      drawPadJaw(leftJaw, farY, sc, 1);
      drawPadJaw(rightJaw, farY, sc, -1);
    }
    if (layer !== 'back') {
      drawPadJaw(leftJaw, nearY, sc, 1);
      drawPadJaw(rightJaw, nearY, sc, -1);
      drawPadJaw(leftJaw, farY, sc, 1);
      drawPadJaw(rightJaw, farY, sc, -1);
    }
    c.restore();
  }

  function drawArmBeam(x, ay, len, sc, dir) {
    const c = ctx();
    const h = 6.4 * sc;
    c.fillStyle = '#0e141d';
    c.fillRect(x + 1.1 * sc, ay - h / 2 + 1.1 * sc, len, h);
    c.fillStyle = '#1a2432';
    c.fillRect(x, ay - h / 2, len, h);
    c.strokeStyle = 'rgba(183,192,204,0.62)';
    c.lineWidth = Math.max(0.7, sc * 0.14);
    c.beginPath();
    c.moveTo(x, ay - h / 2); c.lineTo(x + len, ay - h / 2);
    c.moveTo(x, ay + h / 2); c.lineTo(x + len, ay + h / 2);
    c.stroke();
    const bays = Math.max(3, Math.round(len / (3.2 * sc)));
    c.beginPath();
    for (let i = 0; i < bays; i++) {
      const xa = x + len * i / bays, xb = x + len * (i + 1) / bays;
      c.moveTo(xa, ay - h / 2); c.lineTo(xb, ay + h / 2);
      c.moveTo(xa, ay + h / 2); c.lineTo(xb, ay - h / 2);
    }
    c.stroke();
    c.strokeStyle = 'rgba(244,246,248,0.35)';
    c.beginPath();
    c.moveTo(x, ay - h / 2); c.lineTo(x + len, ay - h / 2);
    c.stroke();
    const jawX = dir > 0 ? x + len - 2.6 * sc : x;
    c.fillStyle = '#d5dde6';
    c.fillRect(jawX, ay - 6.2 * sc, 2.6 * sc, 12.2 * sc);
    c.fillStyle = '#8b95a3';
    c.fillRect(jawX + 0.6 * sc, ay - 4.2 * sc, 1.2 * sc, 8.2 * sc);
  }

  function drawArms(tx, ay, sc, close, aligned) {
    const c = ctx();
    const gap = lerp(15.5, 5.2, close || 0);
    const len = 11 * sc;
    c.fillStyle = '#121a26';
    c.fillRect(tx - 6 * sc, ay - 5.2 * sc, 12 * sc, 10 * sc);
    drawArmBeam(tx - gap * sc - len, ay, len, sc, 1);
    drawArmBeam(tx + gap * sc, ay, len, sc, -1);
    if (aligned) {
      c.strokeStyle = 'rgba(244,246,248,0.45)';
      c.lineWidth = 1;
      c.strokeRect(tx - gap * sc - len, ay - 3.2 * sc, len, 6.4 * sc);
      c.strokeRect(tx + gap * sc, ay - 3.2 * sc, len, 6.4 * sc);
    }
  }

  function drawPadSmoke(cx, gy, sc, power) {
    if (power <= 0) return;
    loadArt();
    if (smokeSheet && smokeSheet.complete && !puffSprites) preparePuffs();
    if (!puffSprites) return;
    const c = ctx();
    const { W } = size();
    const t = (S() && S().t) || 0;
    c.save();
    const glow = c.createRadialGradient(cx, gy - 4 * sc, 0, cx, gy - 6 * sc, 54 * sc);
    glow.addColorStop(0, 'rgba(255,236,210,' + (0.22 * power) + ')');
    glow.addColorStop(0.4, 'rgba(224,160,96,' + (0.16 * power) + ')');
    glow.addColorStop(1, 'rgba(224,160,96,0)');
    c.fillStyle = glow;
    c.fillRect(cx - 64 * sc, gy - 40 * sc, 128 * sc, 50 * sc);

    const count = 22;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const lane = Math.floor(i / 2);
      const speed = 14 + (i % 5) * 4;
      const roll = ((t * speed + i * 27) % (W * 0.55));
      const x = cx + side * (6 * sc + lane * 8 * sc + roll * 0.55);
      const y = gy - (4 + (i % 5) * 6) * sc - Math.sin(t * 1.1 + i) * 5 * sc;
      const scale = (0.34 + (i % 6) * 0.05) * (0.95 + power * 0.16);
      const sizePx = 512 * scale * (sc / 3.1);
      const near = Math.abs(x - cx) < 52 * sc;
      const sprite = near ? warmPuffs[i % 4] : puffSprites[i % 4];
      c.save();
      c.translate(x, y);
      c.rotate(((i * 0.85) % 6.28) - 3.14 + Math.sin(t * 0.45 + i) * 0.16);
      c.globalAlpha = 0.78 + power * 0.14;
      c.drawImage(sprite, -sizePx / 2, -sizePx * 0.58, sizePx, sizePx);
      c.restore();
    }
    c.globalAlpha = 1;
    c.restore();
  }

  function drawGulf(gy) {
    const { W, H } = size();
    const c = ctx();
    const waterTop = Math.min(H - 8, gy - 10);
    const g = c.createLinearGradient(0, waterTop, 0, gy + 8);
    g.addColorStop(0, 'rgba(36,52,79,0)');
    g.addColorStop(0.45, 'rgba(28,42,62,0.55)');
    g.addColorStop(1, 'rgba(12,20,32,0.9)');
    c.fillStyle = g;
    c.fillRect(0, waterTop, W, Math.max(0, gy - waterTop + 8));
    c.strokeStyle = 'rgba(183,192,204,0.18)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, gy - 8);
    c.lineTo(W, gy - 8);
    c.stroke();
  }

  function drawPad(cx, gy, sc) {
    const { W, H } = size();
    const c = ctx();
    drawGulf(gy);
    c.fillStyle = '#0a1018';
    c.fillRect(0, gy, W, H - gy + 2);
    c.fillStyle = 'rgba(183,192,204,0.16)';
    c.fillRect(0, gy, W, 1);
    c.strokeStyle = 'rgba(183,192,204,0.08)';
    for (let x = 0; x < W; x += 28) { c.beginPath(); c.moveTo(x, gy); c.lineTo(x + 10, H); c.stroke(); }
    const mh = 22 * sc, mw = 30 * sc;
    c.fillStyle = '#1a2330';
    c.fillRect(cx - mw / 2, gy - mh, mw, 3.4 * sc);
    c.fillStyle = '#243044';
    for (let i = 0; i < 3; i++) {
      c.fillRect(cx - mw / 2 + i * (mw / 2) - (i === 1 ? sc * 1.5 : i === 2 ? sc * 3 : 0), gy - mh, 2.6 * sc, mh);
    }
    c.strokeStyle = 'rgba(244,246,248,0.22)';
    c.lineWidth = 1;
    c.strokeRect(cx - mw / 2, gy - mh, mw, 3.4 * sc);
  }

  function drawGroundSilhouette(gy, scroll) {
    const { W, H } = size();
    const c = ctx();
    if (gy > H + 40) return;
    c.fillStyle = '#070b12';
    c.beginPath();
    c.moveTo(0, H);
    c.lineTo(0, gy);
    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * W;
      const y = gy + Math.sin(i * 1.7 + (scroll || 0) * 0.002) * 3;
      c.lineTo(x, y);
    }
    c.lineTo(W, H);
    c.closePath();
    c.fill();
  }

  function drawSteam(list) {
    ensureSprites();
    const c = ctx();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const a = clamp(p.life / p.max, 0, 1);
      const r = p.r * (1.6 + (1 - a) * 1.8);
      c.globalAlpha = a * 0.55;
      c.drawImage(smokeSprite, p.x - r, p.y - r, r * 2, r * 2);
    }
    c.globalAlpha = 1;
  }

  function drawParticles(particles, toS, sceneAlt) {
    ensureSprites();
    const c = ctx();
    const { H } = size();
    const smokeCount = particles.reduce((n, p) => n + ((p.smoke || p.vapor) ? 1 : 0), 0);
    const smokeStep = smokeCount > 36 ? Math.ceil(smokeCount / 36) : 1;
    let smokeSeen = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if ((p.smoke || p.vapor) && smokeStep > 1 && (smokeSeen++ % smokeStep)) continue;
      let x = p.x, y = p.y;
      if (p.spark && toS) { const s = toS(p.wx, p.wy); x = s[0] + p.x; y = s[1] + p.y; }
      if (p.spark && !toS) continue;
      if (!toS && p.wy != null && sceneAlt != null) y += (sceneAlt - p.wy) * (H * 0.42 / 124);
      const a = clamp(p.life / p.max, 0, 1);
      if (p.smoke || p.vapor) {
        const r = p.r * (p.smoke ? 1.6 + (1 - a) * 1.4 : 1.2);
        c.globalAlpha = a * (p.vapor ? 0.28 : 0.42);
        c.drawImage(smokeSprite, x - r, y - r * 0.72, r * 2.1, r * 1.7);
      } else {
        c.globalAlpha = a;
        c.fillStyle = 'rgb(' + p.c + ')';
        c.beginPath();
        c.arc(x, y, p.r, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  function padLayout() {
    const { W, H } = size();
    const portrait = W < H;
    const sc = portrait ? (H * 0.47) / 124 : (H * 0.58) / 146;
    const gy = H * (portrait ? 0.985 : 0.96);
    const rx = W * 0.5;
    const towerX = rx - 22 * sc;
    return { sc, gy, rx, towerX, portrait };
  }

  function ascentCamera(A, st) {
    const { W, H } = size();
    const portrait = W < H;
    if (!A.view) A.view = { follow: 0, hold: 0, sc: 0, rx: 0, ry: 0, gy: 0, tilt: 0 };
    const V = A.view;
    const padSc = portrait ? (H * 0.46) / 124 : (H * 0.58) / 146;
    const climbSc = portrait ? (H * 0.36) / 124 : (H * 0.42) / 124;
    const highSc = portrait ? (H * 0.32) / 124 : (H * 0.36) / 124;
    const cleared = st.h > 72;
    if (A.countdown > 0 || (!cleared && !A.staged)) {
      V.follow = 0;
      V.hold = 0;
    } else if (V.follow < 1) {
      V.hold += 1 / 60;
      if (V.hold > 0.55) V.follow = Math.min(1, V.follow + 0.018);
    }
    const altK = clamp(st.h / 55000, 0, 1);
    const targetSc = lerp(padSc, lerp(climbSc, highSc, altK), V.follow);
    V.sc = V.sc ? lerp(V.sc, targetSc, 0.06) : targetSc;
    const sc = V.sc;
    const groupShift = portrait ? -10 * sc : -8 * sc;
    const padRx = W * 0.54 + groupShift;
    const climbRx = W * (portrait ? 0.40 : 0.42);
    V.rx = lerp(padRx, climbRx, V.follow) - (A.drift || 0) * sc;
    const padGy = H * (portrait ? 0.76 : 0.84);
    const padRy = padGy - 22 * sc - st.h * sc;
    const chaseRy = H * lerp(0.58, 0.50, altK);
    V.ry = lerp(padRy, chaseRy, V.follow);
    V.gy = V.ry + st.h * sc + 22 * sc;
    V.tilt = lerp(0, 0.045 + altK * 0.04, V.follow);
    V.towerX = V.rx - 22 * sc;
    const noseClear = portrait ? 198 : H * 0.22;
    const noseY = V.ry - 125 * sc;
    if (V.follow < 0.2 && noseY < noseClear) {
      const shift = noseClear - noseY;
      V.ry += shift;
      V.gy += shift;
    }
    if (A.staged) {
      V.sc = lerp(V.sc, highSc * 0.86, 0.08);
      V.ry = lerp(V.ry, H * 0.50, 0.08);
    }
    return V;
  }

  function landingCamera(L) {
    const { W, H } = size();
    const portrait = W < H;
    const hgt = L.y - L.catchY;
    if (!L.view) L.view = { sc: 0, settle: 0 };
    let targetSc;
    if (hgt > 900) targetSc = portrait ? H * 0.42 / 220 : H * 0.50 / 240;
    else if (hgt > 280) targetSc = portrait ? H * 0.50 / 170 : H * 0.56 / 180;
    else targetSc = portrait ? H * 0.46 / 130 : H * 0.52 / 140;
    if (L.caught) {
      L.view.settle = Math.min(1, (L.view.settle || 0) + 0.04);
      targetSc = portrait ? H * 0.48 / 128 : H * 0.54 / 136;
    }
    L.view.sc = L.view.sc ? lerp(L.view.sc, targetSc, L.caught ? 0.12 : 0.07) : targetSc;
    const sc = L.view.sc;
    const gy = H * 0.97;
    const anchor = L.caught ? 100 : lerp(hgt > 700 ? 40 : 100, L.y, 0.15);
    const camY = L.caught ? 78 : Math.max(L.y * 0.15, Math.min(L.y - 10, hgt > 700 ? 70 : 90));
    return { sc, gy, camY, portrait, settle: L.caught ? Math.sin(Math.min(1, L.settle || 0) * Math.PI) * 4 * (1 - (L.view.settle || 0)) : 0 };
  }

  function drawCatchTower(tx, ty, sc) {
    drawTowerSide(tx, ty, sc, null);
    const c = ctx();
    c.fillStyle = '#1a2330';
    c.fillRect(tx - 16 * sc, ty - 22 * sc, 32 * sc, 3.4 * sc);
    c.fillRect(tx - 15 * sc, ty - 22 * sc, 2.6 * sc, 22 * sc);
    c.fillRect(tx + 12.4 * sc, ty - 22 * sc, 2.6 * sc, 22 * sc);
  }

  root.ChopsticksGfx = {
    NAVY, WHITE, STEEL, DUSK, AMBER,
    attach, drawSky, drawTitleSky, drawEarthLimb, drawBooster, drawShip, drawFlame, engineLight,
    drawTowerSide, drawArms, drawPadArms, padArmState, drawGulf, drawPadSmoke, drawPad, drawGroundSilhouette, drawSteam, drawParticles,
    padLayout, ascentCamera, landingCamera, drawCatchTower
  };
})(typeof window !== 'undefined' ? window : globalThis);
