/* Site-wide touches, on every page.
 *
 * 1. A small robot that lives on the site. When the cursor rests, it plans a
 *    route to it with A* on a grid, treating the text, figures and buttons on
 *    screen as walls, and drives there. If the cursor sits inside a wall it
 *    goes to the nearest free cell; if nothing is reachable it halts and says
 *    so. Its position carries over from page to page.
 * 2. Buttons that lean towards the cursor.
 * 3. Smooth page-to-page transitions (CSS view transitions, in fx.css).
 *
 * Everything is skipped on touch screens and under prefers-reduced-motion,
 * and the robot has an off switch that is remembered.
 */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  function store(k, v) { try { if (v === undefined) return window.localStorage.getItem(k); window.localStorage.setItem(k, v); } catch (e) { return null; } }
  function sess(k, v) { try { if (v === undefined) return window.sessionStorage.getItem(k); window.sessionStorage.setItem(k, v); } catch (e) { return null; } }

  /* ---------- magnetic buttons ---------- */
  if (fine && !reduce) {
    var mags = doc.querySelectorAll('.g-btn, a[class*="btn"], .cta a, .lab-btn');
    Array.prototype.forEach.call(mags, function (el) {
      el.classList.add('fx-mag');
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        el.style.transform = 'translate(' + (dx * 0.18).toFixed(1) + 'px,' + (dy * 0.28).toFixed(1) + 'px)';
      });
      el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    });
  }

  if (!fine || reduce) return;

  /* ---------- the robot ---------- */
  var CELL = 22, INFLATE = 4;
  var BLOCKERS = 'h1,h2,h3,p,li,figure,img,video,canvas,pre,table,blockquote,.p-card,.g-num,.g-btn,button,select,input,textarea,.lab,.chip,.g-plate';
  var on = store('fx-bot') !== 'off';

  var toggle = doc.createElement('button');
  toggle.type = 'button'; toggle.className = 'fx-toggle';
  toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
  toggle.innerHTML = '<i></i><span>' + (on ? 'Robot on' : 'Robot off') + '</span>';
  doc.body.appendChild(toggle);

  var layer = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  layer.setAttribute('class', 'fx-layer'); layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = '<polyline class="fx-path" points=""/><g class="fx-goal"><circle r="9"/><circle r="3"/></g>';
  doc.body.appendChild(layer);
  var pathEl = layer.querySelector('.fx-path'), goalEl = layer.querySelector('.fx-goal');

  var bot = doc.createElement('div');
  bot.className = 'fx-bot'; bot.setAttribute('aria-hidden', 'true');
  bot.innerHTML = '<svg viewBox="-18 -18 36 36" width="36" height="36"><circle class="fx-halo" r="16"/><circle class="fx-body" r="10"/><path class="fx-nose" d="M9,0 L15,-4 L15,4 Z"/><circle class="fx-lidar" r="4"/></svg><span class="fx-tag"></span>';
  doc.body.appendChild(bot);
  var tag = bot.querySelector('.fx-tag');

  var saved = null;
  try { saved = JSON.parse(sess('fx-bot-pos') || 'null'); } catch (e) { saved = null; }
  var pos = saved && saved.x < window.innerWidth && saved.y < window.innerHeight ? { x: saved.x, y: saved.y } : { x: window.innerWidth - 70, y: window.innerHeight - 70 };
  var heading = saved ? saved.h || Math.PI : Math.PI;
  var route = [], seg = 0, moving = false, last = 0, tagTimer = 0, idleTimer = 0, mouse = null;

  function place() {
    bot.style.transform = 'translate(' + (pos.x - 18).toFixed(1) + 'px,' + (pos.y - 18).toFixed(1) + 'px)';
    bot.classList.toggle('left', pos.x > window.innerWidth - 300);
    bot.querySelector('svg').style.transform = 'rotate(' + (heading * 180 / Math.PI).toFixed(1) + 'deg)';
  }
  function say(text, warn) {
    tag.textContent = text; tag.className = 'fx-tag show' + (warn ? ' warn' : '');
    clearTimeout(tagTimer); tagTimer = setTimeout(function () { tag.className = 'fx-tag'; }, 1800);
  }
  function setOn(v) {
    on = v; store('fx-bot', v ? 'on' : 'off');
    toggle.setAttribute('aria-pressed', v ? 'true' : 'false');
    toggle.querySelector('span').textContent = v ? 'Robot on' : 'Robot off';
    root.classList.toggle('fx-bot-off', !v);
    if (!v) { route = []; moving = false; pathEl.setAttribute('points', ''); goalEl.classList.remove('show'); }
  }
  toggle.addEventListener('click', function () { setOn(!on); });
  setOn(on);
  place();

  /* occupancy grid of what is on screen right now */
  function grid() {
    var W = Math.ceil(window.innerWidth / CELL), H = Math.ceil(window.innerHeight / CELL), occ = new Uint8Array(W * H);
    var els = doc.querySelectorAll(BLOCKERS);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest('.fx-toggle')) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) continue;
      var x0 = Math.max(0, Math.floor((r.left - INFLATE) / CELL)), x1 = Math.min(W - 1, Math.floor((r.right + INFLATE) / CELL));
      var y0 = Math.max(0, Math.floor((r.top - INFLATE) / CELL)), y1 = Math.min(H - 1, Math.floor((r.bottom + INFLATE) / CELL));
      for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) occ[y * W + x] = 1;
    }
    return { W: W, H: H, occ: occ };
  }
  function nearestFree(g, cx, cy) {
    if (!g.occ[cy * g.W + cx]) return [cx, cy];
    for (var r = 1; r < 40; r++) {
      for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        var x = cx + dx, y = cy + dy;
        if (x >= 0 && y >= 0 && x < g.W && y < g.H && !g.occ[y * g.W + x]) return [x, y];
      }
    }
    return null;
  }
  /* A*, 8-connected, octile heuristic, no corner cutting */
  function astar(g, s, t) {
    var W = g.W, N = W * g.H, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    var heap = [], expanded = 0, si = s[1] * W + s[0], ti = t[1] * W + t[0];
    function h(i) { var x = i % W, y = (i / W) | 0, dx = Math.abs(x - t[0]), dy = Math.abs(y - t[1]); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); }
    function push(f, i) { heap.push([f, i]); var k = heap.length - 1; while (k > 0) { var p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; var tmp = heap[p]; heap[p] = heap[k]; heap[k] = tmp; k = p; } }
    function pop() { var top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; var k = 0; for (;;) { var l = 2 * k + 1, r = l + 1, m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; var tmp = heap[m]; heap[m] = heap[k]; heap[k] = tmp; k = m; } } return top; }
    gs[si] = 0; push(h(si), si);
    while (heap.length) {
      var cur = pop()[1];
      if (closed[cur]) continue; closed[cur] = 1; expanded++;
      if (cur === ti) break;
      var cx = cur % W, cy = (cur / W) | 0;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        var nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= g.H) continue;
        var ni = ny * W + nx;
        if (g.occ[ni] || closed[ni]) continue;
        if (dx && dy && (g.occ[cy * W + nx] || g.occ[ny * W + cx])) continue;
        var ng = gs[cur] + (dx && dy ? 1.4142 : 1);
        if (ng < gs[ni]) { gs[ni] = ng; from[ni] = cur; push(ng + h(ni), ni); }
      }
    }
    if (from[ti] === -1 && ti !== si) return { cells: null, expanded: expanded };
    var out = [], k = ti; while (k !== -1) { out.push(k); k = from[k]; } out.reverse();
    return { cells: out, expanded: expanded };
  }
  function simplify(pts) {
    if (pts.length < 3) return pts;
    var out = [pts[0]];
    for (var i = 1; i < pts.length - 1; i++) {
      var a = out[out.length - 1], b = pts[i], c = pts[i + 1];
      if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) !== 0) out.push(b);
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function plan(goal) {
    if (!on) return;
    var t0 = performance.now(), g = grid();
    var s = nearestFree(g, Math.min(g.W - 1, Math.max(0, Math.floor(pos.x / CELL))), Math.min(g.H - 1, Math.max(0, Math.floor(pos.y / CELL))));
    var tRaw = [Math.min(g.W - 1, Math.max(0, Math.floor(goal.x / CELL))), Math.min(g.H - 1, Math.max(0, Math.floor(goal.y / CELL)))];
    var t = nearestFree(g, tRaw[0], tRaw[1]);
    if (!s || !t) { say('no safe path · halt', true); return; }
    var res = astar(g, s, t), ms = performance.now() - t0;
    if (!res.cells) { route = []; moving = false; say('no safe path · halt', true); return; }
    var pts = res.cells.map(function (i) { return { x: (i % g.W + 0.5) * CELL, y: (((i / g.W) | 0) + 0.5) * CELL }; });
    pts[0] = { x: pos.x, y: pos.y };
    route = simplify(pts); seg = 1; moving = route.length > 1;
    pathEl.setAttribute('points', route.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' '));
    pathEl.classList.remove('fade'); void pathEl.getBBox; pathEl.classList.add('live');
    var end = route[route.length - 1];
    goalEl.setAttribute('transform', 'translate(' + end.x.toFixed(1) + ',' + end.y.toFixed(1) + ')');
    goalEl.classList.add('show');
    say('A* · ' + res.expanded + ' cells · ' + ms.toFixed(1) + ' ms' + (t[0] !== tRaw[0] || t[1] !== tRaw[1] ? ' · nearest free cell' : ''));
    if (!last) { last = performance.now(); requestAnimationFrame(tick); }
  }
  function tick(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (moving && route.length) {
      var target = route[seg], dx = target.x - pos.x, dy = target.y - pos.y, d = Math.hypot(dx, dy), step = 320 * dt;
      var want = Math.atan2(dy, dx), diff = Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
      heading += diff * Math.min(1, dt * 12);
      if (d <= step) { pos.x = target.x; pos.y = target.y; seg++; if (seg >= route.length) { moving = false; pathEl.classList.add('fade'); goalEl.classList.remove('show'); } }
      else { pos.x += dx / d * step; pos.y += dy / d * step; }
      place();
    }
    if (moving) requestAnimationFrame(tick); else last = 0;
  }
  doc.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    mouse = { x: e.clientX, y: e.clientY };
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { plan(mouse); }, 380);
  }, { passive: true });
  window.addEventListener('resize', function () { pos.x = Math.min(pos.x, window.innerWidth - 30); pos.y = Math.min(pos.y, window.innerHeight - 30); place(); });
  window.addEventListener('pagehide', function () { sess('fx-bot-pos', JSON.stringify({ x: pos.x, y: pos.y, h: heading })); });
  setTimeout(function () { root.classList.add('fx-ready'); }, 50);
})();
