// Parry This! — Spielschleife, Zustaende, Eingabe, Kamera
(function () {
  const C = PT.CONFIG;
  const R = PT.Render;
  const A = PT.Audio;
  const W = C.width, H = C.height;
  const clamp01 = (t) => Math.max(0, Math.min(1, t));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const canvas = document.getElementById('game');
  const g = canvas.getContext('2d');

  // ---------- Zustand ----------
  const S = (PT.State = {
    mode: 'loading',          // loading | menu | select | fight | dead | victory | complete
    bossIdx: 0,               // aktueller / ausgewaehlter Boss (Index in PT.BOSSES)
    introAt: -1e9,            // Echtzeit: Boss-Vorstellung
    paused: false,
    debug: false,
    gameNow: 0,               // Spielzeit (ms), von Zeitlupe beeinflusst
    realNow: 0,
    lastFrameReal: 0,
    hitstopUntil: 0,          // Echtzeit
    slowmoUntil: 0,           // Echtzeit
    modeAt: 0,                // Echtzeit, wann der Modus begann
    boss: null,
    player: null,
    fightStart: 0,
    fightTime: 0,
    lastDelta: null,          // ms relativ zum Einschlag (Debug)
    deathCause: null,         // early | late | feint
    deathLine: '', deathSub: '',
    clang: null,              // { at, x, y, seed }
    shake: 0,
    flash: null,              // { color, at, dur }
    saves: null,              // alle Spielstaende { active, slots[] }
    stats: null,              // = aktiver Spielstand
    newBest: false,
    menuIdx: 0,               // Auswahl im Hauptmenue
    confirmNew: false,        // "Spielstand ueberschreiben?" wartet auf Bestaetigung
    run: null,                // { hardcore } waehrend eines Laufs
  });

  // ---------- Spielstaende (mehrere Slots, jeder mit eigenem Todeszaehler) ----------
  const SLOTS = 3;
  function blankSlot() {
    return { used: false, deaths: 0, wins: 0, unlocked: 1, bestPer: {}, deathsPer: {}, secretFound: false,
      hcRuns: 0, hcDeaths: 0, hcBest: 0, hcCleared: 0, last: 0 };
  }
  function loadSaves() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem('parrythis.saves') || 'null'); } catch (e) {}
    if (!data || !Array.isArray(data.slots)) {
      data = { active: 0, slots: [] };
      // Spielstand aus der Zeit vor den Savegames wird zu Slot I
      try {
        const old = JSON.parse(localStorage.getItem('parrythis.stats') || 'null');
        if (old) data.slots[0] = Object.assign(blankSlot(), old, { used: true, last: Date.now() });
      } catch (e) {}
    }
    for (let i = 0; i < SLOTS; i++) data.slots[i] = Object.assign(blankSlot(), data.slots[i] || {});
    data.active = Math.max(0, Math.min(SLOTS - 1, data.active | 0));
    return data;
  }
  function setSlot(i) { S.saves.active = i; S.stats = S.saves.slots[i]; }
  S.saves = loadSaves();
  setSlot(S.saves.active);
  const bossDef = () => PT.BOSSES[S.bossIdx];
  const MAIN = PT.BOSSES.filter((b) => !b.secret).length;   // Anzahl regulaerer Bosse
  const visibleCount = () => MAIN + (S.stats.secretFound ? PT.BOSSES.length - MAIN : 0);
  const legendLabel = (i) => (PT.BOSSES[i].secret ? 'SECRET LEGEND' : `LEGEND ${ROMAN[i]} OF ${ROMAN[MAIN - 1]}`);
  const isLocked = (i) => (PT.BOSSES[i].secret ? !S.stats.secretFound : i >= S.stats.unlocked);
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  function saveStats(touch = true) {
    if (touch) { S.stats.used = true; S.stats.last = Date.now(); }
    try { localStorage.setItem('parrythis.saves', JSON.stringify(S.saves)); } catch (e) {}
  }
  const hardcore = () => !!(S.run && S.run.hardcore);

  // ---------- Skalierung auf Fenstergroesse ----------
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = Math.floor(W * scale) + 'px';
    canvas.style.height = Math.floor(H * scale) + 'px';
    canvas.width = Math.floor(W * scale * dpr);
    canvas.height = Math.floor(H * scale * dpr);
    S.pixelScale = (W * scale * dpr) / W;
  }
  window.addEventListener('resize', resize);
  resize();

  let grain, grain2, vignette;

  // ---------- Kampf starten ----------
  function startFight() {
    S.mode = 'fight';
    S.modeAt = S.realNow;
    S.boss = new PT.Boss(bossDef());
    S.player = { pressedAt: null, result: null, guardAt: null };
    S.lastDelta = null;
    S.clang = null;
    S.newBest = false;
    R.particles = [];
    // Vorstellung nur beim ersten Versuch lang, bei Retry kurz (schnell wieder rein!)
    const fresh = S.lastFoughtIdx !== S.bossIdx;
    S.lastFoughtIdx = S.bossIdx;
    const introMs = fresh ? 2600 : 700;
    S.introAt = fresh ? S.realNow : -1e9;
    if (fresh) A.play('intro', { volume: 0.8 });
    if (fresh && bossDef().secret) A.play('phone', { volume: 0.9, delay: 0.6 });
    S.fightStart = S.gameNow + introMs;
    S.boss.planAttack(S.gameNow + introMs + 300);
    A.setAmbient(1, 0.6);
  }

  // praezise Spielzeit zum Zeitpunkt des Tastendrucks (zwischen zwei Frames)
  function preciseGameNow() {
    const real = performance.now();
    return S.gameNow + Math.min(50, real - S.lastFrameReal) * currentTimeScale(real);
  }
  function currentTimeScale(real) {
    if (S.paused) return 0;
    if (real < S.hitstopUntil) return 0;
    if (real < S.slowmoUntil) return C.slowmoScale * C.timeScale;
    return C.timeScale;
  }

  // ---------- Hauptmenue ----------
  // Steuerung: Pfeile hoch/runter (oder W/S) waehlen, links/rechts (A/D) wechselt den Spielstand,
  // Leertaste oder Enter bestaetigt. Keine Tasten in der Naehe der Leertaste.
  const MENU = [
    { id: 'new', label: 'New Game', hint: 'Begin anew at Legend I. Wipes this save.' },
    { id: 'continue', label: 'Continue', hint: 'Return to the furthest legend this save has reached.' },
    { id: 'select', label: 'Choose Legend', hint: 'Fight any legend this save has unsealed.' },
    { id: 'hardcore', label: 'Hardcore', hint: 'One life. Die once and you start over at Legend I. Survive all six and meet the one behind it all.' },
  ];
  const MENU_Y0 = 470, MENU_DY = 78;
  const SLOT_Y = 345;
  const menuEnabled = (it) => it.id !== 'continue' || S.stats.used;
  function menuMove(dir) {
    S.confirmNew = false;
    do { S.menuIdx = (S.menuIdx + MENU.length + dir) % MENU.length; } while (!menuEnabled(MENU[S.menuIdx]));
    A.play('glint', { volume: 0.25, rate: 1.5 });
  }
  function slotMove(dir) {
    S.confirmNew = false;
    setSlot((S.saves.active + SLOTS + dir) % SLOTS);
    saveStats(false);
    if (!menuEnabled(MENU[S.menuIdx])) S.menuIdx = 0;
    A.play('glint', { volume: 0.25, rate: 1.2 });
  }
  function menuActivate() {
    const it = MENU[S.menuIdx];
    if (!menuEnabled(it)) return;
    if (it.id === 'new') {
      if (S.stats.used && !S.confirmNew) { S.confirmNew = true; A.play('glint', { volume: 0.4, rate: 0.7 }); return; }
      S.confirmNew = false;
      S.saves.slots[S.saves.active] = blankSlot();
      setSlot(S.saves.active);
      saveStats();
      beginRun(0, false);
    } else if (it.id === 'continue') {
      beginRun(Math.min(MAIN, S.stats.unlocked) - 1, false);
    } else if (it.id === 'select') {
      S.mode = 'select'; S.modeAt = S.realNow;
      S.bossIdx = Math.min(MAIN, S.stats.unlocked) - 1;
      titleBoss();
    } else if (it.id === 'hardcore') {
      S.stats.hcRuns++;
      saveStats();
      beginRun(0, true);
    }
  }
  function beginRun(idx, hc) {
    S.paused = false;
    S.bossIdx = idx;
    S.run = { hardcore: hc };
    S.lastFoughtIdx = null;      // immer mit Boss-Vorstellung beginnen
    saveStats();
    A.startAmbient(); startFight();
  }

  // ---------- Eingabe ----------
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    A.resume();
    if (e.code === 'F1') { e.preventDefault(); S.debug = !S.debug; return; }
    // Ton an/aus auf F2: weit weg von der Leertaste (M wurde oft aus Versehen gedrueckt)
    if (e.code === 'F2') { e.preventDefault(); A.toggleMute(); return; }
    const confirm = e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter';

    if (S.mode === 'menu') {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') return menuMove(-1);
      if (e.code === 'ArrowDown' || e.code === 'KeyS') return menuMove(1);
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') return slotMove(-1);
      if (e.code === 'ArrowRight' || e.code === 'KeyD') return slotMove(1);
      if (e.code === 'Escape') { S.confirmNew = false; return; }
      if (confirm) menuActivate();
      return;
    }

    if (e.code === 'Escape') {
      if (S.mode === 'fight') {
        // erstes Esc: Pause, zweites Esc: zurueck ins Hauptmenue
        if (S.paused) { S.paused = false; if (A.ctx) A.ctx.resume(); toMenu(); }
        else { S.paused = true; if (A.ctx) A.ctx.suspend(); }
      } else toMenu();
      return;
    }

    if (S.mode === 'select') {
      const n = visibleCount();
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') { S.bossIdx = (S.bossIdx + n - 1) % n; titleBoss(); return; }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') { S.bossIdx = (S.bossIdx + 1) % n; titleBoss(); return; }
      // Test-Abkuerzung: Shift+U schaltet alle Bosse frei
      // (zweimal druecken: auch den geheimen Boss)
      if (e.code === 'KeyU' && e.shiftKey) {
        if (S.stats.unlocked >= MAIN) S.stats.secretFound = true;
        S.stats.unlocked = MAIN; saveStats(); return;
      }
      if (confirm && !isLocked(S.bossIdx)) beginRun(S.bossIdx, false);
      return;
    }

    if (e.code !== 'Space') return;
    if (S.paused) { S.paused = false; if (A.ctx) A.ctx.resume(); return; }

    if (S.mode === 'dead') {
      if (S.realNow - S.modeAt > 700) {
        // Hardcore: ein Tod, und alles beginnt von vorn
        if (hardcore()) { S.bossIdx = 0; S.lastFoughtIdx = null; }
        startFight();
      }
      return;
    }
    if (S.mode === 'victory') {
      if (S.realNow - S.modeAt > 1800) {
        if (S.bossIdx < MAIN - 1) { S.bossIdx++; startFight(); }
        else if (S.bossIdx === MAIN - 1 && hardcore() && PT.BOSSES[MAIN]) {
          // Hardcore geschafft: der geheime Boss erscheint
          S.stats.secretFound = true; saveStats();
          S.bossIdx = MAIN; startFight();
        }
        else {
          if (hardcore() && bossDef().secret) { S.stats.hcCleared++; saveStats(); }
          S.mode = 'complete'; S.modeAt = S.realNow; A.play('victory', { volume: 0.8 });
        }
      }
      return;
    }
    if (S.mode === 'complete') { if (S.realNow - S.modeAt > 1500) toMenu(); return; }
    if (S.mode === 'fight') onParryPress();
  });

  // Klick / Touch = Leertaste (fuer Tests am Handy); im Hauptmenue: Eintrag anklicken
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (W / r.width), y = (e.clientY - r.top) * (H / r.height);
    if (S.mode === 'menu') {
      A.resume();
      if (Math.abs(y - SLOT_Y) < 40) { if (x < W / 2 - 200) slotMove(-1); else if (x > W / 2 + 200) slotMove(1); return; }
      const i = Math.round((y - MENU_Y0) / MENU_DY);
      if (i >= 0 && i < MENU.length && Math.abs(y - (MENU_Y0 + i * MENU_DY)) < 34 && Math.abs(x - W / 2) < 260 && menuEnabled(MENU[i])) {
        if (S.menuIdx !== i) S.confirmNew = false;
        S.menuIdx = i; menuActivate();
      }
      return;
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
  });

  function toMenu() {
    S.mode = 'menu'; S.modeAt = S.realNow; S.paused = false; S.confirmNew = false;
    if (isLocked(S.bossIdx)) S.bossIdx = Math.min(MAIN, S.stats.unlocked) - 1;
    S.run = null;
    S.player = null;
    if (!menuEnabled(MENU[S.menuIdx])) S.menuIdx = 0;
    titleBoss();
    A.setAmbient(0.6, 0.8);
  }
  function titleBoss() { S.boss = new PT.Boss(bossDef()); }

  // kleiner Hinweis unten rechts: Esc fuehrt ins Hauptmenue
  function escHint() {
    g.save();
    g.font = `24px "IM Fell English", serif`;
    g.fillStyle = 'rgba(232,220,192,0.6)';
    g.textAlign = 'right'; g.textBaseline = 'middle';
    g.fillText('Esc: main menu', W - 40, H - 40);
    g.restore();
  }

  function onParryPress() {
    const b = S.boss, p = S.player;
    if (b.state !== 'attacking' || !b.plan) return;      // waehrend Taumeln ignorieren
    if (p.pressedAt != null) return;                      // nur ein Versuch pro Angriff
    if (S.gameNow < S.fightStart) return;                 // waehrend der Boss-Vorstellung
    const now = preciseGameNow();
    const plan = b.plan;
    const delta = now - b.impactAt();
    p.pressedAt = now;
    p.guardAt = S.realNow;
    S.lastDelta = delta;
    if (delta >= -b.parryEarly && delta <= b.parryLate) {
      parrySuccess(now);
    } else if (delta < -b.parryEarly) {
      const feinting = plan.feintAt != null && now >= plan.feintAt && now < plan.feintAt + 400;
      p.result = feinting ? 'feint' : 'early';
      A.play('glint', { volume: 0.35, rate: 0.6 });
      b.punish(now);
    }
  }

  function parrySuccess(now) {
    const b = S.boss;
    S.player.result = 'parry';
    S.player.parryAt = S.realNow;
    const res = b.onParried(now);
    const combo = res === 'next';
    // CLANG!  (mitten in einer Kombo: kurzer Hitstop, keine Zeitlupe – es geht sofort weiter)
    S.hitstopUntil = S.realNow + (combo ? 45 : C.hitstop);
    if (!combo) {
      S.slowmoUntil = S.hitstopUntil + (b.state === 'dying' ? C.slowmoTime * 1.8 : C.slowmoTime);
      A.setSlowmo(true);
    }
    S.clang = { at: S.realNow, x: W * 0.5 + (Math.random() - 0.5) * 160, y: H * 0.45 + (Math.random() - 0.5) * 80, seed: Math.random() * 1000, small: combo };
    S.shake = combo ? 0.6 : 1;
    S.flash = { color: '#f3e7c9', at: S.realNow, dur: combo ? 50 : 90 };
    R.spawnSparks(S.clang.x, S.clang.y, combo ? 35 : 70);
    R.spawnInk(S.clang.x, S.clang.y, combo ? 8 : 16);
    A.play('clang', { volume: combo ? 0.85 : 1, detune: (Math.random() - 0.5) * 200 + (combo ? 150 * b.plan.hitIdx : 0) });
    if (combo) {
      // naechster Schlag der Kombo: neuer Versuch erlaubt
      S.player.pressedAt = null;
      S.player.result = null;
    }
    if (b.state === 'dying') {
      S.fightTime = now - S.fightStart;
      A.play('collapse', { volume: 0.9, delay: 0.75 });
      A.play('victory', { volume: 0.8, delay: 1.5 });
      A.setAmbient(0.35, 1.5);
    }
  }

  function die(cause) {
    S.mode = 'dead';
    S.modeAt = S.realNow;
    S.deathCause = cause;
    S.fightTime = S.gameNow - S.fightStart;
    S.stats.deaths++;
    if (hardcore()) S.stats.hcDeaths++;
    const id = bossDef().id;
    S.stats.deathsPer[id] = (S.stats.deathsPer[id] || 0) + 1;
    saveStats();
    const own = bossDef().lines || [];
    S.deathLine = own.length && Math.random() < 0.5 ? pick(own) : pick(PT.DEATH_MESSAGES);
    S.deathSub = cause === 'early' ? pick(PT.EARLY_LINES) : cause === 'feint' ? pick(PT.FEINT_LINES) : pick(PT.LATE_LINES);
    S.shake = 1.2;
    S.flash = { color: '#b3191c', at: S.realNow, dur: 160 };
    S.slashSeed = Math.random() * 1000;
    R.spawnInk(W / 2, H / 2, 40, R.COLORS.RED);
    A.play('hit', { volume: 1 });
    A.play('death', { volume: 0.9, delay: 0.45 });
    A.setAmbient(0.15, 0.8);
  }

  // ---------- Update ----------
  function update(realDt) {
    const real = S.realNow;
    const scale = currentTimeScale(real);
    if (real >= S.slowmoUntil && S.slowmoUntil) { A.setSlowmo(false); S.slowmoUntil = 0; }
    const dt = realDt * scale;
    S.gameNow += dt;
    S.shake = Math.max(0, S.shake - realDt / 450);
    R.updateParticles(dt / 1000);

    if (S.mode !== 'fight' || S.paused) return;
    const b = S.boss, p = S.player, now = S.gameNow;

    if (b.state === 'attacking' && b.plan) {
      const plan = b.plan;
      // Sounds zeitgenau ausloesen
      if (!plan.sfx.windup && now >= plan.windupStart) {
        plan.sfx.windup = true;
        A.play(plan.punishing ? 'windup' : plan.atk.sfx || 'windup', { volume: 0.75, rate: plan.punishing ? 1.6 : 1 });
      }
      if (!plan.sfx.glint && now >= b.glintAt()) {
        plan.sfx.glint = true;
        A.play('glint', { volume: 0.9, rate: 1 + 0.08 * plan.hitIdx });
      }
      // Einschlag ohne (rechtzeitige) Parade
      if (p.result !== 'parry' && now >= b.impactAt() + (p.pressedAt == null ? b.parryLate : 0)) {
        die(p.result === 'early' || p.result === 'feint' ? p.result : 'late');
        return;
      }
    } else if (b.state === 'stagger' && now - b.stateAt > b.def.staggerTime) {
      S.player = { pressedAt: null, result: null, guardAt: null };
      b.state = 'idle';
      b.planAttack(now);
    } else if (b.state === 'dying' && now - b.stateAt > 1500) {
      b.state = 'won';
      S.mode = 'victory';
      S.modeAt = S.realNow;
      S.stats.wins++;
      const id = bossDef().id;
      const best = S.stats.bestPer[id];
      if (best == null || S.fightTime < best) { S.stats.bestPer[id] = S.fightTime; S.newBest = true; }
      if (!bossDef().secret) S.stats.unlocked = Math.max(S.stats.unlocked, Math.min(MAIN, S.bossIdx + 2));
      if (hardcore()) S.stats.hcBest = Math.max(S.stats.hcBest, S.bossIdx + 1);
      saveStats();
    }
  }

  // ---------- Zeichnen ----------
  function drawBoss(now) {
    const b = S.boss;
    const ev = b ? b.evaluate(now) : { pose: 'idle', scale: 1, dx: 0, dy: 0, rot: 0, shiver: 0, smear: 0, glint: null };
    const poses = PT.BOSS_POSES[b.def.id];
    const poseDef = poses[ev.pose] && R.images[poses[ev.pose].img] ? poses[ev.pose] : poses.idle;
    const img = R.images[poseDef.img];
    if (!img) return ev;
    // 12-fps-Stufen fuer alles, was "lebendig" wirkt
    const step = Math.floor(S.realNow / (1000 / C.animFps));
    const boil = Math.floor(S.realNow / (1000 / C.boilFps));
    const sh = ev.shiver;
    const jx = sh ? (R.hash(step) - 0.5) * 2 * sh : 0;
    const jy = sh ? (R.hash(step + 77) - 0.5) * 2 * sh : 0;
    const boilRot = (R.hash(boil * 3.1) - 0.5) * 0.004;
    const h = poseDef.h * ev.scale;
    const w = h * (img.width / img.height);
    const footX = W / 2 + ev.dx + jx, footY = C.floorY + ev.dy + jy;
    const drawOne = (alpha, offY, extraScale) => {
      g.save();
      g.globalAlpha = alpha;
      g.translate(footX, footY + offY);
      g.rotate(ev.rot + boilRot);
      g.scale(extraScale, extraScale);
      g.drawImage(img, -w * poseDef.ax, -h - (poseDef.lift || 0) * ev.scale, w, h);
      g.restore();
    };
    // Schatten auf dem Boden
    g.save();
    g.fillStyle = 'rgba(10,6,4,0.55)';
    g.beginPath();
    g.ellipse(footX, footY - 6, w * 0.32 * (poseDef.shadow || 1), 22 * ev.scale, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    if (ev.smear > 0) {
      drawOne(0.18 * ev.smear, -40, 0.93);
      drawOne(0.28 * ev.smear, -20, 0.965);
    }
    drawOne(1, 0, 1);

    // Projektil (Hexe & Co.): Tintenkugel fliegt auf die Kamera zu, der Glint sitzt auf ihr
    if (ev.projectile != null) {
      const k = ev.projectile, e = k * k;
      const sx = footX + (poseDef.ax < 0.5 ? 1 : -1) * w * 0.15, sy = footY - h * 0.7;
      const px = sx + (W / 2 - sx) * e, py = sy + (H * 0.47 - sy) * e;
      const r = 18 + 300 * e;
      g.save();
      g.translate(px, py);
      g.rotate(step * 0.6);
      g.fillStyle = R.COLORS.INK;
      g.beginPath();
      const spikes = 14;
      for (let i = 0; i <= spikes * 2; i++) {
        const a = (i / (spikes * 2)) * Math.PI * 2;
        const rr = r * (i % 2 ? 0.78 + R.hash(i + boil) * 0.12 : 1 + R.hash(i * 3 + boil) * 0.25);
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.fill();
      g.strokeStyle = R.COLORS.RED; g.lineWidth = 3 + 6 * e;
      g.beginPath(); g.arc(0, 0, r * 0.55, 0, Math.PI * 2); g.stroke();
      g.restore();
      if (ev.glint != null) {
        const kk = ev.glint, pulse = kk < 0.35 ? kk / 0.35 : 1 - (kk - 0.35) * 0.6;
        R.drawGlint(g, px, py, 90 + 160 * pulse, Math.min(1, pulse * 1.3), step * 0.15);
      }
    }

    // Roter Klingen-Blitz (Telegraph)
    // (in Kombos bleibt der Glint auch in der Schlagpose an der Stelle der Ausholpose sichtbar)
    const gDef = poseDef.glint ? poseDef : b && b.plan ? poses[b.plan.atk.windupPose] : null;
    if (ev.glint != null && gDef && gDef.glint && ev.projectile == null) {
      const gImg = R.images[gDef.img];
      const gh = gDef.h * ev.scale, gw = gh * (gImg.width / gImg.height);
      const gx = footX + (gDef.glint[0] - gDef.ax) * gw;
      const gy = Math.max(70, footY - gh - (gDef.lift || 0) * ev.scale + gDef.glint[1] * gh);
      const k = ev.glint;
      const pulse = k < 0.35 ? k / 0.35 : 1 - (k - 0.35) * 0.6;
      R.drawGlint(g, gx, gy, 70 + 120 * pulse, Math.min(1, pulse * 1.3), step * 0.15);
    }
    ev.footX = footX; ev.h = h; ev.w = w;
    return ev;
  }

  function drawHands() {
    const L = R.images.handL, Rh = R.images.handR;
    if (!L || !Rh) return;
    const p = S.player;
    const t = S.realNow;
    const bob = Math.sin(t / 600) * 6;
    let raise = 0, rot = 0, drop = 0;
    if (p && p.guardAt != null) {
      const k = clamp01((t - p.guardAt) / 70);
      raise = 120 * k;
      rot = -0.55 * k;
      if (p.result === 'parry') {
        const r = clamp01((t - (p.parryAt || p.guardAt)) / 160);
        raise += Math.sin(r * Math.PI) * -40; // Rueckstoss
        const relax = clamp01((t - p.guardAt - 650) / 300); // Deckung wieder senken
        raise *= 1 - relax; rot *= 1 - relax;
      } else if (p.result === 'early' || p.result === 'feint') {
        // Deckung erschlafft wieder
        const d = clamp01((t - p.guardAt - 160) / 260);
        raise *= 1 - d * 0.8; rot *= 1 - d * 0.7;
      }
    }
    if (S.mode === 'dead') drop = 600 * clamp01((t - S.modeAt) / 600);
    // Parier-Pose (eigenes Bild): hochreissen, bei Erfolg Rueckstoss, bei Fehlschlag absacken
    const parryImg = R.images.handsParry;
    if (parryImg && p && p.guardAt != null) {
      const since = t - p.guardAt;
      let show = false, oy = 0;
      if (p.result === 'parry') {
        show = since < 750;
        const r = clamp01((t - (p.parryAt || p.guardAt)) / 180);
        oy = 260 * (1 - clamp01(since / 60)) + Math.sin(r * Math.PI) * 45 + 260 * clamp01((since - 550) / 200);
      } else {
        show = since < 650;
        oy = 260 * (1 - clamp01(since / 60)) + 300 * clamp01((since - 220) / 380);
      }
      if (show) {
        const w = 1150, h = w * parryImg.height / parryImg.width;
        g.drawImage(parryImg, W / 2 - w / 2 + 20, H - h + 90 + oy + drop, w, h);
        return;
      }
      raise = 0; rot = 0;
    }
    // linke Hand
    const lh = 330, lw = lh * L.width / L.height;
    g.save();
    g.translate(330, H + 40 + drop - raise * 0.5 + bob);
    g.rotate(raise ? -rot * 0.25 : 0);
    g.drawImage(L, -lw * 0.4, -lh, lw, lh);
    g.restore();
    // rechte Hand mit Schwert: dreht beim Parieren quer vor den Koerper
    const rh = 700, rw = rh * Rh.width / Rh.height;
    g.save();
    g.translate(1250, H + 70 + drop - raise + bob * 0.8);
    g.rotate(rot);
    g.drawImage(Rh, -rw * 0.55, -rh, rw, rh);
    g.restore();
  }

  function drawClang() {
    const c = S.clang;
    if (!c) return;
    const t = S.realNow - c.at;
    if (t > 900) { S.clang = null; return; }
    const step = Math.floor(t / (1000 / C.animFps));
    const k = clamp01(t / 120);
    const fade = 1 - clamp01((t - 450) / 450);
    g.save();
    g.globalAlpha = fade;
    R.drawBurst(g, c.x, c.y, 60 * k, (260 + step * 6) * k, 18, R.COLORS.INK, c.seed, step * 0.04);
    R.drawBurst(g, c.x, c.y, 40 * k, (210 + step * 5) * k, 18, R.COLORS.RED, c.seed + 50, step * 0.04 + 0.1);
    const punch = (1 + Math.max(0, 0.5 - t / 200)) * (c.small ? 0.7 : 1);
    g.translate(c.x, c.y);
    g.scale(punch, punch);
    g.rotate(-0.06);
    R.woodText(g, 'CLANG!', 0, 0, `150px "IM Fell English SC", serif`, R.COLORS.PAPER, R.COLORS.INK, c.seed, 5);
    R.woodText(g, 'CLANG!', 0, 0, `150px "IM Fell English SC", serif`, R.COLORS.RED, null);
    g.restore();
  }

  function drawHUD() {
    const b = S.boss;
    g.save();
    // Bossname + Siegel fuer die Parries
    R.woodText(g, b.def.name, W / 2, 52, `42px "IM Fell English SC", serif`, R.COLORS.PAPER, R.COLORS.INK, 3, 2);
    const n = b.def.parries;
    const sp = Math.min(46, 860 / n), rs = sp / 46;
    for (let i = 0; i < n; i++) {
      const x = W / 2 + (i - (n - 1) / 2) * sp, y = 98;
      g.fillStyle = R.COLORS.INK;
      g.beginPath(); g.arc(x, y, 15 * rs + 2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = R.COLORS.PAPER; g.lineWidth = 2.5;
      g.beginPath(); g.arc(x, y, 12 * rs + 1, 0, Math.PI * 2); g.stroke();
      if (i < b.parried) {
        g.fillStyle = R.COLORS.RED;
        g.beginPath(); g.arc(x, y, 9 * rs + 1, 0, Math.PI * 2); g.fill();
      }
    }
    // Death Counter + Timer (Streamer-Features)
    g.font = `30px "IM Fell English", serif`;
    g.textBaseline = 'middle';
    g.fillStyle = R.COLORS.PAPER;
    g.textAlign = 'left';
    g.fillText(`Deaths: ${S.stats.deaths}`, 40, 50);
    g.font = `24px "IM Fell English", serif`;
    g.fillStyle = 'rgba(232,220,192,0.7)';
    g.fillText(`this foe: ${S.stats.deathsPer[b.def.id] || 0}   ·   Save ${ROMAN[S.saves.active]}`, 40, 84);
    g.font = `30px "IM Fell English", serif`;
    g.fillStyle = R.COLORS.PAPER;
    g.textAlign = 'right';
    const tm = S.mode === 'fight' && b.state !== 'dying' ? Math.max(0, S.gameNow - S.fightStart) : S.fightTime;
    g.fillText(fmtTime(tm), W - 40, 50);
    // Hardcore: ein Leben, ein Lauf
    if (hardcore()) {
      g.font = `24px "IM Fell English SC", serif`;
      g.fillStyle = R.COLORS.RED;
      g.fillText(b.def.secret ? 'Hardcore · ???' : `Hardcore · ${ROMAN[S.bossIdx]} of ${ROMAN[MAIN - 1]}`, W - 40, 84);
    }
    g.restore();
  }

  function fmtTime(ms) {
    if (ms == null) return '--:--.--';
    const m = Math.floor(ms / 60000), s = (ms % 60000) / 1000;
    return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
  }

  function drawDeath() {
    const t = S.realNow - S.modeAt;
    // rote Hiebe ueber den Bildschirm
    g.save();
    const sk = clamp01(t / 90);
    const sd = S.slashSeed;
    g.globalAlpha = 0.92;
    R.drawSlash(g, 180, 120, 180 + 1300 * sk, 120 + 700 * sk, 38, R.COLORS.RED, sd);
    if (t > 60) R.drawSlash(g, 1450, 160, 1450 - 1100 * clamp01((t - 60) / 90), 160 + 640 * clamp01((t - 60) / 90), 26, R.COLORS.RED_DARK, sd + 9);
    g.restore();
    // Verdunkeln
    const dk = clamp01((t - 250) / 900);
    g.fillStyle = `rgba(8,4,3,${0.78 * dk})`;
    g.fillRect(0, 0, W, H);
    // YOU DIED
    const yk = clamp01((t - 600) / 900);
    if (yk > 0) {
      g.save();
      g.globalAlpha = yk;
      // dunkles Band wie in Soulslikes
      const grd = g.createLinearGradient(0, H / 2 - 120, 0, H / 2 + 120);
      grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.5, 'rgba(0,0,0,0.75)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, H / 2 - 160, W, 300);
      const sc = 1 + 0.06 * yk;
      g.translate(W / 2, H / 2 - 30);
      g.scale(sc, sc);
      g.letterSpacing = `${6 + 10 * yk}px`;
      R.woodText(g, 'YOU DIED', 0, 0, `130px "IM Fell English SC", serif`, R.COLORS.RED, 'rgba(0,0,0,0.9)', 11, 3);
      g.letterSpacing = '0px';
      g.restore();
    }
    const mk = clamp01((t - 1300) / 700);
    if (mk > 0) {
      g.save();
      g.globalAlpha = mk;
      R.woodText(g, S.deathLine, W / 2, H / 2 + 80, `58px "UnifrakturMaguntia", serif`, R.COLORS.PAPER, 'rgba(0,0,0,0.8)', 4, 2);
      g.font = `28px "IM Fell English", serif`;
      g.fillStyle = 'rgba(232,220,192,0.75)';
      g.textAlign = 'center';
      g.fillText(S.deathSub, W / 2, H / 2 + 140);
      if (hardcore()) {
        g.font = `30px "IM Fell English SC", serif`;
        g.fillStyle = R.COLORS.RED;
        g.letterSpacing = '4px';
        g.fillText('Hardcore  ·  back to Legend I', W / 2, H / 2 + 200);
        g.letterSpacing = '0px';
      }
      g.restore();
    }
    if (t > 1500) {
      blinkPrompt(hardcore() ? 'Press Space to begin again' : 'Press Space');
      escHint();
    }
  }

  function drawVictory() {
    const t = S.realNow - S.modeAt;
    const k = clamp01(t / 900);
    g.fillStyle = `rgba(8,4,3,${0.6 * k})`;
    g.fillRect(0, 0, W, H);
    g.save();
    g.globalAlpha = k;
    R.woodText(g, 'LEGEND VANQUISHED', W / 2, H / 2 - 70, `96px "IM Fell English SC", serif`, R.COLORS.PAPER, R.COLORS.INK, 21, 3);
    R.woodText(g, bossDef().victory || 'The legend falls.', W / 2, H / 2 + 20, `46px "UnifrakturMaguntia", serif`, R.COLORS.PAPER, 'rgba(0,0,0,0.8)', 5, 2);
    g.font = `34px "IM Fell English", serif`;
    g.fillStyle = R.COLORS.PAPER;
    g.textAlign = 'center';
    g.fillText(`Time ${fmtTime(S.fightTime)}   ·   Best ${fmtTime(S.stats.bestPer[bossDef().id])}${S.newBest ? '  (new!)' : ''}   ·   Deaths ${S.stats.deaths}`, W / 2, H / 2 + 100);
    g.restore();
    if (t > 1800) {
      const nxt = S.bossIdx < MAIN - 1 ? PT.BOSSES[S.bossIdx + 1] : null;
      const secretNext = hardcore() && S.bossIdx === MAIN - 1 && PT.BOSSES[MAIN];
      blinkPrompt(nxt ? `Press Space to face ${nxt.name}` : secretNext ? 'Press Space. Something stirs above.' : 'Press Space');
      escHint();
    }
  }

  function drawComplete() {
    const t = S.realNow - S.modeAt;
    const k = clamp01(t / 1200);
    g.fillStyle = `rgba(8,4,3,${0.8 * k})`;
    g.fillRect(0, 0, W, H);
    g.save();
    g.globalAlpha = k;
    R.woodText(g, 'ALL LEGENDS VANQUISHED', W / 2, 200, `92px "IM Fell English SC", serif`, R.COLORS.RED, R.COLORS.INK, 31, 3);
    R.woodText(g, 'Nobody will believe you.', W / 2, 290, `50px "UnifrakturMaguntia", serif`, R.COLORS.PAPER, 'rgba(0,0,0,0.8)', 6, 2);
    g.font = `32px "IM Fell English", serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let total = 0;
    PT.BOSSES.slice(0, visibleCount()).forEach((d, i) => {
      const best = S.stats.bestPer[d.id];
      if (best != null) total += best;
      g.fillStyle = R.COLORS.PAPER;
      g.fillText(`${d.secret ? '?' : ROMAN[i]}.  ${d.name}   ·   ${fmtTime(best)}   ·   ${S.stats.deathsPer[d.id] || 0} deaths`, W / 2, 380 + i * 50);
    });
    g.fillStyle = R.COLORS.RED;
    const rows = visibleCount();
    g.fillText(`Total deaths: ${S.stats.deaths}   ·   Sum of best times: ${fmtTime(total)}`, W / 2, 380 + rows * 50 + 30);
    if (!S.stats.secretFound) {
      g.font = `30px "UnifrakturMaguntia", serif`;
      g.fillStyle = 'rgba(232,220,192,0.6)';
      g.fillText('They say one who survives all six on a single life wakes something else.', W / 2, 380 + rows * 50 + 85);
    }
    g.restore();
    if (t > 1500) blinkPrompt('Press Space');
  }

  function drawIntro() {
    const t = S.realNow - S.introAt;
    if (t < 0 || t > 2600) return;
    const a = clamp01(t / 250) * (1 - clamp01((t - 2100) / 500));
    const d = bossDef();
    g.save();
    g.globalAlpha = a;
    const grd = g.createLinearGradient(0, H / 2 - 170, 0, H / 2 + 170);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.5, 'rgba(0,0,0,0.82)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, H / 2 - 190, W, 380);
    g.font = `30px "IM Fell English SC", serif`;
    g.fillStyle = R.COLORS.RED; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.letterSpacing = '8px';
    g.fillText(legendLabel(S.bossIdx), W / 2, H / 2 - 95);
    g.letterSpacing = '0px';
    const sc = 1 + 0.04 * clamp01(t / 2600);
    g.translate(W / 2, H / 2 - 15); g.scale(sc, sc);
    R.woodText(g, d.name, 0, 0, `100px "IM Fell English SC", serif`, R.COLORS.PAPER, R.COLORS.INK, 13 + S.bossIdx, 3);
    g.restore();
    g.save();
    g.globalAlpha = a * clamp01((t - 500) / 400);
    R.woodText(g, d.epithet, W / 2, H / 2 + 80, `44px "UnifrakturMaguntia", serif`, R.COLORS.PAPER, 'rgba(0,0,0,0.8)', 7, 2);
    g.font = `26px "IM Fell English", serif`;
    g.fillStyle = 'rgba(232,220,192,0.75)'; g.textAlign = 'center';
    g.fillText(`${d.parries} parries to win`, W / 2, H / 2 + 135);
    g.restore();
  }

  function drawLogo(y, size) {
    g.save();
    g.letterSpacing = '4px';
    const tf = `${size}px "IM Fell English SC", serif`;
    g.font = tf;
    const w1 = g.measureText('PARRY').width, w2 = g.measureText('THIS!').width, gap = size / 3;
    const x0 = W / 2 - (w1 + gap + w2) / 2;
    R.woodText(g, 'PARRY', x0 + w1 / 2, y, tf, R.COLORS.PAPER, R.COLORS.INK, 1, 4);
    R.woodText(g, 'THIS!', x0 + w1 + gap + w2 / 2, y, tf, R.COLORS.RED, R.COLORS.INK, 2, 4);
    g.restore();
  }

  function drawSelect() {
    g.fillStyle = 'rgba(8,4,3,0.55)';
    g.fillRect(0, 0, W, H);
    drawLogo(150, 120);
    g.save();
    R.woodText(g, 'Choose your legend', W / 2, 250, `44px "UnifrakturMaguntia", serif`, R.COLORS.PAPER, 'rgba(0,0,0,0.8)', 3, 2);
    // Boss-Auswahl
    const d = bossDef(), locked = isLocked(S.bossIdx);
    const y = 560;
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, y - 95, W, 230);
    g.font = `28px "IM Fell English SC", serif`;
    g.fillStyle = R.COLORS.RED; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.letterSpacing = '6px';
    g.fillText(legendLabel(S.bossIdx), W / 2, y - 60);
    g.letterSpacing = '0px';
    R.woodText(g, locked ? '? ? ?' : d.name, W / 2, y, `72px "IM Fell English SC", serif`, R.COLORS.PAPER, R.COLORS.INK, 5 + S.bossIdx, 3);
    R.woodText(g, '‹', W / 2 - 560, y, `90px "IM Fell English SC", serif`, R.COLORS.PAPER, R.COLORS.INK, 1, 2);
    R.woodText(g, '›', W / 2 + 560, y, `90px "IM Fell English SC", serif`, R.COLORS.PAPER, R.COLORS.INK, 2, 2);
    g.font = `28px "IM Fell English", serif`;
    g.fillStyle = 'rgba(232,220,192,0.85)';
    const best = S.stats.bestPer[d.id];
    g.fillText(locked ? 'Sealed. Defeat the previous legend first.'
      : `${d.parries} parries  ·  Best ${fmtTime(best)}  ·  Deaths ${S.stats.deathsPer[d.id] || 0}`, W / 2, y + 70);
    // Fortschritt als Siegel
    const nv = visibleCount();
    for (let i = 0; i < nv; i++) {
      const x = W / 2 + (i - (nv - 1) / 2) * 40, yy = y + 112;
      g.fillStyle = i === S.bossIdx ? R.COLORS.RED : !isLocked(i) ? R.COLORS.PAPER : 'rgba(232,220,192,0.25)';
      g.beginPath(); g.arc(x, yy, i === S.bossIdx ? 9 : 6, 0, Math.PI * 2); g.fill();
    }
    g.font = `24px "IM Fell English", serif`;
    g.fillStyle = 'rgba(232,220,192,0.7)';
    g.fillText(`Save ${ROMAN[S.saves.active]}   ·   ← →  choose legend   ·   Space: fight   ·   Esc: main menu   ·   F2: Sound   F1: Timing`, W / 2, H - 40);
    g.restore();
    blinkPrompt(locked ? '' : 'Press Space');
  }
  function drawMenu() {
    const t = S.realNow - S.modeAt;
    const k = clamp01(t / 500);
    // dunkles Band in der Mitte, damit die Schrift auf dem Bild lesbar bleibt
    const grd = g.createLinearGradient(W / 2 - 520, 0, W / 2 + 520, 0);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.25, 'rgba(0,0,0,0.6)');
    grd.addColorStop(0.75, 'rgba(0,0,0,0.6)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.save();
    g.globalAlpha = k;
    drawLogo(150, 140);
    R.woodText(g, 'One button. Great legends. Shorter lives.', W / 2, 245, `40px "UnifrakturMaguntia", serif`, R.COLORS.PAPER, 'rgba(0,0,0,0.8)', 3, 2);

    // Spielstand-Auswahl
    const st = S.stats;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `26px "IM Fell English SC", serif`;
    g.fillStyle = R.COLORS.RED;
    g.letterSpacing = '6px';
    g.fillText(`SAVE ${ROMAN[S.saves.active]} OF ${ROMAN[SLOTS - 1]}`, W / 2, SLOT_Y - 22);
    g.letterSpacing = '0px';
    g.font = `26px "IM Fell English", serif`;
    g.fillStyle = 'rgba(232,220,192,0.85)';
    let info = 'Empty. Nothing written here yet.';
    if (st.used) {
      const lg = st.secretFound ? `all ${ROMAN[MAIN - 1]} legends + ?` : `Legend ${ROMAN[Math.min(MAIN, st.unlocked) - 1]} of ${ROMAN[MAIN - 1]}`;
      const hc = st.hcCleared ? `Hardcore cleared ×${st.hcCleared}` : st.hcRuns ? `Hardcore best: ${st.hcBest ? ROMAN[st.hcBest - 1] : '—'}` : 'Hardcore untried';
      info = `${lg}   ·   ${st.deaths} deaths   ·   ${hc}`;
    }
    g.fillText(info, W / 2, SLOT_Y + 16);
    R.woodText(g, '‹', W / 2 - 430, SLOT_Y, `70px "IM Fell English SC", serif`, R.COLORS.PAPER, R.COLORS.INK, 1, 2);
    R.woodText(g, '›', W / 2 + 430, SLOT_Y, `70px "IM Fell English SC", serif`, R.COLORS.PAPER, R.COLORS.INK, 2, 2);

    // Eintraege
    MENU.forEach((it, i) => {
      const y = MENU_Y0 + i * MENU_DY, sel = i === S.menuIdx, on = menuEnabled(it);
      const col = !on ? 'rgba(232,220,192,0.28)' : sel ? R.COLORS.RED : R.COLORS.PAPER;
      const label = sel && it.id === 'new' && S.confirmNew ? 'Wipe this save?' : it.label;
      R.woodText(g, label, W / 2, y, `${sel ? 58 : 50}px "IM Fell English SC", serif`, col, on ? R.COLORS.INK : null, 40 + i, sel ? 3 : 2);
      if (sel) {
        // Klingen links und rechts der Auswahl
        g.font = `${58}px "IM Fell English SC", serif`;
        const w = g.measureText(label).width / 2 + 40;
        const wob = Math.sin(S.realNow / 250) * 4;
        g.strokeStyle = R.COLORS.RED; g.lineWidth = 4;
        g.beginPath(); g.moveTo(W / 2 - w - 70 - wob, y); g.lineTo(W / 2 - w - wob, y); g.stroke();
        g.beginPath(); g.moveTo(W / 2 + w + wob, y); g.lineTo(W / 2 + w + 70 + wob, y); g.stroke();
        g.fillStyle = R.COLORS.RED;
        g.beginPath(); g.moveTo(W / 2 - w - wob + 14, y); g.lineTo(W / 2 - w - wob, y - 7); g.lineTo(W / 2 - w - wob, y + 7); g.fill();
        g.beginPath(); g.moveTo(W / 2 + w + wob - 14, y); g.lineTo(W / 2 + w + wob, y - 7); g.lineTo(W / 2 + w + wob, y + 7); g.fill();
      }
    });

    // Hinweis zum gewaehlten Eintrag
    const it = MENU[S.menuIdx];
    const hint = it.id === 'new' && S.confirmNew ? `Press Space again to wipe Save ${ROMAN[S.saves.active]} for good. Esc to keep it.` : it.hint;
    R.woodText(g, hint, W / 2, MENU_Y0 + MENU.length * MENU_DY + 10, `32px "UnifrakturMaguntia", serif`, S.confirmNew ? R.COLORS.RED : 'rgba(232,220,192,0.85)', 'rgba(0,0,0,0.8)', 9, 2);
    g.font = `24px "IM Fell English", serif`;
    g.fillStyle = 'rgba(232,220,192,0.7)';
    g.fillText('↑ ↓  choose   ·   ← →  save slot   ·   Space / Enter: confirm   ·   Esc in a fight: main menu   ·   F2: Sound', W / 2, H - 40);
    g.restore();
  }


  function blinkPrompt(txt) {
    if (Math.floor(S.realNow / 500) % 2) return;
    g.save();
    g.font = `34px "IM Fell English SC", serif`;
    g.fillStyle = R.COLORS.PAPER;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(txt, W / 2, S.mode === 'select' ? H - 110 : H - 90);
    g.restore();
  }

  function drawDebug() {
    g.save();
    g.font = '20px monospace';
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(W - 420, H - 150, 400, 130);
    g.fillStyle = '#e8dcc0';
    g.textAlign = 'left';
    const d = S.lastDelta;
    const b = S.boss;
    const pe = b ? b.parryEarly : C.parryEarly, pl = b ? b.parryLate : C.parryLate;
    const txt = d == null ? 'no press yet' : d < -pe ? `${Math.round(-d - pe)} ms too early` : d > pl ? `${Math.round(d)} ms late` : `PARRY at ${Math.round(d)} ms`;
    g.fillText(`Timing: ${txt}`, W - 405, H - 120);
    g.fillText(`Window: -${pe} .. +${pl} ms`, W - 405, H - 92);
    if (b && b.plan) g.fillText(`Impact in: ${Math.round(b.impactAt() - S.gameNow)} ms  ${b.plan.atk.id} ${b.plan.hitIdx + 1}/${b.plan.hits.length}`, W - 405, H - 64);
    g.fillText(`Boss: ${b ? b.state : '-'}  x${(currentTimeScale(performance.now())).toFixed(2)}`, W - 405, H - 36);
    g.restore();
  }

  function render() {
    const ps = S.pixelScale;
    g.setTransform(ps, 0, 0, ps, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#0a0604';
    g.fillRect(0, 0, W, H);

    // ---- Kamera ----
    g.save();
    const step = Math.floor(S.realNow / (1000 / C.animFps));
    const shake = S.shake * S.shake * 26;
    let cx = (R.hash(step * 1.7) - 0.5) * 2 * shake;
    let cy = (R.hash(step * 2.3) - 0.5) * 2 * shake;
    let crot = 0, czoom = 1;
    if (S.mode === 'dead') {
      // Spieler bricht zusammen: Kamera kippt und sinkt
      const t = clamp01((S.realNow - S.modeAt) / 900);
      const e = 1 - Math.pow(1 - t, 3);
      crot = -0.22 * e; cy += 140 * e; czoom = 1 + 0.12 * e;
    }
    if (S.clang && S.realNow - S.clang.at < 300) czoom *= 1 + 0.04 * (1 - (S.realNow - S.clang.at) / 300);
    g.translate(W / 2 + cx, H / 2 + cy);
    g.rotate(crot);
    g.scale(czoom, czoom);
    g.translate(-W / 2, -H / 2);

    // ---- Hintergrund ----
    const menuMode = S.mode === 'menu' || S.mode === 'loading';
    const bg = menuMode ? R.images.bg_menu || R.images.bg_ritter : S.boss ? R.images[S.boss.def.bg] : null;
    if (bg) {
      if (menuMode) {
        // Hauptmenue: Bild atmet ganz langsam (Holzschnitt bleibt ruhig)
        const z = 1 + 0.015 * Math.sin(S.realNow / 4000);
        g.drawImage(bg, -80 * z, -45 * z, (W + 160) * z, (H + 90) * z);
      } else g.drawImage(bg, -80, -45, W + 160, H + 90);
    }
    g.fillStyle = menuMode ? 'rgba(12,7,5,0.25)' : 'rgba(12,7,5,0.42)';
    g.fillRect(-100, -100, W + 200, H + 200);

    // ---- Boss ----
    const ev = S.mode === 'select' || menuMode ? null : drawBoss(S.gameNow);
    if (S.mode === 'select') drawBoss(S.gameNow);

    // Telegraph-Rand: roter Rahmen pulsiert, sobald der Glint erscheint
    if (ev && ev.glint != null) {
      g.save();
      g.globalAlpha = 0.35 * (1 - ev.glint * 0.5);
      g.strokeStyle = R.COLORS.RED;
      g.lineWidth = 30;
      g.strokeRect(-10, -10, W + 20, H + 20);
      g.restore();
    }

    if (!menuMode) drawHands();
    R.drawParticles(g);
    g.restore();

    // ---- Ueberlagerungen ohne Kamera ----
    drawClang();
    if (S.flash) {
      const t = S.realNow - S.flash.at;
      if (t < S.flash.dur) {
        g.save(); g.globalAlpha = 0.65 * (1 - t / S.flash.dur);
        g.fillStyle = S.flash.color; g.fillRect(0, 0, W, H); g.restore();
      } else S.flash = null;
    }
    if (vignette) g.drawImage(vignette, 0, 0, W, H);
    if (grain) {
      // Koernung wechselt im 8-fps-Takt (lebendiges Papier)
      const boil = Math.floor(S.realNow / (1000 / C.boilFps)) % 2;
      g.save(); g.globalCompositeOperation = 'multiply';
      g.drawImage(boil ? grain : grain2, 0, 0, W, H);
      g.restore();
    }

    if (S.mode === 'fight' || S.mode === 'dead' || S.mode === 'victory') drawHUD();
    if (S.mode === 'fight' && !S.paused) drawIntro();
    if (S.mode === 'dead') drawDeath();
    if (S.mode === 'complete') drawComplete();
    if (S.mode === 'victory') drawVictory();
    if (S.mode === 'select') drawSelect();
    if (S.mode === 'menu') drawMenu();
    if (S.mode === 'loading') {
      g.font = `32px "IM Fell English", serif`; g.fillStyle = R.COLORS.PAPER; g.textAlign = 'center';
      g.fillText('The ink is drying…', W / 2, H / 2);
    }
    if (S.paused) {
      g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(0, 0, W, H);
      R.woodText(g, 'PAUSED', W / 2, H / 2 - 40, `100px "IM Fell English SC", serif`, R.COLORS.PAPER, R.COLORS.INK, 8, 3);
      g.save();
      g.font = `34px "IM Fell English SC", serif`;
      g.fillStyle = R.COLORS.PAPER; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('Space: resume    ·    Esc: main menu', W / 2, H / 2 + 60);
      if (hardcore()) {
        g.font = `26px "IM Fell English", serif`;
        g.fillStyle = R.COLORS.RED;
        g.fillText('Leaving ends your hardcore run.', W / 2, H / 2 + 110);
      }
      g.restore();
    }
    if (S.debug) drawDebug();
    if (A.muted) drawMuted();
  }

  // gut sichtbarer Hinweis, damit niemand ohne Ton spielt, ohne es zu merken
  function drawMuted() {
    g.save();
    g.font = `26px "IM Fell English SC", serif`;
    g.textAlign = 'left'; g.textBaseline = 'middle';
    const txt = 'Sound off  \u00b7  F2';
    const w = g.measureText(txt).width;
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(28, 104, w + 24, 40);
    g.fillStyle = R.COLORS.RED; g.fillText(txt, 40, 125);
    g.restore();
  }

  // ---------- Hauptschleife ----------
  function frame(real) {
    const dt = Math.min(50, real - (S.lastFrameReal || real));
    S.realNow = real;
    update(dt);
    S.lastFrameReal = real;
    render();
    requestAnimationFrame(frame);
  }

  // ---------- Laden ----------
  async function boot() {
    requestAnimationFrame(frame);
    grain = R.makeGrain(800, 450);
    grain2 = R.makeGrain(800, 450);
    vignette = R.makeVignette(W, H);
    const fontLoads = ['42px "IM Fell English SC"', '30px "IM Fell English"', '40px "UnifrakturMaguntia"'].map((f) => document.fonts.load(f));
    await Promise.all([R.loadImages(PT.IMAGES), ...fontLoads]);
    S.bossIdx = Math.min(MAIN, S.stats.unlocked) - 1;
    toMenu();
    S.menuIdx = S.stats.used ? 1 : 0;
    // Audio darf erst nach einer Nutzereingabe starten
    const unlock = async () => { await A.init(); A.resume(); A.startAmbient(); };
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('pointerdown', unlock, { once: true });
  }
  boot();
})();
