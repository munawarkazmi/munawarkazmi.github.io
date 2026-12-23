/* Every paper page: the drawings (assets/ink.js), the small behaviours of the page,
 * and on the home page the route that goes round the text. Without this file, or without WebGL, the page
 * is still complete: every drawing has a still image underneath it. */
(function () {
  'use strict';
  var doc = document, $ = function (id) { return doc.getElementById(id); };
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wide = window.matchMedia('(min-width: 1081px)');

  /* ---------------- the hero drawing, its labels and its one line of status ---------------- */
  var STATUS = ['A route to goal A is requested.', '1 of 3. The model proposes a route.', '2 of 3. Rejected. The route crosses the keep-out zone.', '3 of 3. Recovered. A verified route goes round.', 'Driving the verified route.', 'Goal reached.', 'A crate is in the way. A new route is planned from where the robot stands.', 'No safe route exists. The robot halts and says so. Press a crate to lift it.'];
  var LABELS = [['lidar', 'robot', -60, -150], ['zone', 'zone', 70, -64], ['goal', 'goal', -40, -70], ['rig', 'rig', -30, -80], ['tile', 'tile', -10, 90], ['hit', 'hit', -150, -50]];
  var hero = doc.querySelector('.hero'), status = $('status'), phase = null, heroScene = null;
  function onFrame(s, S) {
    if (s.phase !== phase) { phase = s.phase; if (status) { status.textContent = phase < 0 ? 'Assembling the scene, part by part.' : STATUS[phase]; status.classList.toggle('halt', phase === 7); } }
    if (!wide.matches) return;
    var A = S.anchors();
    for (var i = 0; i < LABELS.length; i++) {
      var l = LABELS[i], el = $('lb-' + l[0]), ln = $('ld-' + l[0]); if (!el || !ln) continue;
      var p = S.project(A[l[1]]), x = p.x + l[2], y = p.y + l[3];
      el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      ln.setAttribute('x1', p.x.toFixed(1)); ln.setAttribute('y1', p.y.toFixed(1));
      ln.setAttribute('x2', (l[2] >= 0 ? x : x + el.offsetWidth).toFixed(1)); ln.setAttribute('y2', (l[3] < 0 ? y + el.offsetHeight : y).toFixed(1));
      var on = !s.intro && (l[0] === 'hit' ? (s.phase === 2 || (s.phase === 3 && s.t < 5.4)) : (l[0] === 'tile' ? (s.t > 5.9 && s.t < 14 && s.phase !== 7) : true));
      el.style.opacity = on ? 1 : 0; ln.style.opacity = on ? 1 : 0;
    }
  }
  function make(canvas, opt) {
    if (!window.InkScene || !canvas) return null;
    try { return new window.InkScene(canvas, opt); } catch (e) { return null; }
  }
  /* a drawing runs only while it is on screen, and leans towards the pointer over its own area */
  function live(scene, holder, area) {
    if (!scene) return;
    holder.classList.add('live');
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) scene.start(); else scene.stop(); }); }, { rootMargin: '80px 0px' }).observe(holder);
    else scene.start();
    area.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch') return; var r = area.getBoundingClientRect(); scene.setPointer((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1); });
    area.addEventListener('pointerleave', function () { scene.setPointer(0, 0); });
    /* hold the pointer on a drawing and its parts lift apart; let go and they settle (not the opening drawing, which is dragged) */
    if (scene.setExplode && !holder.classList.contains('hero')) { holder.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') scene.setExplode(1); }); holder.addEventListener('pointerleave', function () { scene.setExplode(0); }); }
    window.addEventListener('resize', function () { scene.resize(); });
    /* held and dragged, the drawing turns; on the hero a plain click drops a crate on the floor */
    if (still) return;
    var grip = holder === hero ? hero : holder.querySelector('canvas'), drag = null;
    grip.classList.add('turns');
    grip.addEventListener('pointerdown', function (e) {
      if (e.button || (holder === hero && e.target !== grip && e.target.tagName !== 'CANVAS')) return;
      drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId, touch: e.pointerType === 'touch' };
      try { grip.setPointerCapture(e.pointerId); } catch (err) {}
    });
    grip.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 6) { grip.classList.add('turning'); scene.turn(-dx * 0.0042, drag.touch ? 0 : dy * 0.004); }
    });
    function up(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var was = drag; drag = null; grip.classList.remove('turning');
      if (e.type === 'pointerup' && was.moved <= 6 && holder === hero) { var r = scene.tap(e.clientX, e.clientY); if (r && r.changed) hero.classList.add('touched'); }
    }
    grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  }
  if (hero) {
    heroScene = make($('ink'), wide.matches ? { scene: 'hero', shiftX: -3.5, shiftZ: 0.9, distance: 37, onFrame: onFrame } : { scene: 'hero', distance: 24, shiftZ: 0.5, onFrame: onFrame });
    live(heroScene, hero, hero);
  }
  /* the page's scroll drives two things: the hero's camera rises towards a plan view as it leaves,
     and each project plate puts itself together as it comes up the screen */
  var scrubbed = [];
  function scrubAll() {
    var vh = innerHeight;
    if (heroScene && hero) heroScene.setLift(scrollY / (hero.offsetHeight * 0.85));
    scrubbed.forEach(function (k) { var r = k.el.getBoundingClientRect(); k.s.setProgress((vh * 0.96 - r.top) / (vh * 0.6)); });
  }
  addEventListener('scroll', scrubAll, { passive: true }); addEventListener('resize', scrubAll);
  /* the project plates are built when they come near the screen, so the page opens on one drawing, not four */
  [].forEach.call(doc.querySelectorAll('canvas[data-ink]'), function (c) {
    var holder = c.parentNode, area = holder.closest ? (holder.closest('.proj') || holder) : holder;
    function build() {
      var o = { scene: c.getAttribute('data-ink') }, wideHead = holder.classList.contains('live3') && holder.parentNode.classList.contains('hero');
      if (holder.classList.contains('live3') && !wideHead) o.distance = 27;
      /* on a project page the header drawing spans the window, so the subject is slid to the right of the words */
      if (wideHead) { var side = function () { return window.innerWidth > 900 ? 0.26 : 0; }; o.screenX = side(); if (o.scene === 'path' || o.scene === 'legible') o.distance = 36; }
      var scrub = !still && !!(holder.closest && holder.closest('.proj')); if (scrub) o.scrub = true;
      var sc = make(c, o); live(sc, holder, area);
      if (sc && scrub) { scrubbed.push({ s: sc, el: holder }); scrubAll(); }
      if (sc && wideHead) window.addEventListener('resize', function () { sc.setScreenX(side()); });
    }
    if (!('IntersectionObserver' in window)) { build(); return; }
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); build(); } }, { rootMargin: '300px 0px' });
    io.observe(holder);
  });

  /* ---------------- a thumbnail leans towards the pointer, by the few degrees its markup asks for ---------------- */
  if (!still && window.matchMedia('(pointer: fine)').matches) [].forEach.call(doc.querySelectorAll('[data-tilt]'), function (th) {
    var img = th.querySelector('img'), max = parseFloat(th.getAttribute('data-tilt')) || 8, host = th.closest ? (th.closest('a') || th) : th; if (!img) return;
    host.addEventListener('pointermove', function (e) { var r = th.getBoundingClientRect(), x = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1)), y = Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1)); img.style.transform = 'rotateY(' + (x * max).toFixed(2) + 'deg) rotateX(' + (-y * max * 0.7).toFixed(2) + 'deg) scale(1.02)'; });
    host.addEventListener('pointerleave', function () { img.style.transform = ''; });
  });

  /* ---------------- copy the address, or a reference ---------------- */
  function copyTo(b, text, node) {
    var done = function () { var t = b.textContent; b.textContent = 'Copied'; setTimeout(function () { b.textContent = t; }, 1600); };
    var pick = function () { if (!node) return; var r = doc.createRange(); r.selectNodeContents(node); var s = getSelection(); s.removeAllRanges(); s.addRange(r); };
    try { navigator.clipboard.writeText(text).then(done, pick); } catch (e) { pick(); }
  }
  if ($('copy')) $('copy').addEventListener('click', function () { copyTo(this, 'hello@munawarkazmi.com', $('mail')); });
  [].forEach.call(doc.querySelectorAll('[data-bib]'), function (b) { b.addEventListener('click', function () { copyTo(b, b.getAttribute('data-bib'), b.previousElementSibling); }); });

  /* ---------------- things settle into place as they come into view; they are readable before that ---------------- */
  if (!still && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.remove('pre'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -10% 0px' });
    [].forEach.call(doc.querySelectorAll('.rv'), function (el) { if (el.getBoundingClientRect().top > innerHeight * 0.9) { el.classList.add('pre'); io.observe(el); } });
    /* the three headline numbers count up once */
    var cio = new IntersectionObserver(function (es) { es.forEach(function (e) {
      if (!e.isIntersecting) return; cio.unobserve(e.target);
      var node = e.target.firstChild; if (!node || node.nodeType !== 3) return;
      var full = node.nodeValue, target = parseFloat(full), t0 = performance.now(); if (!target) return;
      (function tick(now) { var u = Math.min(1, (now - t0) / 1100), k = 1 - Math.pow(1 - u, 3); node.nodeValue = u < 1 ? String(Math.round(target * k)) : full; if (u < 1) requestAnimationFrame(tick); })(t0);
    }); }, { rootMargin: '0px 0px -12% 0px' });
    [].forEach.call(doc.querySelectorAll('.results .n'), function (el) { cio.observe(el); });
    /* the figures on the inner pages do the same, whatever their form: 38/38, 4.3x, 95% */
    var nio = new IntersectionObserver(function (es) { es.forEach(function (e) {
      if (!e.isIntersecting) return; nio.unobserve(e.target);
      var el = e.target, full = el.textContent, parts = full.split(/(\d[\d,]*\.?\d*)/), t0 = performance.now();
      (function tick(now) { var u = Math.min(1, (now - t0) / 1100), k = 1 - Math.pow(1 - u, 3);
        el.textContent = u < 1 ? parts.map(function (p, i) { if (i % 2 === 0) return p; var dec = (p.split('.')[1] || '').length, v = (parseFloat(p.replace(/,/g, '')) * k).toFixed(dec); return p.indexOf(',') >= 0 ? v.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : v; }).join('') : full;
        if (u < 1) requestAnimationFrame(tick); })(t0);
    }); }, { rootMargin: '0px 0px -12% 0px' });
    [].forEach.call(doc.querySelectorAll('.row .f b, .nums b'), function (el) { nio.observe(el); });
  }

  /* ---------------- the route travelled ----------------
     The route is planned, not drawn: every block of text, card and plate below the
     results is a box it has to go round. Boxes that sit close together form a band;
     in each band the route takes the free gap nearest to where it already is (or,
     beside a project, the gap between its text and its plate), and it bends only
     between bands. */
  var svg = $('route'); if (!svg) return;
  var dim = svg.querySelector('.dim'), lit = svg.querySelector('.lit'), head = svg.querySelector('.head'), end = svg.querySelector('.end');
  var total = 0, goalY = 0;
  function Y(el) { var r = el.getBoundingClientRect(); return { t: r.top + scrollY, b: r.bottom + scrollY, l: r.left, r: r.right }; }
  function ink(el) {                                    /* the extent of the words, not of the block that holds them */
    var r = doc.createRange(); r.selectNodeContents(el); var cs = r.getClientRects(), o = null;
    for (var i = 0; i < cs.length; i++) { var c = cs[i]; if (c.width < 2 || c.height < 2) continue; if (!o) o = { t: c.top, b: c.bottom, l: c.left, r: c.right }; else { o.t = Math.min(o.t, c.top); o.b = Math.max(o.b, c.bottom); o.l = Math.min(o.l, c.left); o.r = Math.max(o.r, c.right); } }
    if (o) { o.t += scrollY; o.b += scrollY; } return o;
  }
  function layout() {
    if (!wide.matches) { total = 0; return; }
    var res = Y(doc.querySelector('.results .inner')), con = Y(doc.querySelector('.contact h2'));
    var W = doc.documentElement.clientWidth, Ht = doc.documentElement.scrollHeight, cx = W / 2;
    svg.setAttribute('height', Ht); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Ht);
    goalY = con.t - 150;
    var PAD = 30, obs = [];
    function add(sel, box, want) { [].forEach.call(doc.querySelectorAll(sel), function (el) { var o = box ? Y(el) : ink(el); if (!o || o.b < res.b || o.t > goalY - 70) return; if (want) o.want = want(el, o); obs.push(o); }); }
    add('.doors .avail, .doors h2, .doors .corr span, .doors .corr a, .work .top .kick, .work .top h2, .work .top > a, #try .kick, #try h2, #try .intro a, #who .kick');
    add('.doors .two > div, #try .demo, #who .person > *, .proj .img', true);
    add('.proj .txt', true, function (el, o) { return el.parentNode.classList.contains('r') ? o.l - 56 : o.r + 56; });
    obs.sort(function (a, b) { return a.t - b.t; });
    var bands = [];
    obs.forEach(function (o) { var k = bands[bands.length - 1]; if (k && o.t - k.b < 44) { k.b = Math.max(k.b, o.b); k.o.push(o); if (o.want != null) k.want = o.want; } else bands.push({ t: o.t, b: o.b, o: [o], want: o.want }); });
    /* it sets out from under the results block, at its right-hand rule */
    var sx = res.l + (res.r - res.l) * 2 / 3, cur = { x: sx, y: res.b + 2 }, d = 'M' + cur.x + ' ' + cur.y;
    function bend(to) { if (Math.abs(to.x - cur.x) < 1) d += ' L ' + to.x + ' ' + to.y; else { var m = (cur.y + to.y) / 2; d += ' C ' + cur.x + ' ' + m + ', ' + to.x + ' ' + m + ', ' + to.x + ' ' + to.y; } cur = to; }
    bands.forEach(function (k) {
      var iv = k.o.map(function (o) { return [o.l - PAD, o.r + PAD]; }).sort(function (a, b) { return a[0] - b[0]; }), free = [], at = 14;
      iv.forEach(function (v) { if (v[0] > at) free.push([at, v[0]]); at = Math.max(at, v[1]); });
      if (at < W - 14) free.push([at, W - 14]);
      var want = k.want != null ? k.want : cur.x, best = null;
      free.forEach(function (f) { var x = Math.max(f[0], Math.min(f[1], want)); if (best === null || Math.abs(x - want) < Math.abs(best - want)) best = x; });
      if (best === null) { cur = { x: cur.x, y: k.b + 14 }; d += ' M ' + cur.x + ' ' + cur.y; return; }   /* no way through: the line stops and picks up below */
      bend({ x: best, y: k.t - 14 }); d += ' L ' + best + ' ' + (k.b + 14); cur = { x: best, y: k.b + 14 };
    });
    bend({ x: cx, y: goalY - 40 });
    dim.setAttribute('d', d); lit.setAttribute('d', d);
    total = lit.getTotalLength(); lit.style.strokeDasharray = total + ' ' + total;
    end.innerHTML = '<circle cx="' + cx + '" cy="' + goalY + '" r="40" stroke="#1f2a44" stroke-opacity=".3" stroke-width="1.5"/><circle cx="' + cx + '" cy="' + goalY + '" r="24" stroke="#1f2a44" stroke-opacity=".3" stroke-width="1.5"/><circle class="gc" cx="' + cx + '" cy="' + goalY + '" r="40" stroke="#1f2a44" stroke-width="2.4" opacity="0"/><circle cx="' + cx + '" cy="' + goalY + '" r="6" fill="#e9b949" stroke="#1f2a44" stroke-width="1.5"/>';
    follow(true);
  }
  /* a small robot, seen from above, drives the route as the page is read: it glides to where the
     scroll has got to and does not jump there */
  var at = 0, want = 0, gliding = false;
  function place() {
    lit.style.strokeDashoffset = total - at;
    var p = lit.getPointAtLength(at), q = lit.getPointAtLength(Math.min(total, at + 3)), b = lit.getPointAtLength(Math.max(0, at - 3)), arrived = at > total - 2;
    head.setAttribute('transform', 'translate(' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ') rotate(' + (Math.atan2(q.y - b.y, q.x - b.x) * 180 / Math.PI).toFixed(1) + ')');
    head.setAttribute('opacity', arrived || at < 4 ? 0 : 1);
    var g = end.querySelector('.gc'); if (g) { g.style.transition = 'opacity .6s'; g.style.opacity = arrived ? 1 : 0; }
  }
  function glide() {
    var d = want - at; at = Math.abs(d) < 0.6 ? want : at + d * 0.14; place();
    if (at !== want) requestAnimationFrame(glide); else gliding = false;
  }
  function follow(snap) {
    if (!total) return;
    var target = still ? 1e9 : scrollY + innerHeight * 0.62, lo = 0, hi = total;
    for (var i = 0; i < 22; i++) { var mid = (lo + hi) / 2; if (lit.getPointAtLength(mid).y < target) lo = mid; else hi = mid; }
    want = lo; if (snap === true || still) { at = want; place(); return; }
    if (!gliding) { gliding = true; requestAnimationFrame(glide); }
  }
  addEventListener('scroll', follow, { passive: true });
  addEventListener('resize', layout); addEventListener('load', layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe(doc.body);
  layout();
})();
