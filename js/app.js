// GoalRush — интерфейс: выбор клуба, соперника, сложности, матч и онлайн-форма
(function () {
  const $ = s => document.querySelector(s);
  const state = { club: null, rival: null, diff: DIFFICULTIES[1], match: null };
  const crest = c => `<div class="crest" style="--c1:${c.colors[0]};--c2:${c.colors[1]};--ct:${c.text === "#ffffff" ? "#fff" : "#111"}">${c.short}</div>`;
  const clubVars = c => `--c1:${c.colors[0]};--c2:${c.colors[1]}`;

  function go(id) {
    if (id !== "match" && state.match) { state.match.destroy(); state.match = null; }
    document.querySelectorAll(".screen").forEach(s => s.classList.toggle("active", s.id === id));
    $("#endModal").hidden = true;
    if (id === "rival") renderRival();
    scrollTo({ top: 0, behavior: "smooth" });
  }
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-go]"); if (!t) return;
    e.preventDefault(); go(t.dataset.go);
  });

  // ---- шаг 1 ----
  function clubCard(c, sel, disabled) {
    return `<button class="club${sel ? " sel" : ""}${disabled ? " disabled" : ""}" data-id="${c.id}" style="${clubVars(c)}">
      ${crest(c)}<span class="ovr">${clubRating(c)}</span><h3>${c.name}</h3><small>${c.league} · ${c.city}</small></button>`;
  }
  function renderPick() {
    $("#clubGrid").innerHTML = CLUBS.map(c => clubCard(c, state.club === c)).join("");
    const c = state.club, r = $("#roster");
    if (!c) { r.innerHTML = `<p class="empty">Нажми на клуб,<br>чтобы увидеть его состав</p>`; return; }
    const order = { GK: 0, DF: 1, MF: 2, FW: 3 };
    r.innerHTML = `<h3>${c.name}</h3><p class="meta">${c.league} · рейтинг ${clubRating(c)}</p>
      <ul>${c.players.slice().sort((a, b) => order[a[1]] - order[b[1]]).map(p =>
        `<li><span class="num">${p[2]}</span><span>${p[0]}</span><span class="pos ${p[1]}">${p[1]}</span><b>${p[3]}</b></li>`).join("")}</ul>
      <button class="btn primary" data-go="rival">Играть за ${c.name} →</button>`;
  }
  $("#clubGrid").addEventListener("click", e => {
    const b = e.target.closest(".club"); if (!b) return;
    state.club = CLUBS.find(c => c.id === b.dataset.id);
    if (state.rival === state.club) state.rival = null;
    renderPick();
    if (innerWidth < 900) $("#roster").scrollIntoView({ behavior: "smooth" });
  });

  // ---- шаг 2 ----
  function renderRival() {
    if (!state.club) return go("pick");
    if (!state.rival) state.rival = CLUBS.filter(c => c !== state.club)[Math.floor(Math.random() * 9)];
    const side = (c, label) => `<div class="side">${crest(c)}<h3>${c.name}</h3><small>${label} · ${clubRating(c)}</small></div>`;
    $("#vsBanner").innerHTML = side(state.club, "Ты") + `<div class="vs">VS</div>` + side(state.rival, "Бот: " + state.diff.name);
    $("#diffGrid").innerHTML = DIFFICULTIES.map((d, i) => `<button class="diff${d === state.diff ? " sel" : ""}" data-i="${i}">
      <h4>${d.name}</h4><p>${d.desc}</p><div class="bars">${[0, 1, 2, 3].map(j => `<i class="${j <= i ? "on" : ""}"></i>`).join("")}</div></button>`).join("");
    $("#rivalGrid").innerHTML = CLUBS.map(c => clubCard(c, c === state.rival, c === state.club)).join("");
  }
  $("#diffGrid").addEventListener("click", e => { const b = e.target.closest(".diff"); if (b) { state.diff = DIFFICULTIES[b.dataset.i]; renderRival(); } });
  $("#rivalGrid").addEventListener("click", e => { const b = e.target.closest(".club"); if (b) { state.rival = CLUBS.find(c => c.id === b.dataset.id); renderRival(); } });

  // ---- матч ----
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const near = (a, b) => { const x = hex(a), y = hex(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 110; };
  const light = h => { const [r, g, b] = hex(h); return r * .3 + g * .59 + b * .11 > 150; };
  const kitOf = (c, alt) => alt ? [c.colors[1], c.colors[0], light(c.colors[1]) ? "#111" : "#fff"] : [c.kit, c.colors[1], c.text];

  function overlay(html, ms) {
    const o = $("#overlay"); o.innerHTML = html; o.classList.toggle("show", !!html);
    if (ms) setTimeout(() => o.classList.remove("show"), ms);
  }
  function feed(html) { const d = document.createElement("div"); d.innerHTML = html; $("#feed").prepend(d); }

  function startMatch() {
    const home = state.club, away = state.rival, scorers = [];
    if (state.match) { state.match.destroy(); state.match = null; }
    go("match");
    $("#sbHome").innerHTML = crest(home) + `<span>${home.name}</span>`;
    $("#sbAway").innerHTML = `<span>${away.name}</span>` + crest(away);
    $("#scoreHome").textContent = 0; $("#scoreAway").textContent = 0; $("#feed").innerHTML = "";
    const homeKit = kitOf(home), awayKit = kitOf(away, near(home.kit, away.kit));
    feed(`<b>0'</b> Стартовый свисток! ${home.name} — ${away.name}, бот: ${state.diff.name}`);
    overlay(`${home.short} vs ${away.short}<small>Матч начался!</small>`, 1400);
    state.match = new Match($("#pitch"), {
      home, away, difficulty: state.diff, homeKit, awayKit,
      onClock: m => { $("#clock").textContent = m + "'"; },
      onOverlay: h => overlay(h),
      onGoal: (team, name, min, score) => {
        $("#scoreHome").textContent = score[0]; $("#scoreAway").textContent = score[1];
        const club = team ? away : home; scorers.push(`${min}' ⚽ ${name} — ${club.name}`);
        overlay(`ГОЛ!<small>${name} · ${min}'</small>`);
        feed(`<b>${min}'</b> ГОЛ! ${name} (${club.name}). Счёт ${score[0]}:${score[1]}`);
      },
      onEnd: s => {
        overlay("");
        $("#endTitle").textContent = s[0] > s[1] ? "Победа! 🏆" : s[0] < s[1] ? "Поражение" : "Ничья";
        $("#endScore").textContent = `${home.short} ${s[0]} : ${s[1]} ${away.short}`;
        $("#scorers").innerHTML = scorers.length ? scorers.map(x => `<li>${x}</li>`).join("") : "<li>Голов не было — 0:0</li>";
        $("#endModal").hidden = false;
      }
    });
  }
  $("#startBtn").addEventListener("click", startMatch);
  $("#againBtn").addEventListener("click", startMatch);

  // ---- сенсорное управление ----
  const joy = $("#joy"), knob = $("#knob");
  function joyMove(e) {
    const t = e.touches ? e.touches[0] : e, r = joy.getBoundingClientRect();
    let x = (t.clientX - r.left - 60) / 50, y = (t.clientY - r.top - 60) / 50; const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    knob.style.transform = `translate(${x * 35}px,${y * 35}px)`;
    if (state.match) { state.match.input.jx = x; state.match.input.jy = y; }
    e.preventDefault();
  }
  function joyEnd() { knob.style.transform = ""; if (state.match) { state.match.input.jx = 0; state.match.input.jy = 0; } }
  joy.addEventListener("touchstart", joyMove, { passive: false }); joy.addEventListener("touchmove", joyMove, { passive: false });
  joy.addEventListener("touchend", joyEnd);
  $("#tShoot").addEventListener("touchstart", e => { e.preventDefault(); state.match && state.match.action("shoot"); }, { passive: false });
  $("#tPass").addEventListener("touchstart", e => { e.preventDefault(); state.match && state.match.action("pass"); }, { passive: false });

  // ---- онлайн-лига (Netlify Forms) ----
  $("#onlineClub").innerHTML = CLUBS.map(c => `<option>${c.name}</option>`).join("");
  $("#onlineForm").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target, msg = $("#formMsg"), btn = f.querySelector("button");
    btn.disabled = true; msg.textContent = "Отправляем…";
    fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(new FormData(f)).toString() })
      .then(r => { if (!r.ok) throw 0; msg.textContent = `Готово, ${f.nickname.value}! Ты в онлайн-лиге — приглашение придёт на почту.`; f.reset(); })
      .catch(() => { msg.textContent = "Не получилось отправить. Попробуй ещё раз."; })
      .finally(() => { btn.disabled = false; });
  });

  renderPick();
})();