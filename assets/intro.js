/* Home page arrival. Once per visit: a robot plans its first route across a
 * dark screen, counting the cells it searches, reaches the goal, and the page
 * opens behind it while the headline rises word by word. Click or any key
 * skips it. Skipped entirely under prefers-reduced-motion and on return visits
 * within the same session. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var seen = false;
  try { seen = window.sessionStorage.getItem('fx-intro') === '1'; window.sessionStorage.setItem('fx-intro', '1'); } catch (e) { seen = false; }

  /* headline: rise word by word, keeping any <em> */
  function splitWords(el) {
    var walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), nodes = [], n, i = 0;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (t) {
      var frag = doc.createDocumentFragment();
      t.nodeValue.split(/(\s+)/).forEach(function (w) {
        if (!w) return;
        if (/^\s+$/.test(w)) { frag.appendChild(doc.createTextNode(w)); return; }
        var s = doc.createElement('span'); s.className = 'fx-word'; s.style.setProperty('--w', i++); s.textContent = w;
        frag.appendChild(s);
      });
      t.parentNode.replaceChild(frag, t);
    });
  }
  var h1 = doc.querySelector('h1');
  if (h1 && !reduce) { splitWords(h1); root.classList.add('fx-words'); }

  function reveal() { root.classList.add('fx-revealed'); }
  if (reduce || seen) { reveal(); return; }

  var W = window.innerWidth, H = window.innerHeight, C = 22, GW = Math.ceil(W / C), GH = Math.ceil(H / C);
  /* a real search: seeded walls, then A* from start to goal, and the true expanded count */
  var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  var occ = new Uint8Array(GW * GH), walls = [];
  for (var w = 0; w < 26; w++) {
    var horiz = rnd() < 0.5, len = 3 + Math.floor(rnd() * 9), x0 = 2 + Math.floor(rnd() * (GW - 4)), y0 = 2 + Math.floor(rnd() * (GH - 4));
    var x1 = horiz ? Math.min(GW - 2, x0 + len) : x0, y1 = horiz ? y0 : Math.min(GH - 2, y0 + len);
    walls.push([x0, y0, x1, y1]);
    for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) occ[yy * GW + xx] = 1;
  }
  var S = [Math.floor(GW * 0.12), Math.floor(GH * 0.75)], G = [Math.floor(GW * 0.86), Math.floor(GH * 0.25)];
  [S, G].forEach(function (p) { for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) { var x = p[0] + dx, y = p[1] + dy; if (x >= 0 && y >= 0 && x < GW && y < GH) occ[y * GW + x] = 0; } });
  function astar() {
    var N = GW * GH, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N), heap = [], order = [];
    var si = S[1] * GW + S[0], ti = G[1] * GW + G[0];
    function h(i) { var dx = Math.abs(i % GW - G[0]), dy = Math.abs(((i / GW) | 0) - G[1]); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); }
    function push(f, i) { heap.push([f, i]); heap.sort(function (a, b) { return a[0] - b[0]; }); }
    gs[si] = 0; push(h(si), si);
    while (heap.length) {
      var cur = heap.shift()[1]; if (closed[cur]) continue; closed[cur] = 1; order.push(cur);
      if (cur === ti) break;
      var cx = cur % GW, cy = (cur / GW) | 0;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; var nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        var ni = ny * GW + nx; if (occ[ni] || closed[ni]) continue;
        if (dx && dy && (occ[cy * GW + nx] || occ[ny * GW + cx])) continue;
        var ng = gs[cur] + (dx && dy ? 1.4142 : 1); if (ng < gs[ni]) { gs[ni] = ng; from[ni] = cur; push(ng + h(ni), ni); }
      }
    }
    var path = [], k = ti; while (k !== -1) { path.push(k); k = from[k]; }
    return { order: order, path: path.reverse(), ok: from[ti] !== -1 };
  }
  var R = astar();
  if (!R.ok) { reveal(); return; }
  function cx(i) { return (i % GW + 0.5) * C; } function cy(i) { return (((i / GW) | 0) + 0.5) * C; }
  var ov = doc.createElement('div');
  ov.className = 'fx-intro'; ov.setAttribute('aria-hidden', 'true');
  var wallsSvg = walls.map(function (w) { return '<rect class="fx-i-wall" x="' + w[0] * C + '" y="' + w[1] * C + '" width="' + ((w[2] - w[0] + 1) * C) + '" height="' + ((w[3] - w[1] + 1) * C) + '"/>'; }).join('');
  var d = 'M' + R.path.map(function (i) { return cx(i).toFixed(1) + ',' + cy(i).toFixed(1); }).join(' L');
  ov.innerHTML =
    '<svg viewBox="0 0 ' + W + ' ' + H + '">' +
    '<defs><pattern id="fxg" width="' + C + '" height="' + C + '" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="rgba(169,184,255,.16)"/></pattern></defs>' +
    '<rect width="100%" height="100%" fill="url(#fxg)"/>' + wallsSvg + '<g class="fx-i-seen"></g>' +
    '<path class="fx-i-route" d="' + d + '"/>' +
    '<circle class="fx-i-start" cx="' + cx(S[1] * GW + S[0]) + '" cy="' + cy(S[1] * GW + S[0]) + '" r="7"/>' +
    '<circle class="fx-i-goal" cx="' + cx(G[1] * GW + G[0]) + '" cy="' + cy(G[1] * GW + G[0]) + '" r="14"/><circle class="fx-i-goal2" cx="' + cx(G[1] * GW + G[0]) + '" cy="' + cy(G[1] * GW + G[0]) + '" r="4"/>' +
    '</svg>' +
    '<div class="fx-i-read"><span class="fx-i-k">A* · planning</span><b class="fx-i-n">0</b><span class="fx-i-u">cells searched, for real</span></div>' +
    '<div class="fx-i-skip">Click to skip</div>';
  doc.body.appendChild(ov);
  root.classList.add('fx-intro-on');

  var path = ov.querySelector('.fx-i-route'), len = path.getTotalLength(), num = ov.querySelector('.fx-i-n'), label = ov.querySelector('.fx-i-k'), seenG = ov.querySelector('.fx-i-seen');
  path.style.strokeDasharray = len; path.style.strokeDashoffset = len;
  var T1 = 1100, T2 = 700, t0 = null, done = false, shown = 0, NS = 'http://www.w3.org/2000/svg';
  function frame(t) {
    if (done) return;
    if (t0 === null) t0 = t;
    var el = t - t0, k1 = Math.min(1, el / T1), want = Math.floor(k1 * R.order.length);
    for (; shown < want; shown++) {
      var i = R.order[shown], r = doc.createElementNS(NS, 'rect');
      r.setAttribute('x', (i % GW) * C + 2); r.setAttribute('y', ((i / GW) | 0) * C + 2); r.setAttribute('width', C - 4); r.setAttribute('height', C - 4); r.setAttribute('class', 'fx-i-cell');
      seenG.appendChild(r);
    }
    num.textContent = shown.toLocaleString('en-GB');
    if (k1 >= 1) {
      var k2 = Math.min(1, (el - T1) / T2), e = 1 - Math.pow(1 - k2, 3);
      path.style.strokeDashoffset = (len * (1 - e)).toFixed(1);
      if (k2 >= 1) { label.textContent = 'Goal reached'; ov.classList.add('arrived'); setTimeout(finish, 480); return; }
    }
    requestAnimationFrame(frame);
  }
  function finish() {
    if (done) return; done = true;
    ov.classList.add('leaving'); reveal();
    setTimeout(function () { ov.remove(); root.classList.remove('fx-intro-on'); }, 900);
  }
  ov.addEventListener('click', finish);
  window.addEventListener('keydown', finish, { once: true });
  requestAnimationFrame(frame);
})();
