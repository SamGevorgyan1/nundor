// The playable mini-battle of the website: one small map, two capitals, six free villages guarded by barbarians.
// You send armies from town to town (tap a town, then a target, or drag), towns train the troops you choose, and the war ends
// when a capital falls. The computer plays the enemy, both sides in the demo, and your side too when "Auto" is on.
// The rules and numbers here are this page's own and much simpler than the game's; nothing of the game's code is used.
// Pictures: tools/render_battle.py. Map data: battle-map.js (window.NUNDOR_MAP). Texts: the hidden [data-txt] block of the page.
(function () {
  var MAP = window.NUNDOR_MAP; if (!MAP) return;
  var W = MAP.w, H = MAP.h, N = MAP.nodes.length, YOU = 0, FOE = 1, FREE = -1, TYPES = ['s', 'a', 'c'];
  var BEAT = { s: 'c', c: 'a', a: 's' }, WEAK = { s: 'a', a: 'c', c: 's' };     // spears stop cavalry, cavalry catches archers, archers shoot spears
  var COL = { '0': '#1f9c86', '1': '#cf3b30', '-1': '#8a6a4c' }, GOLD = '#f3c24e';
  var CAP = { capital: 30, village: 20 }, RATE = { capital: 1 / 1.35, village: 1 / 2.1 }, WALL = { capital: 1.5, village: 1.25 };

  // roads: shortest ways between towns, worked out once
  var adj = [], D = [], NEXT = [], i, j, k;
  for (i = 0; i < N; i++) { adj.push([]); D.push([]); NEXT.push([]); for (j = 0; j < N; j++) { D[i].push(i === j ? 0 : 1e9); NEXT[i].push(j); } }
  MAP.edges.forEach(function (e) { var a = MAP.nodes[e[0]], b = MAP.nodes[e[1]], d = Math.hypot(a.x - b.x, a.y - b.y); adj[e[0]].push(e[1]); adj[e[1]].push(e[0]); D[e[0]][e[1]] = D[e[1]][e[0]] = d; });
  for (k = 0; k < N; k++) for (i = 0; i < N; i++) for (j = 0; j < N; j++) if (D[i][k] + D[k][j] < D[i][j] - 1e-6) { D[i][j] = D[i][k] + D[k][j]; NEXT[i][j] = NEXT[i][k]; }
  function path(a, b) { var p = [a]; while (a !== b) { a = NEXT[a][b]; p.push(a); } return p; }

  function comp(s, a, c, b) { return { s: s || 0, a: a || 0, c: c || 0, b: b || 0 }; }
  function total(c) { return c.s + c.a + c.c + c.b; }
  function power(c, e) {   // how strong an army is against another: each kind is better against the kind it beats, worse against the kind that beats it
    var te = total(e) || 1, p = c.b;
    TYPES.forEach(function (t) { if (c[t]) p += c[t] * (1 + 0.6 * e[BEAT[t]] / te - 0.35 * e[WEAK[t]] / te); });
    return p;
  }
  function scaled(c, f) {
    var o = comp(), want = Math.max(0, Math.round(total(c) * f)), keys = ['s', 'a', 'c', 'b'].filter(function (t) { return c[t] > 0; });
    keys.forEach(function (t) { o[t] = Math.min(c[t], Math.floor(c[t] * f)); });
    keys.sort(function (x, y) { return c[y] - c[x]; });
    for (var n = 0; total(o) < want && n < 400; n++) { var t = keys[n % keys.length]; if (o[t] < c[t]) o[t]++; }
    return o;
  }
  function minus(c, d) { return comp(c.s - d.s, c.a - d.a, c.c - d.c, c.b - d.b); }
  function plus(c, d) { return comp(c.s + d.s, c.a + d.a, c.c + d.c, c.b + d.b); }
  function fight(att, def, wall) {   // returns the attackers' or the defenders' survivors
    var pa = power(att, def), pd = power(def, att) * wall;
    if (pa > pd) { var s = scaled(att, 1 - Math.pow(pd / pa, 1.4)); if (!total(s)) s = scaled(att, 1 / total(att)); return { won: true, left: s }; }
    var r = scaled(def, 1 - Math.pow(pa / Math.max(pd, 1e-6), 1.4)); if (!total(r)) r = scaled(def, 1 / total(def)); return { won: false, left: r };
  }

  function imgSet(base) {
    var o = { ready: 0, need: 0 };
    function load(key, file) { var im = new Image(); o.need++; im.onload = function () { o.ready++; }; im.onerror = function () { o.ready++; }; im.src = base + file; o[key] = im; }
    load('map', 'map.webp');
    ['capital_teal', 'capital_red', 'village_teal', 'village_red', 'village_free'].forEach(function (n) { load(n, 'town_' + n + '.webp'); });
    TYPES.forEach(function (t) { ['teal', 'red'].forEach(function (c) { load(t + c + 0, 'unit_' + t + '_' + c + '_0.webp'); load(t + c + 1, 'unit_' + t + '_' + c + '_1.webp'); }); });
    return o;
  }

  document.querySelectorAll('[data-battle]').forEach(function (root) {
    var cv = root.querySelector('canvas'), ctx = cv.getContext('2d'); if (!ctx) return;
    var T = {}; root.querySelectorAll('[data-txt] [data-k]').forEach(function (e) { T[e.dataset.k] = e.textContent; });
    var IM = imgSet(root.dataset.img || '/nundor/img/battle/');
    var el = function (q) { return root.querySelector(q); };
    var hint = el('[data-hint]'), startBox = el('[data-start]'), endBox = el('[data-endbox]'), bar = el('[data-bar]'), trainBox = el('[data-train]');
    var autoBtn = el('[data-auto]'), tag = el('[data-tag]');
    var S = null, sel = -1, drag = null, half = true, visible = true, last = 0, step = 0, shown = false, us = 1;   // us: badges and men are drawn larger on a small screen

    function newGame(mode) {
      var towns = MAP.nodes.map(function (n, i) {
        var t = { kind: n.kind, owner: FREE, c: comp(0, 0, 0, i === 3 || i === 4 ? 8 : 5), train: 's', acc: 0, flash: 0 };
        if (i === 0) { t.owner = YOU; t.c = comp(8, 4, 0, 0); }
        if (i === N - 1) { t.owner = FOE; t.c = comp(8, 4, 0, 0); }
        return t;
      });
      S = { mode: mode, towns: towns, armies: [], fx: [], t: 0, ai: [2.5, mode === 'play' ? 9 : 4], over: null, auto: false, sent: 0 };
      sel = -1; drag = null; step = 0; shown = false; ui();
    }

    function send(from, to, f) {
      var t = S.towns[from], c = scaled(t.c, f);
      if (total(c) >= total(t.c)) { c = scaled(t.c, (total(t.c) - 1) / total(t.c)); }   // one man always stays to hold the town
      if (!total(c) || from === to) return false;
      t.c = minus(t.c, c);
      var n = MAP.nodes[from];
      S.armies.push({ owner: t.owner, c: c, path: path(from, to), seg: 0, k: 0, x: n.x, y: n.y, dir: 1, born: S.t });
      if (t.owner === YOU && S.mode === 'play') S.sent++;
      return true;
    }
    function fx(type, x, y, extra) { S.fx.push({ type: type, x: x, y: y, t: 0, extra: extra }); }
    function arrive(a, i) {   // an army reaches town i on its way: a friendly town lets it through (or keeps it), any other is attacked
      var t = S.towns[i], n = MAP.nodes[i];
      if (t.owner === a.owner) { if (i === a.path[a.path.length - 1]) { t.c = plus(t.c, a.c); return true; } return false; }
      var r = fight(a.c, t.c, t.owner === FREE ? 1 : WALL[t.kind]);
      fx('puff', n.x, n.y - 20);
      if (r.won) {
        var was = t.owner; t.owner = a.owner; t.c = r.left; t.acc = 0; t.flash = 1; fx('ring', n.x, n.y, COL[a.owner]);
        if (t.kind === 'capital' && was !== FREE) { S.over = { winner: a.owner, at: S.t }; }
      } else t.c = r.left;
      return true;
    }
    function ai(o) {   // one round of orders for a side: attack what it can beat, bring men up from quiet towns, train what counters the neighbours
      var foeCap = o === YOU ? N - 1 : 0;
      S.towns.forEach(function (t, i) {
        if (t.owner !== o) return;
        var hostile = adj[i].filter(function (j) { return S.towns[j].owner !== o; }), seen = comp();
        hostile.forEach(function (j) { if (S.towns[j].owner !== FREE) seen = plus(seen, S.towns[j].c); });
        var dom = TYPES.slice().sort(function (x, y) { return seen[y] - seen[x]; })[0];
        t.train = total(seen) - seen.b > 0 ? WEAK[dom] : TYPES[(i + Math.floor(S.t / 20)) % 3];
        var n = total(t.c); if (n < 5) return;
        var best = -1, bs = 0, out = scaled(t.c, 0.8);
        hostile.forEach(function (j) {
          var u = S.towns[j], pa = power(out, u.c), pd = power(u.c, out) * (u.owner === FREE ? 1 : WALL[u.kind]);
          if (pa > pd * 1.2) { var sc = (u.kind === 'capital' ? 5 : 1.2) + (u.owner !== FREE ? 0.6 : 0) + 300 / (300 + D[j][foeCap]) + Math.random() * 0.3; if (sc > bs) { bs = sc; best = j; } }
        });
        if (best >= 0) { send(i, best, 0.8); return; }
        if (!hostile.length && n >= 6) {   // a town behind the lines sends its men towards the front
          var near = -1; for (var j = 0; j < N; j++) if (S.towns[j].owner !== o && (near < 0 || D[i][j] < D[i][near])) near = j;
          if (near >= 0) send(i, NEXT[i][near], 1);
        }
      });
    }

    function update(dt) {
      S.t += dt;
      var slow = S.mode === 'play' ? 0.68 : 1;   // against a visitor the enemy trains more slowly and thinks more slowly
      S.towns.forEach(function (t) {
        if (t.flash > 0) t.flash = Math.max(0, t.flash - dt * 1.6);
        if (t.owner === FREE) return;
        t.acc += dt * RATE[t.kind] * (t.owner === FOE ? slow : 1);
        while (t.acc >= 1) { t.acc -= 1; if (total(t.c) < CAP[t.kind]) t.c[t.train]++; }
      });
      for (var n = S.armies.length - 1; n >= 0; n--) {
        var a = S.armies[n], p = MAP.nodes[a.path[a.seg]], q = MAP.nodes[a.path[a.seg + 1]], len = Math.hypot(q.x - p.x, q.y - p.y);
        var v = (a.c.c > 0 && a.c.c === total(a.c)) ? 96 : 58;   // an army of riders only is fast; any other marches at a walk
        a.k += v * dt / len; if (q.x !== p.x) a.dir = q.x > p.x ? 1 : -1;
        if (a.k >= 1) {
          a.seg++; a.k = 0; a.x = q.x; a.y = q.y;
          if (arrive(a, a.path[a.seg]) || a.seg >= a.path.length - 1) { S.armies.splice(n, 1); continue; }
        } else { a.x = p.x + (q.x - p.x) * a.k; a.y = p.y + (q.y - p.y) * a.k; }
      }
      for (var x = 0; x < S.armies.length; x++) for (var y = x + 1; y < S.armies.length; y++) {   // two enemy armies that meet on the road fight there
        var A = S.armies[x], B = S.armies[y]; if (!A || !B || A.owner === B.owner || A.dead || B.dead) continue;
        if (Math.hypot(A.x - B.x, A.y - B.y) < 30) { var r = fight(A.c, B.c, 1); fx('puff', (A.x + B.x) / 2, (A.y + B.y) / 2 - 16); if (r.won) { A.c = r.left; B.dead = true; } else { B.c = r.left; A.dead = true; } }
      }
      S.armies = S.armies.filter(function (a) { return !a.dead; });
      S.fx.forEach(function (f) { f.t += dt; }); S.fx = S.fx.filter(function (f) { return f.t < 0.8; });
      if (S.over) return;
      S.ai[1] -= dt; if (S.ai[1] <= 0) { S.ai[1] = S.mode === 'play' ? 4.4 : 2.4; ai(FOE); }
      if (S.mode === 'demo' || S.auto) { S.ai[0] -= dt; if (S.ai[0] <= 0) { S.ai[0] = 2.4; ai(YOU); } }
      if (S.mode === 'demo' && S.t > 170) newGame('demo');   // a demo that drags on starts again
    }

    // ---------- drawing
    function unitImg(type, owner, f) { return IM[type + (owner === YOU ? 'teal' : 'red') + f]; }
    function drawUnit(type, owner, x, y, dir, f, h) {
      var im = unitImg(type, owner, f); if (!im || !im.naturalWidth) return;
      var u = MAP.unit[type], s = h || u.h * (1 + (us - 1) * 0.45);
      ctx.save(); ctx.translate(x, y); if (dir < 0) ctx.scale(-1, 1); ctx.drawImage(im, -s / 2, -s * u.ay, s, s); ctx.restore();
    }
    function pill(x, y, text, col, icon, owner) {
      ctx.save(); ctx.translate(x, y); ctx.scale(us, us); x = 0; y = 0;
      ctx.font = '700 19px NundorBold, system-ui, sans-serif'; var tw = ctx.measureText(text).width, w = tw + (icon ? 44 : 22), h = 28;
      ctx.fillStyle = 'rgba(8,12,22,.55)'; rr(x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4, 16); ctx.fill();
      ctx.fillStyle = col; rr(x - w / 2, y - h / 2, w, h, 14); ctx.fill();
      if (icon) { ctx.save(); ctx.beginPath(); ctx.arc(x - w / 2 + 15, y, 12, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fill(); ctx.clip(); drawUnit(icon, owner, x - w / 2 + 15, y + (icon === 'c' ? 13 : 17), 1, 0, icon === 'c' ? 34 : 40); ctx.restore(); }
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + (icon ? 11 : 0), y + 1);
      ctx.restore();
    }
    function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function draw(now) {
      var dpr = Math.min(2, window.devicePixelRatio || 1), cw = Math.round(cv.clientWidth * dpr), ch = Math.round(cw * H / W);
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      ctx.setTransform(cw / W, 0, 0, cw / W, 0, 0); us = Math.max(1, Math.min(1.9, 620 / cv.clientWidth));
      if (IM.map.naturalWidth) ctx.drawImage(IM.map, 0, 0, W, H); else { ctx.fillStyle = '#77b24e'; ctx.fillRect(0, 0, W, H); }
      var f = Math.floor(now / 230) % 2, n, t, a;
      if (sel >= 0) {   // where the chosen town can send: a gold line along the road to the pointer's town, a ring on the town itself
        var to = drag && drag.over >= 0 && drag.over !== sel ? drag.over : -1;
        if (to >= 0) { var p = path(sel, to); ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([4, 18]); ctx.lineDashOffset = -now / 28; ctx.strokeStyle = GOLD; ctx.beginPath(); p.forEach(function (i, q) { var m = MAP.nodes[i]; if (q) ctx.lineTo(m.x, m.y); else ctx.moveTo(m.x, m.y); }); ctx.stroke(); ctx.setLineDash([]); }
        n = MAP.nodes[sel]; var big = n.kind === 'capital' ? 1.3 : 1; ctx.lineWidth = 6; ctx.strokeStyle = GOLD; ctx.fillStyle = 'rgba(243,194,78,.28)'; ctx.beginPath(); ctx.ellipse(n.x, n.y - 2, 80 * big, 52 * big, 0, 0, 7); ctx.fill(); ctx.stroke();
      }
      if (S.mode === 'play' && !S.over && step === 0 && sel < 0) { n = MAP.nodes[0]; var pu = 1 + 0.12 * Math.sin(now / 220); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(243,194,78,.9)'; ctx.beginPath(); ctx.ellipse(n.x, n.y - 2, 104 * pu, 68 * pu, 0, 0, 7); ctx.stroke(); }
      var items = [];
      S.towns.forEach(function (t, i) { items.push({ y: MAP.nodes[i].y, town: i }); });
      S.armies.forEach(function (a) { items.push({ y: a.y + 0.5, army: a }); });
      items.sort(function (p, q) { return p.y - q.y; });
      items.forEach(function (it) {
        if (it.army) {
          a = it.army; var tot = total(a.c), cnt = Math.min(5, Math.max(1, Math.ceil(tot / 4))), kinds = [], acc = 0;
          TYPES.forEach(function (ty) { acc += a.c[ty]; while (kinds.length < Math.round(cnt * acc / tot)) kinds.push(ty); }); while (kinds.length < cnt) kinds.push(kinds[0] || 's');
          var OFF = [[0, 0], [-17, -9], [-17, 9], [-34, 0], [-34, -17]];
          ctx.fillStyle = 'rgba(10,20,10,.22)'; ctx.beginPath(); ctx.ellipse(a.x - a.dir * 14, a.y + 2, 30, 11, 0, 0, 7); ctx.fill();
          OFF.slice(0, cnt).map(function (o, q) { return { x: a.x + o[0] * a.dir, y: a.y + o[1], ty: kinds[q], q: q }; }).sort(function (p, q) { return p.y - q.y; })
            .forEach(function (u) { drawUnit(u.ty, a.owner, u.x, u.y, a.dir, (f + u.q) % 2); });
          return;
        }
        t = S.towns[it.town]; n = MAP.nodes[it.town];
        var im = IM[t.kind === 'capital' ? 'capital_' + (t.owner === YOU ? 'teal' : 'red') : 'village_' + (t.owner === YOU ? 'teal' : t.owner === FOE ? 'red' : 'free')];
        if (im && im.naturalWidth) { var sc = 1 + 0.08 * t.flash; ctx.drawImage(im, n.x - MAP.town.ax * sc, n.y - MAP.town.ay * sc, MAP.town.w * sc, MAP.town.w * sc); }
      });
      S.towns.forEach(function (t, i) { n = MAP.nodes[i]; pill(n.x, n.y + 22 + 10 * us, String(total(t.c)), COL[t.owner], t.owner === FREE ? null : t.train, t.owner); });
      S.armies.forEach(function (a) { pill(a.x - a.dir * 10, a.y - 52 - 14 * us, String(total(a.c)), COL[a.owner], null, a.owner); });
      S.fx.forEach(function (e) {
        var u = e.t / 0.8;
        if (e.type === 'puff') { for (var q = 0; q < 6; q++) { var an = q * 1.05 + 0.4, r = 14 + 34 * u; ctx.fillStyle = 'rgba(255,244,214,' + (0.85 * (1 - u)) + ')'; ctx.beginPath(); ctx.arc(e.x + Math.cos(an) * r, e.y + Math.sin(an) * r * 0.6, 15 * (1 - u * 0.5), 0, 7); ctx.fill(); } }
        else { ctx.lineWidth = 7 * (1 - u); ctx.strokeStyle = e.extra; ctx.beginPath(); ctx.ellipse(e.x, e.y, 60 + 70 * u, 38 + 46 * u, 0, 0, 7); ctx.stroke(); }
      });
    }

    // ---------- the controls round the map
    function say(k) { if (hint && T[k] && hint.textContent !== T[k]) hint.textContent = T[k]; }
    function ui() {
      var play = S.mode === 'play', over = !!S.over;
      startBox.hidden = play || over; bar.hidden = !play; endBox.hidden = !over || !play;
      tag.hidden = play; root.classList.toggle('is-play', play);
      autoBtn.setAttribute('aria-pressed', S.auto ? 'true' : 'false');
      var mine = play && !over && sel >= 0 && S.towns[sel].owner === YOU;
      trainBox.querySelectorAll('[data-type]').forEach(function (b) { b.disabled = !mine; b.setAttribute('aria-pressed', mine && S.towns[sel].train === b.dataset.type ? 'true' : 'false'); });
      root.querySelectorAll('[data-send]').forEach(function (b) { b.setAttribute('aria-pressed', (b.dataset.send === 'half') === half ? 'true' : 'false'); });
      if (over && play) { el('[data-result]').textContent = T[S.over.winner === YOU ? 'win' : 'lose']; el('[data-result-p]').textContent = T[S.over.winner === YOU ? 'win_p' : 'lose_p']; endBox.classList.toggle('is-lost', S.over.winner !== YOU); }
      if (!play) say('h_demo'); else if (over) say(S.over.winner === YOU ? 'win' : 'lose'); else if (S.auto) say('h_auto'); else if (sel >= 0) say('h_send'); else say(S.sent ? 'h_goal' : 'h_select');
    }
    function at(ev) {   // which town is under the pointer (generous on small screens)
      var r = cv.getBoundingClientRect(), x = (ev.clientX - r.left) * W / r.width, y = (ev.clientY - r.top) * W / r.width, best = -1, bd = Math.max(62, 30 * W / r.width);
      MAP.nodes.forEach(function (n, i) { var d = Math.hypot(n.x - x, (n.y - 22 - y) * 1.15); if (d < bd) { bd = d; best = i; } });
      return best;
    }
    function order(to) { if (sel >= 0 && to >= 0 && to !== sel && S.towns[sel].owner === YOU) { if (send(sel, to, half ? 0.5 : 1)) { step = 1; sel = -1; } } }
    cv.addEventListener('pointerdown', function (ev) {
      if (S.mode !== 'play' || S.over || S.auto) return;
      var i = at(ev);
      if (i >= 0 && S.towns[i].owner === YOU && sel !== i) { if (sel >= 0) order(i); else { sel = i; drag = { over: i, moved: false }; try { cv.setPointerCapture(ev.pointerId); } catch (e) {} } }
      else if (i >= 0 && sel >= 0 && i !== sel) order(i);
      else if (i < 0) sel = -1;
      else drag = { over: i, moved: false };
      ui(); ev.preventDefault();
    });
    cv.addEventListener('pointermove', function (ev) { if (sel < 0 || S.mode !== 'play') return; var i = at(ev); if (!drag) drag = { over: i, moved: false }; if (i !== drag.over) { drag.over = i; drag.moved = true; } });
    cv.addEventListener('pointerup', function (ev) { if (drag && drag.moved && sel >= 0) { var i = at(ev); if (i >= 0 && i !== sel) order(i); } if (drag) drag.moved = false; ui(); });
    cv.addEventListener('pointerleave', function () { if (drag) drag.over = -1; });
    root.querySelectorAll('[data-play]').forEach(function (b) { b.addEventListener('click', function () { newGame('play'); }); });
    root.querySelectorAll('[data-demo]').forEach(function (b) { b.addEventListener('click', function () { newGame('demo'); }); });
    autoBtn.addEventListener('click', function () { S.auto = !S.auto; S.ai[0] = 0.4; sel = -1; ui(); });
    trainBox.querySelectorAll('[data-type]').forEach(function (b) { b.addEventListener('click', function () { if (sel >= 0 && S.towns[sel].owner === YOU) { S.towns[sel].train = b.dataset.type; ui(); } }); });
    root.querySelectorAll('[data-send]').forEach(function (b) { b.addEventListener('click', function () { half = b.dataset.send === 'half'; ui(); }); });

    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }, { threshold: 0.05 }).observe(cv);
    function frame(now) {
      requestAnimationFrame(frame);
      var dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
      if (!visible || document.hidden || !cv.clientWidth) return;   // nothing runs while the map is off screen or its language copy is hidden
      if (!S.over || S.t - S.over.at < 1.2) update(dt);
      if (S.over && !shown) { shown = true; sel = -1; ui(); }
      if (S.over && S.mode === 'demo' && S.t - S.over.at >= 1.2) newGame('demo');
      if (sel >= 0 && S.towns[sel].owner !== YOU) { sel = -1; ui(); }
      draw(now);
    }
    root.__battle = { state: function () { return S; }, order: function (a, b, f) { return send(a, b, f); }, step: function (dt) { update(dt); }, start: newGame };   // for tests
    newGame('demo'); requestAnimationFrame(frame);
  });
})();
