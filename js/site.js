(function () {
  var nav = document.querySelector('.nav');
  var burger = document.getElementById('burger');

  function onScroll() { nav.classList.toggle('is-solid', window.scrollY > 40 || nav.classList.contains('is-open')); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  function setMenu(open) {
    nav.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', open ? burger.dataset.close : burger.dataset.open);
    document.body.style.overflow = open ? 'hidden' : '';
    onScroll();
  }
  burger.addEventListener('click', function () { setMenu(!nav.classList.contains('is-open')); });
  document.querySelectorAll('#navlinks a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });

  // mark the current page in the menu
  var here = location.pathname.replace(/\/+$/, '/').split('/').pop() || 'index.html';
  document.querySelectorAll('#navlinks > a').forEach(function (a) {
    var f = a.getAttribute('href').split('#')[0].split('/').pop();
    if (f && f === here) a.setAttribute('aria-current', 'page');
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('is-open')) setMenu(false); });

  // reveal on scroll
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el, i) {
      var sib = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
      el.style.transitionDelay = Math.min(sib, 5) * 70 + 'ms';
      io.observe(el);
    });
  } else {
    items.forEach(function (el) { el.classList.add('is-in'); });
  }

  // film player
  var dlg = document.getElementById('player');
  if (!dlg) { pauseHero(); return; }
  var vid = document.getElementById('playerVideo');
  function openFilm(name, lang) {
    cards.forEach(prevStop);
    var vert = !!lang;
    dlg.classList.toggle('player--v', vert);
    vid.src = vert ? '/nundor/media/reel_' + name + '_' + lang + '.mp4' : '/nundor/media/film_' + name + '.mp4';
    vid.poster = vert ? '/nundor/img/rposter_' + name + '_' + lang + '.jpg' : '/nundor/img/poster_' + name + '.jpg';
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    var p = vid.play(); if (p && p.catch) p.catch(function () {});
  }
  function closeFilm() { vid.pause(); vid.removeAttribute('src'); vid.load(); if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
  document.querySelectorAll('[data-film]').forEach(function (b) { b.addEventListener('click', function () { openFilm(b.getAttribute('data-film')); }); });
  document.querySelectorAll('[data-reel]').forEach(function (b) { b.addEventListener('click', function () { openFilm(b.getAttribute('data-reel'), b.getAttribute('data-lang')); }); });

  // reels row arrows
  var row = document.getElementById('reelRow');
  if (row) {
    var navs = document.querySelectorAll('.rnav');
    var step = function () { var r = row.querySelector('.reel'); return r ? r.getBoundingClientRect().width + 18 : 300; };
    navs.forEach(function (b) { b.addEventListener('click', function () { row.scrollBy({ left: step() * 2 * +b.getAttribute('data-dir'), behavior: 'smooth' }); }); });
    var upd = function () { navs[0].disabled = row.scrollLeft < 4; navs[1].disabled = row.scrollLeft + row.clientWidth > row.scrollWidth - 4; };
    row.addEventListener('scroll', upd, { passive: true }); window.addEventListener('resize', upd); upd();
  }
  document.getElementById('playerClose').addEventListener('click', closeFilm);
  dlg.addEventListener('click', function (e) { if (e.target === dlg) closeFilm(); });
  dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeFilm(); });

  // film cards: a silent preview plays while the pointer is on a card (on phones: while the card is in view)
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canHover = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
  function prevPlay(card) {
    var v = card.querySelector('.film__prev'); if (!v || calm) return;
    if (!v.src) v.src = v.getAttribute('data-src');
    var p = v.play();
    var show = function () { card.classList.add('is-playing'); };
    if (p && p.then) p.then(show).catch(function () {}); else show();
  }
  function prevStop(card) {
    var v = card.querySelector('.film__prev'); if (!v) return;
    card.classList.remove('is-playing'); v.pause();
  }
  var cards = document.querySelectorAll('.film, .reel');
  if (canHover) {
    cards.forEach(function (c) {
      c.addEventListener('pointerenter', function () { prevPlay(c); });
      c.addEventListener('pointerleave', function () { prevStop(c); });
      c.addEventListener('focus', function () { prevPlay(c); });
      c.addEventListener('blur', function () { prevStop(c); });
    });
  } else if ('IntersectionObserver' in window) {
    // phones: only the card most in view plays, so the page stays light
    var ratios = new Map();
    var po = new IntersectionObserver(function (en) {
      en.forEach(function (e) { ratios.set(e.target, e.intersectionRatio); });
      var best = null, bestR = 0.6;
      ratios.forEach(function (r, c) { if (r >= bestR) { best = c; bestR = r; } });
      cards.forEach(function (c) { if (c === best) prevPlay(c); else prevStop(c); });
    }, { threshold: [0, 0.25, 0.6, 0.8, 1] });
    cards.forEach(function (c) { po.observe(c); });
  }

  pauseHero();

  // pause the hero video when it is off screen (saves battery)
  function pauseHero() {
    var hero = document.querySelector('.hero__video');
    if (hero && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        en.forEach(function (e) { if (e.isIntersecting) { var p = hero.play(); if (p && p.catch) p.catch(function () {}); } else hero.pause(); });
      }).observe(hero);
    }
  }
})();

// ---------- armour try-on (armoury page): tap a set, the big soldier wears it. Texts come from the tapped card.
(function () {
  var root = document.querySelector('[data-tryon]'); if (!root) return;
  var stage = root.querySelector('[data-stage]'), big = root.querySelector('[data-big]');
  var name = root.querySelector('[data-name]'), rar = root.querySelector('[data-rarity]'), get = root.querySelector('[data-get]');
  var sets = Array.prototype.slice.call(root.querySelectorAll('button[data-set]'));
  function wear(btn) {
    sets.forEach(function (b) { var on = b === btn; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    var label = btn.querySelector('b').textContent;
    big.src = btn.querySelector('img').getAttribute('src'); big.alt = label;
    name.textContent = label; rar.textContent = btn.querySelector('.rar').textContent; get.textContent = btn.querySelector('small').textContent;
    stage.className = 'tryon__stage set--' + btn.dataset.rar;
    big.classList.remove('is-pop'); void big.offsetWidth; big.classList.add('is-pop');
  }
  sets.forEach(function (b) { b.addEventListener('click', function () { wear(b); }); });
})();

// ---------- "Who do you send?" (home page): five rounds, pick the troops that beat the enemy's. Texts sit in the page ([data-txt]).
(function () {
  var root = document.querySelector('[data-duel]'); if (!root) return;
  var T = {}; root.querySelectorAll('[data-txt] [data-k]').forEach(function (e) { T[e.dataset.k] = e.textContent; });
  var BEATS = { spear: 'archer', archer: 'cav', cav: 'spear', wall: 'ram', barb: 'spy' };   // what the enemy shows -> what you send (barbarians in the fog: look first)
  var IMG = { spear: '/nundor/img/node_spear_red.webp', archer: '/nundor/img/node_archer_red.webp', cav: '/nundor/img/node_cav_red.webp', wall: '/nundor/img/node_wall_red.webp', barb: '/nundor/img/node_barb.webp' };
  var ROUNDS = 5;
  var board = root.querySelector('[data-board]'), end = root.querySelector('[data-end]');
  var dots = Array.prototype.slice.call(root.querySelectorAll('.duel__dots li')), roundEl = root.querySelector('[data-round]');
  var pic = root.querySelector('[data-enemy-pic]'), eImg = root.querySelector('[data-enemy-img]'), eName = root.querySelector('[data-enemy-name]'), eNote = root.querySelector('[data-enemy-note]');
  var msg = root.querySelector('[data-msg]'), next = root.querySelector('[data-next]');
  var opts = Array.prototype.slice.call(root.querySelectorAll('[data-pick]'));
  var order = [], i = 0, won = 0, locked = false;
  Object.keys(IMG).forEach(function (k) { var im = new Image(); im.src = IMG[k]; });
  function shuffle(a) { for (var j = a.length - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)), t = a[j]; a[j] = a[k]; a[k] = t; } return a; }
  function show() {
    var e = order[i]; locked = false;
    eImg.src = IMG[e]; eName.textContent = T['name_' + e]; eNote.textContent = T['note_' + e];
    pic.className = 'duel__pic'; msg.className = 'duel__msg'; msg.textContent = T.start; next.hidden = true;
    opts.forEach(function (b) { b.disabled = false; b.classList.remove('is-right', 'is-wrong'); });
    dots[i].classList.add('is-now'); roundEl.textContent = T.round + ' ' + (i + 1) + ' / ' + ROUNDS;
  }
  function start() {
    order = shuffle(['spear', 'archer', 'cav', 'wall', 'barb']);   // five rounds, each a different question
    i = 0; won = 0; dots.forEach(function (d) { d.className = ''; });
    end.hidden = true; board.hidden = false; show();
  }
  function pick(btn) {
    if (locked) return; locked = true;
    var e = order[i], ok = btn.dataset.pick === BEATS[e];
    opts.forEach(function (b) { b.disabled = true; if (b.dataset.pick === BEATS[e]) b.classList.add('is-right'); });
    if (!ok) btn.classList.add('is-wrong');
    pic.classList.add(ok ? 'is-beaten' : 'is-winning');
    msg.textContent = T[(ok ? 'ok_' : 'no_') + e]; msg.classList.add(ok ? 'is-ok' : 'is-no');
    dots[i].classList.remove('is-now'); dots[i].classList.add(ok ? 'is-won' : 'is-lost'); if (ok) won++;
    next.textContent = i === ROUNDS - 1 ? T.last : T.next; next.hidden = false;
    try { next.focus({ preventScroll: true }); next.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (err) {}
  }
  function finish() {
    board.hidden = true; end.hidden = false; roundEl.textContent = '';
    root.querySelector('[data-score]').textContent = T.score.replace('{n}', won);
    root.querySelector('[data-verdict]').textContent = won === ROUNDS ? T.v_hi : won >= 3 ? T.v_mid : T.v_lo;
  }
  opts.forEach(function (b) { b.addEventListener('click', function () { pick(b); }); });
  next.addEventListener('click', function () { i++; if (i >= ROUNDS) finish(); else show(); });
  root.querySelector('[data-again]').addEventListener('click', start);
  start();
})();
