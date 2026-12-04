
// GoalRush — движок матча 5 на 5 на canvas
(function () {
  const W = 1000, H = 620, L = 40, R = 960, T = 30, B = 590;
  const GT = 235, GB = 385, CY = 310, MATCH_SEC = 150;
  const FORM = [["GK", 70, 310], ["DF", 250, 310], ["MF", 410, 180], ["MF", 410, 440], ["FW", 570, 310]];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const norm = (x, y) => { const d = Math.hypot(x, y) || 1; return [x / d, y / d]; };

  function pickStarters(club) {
    const left = club.players.slice().sort((a, b) => b[3] - a[3]);
    const take = pos => { const i = left.findIndex(p => p[1] === pos); return left.splice(i >= 0 ? i : 0, 1)[0]; };
    return FORM.map(f => take(f[0]));
  }

  class Match {
    constructor(canvas, opts) {
      this.c = canvas; this.ctx = canvas.getContext("2d");
      this.o = opts; this.diff = opts.difficulty;
      this.input = { x: 0, y: 0, jx: 0, jy: 0 }; this.keys = {};
      this.score = [0, 0]; this.time = 0; this.paused = false; this.freeze = 0; this.over = false;
      this.players = [];
      [opts.home, opts.away].forEach((club, team) => {
        pickStarters(club).forEach((p, i) => {
          const f = FORM[i], bx = team ? W - f[1] : f[1];
          const skill = team ? this.diff.speed : 1;
          this.players.push({ team, role: f[0], name: p[0], num: p[2], rating: p[3], bx, by: f[2], x: bx, y: f[2], vx: 0, vy: 0, fx: team ? -1 : 1, fy: 0, stun: 0,
            speed: (165 + (p[3] - 80) * 4) * skill });
        });
      });
      this.ball = { x: W / 2, y: CY, vx: 0, vy: 0, owner: null, last: null, cd: 0, cdP: null };
      this.ctrl = this.players[4];
      this.lastKick = 1; this.think = 0; this.holdGK = 0;
      this.bind(); this.kickoff(0);
      this.last = performance.now(); this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
    }
    bind() {
      this.kd = e => {
        if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
        if (this.keys[e.code]) return; this.keys[e.code] = true;
        if (e.code === "Space") this.action("shoot");
        if (e.code === "KeyE") this.action("pass");
        if (e.code === "KeyQ") this.switchPlayer(true);
        if (e.code === "Escape") this.togglePause();
      };
      this.ku = e => { this.keys[e.code] = false; };
      addEventListener("keydown", this.kd); addEventListener("keyup", this.ku);
    }
    destroy() { this.over = true; removeEventListener("keydown", this.kd); removeEventListener("keyup", this.ku); }
    togglePause() { if (this.over) return; this.paused = !this.paused; this.o.onOverlay(this.paused ? "ПАУЗА<small>Esc — продолжить</small>" : ""); }
    minute() { return Math.min(90, Math.floor(this.time / MATCH_SEC * 90)); }

    kickoff(team) {
      this.players.forEach(p => { p.x = p.bx; p.y = p.by; p.vx = p.vy = 0; p.stun = 0; });
      const fw = this.players.find(p => p.team === team && p.role === "FW");
      fw.x = W / 2 + (team ? 18 : -18); fw.y = CY;
      Object.assign(this.ball, { x: W / 2, y: CY, vx: 0, vy: 0, owner: fw, last: fw, cd: 0 });
      if (team === 0) this.ctrl = fw;
    }

    // ---- управление игрока ----
    action(type) {
      if (this.paused || this.freeze > 0 || this.over) return;
      const p = this.ctrl, b = this.ball;
      if (type === "shoot") {
        if (b.owner === p) this.kick(p, R + 10, CY + this.input.y * 60 + (Math.random() - .5) * 40, 780);
        else if (!b.owner && dist(p, b) < 34) this.kick(p, R + 10, CY, 700);
      } else if (type === "pass" && b.owner === p) {
        const mate = this.bestPass(p, [p.fx, p.fy]);
        if (mate) this.passTo(p, mate);
      }
    }
    switchPlayer(force) {
      const mates = this.players.filter(q => q.team === 0 && q.role !== "GK" && q !== this.ctrl);
      const best = mates.sort((a, b) => dist(a, this.ball) - dist(b, this.ball))[0];
      if (force || dist(best, this.ball) + 70 < dist(this.ctrl, this.ball)) this.ctrl = best;
    }
    bestPass(p, dir) {
      let best = null, bs = -1e9;
      this.players.forEach(q => {
        if (q.team !== p.team || q === p) return;
        const [nx, ny] = norm(q.x - p.x, q.y - p.y), d = dist(p, q);
        const forward = (p.team ? p.x - q.x : q.x - p.x) / 100;
        const pressure = Math.min(...this.players.filter(o => o.team !== p.team).map(o => dist(o, q)));
        const s = (nx * dir[0] + ny * dir[1]) * 2 + forward * .5 + Math.min(pressure, 120) / 60 - d / 400 - (q.role === "GK" ? 3 : 0);
        if (s > bs) { bs = s; best = q; }
      });
      return best;
    }
    passTo(p, q) {
      const d = dist(p, q), lead = 0.25;
      this.kick(p, q.x + q.vx * lead, q.y + q.vy * lead, clamp(d * 1.7 + 180, 300, 680));
    }
    kick(p, tx, ty, power) {
      const b = this.ball, [nx, ny] = norm(tx - b.x, ty - b.y);
      b.owner = null; b.vx = nx * power; b.vy = ny * power; b.last = p; b.cd = 0.22; b.cdP = p;
    }

    // ---- ИИ ----
    ai(p, dt) {
      const b = this.ball, own = b.owner, my = p.team, dir = my ? -1 : 1, goalX = my ? L : R;
      const isBot = my === 1, react = isBot ? this.diff.react : 0.7;
      let tx = p.bx, ty = p.by;
      if (p.role === "GK") {
        const gx = my ? R - 24 : L + 24;
        tx = gx; ty = clamp(CY + (b.y - CY) * 0.6, GT + 8, GB - 8);
        if (!own && Math.abs(b.x - gx) < 220 && Math.abs(b.y - CY) < 160 && dist(p, b) < 120) { tx = b.x; ty = b.y; }
        if (own === p) {
          this.holdGK += dt;
          if (this.holdGK > 0.6) { this.holdGK = 0; const m = this.bestPass(p, [dir, 0]); m ? this.passTo(p, m) : this.kick(p, W / 2, CY, 650); }
          return [p.x, p.y];
        }
        return [tx, ty];
      }
      if (own === p) {
        const gd = Math.abs(goalX - p.x);
        const threat = this.players.some(o => o.team !== my && dist(o, p) < 46 && (o.x - p.x) * dir > -5);
        this.think -= dt;
        if (gd < 270 && Math.abs(p.y - CY) < 190) {
          const err = isBot ? this.diff.aim : 0.25;
          this.kick(p, goalX + dir * 10, CY + (Math.random() - .5) * (150 * (0.4 + err * 3)), 720 + react * 120);
        } else if (threat && this.think <= 0) {
          this.think = 0.4 / (0.5 + react);
          const m = this.bestPass(p, [dir, 0]);
          if (m && Math.random() < 0.5 + react * 0.4) this.passTo(p, m);
        }
        return [p.x + dir * 120, p.y + (CY - p.y) * 0.3 + Math.sin(this.time * 3 + p.num) * 30];
      }
      if (own && own.team === my) {
        tx = p.bx + dir * 140 + (b.x - W / 2) * 0.4; ty = p.by + (b.y - CY) * 0.2;
        return [clamp(tx, L + 40, R - 40), ty];
      }
      // защита / борьба за мяч
      const team = this.players.filter(q => q.team === my && q.role !== "GK" && !(my === 0 && q === this.ctrl));
      const order = team.slice().sort((a, c) => dist(a, b) - dist(c, b));
      const pred = { x: b.x + b.vx * 0.18, y: b.y + b.vy * 0.18 };
      if (order[0] === p) return [pred.x, pred.y];
      if (order[1] === p && isBot && react > 0.5) {
        const ownGoal = my ? R : L; return [b.x + (ownGoal - b.x) * 0.3, b.y + (CY - b.y) * 0.3];
      }
      tx = p.bx + (b.x - W / 2) * 0.45; ty = p.by + (b.y - CY) * 0.3;
      return [clamp(tx, L + 40, R - 40), ty];
    }

    // ---- физика ----
    update(dt) {
      const b = this.ball;
      this.time += dt; this.o.onClock(this.minute());
      if (this.time >= MATCH_SEC) return this.finish();
      const k = this.keys;
      let ix = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + this.input.jx;
      let iy = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0) + this.input.jy;
      this.input.x = clamp(ix, -1, 1); this.input.y = clamp(iy, -1, 1);
      if (!(b.owner && b.owner.team === 0)) { this.swT = (this.swT || 0) - dt; if (this.swT <= 0) { this.swT = 0.45; this.switchPlayer(false); } }

      this.players.forEach(p => {
        p.stun = Math.max(0, p.stun - dt);
        let dx, dy, sp = p.speed * (b.owner === p ? 0.86 : 1);
        if (p === this.ctrl) { [dx, dy] = [this.input.x, this.input.y]; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } }
        else {
          const [tx, ty] = this.ai(p, dt); const d = Math.hypot(tx - p.x, ty - p.y);
          [dx, dy] = norm(tx - p.x, ty - p.y); const f = Math.min(1, d / 40); dx *= f; dy *= f;
          if (p.team === 0) sp *= 0.93;
        }
        if (p.stun > 0) sp *= 0.3;
        const a = Math.min(1, dt * 9);
        p.vx += (dx * sp - p.vx) * a; p.vy += (dy * sp - p.vy) * a;
        p.x = clamp(p.x + p.vx * dt, L - 20, R + 20); p.y = clamp(p.y + p.vy * dt, T - 10, B + 10);
        if (Math.hypot(p.vx, p.vy) > 20) [p.fx, p.fy] = norm(p.vx, p.vy);
      });
      // расталкивание
      for (let i = 0; i < this.players.length; i++) for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i], c = this.players[j], d = dist(a, c);
        if (d < 22 && d > 0) { const o = (22 - d) / 2, nx = (a.x - c.x) / d, ny = (a.y - c.y) / d; a.x += nx * o; a.y += ny * o; c.x -= nx * o; c.y -= ny * o; }
      }
      // мяч
      b.cd = Math.max(0, b.cd - dt);
      if (b.owner) {
        const o = b.owner; b.x = o.x + o.fx * 15; b.y = o.y + o.fy * 15; b.vx = o.vx; b.vy = o.vy;
        if (b.y > GT && b.y < GB) { if (b.x > R) { b.owner = null; return this.goal(0); } if (b.x < L) { b.owner = null; return this.goal(1); } }
        this.players.forEach(q => {
          if (q.team === o.team || q.stun > 0 || dist(q, o) > 24 || b.owner !== o) return;
          const rate = q === this.ctrl ? 3.2 : q.team === 1 ? this.diff.tackle * 3 : 1.4;
          if (Math.random() < rate * dt) { b.owner = q; b.last = q; o.stun = 0.6; if (q.team === 0 && q.role !== "GK") this.ctrl = q; }
        });
      } else {
        b.x += b.vx * dt; b.y += b.vy * dt;
        const fr = Math.pow(0.35, dt); b.vx *= fr; b.vy *= fr;
        if (b.y < T) { b.y = T; b.vy = Math.abs(b.vy) * 0.6; }
        if (b.y > B) { b.y = B; b.vy = -Math.abs(b.vy) * 0.6; }
        const inMouth = b.y > GT && b.y < GB;
        if (b.x < L) { if (inMouth) return this.goal(1); b.x = L; b.vx = Math.abs(b.vx) * 0.6; }
        if (b.x > R) { if (inMouth) return this.goal(0); b.x = R; b.vx = -Math.abs(b.vx) * 0.6; }
        const bs = Math.hypot(b.vx, b.vy);
        let best = null, bd = 1e9;
        this.players.forEach(p => {
          if (p.stun > 0 || (b.cd > 0 && p === b.cdP)) return;
          const d = dist(p, b), reach = p.role === "GK" ? 26 : 18;
          if (d < reach && d < bd) { best = p; bd = d; }
        });
        if (best) {
          let ok = bs < 560;
          if (!ok && best.role === "GK") ok = Math.random() < (best.team ? 0.45 + this.diff.react * 0.4 : 0.7);
          else if (!ok) ok = Math.random() < 0.35;
          if (ok) { b.owner = best; b.last = best; this.holdGK = 0; if (best.team === 0 && best.role !== "GK") this.ctrl = best; }
          else if (best.role === "GK") { b.vx *= -0.4; b.vy = (Math.random() - .5) * 500; b.cd = 0.2; b.cdP = best; }
        }
      }
    }
    goal(team) {
      this.score[team]++;
      const s = this.ball.last, own = s && s.team !== team;
      this.o.onGoal(team, own ? s.name + " (автогол)" : s ? s.name : "—", this.minute(), this.score);
      this.freeze = 1.8; this.pendingKick = 1 - team;
    }
    finish() { this.over = true; this.o.onEnd(this.score); }

    // ---- отрисовка ----
    draw() {
      const g = this.ctx;
      for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? "#1d7a3e" : "#22874a"; g.fillRect(i * W / 12, 0, W / 12 + 1, H); }
      g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 3;
      g.strokeRect(L, T, R - L, B - T);
      g.beginPath(); g.moveTo(W / 2, T); g.lineTo(W / 2, B); g.stroke();
      g.beginPath(); g.arc(W / 2, CY, 75, 0, 7); g.stroke();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(W / 2, CY, 4, 0, 7); g.fill();
      [[L, 1], [R, -1]].forEach(([x, d]) => {
        g.strokeRect(d > 0 ? x : x - 140, CY - 150, 140, 300);
        g.strokeRect(d > 0 ? x : x - 50, CY - 75, 50, 150);
        g.beginPath(); g.arc(x + d * 100, CY, 4, 0, 7); g.fill();
        g.beginPath(); g.arc(x + d * 100, CY, 70, d > 0 ? -0.93 : Math.PI - 0.93, d > 0 ? 0.93 : Math.PI + 0.93); g.stroke();
        g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(d > 0 ? x - 26 : x, GT, 26, GB - GT);
        g.strokeStyle = "#fff"; g.lineWidth = 4; g.strokeRect(d > 0 ? x - 26 : x, GT, 26, GB - GT);
        g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255,.75)"; g.fillStyle = "#fff";
      });
      const kits = [this.o.homeKit, this.o.awayKit];
      this.players.forEach(p => {
        g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.ellipse(p.x + 3, p.y + 5, 13, 8, 0, 0, 7); g.fill();
        if (p === this.ctrl) { g.strokeStyle = "#c6ff3d"; g.lineWidth = 3; g.beginPath(); g.arc(p.x, p.y, 19, 0, 7); g.stroke(); }
        const kit = p.role === "GK" ? (p.team ? "#ff9f1c" : "#2ec4b6") : kits[p.team];
        g.fillStyle = kit[0]; g.beginPath(); g.arc(p.x, p.y, 13, 0, 7); g.fill();
        g.lineWidth = 2.5; g.strokeStyle = kit[1]; g.stroke();
        g.fillStyle = p.role === "GK" ? "#111" : kit[2]; g.font = "bold 11px Manrope, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(p.num, p.x, p.y + 1);
        if (p === this.ctrl || this.ball.owner === p) {
          const n = p.name.split(" ").slice(-1)[0];
          g.font = "bold 12px Manrope, sans-serif"; const w = g.measureText(n).width + 12;
          g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(p.x - w / 2, p.y - 38, w, 18);
          g.fillStyle = p.team ? "#fff" : "#c6ff3d"; g.fillText(n, p.x, p.y - 29);
        }
      });
      const b = this.ball;
      g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.arc(b.x + 3, b.y + 4, 6, 0, 7); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(b.x, b.y, 6.5, 0, 7); g.fill();
      g.strokeStyle = "#222"; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = "#222"; g.beginPath(); g.arc(b.x, b.y, 2.4, 0, 7); g.fill();
    }
    loop(now) {
      if (this.over && !this.drawnEnd) { this.drawnEnd = true; this.draw(); return; }
      if (this.over) return;
      const dt = Math.min(0.033, (now - this.last) / 1000); this.last = now;
      if (!this.paused) {
        if (this.freeze > 0) { this.freeze -= dt; if (this.freeze <= 0) { this.o.onOverlay(""); this.kickoff(this.pendingKick); } }
        else this.update(dt);
      }
      this.draw();
      requestAnimationFrame(this.loop);
    }
  }
  window.Match = Match;
  })();