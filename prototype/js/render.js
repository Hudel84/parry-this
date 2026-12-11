// Parry This! — Rendering-Helfer und Effekte im Holzschnitt-Stil
(function () {
  const R = (PT.Render = {});
  const RED = '#b3191c';
  const RED_DARK = '#6e0c0e';
  const INK = '#120c0a';
  const PAPER = '#e8dcc0';
  R.COLORS = { RED, RED_DARK, INK, PAPER };

  R.images = {};
  R.loadImages = function (map) {
    return Promise.all(Object.entries(map).map(([k, src]) => new Promise((res) => {
      const img = new Image();
      img.onload = () => { R.images[k] = img; res(); };
      img.onerror = () => { console.warn('Bild fehlt:', src); res(); };
      img.src = src;
    })));
  };

  // ---------- Zufall mit Seed (fuer stabile "kochende" Linien) ----------
  R.hash = function (n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // ---------- Pergament-Struktur, einmal vorberechnet ----------
  R.makeGrain = function (w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random();
      const d = v < 0.5 ? 0 : 255;
      img.data[i] = d; img.data[i + 1] = d * 0.92; img.data[i + 2] = d * 0.8;
      img.data[i + 3] = Math.random() * 22;
    }
    g.putImageData(img, 0, 0);
    // Fasern / Flecken
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(60,40,20,${Math.random() * 0.05})`;
      g.beginPath();
      g.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 120,
        10 + Math.random() * 60, Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  };

  R.makeVignette = function (w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(w / 2, h * 0.48, h * 0.3, w / 2, h * 0.5, h * 0.95);
    grd.addColorStop(0, 'rgba(10,6,4,0)');
    grd.addColorStop(1, 'rgba(10,6,4,0.85)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    return c;
  };

  // ---------- Partikel: Funken & Tintenspritzer ----------
  R.particles = [];
  R.spawnSparks = function (x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 500 + Math.random() * 1400;
      R.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 200, life: 0,
        max: 250 + Math.random() * 450, len: 18 + Math.random() * 50,
        w: 2 + Math.random() * 4, color: color || (Math.random() < 0.6 ? RED : INK), kind: 'spark',
      });
    }
  };
  R.spawnInk = function (x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 150 + Math.random() * 700;
      R.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0,
        max: 400 + Math.random() * 600, r: 3 + Math.random() * 14,
        color: color || RED, kind: 'blob',
      });
    }
  };
  R.updateParticles = function (dt) {
    for (const p of R.particles) {
      p.life += dt * 1000;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 1600 * dt; p.vx *= 0.97;
    }
    R.particles = R.particles.filter((p) => p.life < p.max);
  };
  R.drawParticles = function (g) {
    for (const p of R.particles) {
      const k = 1 - p.life / p.max;
      g.globalAlpha = Math.min(1, k * 1.5);
      if (p.kind === 'spark') {
        const sp = Math.hypot(p.vx, p.vy) || 1;
        g.strokeStyle = p.color; g.lineWidth = p.w * k + 0.5; g.lineCap = 'butt';
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - (p.vx / sp) * p.len * k, p.y - (p.vy / sp) * p.len * k);
        g.stroke();
      } else {
        g.fillStyle = p.color;
        g.beginPath(); g.arc(p.x, p.y, p.r * (0.4 + k * 0.6), 0, Math.PI * 2); g.fill();
      }
    }
    g.globalAlpha = 1;
  };

  // ---------- Holzschnitt-Strahlenkranz (fuer CLANG und Glint) ----------
  // Gezackter Stern mit stabilem Seed, damit er nicht flackert.
  R.drawBurst = function (g, x, y, rInner, rOuter, spikes, color, seed, rot = 0) {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = rot + (i / (spikes * 2)) * Math.PI * 2;
      const jitter = 0.6 + R.hash(seed + i) * 0.8;
      const r = i % 2 === 0 ? rOuter * jitter : rInner;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
  };

  // Vierzackiger Glint (Klingen-Blitz)
  R.drawGlint = function (g, x, y, size, alpha, rot = 0) {
    g.save();
    g.translate(x, y); g.rotate(rot);
    g.globalAlpha = alpha;
    g.fillStyle = RED;
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.beginPath();
      g.moveTo(0, -size * 0.09); g.lineTo(size, 0); g.lineTo(0, size * 0.09);
      g.closePath(); g.fill();
    }
    g.fillStyle = PAPER;
    g.beginPath(); g.arc(0, 0, size * 0.1, 0, Math.PI * 2); g.fill();
    g.restore();
  };

  // ---------- Schraffur-Hiebe (Treffer beim Tod) ----------
  R.drawSlash = function (g, x1, y1, x2, y2, width, color, seed) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x1, y1);
    const steps = 14;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const w = Math.sin(t * Math.PI) * width * (0.7 + R.hash(seed + i) * 0.6);
      g.lineTo(x1 + dx * t + nx * w, y1 + dy * t + ny * w);
    }
    g.lineTo(x2, y2);
    for (let i = steps - 1; i > 0; i--) {
      const t = i / steps;
      const w = Math.sin(t * Math.PI) * width * 0.25;
      g.lineTo(x1 + dx * t - nx * w, y1 + dy * t - ny * w);
    }
    g.closePath(); g.fill();
  };

  // ---------- Text im Holzschnitt-Look ----------
  // Rauer Rand: mehrfach leicht versetzt in Tinte, dann Farbe obendrauf.
  R.woodText = function (g, text, x, y, font, fill, outline, seed = 1, rough = 3) {
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (outline) {
      g.fillStyle = outline;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = rough + R.hash(seed + i) * rough;
        g.fillText(text, x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
    }
    g.fillStyle = fill;
    g.fillText(text, x, y);
  };
})();
