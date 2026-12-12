// Parry This! — Boss-Logik: Angriffsplanung, Kombos, Projektile, Posen
// Alle Zeitpunkte sind absolute Spielzeit in ms. Die Pose wird jedes Frame aus
// der aktuellen Zeit abgeleitet, dadurch bleibt alles exakt mit dem Einschlag synchron.
(function () {
  const C = PT.CONFIG;
  const rand = (a, b) => a + Math.random() * (b - a);
  const range = (r) => (Array.isArray(r) ? rand(r[0], r[1]) : r || 0);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeIn = (t) => t * t * t;
  const clamp01 = (t) => Math.max(0, Math.min(1, t));

  function pickWeighted(list) {
    const total = list.reduce((s, a) => s + (a.weight || 1), 0);
    let r = Math.random() * total;
    for (const a of list) { r -= a.weight || 1; if (r <= 0) return a; }
    return list[list.length - 1];
  }

  class Boss {
    constructor(def) {
      this.def = def;
      this.parried = 0;
      this.state = 'idle'; // idle | attacking | stagger | dying | won
      this.plan = null;
      this.stateAt = 0;
      this.attackCount = 0;
    }

    get parryEarly() { return this.def.parryEarly || C.parryEarly; }
    get parryLate() { return this.def.parryLate || C.parryLate; }

    // Naechsten Angriff ab Zeitpunkt `now` planen
    planAttack(now) {
      const d = this.def;
      // Angriffe koennen erst ab einer bestimmten Anzahl Parries freigeschaltet sein ("Phase 2")
      const pool = d.attacks.filter((a) => (a.minParried || 0) <= this.parried);
      const atk = pickWeighted(pool);
      const idle = range(d.idle);
      const windup = range(atk.windup || d.windup);
      let hold = 0;
      if (this.attackCount > 0 && Math.random() < (atk.holdChance ?? d.holdChance ?? 0)) hold = range(atk.hold || d.hold);
      const glintLead = range(atk.glintLead || d.glintLead || C.glintLead);
      const windupStart = now + idle;
      const travel = atk.projectile ? range(atk.projectile.travel) : 0;
      const first = windupStart + windup + hold + travel;
      // Kombo: Abstaende zwischen den Einschlaegen (jeder Abstand einzeln zufaellig)
      const hits = [first];
      for (const gap of atk.gaps || []) hits.push(hits[hits.length - 1] + range(gap));
      let feintAt = null;
      if (this.attackCount > 0 && Math.random() < (d.feintChance || 0) && idle > 700) {
        feintAt = now + rand(200, idle - 450);
      }
      this.plan = {
        atk, windupStart, hits, hitIdx: 0, feintAt, glintLead, travel,
        castAt: first - travel,              // Projektil: Abschuss
        punishing: false,
        sfx: {},
      };
      this.attackCount++;
      this.state = 'attacking';
    }

    // Zeitpunkte des aktuell erwarteten Einschlags
    impactAt() { return this.plan ? this.plan.hits[this.plan.hitIdx] : Infinity; }
    glintAt() {
      const p = this.plan;
      if (!p || p.punishing) return Infinity;
      const i = p.hitIdx;
      if (i === 0) return p.hits[0] - p.glintLead;
      const gap = p.hits[i] - p.hits[i - 1];
      return p.hits[i] - Math.min(p.glintLead, gap * 0.75);
    }
    strikeAt() {
      const p = this.plan;
      const i = p.hitIdx;
      const lead = p.atk.projectile && i === 0 ? p.travel : C.strikeLead;
      if (i === 0) return p.hits[0] - lead;
      if (p.atk.projectile) return p.hits[i - 1] + 60; // naechstes Geschoss direkt hinterher
      const gap = p.hits[i] - p.hits[i - 1];
      return p.hits[i] - Math.min(C.strikeLead, gap * 0.45);
    }
    isLastHit() { return this.plan && this.plan.hitIdx >= this.plan.hits.length - 1; }

    // Spieler hat zu frueh gedrueckt: der Boss bestraft sofort
    punish(now) {
      const p = this.plan;
      if (!p || p.punishing) return;
      if (now < this.strikeAt() - 250) {
        p.punishing = true;
        p.windupStart = Math.min(p.windupStart, now);
        p.hits = [now + 380];
        p.hitIdx = 0;
        p.travel = 0;
        p.atk = Object.assign({}, p.atk, { projectile: null });
        p.feintAt = null;
      }
    }

    // Rueckgabe: 'next' (Kombo geht weiter), 'stagger' oder 'dying'
    onParried(now) {
      this.parried++;
      if (this.parried >= this.def.parries) {
        this.state = 'dying'; this.stateAt = now; this.plan = null; return 'dying';
      }
      if (!this.isLastHit()) {
        this.plan.hitIdx++;
        this.plan.sfx = Object.assign({}, this.plan.sfx, { glint: false, swing: false });
        return 'next';
      }
      this.state = 'stagger'; this.stateAt = now; this.plan = null;
      return 'stagger';
    }

    // Liefert die darzustellende Pose + Transformation
    // { pose, scale, dx, dy, rot, shiver, smear, glint (0..1 oder null), projectile }
    evaluate(now) {
      const out = { pose: 'idle', scale: 1, dx: 0, dy: 0, rot: 0, shiver: 0, smear: 0, glint: null, projectile: null };
      const breathe = Math.sin(now / 520) * 0.008;

      if (this.state === 'stagger' || this.state === 'dying') {
        const t = now - this.stateAt;
        out.pose = 'stagger';
        const k = clamp01(t / 260);
        out.scale = 1.12 - 0.17 * easeOut(k);
        out.dx = Math.sin(t / 22) * 14 * (1 - k);
        out.rot = -0.04 * (1 - k);
        out.dy = -10 * (1 - k);
        if (this.state === 'dying' && t > 650) {
          out.pose = 'fallen';
          const f = clamp01((t - 650) / 220);
          out.scale = 0.95 + 0.02 * (1 - f);
          out.dx = 0; out.dy = 0; out.rot = 0;
        }
        return out;
      }
      if (this.state === 'won') { out.pose = 'fallen'; out.scale = 0.95; return out; }

      const p = this.plan;
      out.scale = 1 + breathe;
      if (!p) return out;
      const atk = p.atk;

      // Finte: kurzes Anzucken in die Ausholpose (ohne Glint!)
      if (p.feintAt != null && now >= p.feintAt && now < p.feintAt + 240) {
        const t = (now - p.feintAt) / 240;
        out.pose = atk.windupPose;
        out.scale = 1 + 0.03 * Math.sin(t * Math.PI);
        out.shiver = 3;
        return out;
      }
      if (now < p.windupStart) return out;

      const impact = this.impactAt();
      const glintAt = this.glintAt();
      const strikeAt = this.strikeAt();
      if (now >= glintAt) out.glint = clamp01((now - glintAt) / Math.max(1, impact - glintAt));

      // Projektil (Hexe): fliegt vom Boss auf die Kamera zu
      if (atk.projectile && p.hitIdx === 0 && now >= p.castAt) {
        out.projectile = clamp01((now - p.castAt) / Math.max(1, impact - p.castAt));
      } else if (atk.projectile && p.hitIdx > 0) {
        const prev = p.hits[p.hitIdx - 1];
        out.projectile = clamp01((now - prev) / Math.max(1, impact - prev));
      }

      if (now < strikeAt) {
        // Ausholen (bzw. bei Kombos: kurz zurueck in die Ausholpose)
        const from = p.hitIdx === 0 ? p.windupStart : p.hits[p.hitIdx - 1];
        const total = strikeAt - from;
        const t = clamp01((now - from) / Math.max(1, total));
        out.pose = atk.windupPose;
        const raise = easeOut(clamp01((now - from) / (p.hitIdx === 0 ? 380 : 90)));
        out.scale = 1 + 0.035 * raise + 0.03 * t;
        out.dy = -8 * raise;
        out.shiver = out.glint != null ? 4 : 1 + t * 1.5;
        return out;
      }

      // Schlag: rast auf die Kamera zu (Projektil: Boss bleibt in Wurfpose)
      out.pose = atk.strikePose;
      if (atk.projectile) {
        out.scale = 1.04; out.shiver = 1;
        return out;
      }
      const t = clamp01((now - strikeAt) / Math.max(1, impact - strikeAt));
      out.scale = 1.07 + 0.38 * easeIn(t) + (now > impact ? 0.06 : 0);
      out.dy = 40 * easeIn(t);
      out.smear = 1 - t * 0.5;
      return out;
    }
  }

  PT.Boss = Boss;
})();
