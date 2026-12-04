// Veilchart engine: survey skiff Kestrel, one sector, five relics.
// Canvas 2D, fixed timestep (1/60), deterministic start. No network, no assets.

import { WORLD_W, WORLD_H, SYSTEMS, RELICS, BELTS, FLARE_PERIOD, FLARE_WARN, FLARE_LEN, flarePhase, buildDecor } from './world.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const fmtTime = (s) => {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
};

export class Game {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = canvas.width; this.H = canvas.height;
    this.decor = buildDecor();
    this.audio = new AudioBus();
    this.reset();
    this.keys = new Set();
    this.mouse = { x: 0, y: 0 };
    this.cam = { x: 0, y: 0 };
    this.frozen = false;   // shot mode: render a fixed moment, never advance
    this.renderT = 0;      // fixed clock for twinkle / drift in frozen renders
    this.bindInput();
  }

  reset() {
    this.phase = 'title';       // title | flying | landed | over | win
    this.ship = { x: 600, y: 620, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false };
    this.fuel = 100; this.hull = 100; this.ore = 0;
    this.relics = [];
    this.scanned = new Set();
    this.score = 0;
    this.time = 0;
    this.log = [];
    this.target = null;         // autopilot system id
    this.landedAt = null;
    this.orbit = null;          // system id we are parked beside
    this.invuln = 0;
    this.msg = '';
    this.msgT = 0;
    this.flareHit = 0;
    this.oreNodes = this.decor.ore.map((o) => ({ ...o }));
    this.asteroids = this.decor.asteroids.map((a) => ({ ...a, pts: [...a.pts] }));
    this.say('Expedition launched from Solace. Find the five relics.');
    this.say('WASD thrust · click a system to autopilot · Q scan · E land');
  }

  say(text) {
    this.log.unshift({ t: this.time, text });
    if (this.log.length > 6) this.log.pop();
  }

  flash(text) { this.msg = text; this.msgT = 2.6; }

  get chart() { return Math.round((this.scanned.size / SYSTEMS.length) * 100); }

  systemById(id) { return SYSTEMS.find((s) => s.id === id); }

  // ---------- input ----------
  bindInput() {
    addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      if (e.key === 'm' || e.key === 'M') this.audio.toggleMute();
      if (e.key === 'p' || e.key === 'P') this.togglePause();
      if (this.phase === 'title' && (e.key === 'Enter' || e.key === ' ')) this.launch();
      else if ((this.phase === 'over' || this.phase === 'win') && (e.key === 'r' || e.key === 'R')) this.reset(), this.launch();
      else if (e.key === 'q' || e.key === 'Q') this.scan();
      else if (e.key === 'e' || e.key === 'E') this.landOrLaunch();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
    this.cv.addEventListener('click', (e) => {
      if (this.phase === 'title') { this.launch(); return; }
      const r = this.cv.getBoundingClientRect();
      const sx = (e.clientX - r.left) * (this.W / r.width);
      const sy = (e.clientY - r.top) * (this.H / r.height);
      this.clickAt(sx, sy);
    });
    this.cv.addEventListener('mousemove', (e) => {
      const r = this.cv.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (this.W / r.width);
      this.mouse.y = (e.clientY - r.top) * (this.H / r.height);
    });
    addEventListener('blur', () => this.keys.clear());
  }

  togglePause() {
    if (this.phase === 'flying' || this.phase === 'landed') {
      this.paused = !this.paused;
      this.say(this.paused ? 'Paused. Press P to resume.' : 'Resumed.');
    }
  }

  launch() {
    if (this.phase !== 'title') return;
    this.phase = 'flying';
    this.audio.unlock();
    this.say('Kestrel away. The sector is yours to chart.');
  }

  screenToWorld(sx, sy) { return { x: sx + this.cam.x, y: sy + this.cam.y }; }

  clickAt(sx, sy) {
    if (this.phase !== 'flying') return;
    const w = this.screenToWorld(sx, sy);
    // Minimap click? Minimap lives bottom-right; ignore clicks there for autopilot.
    let best = null, bd = 70;
    for (const s of SYSTEMS) {
      const d = dist(w.x, w.y, s.x, s.y);
      if (d < bd) { bd = d; best = s; }
    }
    if (best) {
      this.target = best.id;
      this.orbit = null;
      this.say(`Autopilot set: ${best.name}.`);
      this.audio.blip(660, 0.06);
    } else {
      if (this.target) { this.say('Autopilot off. Manual helm.'); this.target = null; }
    }
  }

  nearestSystem(maxD) {
    let best = null, bd = maxD;
    for (const s of SYSTEMS) {
      const d = dist(this.ship.x, this.ship.y, s.x, s.y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  scan() {
    if (this.phase !== 'flying' || this.paused) return;
    const s = this.nearestSystem(320);
    if (!s) { this.flash('Nothing in scan range. Fly closer to a system.'); return; }
    if (this.scanned.has(s.id)) { this.flash(`${s.name} already charted.`); return; }
    this.scanned.add(s.id);
    this.score += 50;
    this.audio.blip(880, 0.09);
    this.say(`Scanned ${s.name} — ${s.type}. Chart ${this.chart}%. ${s.note}`);
    if (s.relic && !this.relics.includes(s.relic)) this.say(`Scan hints a relic here: ${s.relic}. Land to recover it.`);
    this.checkWin();
  }

  landOrLaunch() {
    if (this.phase === 'landed') {
      this.phase = 'flying';
      this.landedAt = null;
      this.ship.vy = -40;
      this.say('Liftoff. Helm is yours.');
      this.audio.blip(520, 0.08);
      return;
    }
    if (this.phase !== 'flying' || this.paused) return;
    const s = this.nearestSystem(150);
    if (!s) { this.flash('Too far from any system to land.'); return; }
    if (Math.hypot(this.ship.vx, this.ship.vy) > 90) { this.flash('Too fast to land — kill your velocity first.'); return; }
    this.phase = 'landed';
    this.landedAt = s.id;
    this.target = null;
    this.ship.vx = 0; this.ship.vy = 0;
    this.score += 25;
    this.audio.chime();
    if (s.fuel === 'free') { this.fuel = 100; this.say(`Landed on ${s.name}. Tanks filled free.`); }
    else if (s.fuel === 'scoop') { this.fuel = 100; this.say(`Landed in the clouds of ${s.name}. Scooped a full tank, free.`); }
    else if (s.fuel === 'ore10') {
      if (this.ore >= 10) { this.ore -= 10; this.fuel = 100; this.say(`Landed at ${s.name}. 10 ore for a full tank.`); }
      else this.say(`Landed at ${s.name}. Fuel costs 10 ore — you hold ${this.ore}.`);
    } else {
      this.say(`Landed on ${s.name}. ${s.note}`);
    }
    if (s.relic && !this.relics.includes(s.relic)) {
      this.relics.push(s.relic);
      this.score += 200;
      this.say(`★ RELIC RECOVERED: ${s.relic} (${this.relics.length}/5).`);
      this.audio.fanfare();
    }
    this.checkWin();
  }

  checkWin() {
    if (this.phase === 'win') return;
    if (this.relics.length === RELICS.length && this.chart === 100) {
      this.phase = 'win';
      this.score += 1000;
      this.say('★ EXPEDITION COMPLETE — all five relics, chart 100%.');
      this.audio.fanfare();
    }
  }

  // ---------- update ----------
  step(dt) {
    if (this.frozen || this.paused) return;
    if (this.phase !== 'flying') return;
    this.time += dt;
    if (this.msgT > 0) this.msgT -= dt;
    if (this.invuln > 0) this.invuln -= dt;

    const s = this.ship;
    let ax = 0, ay = 0;
    const k = this.keys;
    if (k.has('w') || k.has('ArrowUp')) ay -= 1;
    if (k.has('s') || k.has('ArrowDown')) ay += 1;
    if (k.has('a') || k.has('ArrowLeft')) ax -= 1;
    if (k.has('d') || k.has('ArrowRight')) ax += 1;

    // Autopilot: steer toward the target system, brake on approach.
    let auto = false;
    if (this.target) {
      const t = this.systemById(this.target);
      const d = dist(s.x, s.y, t.x, t.y);
      const arrive = t.r + 110;
      if (d < arrive) {
        this.orbit = t.id;
        this.target = null;
        this.say(`Holding orbit at ${t.name}. Press E to land, Q to scan.`);
        this.audio.blip(740, 0.07);
      } else {
        auto = true;
        const want = Math.min(250, d * 0.9);
        const dx = ((t.x - s.x) / d) * want - s.vx;
        const dy = ((t.y - s.y) / d) * want - s.vy;
        const m = Math.hypot(dx, dy);
        if (m > 1) { ax = dx / m; ay = dy / m; }
      }
    }

    const thrust = (ax !== 0 || ay !== 0) && this.fuel > 0;
    if (thrust) {
      const m = Math.hypot(ax, ay);
      const ACC = 300;
      s.vx += (ax / m) * ACC * dt;
      s.vy += (ay / m) * ACC * dt;
      s.angle = Math.atan2(ay, ax);
      this.fuel = Math.max(0, this.fuel - 5 * dt);
      if (this.fuel === 0) this.say('Fuel empty! Coast to Solace, Gull (10 ore) or Pale Maw.');
    }
    // Gentle drag so the skiff eventually coasts to a stop; coasting is free.
    s.vx *= Math.pow(0.4, dt);
    s.vy *= Math.pow(0.4, dt);
    const sp = Math.hypot(s.vx, s.vy);
    if (sp > 340) { s.vx *= 340 / sp; s.vy *= 340 / sp; }
    s.x = clamp(s.x + s.vx * dt, 40, WORLD_W - 40);
    s.y = clamp(s.y + s.vy * dt, 40, WORLD_H - 40);
    s.thrusting = thrust;
    this.audio.setThrust(thrust && !this.audio.muted);

    // Ore pickup.
    for (const o of this.oreNodes) {
      if (!o.taken && dist(s.x, s.y, o.x, o.y) < 30) {
        o.taken = true;
        this.ore += 5;
        this.score += 10;
        this.say(`Ore +5 (hold ${this.ore}).`);
        this.audio.blip(990, 0.05);
      }
    }
    // Asteroid collision.
    if (this.invuln <= 0) {
      for (const a of this.asteroids) {
        if (dist(s.x, s.y, a.x, a.y) < a.r + 12) {
          this.hull -= 8;
          this.invuln = 1.2;
          this.say(`Hull hit! Asteroid strike — hull ${Math.max(0, Math.round(this.hull))}%.`);
          this.audio.blip(160, 0.15);
          // Bounce off.
          const d = Math.max(1, dist(s.x, s.y, a.x, a.y));
          s.vx += ((s.x - a.x) / d) * 160;
          s.vy += ((s.y - a.y) / d) * 160;
          break;
        }
      }
    }
    // Solar flare: burns the hull in open space, safe while landed.
    const ph = flarePhase(this.time);
    if (ph === 'flare') {
      this.hull -= 3 * dt;
      if (this.flareHit <= 0) { this.say('SOLAR FLARE — hull burning! Land somewhere, fast.'); this.flareHit = 1; this.audio.alarm(); }
    } else if (ph === 'warn') {
      if (this.flareHit !== 2) { this.say('Warning: solar flare inbound.'); this.flareHit = 2; }
    } else this.flareHit = 0;

    // Asteroids drift.
    for (const a of this.asteroids) {
      a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.spin * dt;
    }
    if (this.hull <= 0) {
      this.hull = 0;
      this.phase = 'over';
      this.say('Kestrel lost. The sector keeps its secrets. Press R to try again.');
      this.audio.alarm();
    }
  }

  // ---------- render ----------
  render() {
    const ctx = this.ctx;
    const t = this.frozen ? this.renderT : this.time;
    // Camera follows the ship, clamped to the world.
    const tx = clamp(this.ship.x - this.W / 2, 0, WORLD_W - this.W);
    const ty = clamp(this.ship.y - this.H / 2, 0, WORLD_H - this.H);
    this.cam.x += (tx - this.cam.x) * 0.12;
    this.cam.y += (ty - this.cam.y) * 0.12;
    if (this.frozen) { this.cam.x = tx; this.cam.y = ty; }

    ctx.fillStyle = '#04060f';
    ctx.fillRect(0, 0, this.W, this.H);

    // Nebulae (parallax 0.5) then stars (parallax 0.85).
    for (const n of this.decor.nebulae) {
      const x = n.x - this.cam.x * 0.5, y = n.y - this.cam.y * 0.5;
      const g = ctx.createRadialGradient(x, y, 0, x, y, n.r);
      g.addColorStop(0, n.c); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - n.r, y - n.r, n.r * 2, n.r * 2);
    }
    for (const st of this.decor.stars) {
      const x = st.x - this.cam.x * 0.85, y = st.y - this.cam.y * 0.85;
      if (x < -4 || x > this.W + 4 || y < -4 || y > this.H + 4) continue;
      const a = 0.45 + 0.55 * Math.abs(Math.sin(t * 0.9 + st.tw));
      ctx.globalAlpha = a;
      ctx.fillStyle = st.c;
      ctx.beginPath(); ctx.arc(x, y, st.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;

    const ox = -this.cam.x, oy = -this.cam.y;
    ctx.save();
    ctx.translate(ox, oy);

    // Asteroid belts (faint dotted rings).
    ctx.strokeStyle = 'rgba(160,170,190,0.20)';
    ctx.lineWidth = 26;
    ctx.setLineDash([2, 14]);
    for (const b of BELTS) {
      ctx.save();
      ctx.translate(b.cx, b.cy); ctx.rotate(b.tilt); ctx.scale(1, b.ry / b.rx);
      ctx.beginPath(); ctx.arc(0, 0, b.rx * 0.8, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    ctx.setLineDash([]);

    // Ore nodes.
    for (const o of this.oreNodes) {
      if (o.taken) continue;
      const p = 0.7 + 0.3 * Math.sin(t * 3 + o.x);
      ctx.save();
      ctx.translate(o.x, o.y); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = `rgba(255,190,80,${p})`;
      ctx.fillRect(-7, -7, 14, 14);
      ctx.strokeStyle = '#ffe1a0'; ctx.lineWidth = 1.5; ctx.strokeRect(-7, -7, 14, 14);
      ctx.restore();
    }
    // Asteroids.
    for (const a of this.asteroids) {
      ctx.save();
      ctx.translate(a.x, a.y); ctx.rotate(a.rot);
      ctx.fillStyle = '#8a8f9e';
      ctx.beginPath();
      for (let i = 0; i < a.pts.length; i++) {
        const an = (i / a.pts.length) * TAU;
        const r = a.pts[i];
        if (i === 0) ctx.moveTo(Math.cos(an) * r, Math.sin(an) * r);
        else ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5c6170'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    }

    // Systems.
    for (const s of SYSTEMS) {
      const g = ctx.createRadialGradient(s.x, s.y, s.r * 0.2, s.x, s.y, s.r * 2.6);
      g.addColorStop(0, s.color + '55'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 2.6, 0, TAU); ctx.fill();
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 5, 0, TAU); ctx.stroke();
      if (s.id === 'maw') { // gas giant bands
        ctx.strokeStyle = 'rgba(120,90,40,0.55)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.55, 0.3, Math.PI - 0.3); ctx.stroke();
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.2, Math.PI + 0.3, TAU - 0.3); ctx.stroke();
      }
      if (s.relic && !this.relics.includes(s.relic)) {
        ctx.fillStyle = '#ffd700';
        ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('◆', s.x, s.y - s.r - 16);
      }
      if (this.scanned.has(s.id)) {
        ctx.strokeStyle = 'rgba(127,231,212,0.9)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 10, 0, TAU); ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(s.name, s.x, s.y + s.r + 20);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '11px sans-serif';
      ctx.fillText(s.type, s.x, s.y + s.r + 35);
    }

    // Autopilot line.
    if (this.target) {
      const tg = this.systemById(this.target);
      ctx.strokeStyle = 'rgba(127,231,212,0.8)';
      ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.moveTo(this.ship.x, this.ship.y); ctx.lineTo(tg.x, tg.y); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Ship.
    const sh = this.ship;
    const blink = this.invuln > 0 && Math.floor(t * 12) % 2 === 0;
    if (!blink && this.phase !== 'landed') {
      ctx.save();
      ctx.translate(sh.x, sh.y); ctx.rotate(sh.angle + Math.PI / 2);
      if (sh.thrusting) {
        ctx.fillStyle = '#ffb347';
        ctx.beginPath(); ctx.moveTo(-6, 12); ctx.lineTo(0, 26 + Math.sin(t * 40) * 5); ctx.lineTo(6, 12); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#e8ecff';
      ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(11, 12); ctx.lineTo(0, 6); ctx.lineTo(-11, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff5d5d';
      ctx.beginPath(); ctx.arc(0, -2, 3.5, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    this.renderHud(t);
    if (this.phase === 'title') this.renderTitle();
    if (this.phase === 'landed') this.renderLanded();
    if (this.phase === 'over') this.renderEnd(false);
    if (this.phase === 'win') this.renderEnd(true);
    if (this.paused && (this.phase === 'flying' || this.phase === 'landed')) this.renderPaused();
  }

  panel(x, y, w, h) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(6,10,24,0.78)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(140,170,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  bar(x, y, w, frac, color, label, value) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, y, w, 12);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * clamp(frac, 0, 1), 12);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(label, x, y - 4);
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w, y - 4);
  }

  renderHud(t) {
    const ctx = this.ctx;
    // Top-left: ship status.
    this.panel(14, 12, 250, 108);
    ctx.fillStyle = '#9fd8ff';
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('KESTREL — survey skiff', 26, 34);
    this.bar(26, 52, 226, this.fuel / 100, this.fuel < 25 ? '#ff5d5d' : '#ffb347', 'FUEL', `${Math.round(this.fuel)}%`);
    this.bar(26, 82, 226, this.hull / 100, this.hull < 30 ? '#ff5d5d' : '#7fe7d4', 'HULL', `${Math.round(this.hull)}%`);

    // Top-center: expedition figures.
    this.panel(300, 12, 400, 58);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`ORE ⬡ ${this.ore}    RELICS ◆ ${this.relics.length}/5    CHART ${this.chart}%`, 500, 34);
    ctx.fillStyle = '#c9d4ff';
    ctx.font = '13px sans-serif';
    ctx.fillText(`SCORE ${this.score}    TIME ${fmtTime(this.time)}`, 500, 56);

    // Flare banner.
    const ph = flarePhase(this.time);
    if (ph === 'warn' && this.phase === 'flying') {
      ctx.fillStyle = '#ffb347';
      ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('⚠ SOLAR FLARE INBOUND — find shelter', this.W / 2, 96);
    } else if (ph === 'flare' && this.phase === 'flying') {
      ctx.fillStyle = '#ff5d5d';
      ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('☀ SOLAR FLARE — HULL BURNING', this.W / 2, 96);
    }

    // Right: expedition log.
    this.panel(this.W - 314, 12, 300, 158);
    ctx.fillStyle = '#9fd8ff';
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('EXPEDITION LOG', this.W - 300, 34);
    ctx.font = '12px sans-serif';
    this.log.slice(0, 5).forEach((e, i) => {
      ctx.fillStyle = i === 0 ? '#ffffff' : 'rgba(220,228,255,0.72)';
      ctx.fillText(`[${fmtTime(e.t)}] ${e.text}`, this.W - 300, 54 + i * 20, 272);
    });

    // Bottom-center: controls + context hint.
    ctx.fillStyle = 'rgba(220,228,255,0.8)';
    ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
    let hint = 'WASD / arrows thrust · click a system to autopilot · Q scan · E land / launch · P pause · M mute';
    if (this.orbit) hint = `In orbit at ${this.systemById(this.orbit).name} — press E to land, Q to scan`;
    else if (this.target) hint = `Autopilot → ${this.systemById(this.target).name} — click empty space to cancel`;
    ctx.fillText(hint, this.W / 2, this.H - 12);
    if (this.msgT > 0) {
      ctx.fillStyle = '#ffe1a0';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(this.msg, this.W / 2, this.H - 34);
    }

    this.renderMinimap();
  }

  renderMinimap() {
    const ctx = this.ctx;
    const mw = 218, mh = 146, mx = this.W - mw - 14, my = this.H - mh - 14;
    this.panel(mx, my, mw, mh);
    ctx.fillStyle = '#9fd8ff';
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('SECTOR MAP', mx + 10, my + 16);
    const sx = (mw - 20) / WORLD_W, sy = (mh - 34) / WORLD_H;
    const px = (x) => mx + 10 + x * sx;
    const py = (y) => my + 22 + y * sy;
    ctx.strokeStyle = 'rgba(160,170,190,0.25)';
    ctx.strokeRect(px(BELTS[0].cx - BELTS[0].rx), py(BELTS[0].cy - BELTS[0].ry), BELTS[0].rx * 2 * sx, BELTS[0].ry * 2 * sy);
    for (const s of SYSTEMS) {
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(px(s.x), py(s.y), s.relic && !this.relics.includes(s.relic) ? 4.5 : 3, 0, TAU); ctx.fill();
      if (this.scanned.has(s.id)) {
        ctx.strokeStyle = '#7fe7d4'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(px(s.x), py(s.y), 6, 0, TAU); ctx.stroke();
      }
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(px(this.ship.x), py(this.ship.y), 3.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.strokeRect(px(this.cam.x), py(this.cam.y), this.W * sx, this.H * sy);
  }

  overlay(title, lines, accent) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(3,5,14,0.72)';
    ctx.fillRect(0, 0, this.W, this.H);
    this.panel(this.W / 2 - 330, this.H / 2 - 170, 660, 340);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(title, this.W / 2, this.H / 2 - 108);
    ctx.fillStyle = '#fff';
    ctx.font = '16px sans-serif';
    lines.forEach((ln, i) => ctx.fillText(ln, this.W / 2, this.H / 2 - 58 + i * 28));
  }

  renderTitle() {
    this.overlay('VEILCHART', [
      'A survey skiff, a silent sector, five lost relics.',
      'Chart all ten systems. Recover every relic. Come home.',
      '',
      'WASD / arrows — thrust (fuel burns, coasting is free)',
      'Click a system — autopilot · Q — scan · E — land / launch',
      'Refuel free at Solace, 10 ore at Waystation Gull, scoop at Pale Maw',
      'Beware the asteroid belts — and the solar flares.',
      '',
      'Click or press Enter to launch the Kestrel.',
    ], '#9fd8ff');
  }

  renderLanded() {
    const s = this.systemById(this.landedAt);
    const ctx = this.ctx;
    this.panel(this.W / 2 - 300, this.H - 240, 600, 142);
    ctx.textAlign = 'center';
    ctx.fillStyle = s.color;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`LANDED — ${s.name.toUpperCase()}`, this.W / 2, this.H - 202);
    ctx.fillStyle = '#fff';
    ctx.font = '14px sans-serif';
    ctx.fillText(`${s.type} · ${s.note}`, this.W / 2, this.H - 176);
    let fuelLine = 'No fuel service here.';
    if (s.fuel === 'free') fuelLine = 'Tanks filled free at Solace.';
    if (s.fuel === 'scoop') fuelLine = 'Hydrogen scooped — tank full, free.';
    if (s.fuel === 'ore10') fuelLine = this.ore >= 0 ? `Fuel here costs 10 ore (you hold ${this.ore}).` : '';
    ctx.fillStyle = '#ffe1a0';
    ctx.fillText(fuelLine, this.W / 2, this.H - 152);
    if (s.relic) {
      ctx.fillStyle = this.relics.includes(s.relic) ? '#7fe7d4' : '#ffd700';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(this.relics.includes(s.relic) ? `◆ Relic secured: ${s.relic}` : `◆ A relic sleeps here: ${s.relic}`, this.W / 2, this.H - 128);
    }
    ctx.fillStyle = '#c9d4ff';
    ctx.font = '13px sans-serif';
    ctx.fillText('Press E to launch · Q to scan the system', this.W / 2, this.H - 104);
  }

  renderEnd(won) {
    this.overlay(
      won ? 'EXPEDITION COMPLETE' : 'KESTREL LOST',
      won
        ? ['All five relics recovered. The chart reads 100%.', `The Veil Chart is yours — the sector is mapped at last.`, '', `SCORE ${this.score}    TIME ${fmtTime(this.time)}    ORE ${this.ore}`, '', 'Press R to fly again.']
        : ['Your hull gave out among the stars.', `Score ${this.score} · relics ${this.relics.length}/5 · chart ${this.chart}%`, '', 'The sector keeps its secrets — for now.', '', 'Press R to try again.'],
      won ? '#ffd700' : '#ff5d5d',
    );
  }

  renderPaused() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(3,5,14,0.55)';
    ctx.fillRect(0, 0, this.W, this.H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED', this.W / 2, this.H / 2);
    ctx.font = '15px sans-serif';
    ctx.fillText('Press P to resume', this.W / 2, this.H / 2 + 32);
  }
}

// ---------- sound: tiny WebAudio synth, no assets ----------
class AudioBus {
  constructor() {
    this.muted = false;
    this.ctx = null;
    this.thrustOsc = null;
    this.thrustGain = null;
  }
  unlock() {
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch { /* headless / no audio: stay silent */ }
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.setThrust(false);
  }
  tone(freq, dur, type = 'sine', vol = 0.12) {
    if (this.muted) return;
    try {
      this.unlock();
      if (!this.ctx) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      o.connect(g).connect(this.ctx.destination);
      o.start(); o.stop(this.ctx.currentTime + dur);
    } catch { /* silent */ }
  }
  blip(freq, dur) { this.tone(freq, dur, 'sine', 0.1); }
  chime() { this.tone(523, 0.12); setTimeout(() => this.tone(784, 0.16), 90); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'triangle', 0.12), i * 110)); }
  alarm() { this.tone(220, 0.25, 'square', 0.07); setTimeout(() => this.tone(180, 0.25, 'square', 0.07), 200); }
  setThrust(on) {
    try {
      if (on && !this.muted) {
        this.unlock();
        if (!this.ctx) return;
        if (!this.thrustOsc) {
          this.thrustOsc = this.ctx.createOscillator();
          this.thrustOsc.type = 'sawtooth';
          this.thrustOsc.frequency.value = 70;
          const f = this.ctx.createBiquadFilter();
          f.type = 'lowpass'; f.frequency.value = 320;
          this.thrustGain = this.ctx.createGain();
          this.thrustGain.gain.value = 0.0;
          this.thrustOsc.connect(f).connect(this.thrustGain).connect(this.ctx.destination);
          this.thrustOsc.start();
        }
        this.thrustGain.gain.setTargetAtTime(0.05, this.ctx.currentTime, 0.1);
      } else if (this.thrustGain) {
        this.thrustGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.1);
      }
    } catch { /* silent */ }
  }
}
