/* Everything within reach, on every page.
 *
 * 1. The jump box: press / or Ctrl+K, type, go. It lists every page, project, guide,
 *    demo, film and file, read from site-index.js.
 * 2. The route in the corner: one dot for each main page and project, filled once seen.
 * 3. The strip at the foot of a project: the one before, the one after, and two ways
 *    to pass the project on.
 * 4. One CV button in place of two links, and a sound switch, in the top bar.
 * 5. A challenge above three of the demos, with a count kept on this device.
 * 6. Sound, off until asked for.
 * 7. A few things for the curious.
 *
 * What is remembered (stops seen, the sound switch, counts) is kept in this browser's
 * localStorage and sent nowhere.
 */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement, me = doc.currentScript;
  var ROOT = new URL('..', me && me.src ? me.src : location.href).href, INDEX = window.SITE_INDEX || [];
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function get(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  function el(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function url(u) { return /^https?:/.test(u) ? u : ROOT + u; }
  var slug = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
  function go(u) { var a = el('a'); a.href = url(u); a.style.display = 'none'; doc.body.appendChild(a); a.click(); setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 50); }

  /* ---------- small messages ---------- */
  var toastEl = null, toastT = 0;
  function toast(msg, warn, ms) {
    if (!toastEl) { toastEl = el('div', 'rc-toast'); toastEl.setAttribute('role', 'status'); doc.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.className = 'rc-toast' + (warn ? ' warn' : ''); toastEl.getBoundingClientRect(); toastEl.classList.add('up');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('up'); }, ms || 3600);
  }

  /* ---------- sound: off until asked for, made here, no files ---------- */
  var S = (function () {
    var on = get('sound', false) === true, ctx = null, out = null;
    function wake() { if (!on) return null; try { if (!ctx) { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); out = ctx.createGain(); out.gain.value = 0.22; out.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); } catch (e) { return null; } return ctx; }
    function voice(f, t0, dur, g, f0) { var c = wake(); if (!c) return; var o = c.createOscillator(), a = c.createGain(), t = c.currentTime + (t0 || 0); o.type = 'sine'; o.frequency.setValueAtTime(f0 || f, t); if (f0) o.frequency.exponentialRampToValueAtTime(f, t + 0.03); a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g, t + 0.006); a.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(a); a.connect(out); o.start(t); o.stop(t + dur + 0.05); }
    var N = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
    return {
      on: function () { return on; },
      flip: function () { on = !on; set('sound', on); if (on) { S.bloop(72); S.bloop(79, 0.13); } return on; },
      tok: function (t) { voice(1100, t, 0.07, 0.35); voice(3000, t, 0.03, 0.08); },
      bloop: function (m, t) { voice(N(m), t, 0.42, 0.5, N(m) * 0.76); voice(N(m) * 3.93, t, 0.09, 0.09); },
      knock: function (t) { voice(176, t, 0.16, 0.7); voice(402, t, 0.08, 0.3); },
      low: function (t) { voice(73.4, t, 1.6, 0.6); voice(146.8, t, 1.0, 0.25); voice(220.2, t, 0.6, 0.1); }
    };
  })();
  ['pointerdown', 'keydown'].forEach(function (ev) { doc.addEventListener(ev, function () { if (S.on()) S.tok(-1); }, { once: true, passive: true }); });

  /* ---------- stops seen ---------- */
  var STOPS = INDEX.filter(function (x) { return x.s; }), seen = get('seen', []);
  if (!Array.isArray(seen)) seen = [];
  var stopHere = STOPS.filter(function (x) { return x.s === slug; })[0], guideHere = INDEX.filter(function (x) { return x.g === slug; })[0];
  var mark = stopHere ? slug : guideHere ? 'g:' + slug : null, first = mark && seen.indexOf(mark) < 0;
  if (first) { seen.push(mark); set('seen', seen); }
  function was(x) { return x.s ? seen.indexOf(x.s) >= 0 : x.g ? seen.indexOf('g:' + x.g) >= 0 : null; }
  function count() { return STOPS.filter(was).length; }

  /* ---------- the jump box ---------- */
  var J = (function () {
    var box = null, input, list, foot, items = [], sel = 0, ORDER = ['Page', 'Project', 'Demo', 'Guide', 'Film', 'File', 'Do'], NAMES = { Page: 'Pages', Project: 'Projects', Demo: 'Demos that run here', Guide: 'Plain-language guides', Film: 'Films', File: 'Files', Do: 'Switches' };
    function all() { return INDEX.concat([{ k: 'Do', t: root.getAttribute('data-mode') === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme', d: 'Stays chosen on this device', act: 'theme' }, { k: 'Do', t: S.on() ? 'Turn the sound off' : 'Turn the sound on', d: 'Soft knocks as the drawings work', act: 'sound' }]); }
    function score(x, q) { var t = (x.t + ' ' + (x.d || '') + ' ' + x.k + ' ' + (x.s || x.g || '')).toLowerCase(), words = q.split(/\s+/), s = 0; for (var i = 0; i < words.length; i++) { var w = words[i]; if (!w) continue; var at = t.indexOf(w); if (at < 0) return -1; s += (x.t.toLowerCase().indexOf(w) === 0 ? 40 : x.t.toLowerCase().indexOf(w) >= 0 ? 20 : 4) - Math.min(at, 30) / 10; } return s; }
    function draw() {
      var q = input.value.trim().toLowerCase(), src = all(), html = ''; items = [];
      if (q) { items = src.map(function (x) { return { x: x, s: score(x, q) }; }).filter(function (r) { return r.s >= 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 14).map(function (r) { return r.x; }); }
      else ORDER.forEach(function (k) { src.forEach(function (x) { if (x.k === k) items.push(x); }); });
      if (!items.length) html = '<div class="rc-none">Nothing by that name. Try a project, a page, or \u201ccv\u201d.</div>';
      var last = null; items.forEach(function (x, i) { if (!q && x.k !== last) { html += '<div class="rc-h">' + NAMES[x.k] + '</div>'; last = x.k; } var w = was(x); html += '<a class="rc-it' + (i === sel ? ' sel' : '') + '" data-i="' + i + '"' + (x.u ? ' href="' + esc(url(x.u)) + '"' : ' href="#"') + '><u class="' + (w === null ? 'none' : w ? 'seen' : '') + '"></u><b>' + esc(x.t) + '</b><em>' + esc(q ? x.k + (x.d ? '. ' + x.d : '') : x.d || '') + '</em></a>'; });
      list.innerHTML = html; foot.firstChild.textContent = count() + ' of ' + STOPS.length + ' stops seen';
      var cur = list.querySelector('.sel'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
    }
    function pick(i) {
      var x = items[i]; if (!x) return; close();
      if (x.act === 'theme') { var b = doc.querySelector('[data-theme-toggle]'); if (b) b.click(); return; }
      if (x.act === 'sound') { flipSound(); return; }
      if (x.k === 'File') { window.open(url(x.u), '_blank', 'noopener'); return; }
      var target = new URL(url(x.u)); if (target.pathname === location.pathname && target.hash) { location.hash = target.hash; return; }
      go(x.u);
    }
    function make() {
      box = el('div', 'rc-jump'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Jump to anything on this site');
      box.innerHTML = '<div class="rc-panel"><div class="rc-in"><i></i><input type="text" placeholder="Where to?" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Type a page, project, guide or file"><span>Esc</span></div><div class="rc-list"></div><div class="rc-foot"><span></span><span>\u2191 \u2193 to move \u00b7 Enter to go</span></div></div>';
      doc.body.appendChild(box); input = box.querySelector('input'); list = box.querySelector('.rc-list'); foot = box.querySelector('.rc-foot');
      input.addEventListener('input', function () { sel = 0; draw(); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault(); }
        else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
        else if (e.key === 'Enter') { pick(sel); e.preventDefault(); }
      });
      list.addEventListener('click', function (e) { var a = e.target.closest('.rc-it'); if (!a) return; e.preventDefault(); e.stopPropagation(); pick(+a.getAttribute('data-i')); });
      list.addEventListener('mousemove', function (e) { var a = e.target.closest('.rc-it'); if (!a) return; var i = +a.getAttribute('data-i'); if (i !== sel) { var old = list.querySelector('.sel'); if (old) old.classList.remove('sel'); sel = i; a.classList.add('sel'); } });
      box.addEventListener('mousedown', function (e) { if (e.target === box) close(); });
    }
    var before = null;
    function open() { if (!box) make(); if (box.classList.contains('open')) return; before = doc.activeElement; sel = 0; input.value = ''; box.classList.add('open'); draw(); input.focus(); S.tok(); }
    function close() { if (!box) return; box.classList.remove('open'); if (before && before.focus) before.focus(); }
    doc.addEventListener('keydown', function (e) {
      var t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); open(); }
      else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); open(); }
      else if (e.key === 'Escape' && box && box.classList.contains('open')) { close(); }
    });
    return { open: open };
  })();

  /* ---------- the top bar: one CV button, the jump box, the sound switch ---------- */
  var soundBtn = null;
  function flipSound() { var on = S.flip(); if (soundBtn) soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); toast(on ? 'Sound on. The drawings knock as they work.' : 'Sound off.'); }
  function bar() {
    var links = doc.querySelector('nav.wrap .links') || doc.querySelector('.pnav .links'); if (!links) return;
    /* the buttons are in the page itself, so nothing moves when this runs: CV, the jump box, and one small menu for theme and sound */
    Array.prototype.forEach.call(links.querySelectorAll('.rc-cv'), function (wrap) {
      var b = wrap.querySelector('.rc-btn'), pop = wrap.querySelector('.rc-pop'); if (!b || !pop) return;
      var shut = function () { pop.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); };
      b.addEventListener('click', function (e) { e.stopPropagation(); var o = !pop.classList.contains('open'); pop.classList.toggle('open', o); b.setAttribute('aria-expanded', o ? 'true' : 'false'); if (!o) b.blur(); else S.tok(); });
      doc.addEventListener('click', function (e) { if (!wrap.contains(e.target)) shut(); }); doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { shut(); if (wrap.contains(doc.activeElement)) doc.activeElement.blur(); } });
    });
    var jb = links.querySelector('[data-jump]'); if (jb) jb.addEventListener('click', J.open);
    soundBtn = links.querySelector('[data-sound]');
    if (soundBtn) { soundBtn.setAttribute('aria-pressed', S.on() ? 'true' : 'false'); soundBtn.addEventListener('click', flipSound); }
    var th = links.querySelector('[data-theme-toggle]'); if (th) th.addEventListener('click', function () { S.tok(); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', bar); else bar();

  /* ---------- the route in the corner ---------- */
  (function () {
    if (!STOPS.length) return; var n = STOPS.length, W = 9 * (n - 1) + 8, pts = STOPS.map(function (x, i) { return [4 + i * 9, 9 + (i % 2 ? -3.5 : 3.5)]; });
    var b = el('button', 'rc-route'); b.type = 'button'; b.setAttribute('aria-label', count() + ' of ' + n + ' stops on this site seen. Open the list.');
    b.innerHTML = '<span>' + count() + ' / ' + n + '</span><svg viewBox="0 0 ' + W + ' 18" width="' + W + '" height="18" aria-hidden="true"><polyline class="l" points="' + pts.map(function (p) { return p.join(','); }).join(' ') + '"/>' + STOPS.map(function (x, i) { return '<circle class="d' + (x.s === slug ? ' here' : was(x) ? ' seen' : '') + '" cx="' + pts[i][0] + '" cy="' + pts[i][1] + '" r="2.6"><title>' + esc(x.t) + '</title></circle>'; }).join('') + '</svg>';
    b.addEventListener('click', J.open); doc.body.appendChild(b);
    /* on a page that opens with a full drawing, it waits until the drawing has been scrolled past */
    var hero = doc.querySelector('.hero'), show = function () { b.classList.toggle('up', !hero || window.scrollY > 240); }; setTimeout(show, 900); if (hero) window.addEventListener('scroll', show, { passive: true });
    if (first && stopHere) { if (count() === n) setTimeout(function () { toast('Every stop seen. ' + n + ' of ' + n + '. Thank you for reading all of it.', false, 6000); S.bloop(72, 0); S.bloop(76, 0.14); S.bloop(79, 0.28); }, 1800); }
  })();

  /* ---------- the foot of a project ---------- */
  (function () {
    var P = INDEX.filter(function (x) { return x.k === 'Project'; }), i = -1; P.forEach(function (x, k) { if (x.s === slug) i = k; }); if (i < 0) return;
    var foot = doc.querySelector('footer.g-foot') || doc.querySelector('main footer') || doc.querySelector('footer'); if (!foot) return;
    var prev = P[(i - 1 + P.length) % P.length], next = P[(i + 1) % P.length], me2 = P[i], s = el('nav', 'rc-next'); s.setAttribute('aria-label', 'More projects');
    s.innerHTML = '<a class="step" href="' + esc(url(prev.u)) + '"><span>\u2190 The one before</span><b>' + esc(prev.t) + '</b></a>' +
      '<a class="step fwd" href="' + esc(url(next.u)) + '"><span>The next project \u2192</span><b>' + esc(next.t) + '</b></a>';
    foot.parentNode.insertBefore(s, foot);
  })();

  /* ---------- pass a page on: the phone's share sheet where there is one, the link copied where there is not ---------- */
  doc.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-share]') : null; if (!t) return;
    var link = location.origin + location.pathname, data = { title: doc.title, url: link };
    if (navigator.share) { navigator.share(data).catch(function () { /* closed without sharing */ }); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(function () { toast('Link copied. Paste it to whoever should see this.'); S.tok(); }, function () { toast(link); }); else toast(link);
  });

  /* ---------- a challenge above three of the demos; the count stays on this device ---------- */
  (function () {
    var D = [
      { stage: 'sl-stage', watch: 'sl-decision', key: 'n-shield', run: 'sl-run', dare: 'Try to break it.', say: 'Paint walls, seal the goal, run it again. An unsafe route has to be stopped or replaced, every time.', tally: function (n) { return n ? 'Let through on this device: 0 of ' + n + (n === 1 ? ' run' : ' runs') : 'Nothing has got through yet. Your turn.'; }, bad: /FALLBACK_UNSAFE/i },
      { stage: 'vl-stage', watch: 'vl-verdict', key: 'n-verifier', dare: 'Try to fool it.', say: 'Lay a route through a wall, off the map, or short of the goal, and see whether anything unsafe is called safe.', tally: function (n) { return 'Routes judged on this device: ' + n; } },
      { stage: 'lab-stage', watch: 'lab-status', key: 'n-replan', click: 'lab-block', dare: 'Try to trap it.', say: 'Block the route as often as you like. Each time, both planners have to find another way round.', tally: function (n) { return 'Blocks thrown at it on this device: ' + n; } }
    ];
    D.forEach(function (d) {
      var stage = doc.getElementById(d.stage), w = doc.getElementById(d.watch); if (!stage || !w) return;
      var n = get(d.key, 0) | 0, touched = false, bar = el('div', 'rc-dare', '<b>' + d.dare + '</b><span>' + d.say + '</span><code></code>'), code = bar.querySelector('code');
      var host = stage.closest('figure'); if (host) host.insertBefore(bar, host.firstChild); else stage.parentNode.insertBefore(bar, stage); code.textContent = d.tally(n);
      var bump = function () { n++; set(d.key, n); code.textContent = d.tally(n); };
      (stage.closest('figure') || stage.parentNode).addEventListener('pointerdown', function () { touched = true; }, true);
      if (d.click) { var c = doc.getElementById(d.click); if (c) c.addEventListener('click', function () { bump(); S.knock(); }); }
      else if (window.MutationObserver) { var lastTxt = w.textContent; new MutationObserver(function () { var t = w.textContent; if (t === lastTxt) return; lastTxt = t; if (!touched || !t.trim()) return; bump(); if (d.bad && d.bad.test(t)) { toast('That one got through. Please tell me how: hello@munawarkazmi.com', true, 9000); S.low(); } else if (/halt|reject|unsafe/i.test(t)) S.knock(); else S.bloop(72); }).observe(w, { childList: true, characterData: true, subtree: true }); }
      /* the first move is made for the visitor, once, when the demo comes into view */
      if (d.run && window.IntersectionObserver && !calm) { var r = doc.getElementById(d.run), done = false; if (r) new IntersectionObserver(function (en, io) { if (done || !en[0].isIntersecting) return; done = true; io.disconnect(); setTimeout(function () { if (!touched && !w.textContent.trim()) r.click(); }, 700); }, { threshold: 0.6 }).observe(stage); }
    });
  })();

  /* ---------- the hero drawing: sound, and what it says when it is boxed in ---------- */
  (function () {
    var st = doc.getElementById('status'); if (!st || !window.MutationObserver) return; var lastTxt = st.textContent, boxed = 0, said = false;
    new MutationObserver(function () {
      var t = st.textContent; if (t === lastTxt) return; lastTxt = t; clearTimeout(boxed);
      if (/^1 of 3/.test(t)) S.tok(); else if (/Rejected/.test(t)) S.knock(); else if (/Recovered/.test(t)) { S.bloop(67); S.bloop(72, 0.12); S.bloop(76, 0.24); } else if (/Goal reached/.test(t)) S.bloop(79); else if (/crate is in the way/.test(t)) S.knock();
      else if (/No safe route/.test(t)) { S.low(); if (!said) boxed = setTimeout(function () { said = true; toast('It will wait for a safe route. It has all night.', false, 5200); }, 7000); }
    }).observe(st, { childList: true, characterData: true, subtree: true });
  })();

  /* ---------- every page is a sheet: corner marks, drawn rules, measured sections, a title block ---------- */
  (function () {
    root.classList.add('rc-js');
    doc.body.appendChild(el('div', 'rc-marks', '<i></i><i></i><i></i><i></i>')).setAttribute('aria-hidden', 'true');
    var kicks = doc.querySelectorAll('.kick');
    if (window.IntersectionObserver) { var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('rc-drawn'); io.unobserve(e.target); } }); }, { threshold: 0.6 }); Array.prototype.forEach.call(kicks, function (k) { io.observe(k); }); }
    else Array.prototype.forEach.call(kicks, function (k) { k.classList.add('rc-drawn'); });
    /* between sections, a dimension line that says how tall the next one is */
    var secs = doc.querySelectorAll('section.sec > .inner'), dims = [];
    var ruled = function (e) { for (var k = 0; e && k < 3; k++, e = e.firstElementChild) { var cs = getComputedStyle(e); if (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none') return true; } return false; };
    Array.prototype.forEach.call(secs, function (inner, i) { var prev = inner.parentNode.previousElementSibling, pcs = prev ? getComputedStyle(prev) : null; if (ruled(inner.parentNode) || ruled(inner.children[0]) || ruled(inner.children[1]) || (pcs && parseFloat(pcs.borderBottomWidth) > 0 && pcs.borderBottomStyle !== 'none')) return; var d = el('div', 'rc-dim', '<span></span>'); d.setAttribute('aria-hidden', 'true'); inner.insertBefore(d, inner.firstChild); dims.push([d.firstChild, inner.parentNode, i]); });
    var measure = function () { dims.forEach(function (d) { d[0].textContent = 'Section ' + ('0' + (d[2] + 1)).slice(-2) + ' \u00b7 ' + Math.round(d[1].offsetHeight).toLocaleString('en-GB') + ' px'; }); };
    if (dims.length) { measure(); window.addEventListener('load', measure); var rt = 0; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(measure, 200); }); }
    /* the title block, as on a drawing */
    var foots = doc.querySelectorAll('footer'), foot = foots[foots.length - 1]; if (!foot) return;
    var idx = -1; STOPS.forEach(function (x, i) { if (x.s === slug) idx = i; });
    var when = new Date(doc.lastModified), ok = !isNaN(when) && when.getFullYear() > 2000, date = ok ? when.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][when.getMonth()] + ' ' + when.getFullYear() : '2026';
    var name = (doc.title.split(' \u00b7 ')[0].split(' | ')[0] || '').trim();
    var holder = el('div', 'rc-holder'), block = el('div', 'rc-block', '<div><span>Sheet</span><b>' + (idx >= 0 ? ('0' + (idx + 1)).slice(-2) + ' of ' + STOPS.length : guideHere ? 'Guide' : 'Loose') + '</b></div><div><span>Title</span><b>' + esc(name) + '</b></div><div><span>Drawn by</span><b>M. Kazmi</b></div><div><span>Revised</span><b>' + date + '</b></div><div><span>Scale</span><b>Not to scale</b></div>');
    holder.appendChild(block);
    /* the closing drawing and the colophon, on the four main pages */
    if (doc.querySelector('nav.wrap')) { var line = el('div', 'rc-line', '<div class="row">' + ['base', 'jd', 'go1', 'camnode'].map(function (n) { return '<img src="' + ROOT + 'assets/ink/' + n + '.jpg" alt="" loading="lazy" width="460" height="460">'; }).join('') + '</div><p>Set in Instrument Serif and IBM Plex. Every drawing is made live in the browser, line by line. Hand-written HTML, CSS and JavaScript. No build step.</p>'); line.setAttribute('aria-hidden', 'false'); holder.insertBefore(line, block); }
    foot.parentNode.insertBefore(holder, foot);
  })();

  /* ---------- the film player: the site's own controls, with the chapters on the timeline ---------- */
  (function () {
    var FILMS = {
      'llm-nav-shield': [167.4, [['The problem', 3.0], ['Detect and recover', 25.94], ['Safe, and at the goal', 48.47], ['Halt', 72.48], ['Real maps', 93.07], ['The fine print', 135.1]]],
      'llm-safety-verifier': [173.3, [['The problem', 3.0], ['The gate', 27.17], ['Tested both ways', 70.13], ['Two real models', 97.81], ['The fine print', 135.76]]],
      'path-planning': [142.9, [['The plan', 3.0], ['Start again, or repair', 28.69], ['The benchmark', 52.25], ['What it costs', 87.2], ['The fine print', 120.99]]],
      'plan-failure-bench': [181.9, [['The trap', 3.0], ['The benchmark', 33.28], ['Three answers', 66.19], ['Shapes of failure', 105.52], ['The limits', 151.01]]],
      'legibility-bounds': [130.5, [['The question', 3.0], ['Two routes', 16.0], ['The ceiling', 47.7], ['The result', 80.1], ['The limit', 108.0]]],
      'legible-motion-bench': [132.8, [['The first seconds', 3.0], ['The trade', 18.3], ['The benchmark', 36.7], ['Three models', 66.9], ['The limit', 111.3]]]
    };
    function clock(t) { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
    var IC = { play: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5 3.5v13l11-6.5z" fill="currentColor"/></svg>', pause: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5 3.5h3.6v13H5zM11.4 3.5H15v13h-3.6z" fill="currentColor"/></svg>', full: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M3 8V3h5M12 3h5v5M17 12v5h-5M8 17H3v-5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>', vol: '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M3 7.6h3.2L10.4 4v12l-4.2-3.6H3z" fill="currentColor"/><path d="M13 7.2a4 4 0 0 1 0 5.6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>' };
    Array.prototype.forEach.call(doc.querySelectorAll('video'), function (v) {
      var src = v.querySelector('source[src*="assets/video/"]'); if (!src) return;
      var name = (src.getAttribute('src').split('/').pop() || '').replace(/\.mp4$/, ''), F = FILMS[name] || [0, []], dur = F[0], CH = F[1];
      var wrap = el('div', 'rc-player'), scr = el('div', 'scr'); v.parentNode.insertBefore(wrap, v); wrap.appendChild(scr); scr.appendChild(v); v.removeAttribute('controls'); v.setAttribute('tabindex', '-1');
      var big = el('button', 'big', '<svg viewBox="0 0 20 20" width="30" height="30" aria-hidden="true"><path d="M6 3.5v13l11-6.5z" fill="currentColor"/></svg>'); big.type = 'button'; big.setAttribute('aria-label', 'Play the film'); scr.appendChild(big);
      var bar = el('div', 'bar', '<button type="button" class="pp" aria-label="Play">' + IC.play + '</button><span class="t">0:00 / ' + (dur ? clock(dur) : '0:00') + '</span><div class="trk" role="slider" tabindex="0" aria-label="Position in the film" aria-valuemin="0" aria-valuemax="' + Math.round(dur) + '" aria-valuenow="0"><i></i><em></em><span class="tip"></span></div><span class="ch"></span><button type="button" class="cc" aria-label="Captions" aria-pressed="true">CC</button><button type="button" class="mu" aria-label="Mute" aria-pressed="false">' + IC.vol + '</button><button type="button" class="fs" aria-label="Full screen">' + IC.full + '</button>');
      wrap.appendChild(bar);
      var pp = bar.querySelector('.pp'), tEl = bar.querySelector('.t'), trk = bar.querySelector('.trk'), fill = trk.querySelector('i'), knob = trk.querySelector('em'), tip = trk.querySelector('.tip'), chEl = bar.querySelector('.ch'), cc = bar.querySelector('.cc'), mu = bar.querySelector('.mu'), fs = bar.querySelector('.fs'), ticks = [];
      function D() { return isFinite(v.duration) && v.duration > 0 ? v.duration : dur; }
      function chapterAt(t) { var c = null; CH.forEach(function (x) { if (t >= x[1] - 0.05) c = x; }); return c; }
      CH.forEach(function (x) { var u = el('u'); u.style.left = (x[1] / dur * 100) + '%'; trk.insertBefore(u, knob); ticks.push(u); });
      function paint() { var d = D(), t = v.currentTime || 0, k = d ? t / d : 0; fill.style.width = (k * 100) + '%'; knob.style.left = (k * 100) + '%'; tEl.textContent = clock(t) + ' / ' + clock(d); trk.setAttribute('aria-valuenow', Math.round(t)); var c = chapterAt(t); chEl.textContent = c ? c[0] : ''; ticks.forEach(function (u, i) { u.classList.toggle('past', t >= CH[i][1] - 0.05); }); }
      function toggle() { if (v.paused) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () { /* the browser said no */ }); } else v.pause(); }
      function seekTo(clientX) { var r = trk.getBoundingClientRect(), k = Math.max(0, Math.min(1, (clientX - r.left) / r.width)), d = D(); if (!d) return; var t = k * d; CH.forEach(function (x) { if (Math.abs(x[1] - t) < d * 0.012) t = x[1]; }); v.currentTime = t; paint(); }
      big.addEventListener('click', toggle); pp.addEventListener('click', toggle); v.addEventListener('click', toggle);
      v.addEventListener('play', function () { wrap.classList.add('on'); pp.innerHTML = IC.pause; pp.setAttribute('aria-label', 'Pause'); });
      v.addEventListener('pause', function () { pp.innerHTML = IC.play; pp.setAttribute('aria-label', 'Play'); });
      v.addEventListener('ended', function () { wrap.classList.remove('on'); });
      ['timeupdate', 'loadedmetadata', 'seeked'].forEach(function (e) { v.addEventListener(e, paint); });
      var drag = false; trk.addEventListener('pointerdown', function (e) { drag = true; trk.setPointerCapture(e.pointerId); if (v.readyState === 0) v.load(); seekTo(e.clientX); });
      trk.addEventListener('pointermove', function (e) { var r = trk.getBoundingClientRect(), k = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), t = k * D(), c = chapterAt(t); tip.style.left = (k * 100) + '%'; tip.textContent = clock(t) + (c ? ' \u00b7 ' + c[0] : ''); if (drag) seekTo(e.clientX); });
      trk.addEventListener('pointerup', function () { drag = false; }); trk.addEventListener('pointercancel', function () { drag = false; });
      trk.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { v.currentTime = Math.min(D(), v.currentTime + 5); e.preventDefault(); } else if (e.key === 'ArrowLeft') { v.currentTime = Math.max(0, v.currentTime - 5); e.preventDefault(); } else if (e.key === ' ' || e.key === 'Enter') { toggle(); e.preventDefault(); } });
      function track() { return v.textTracks && v.textTracks[0]; }
      cc.addEventListener('click', function () { var tr = track(); if (!tr) return; var on = tr.mode !== 'showing'; tr.mode = on ? 'showing' : 'hidden'; cc.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (!track()) cc.style.display = 'none';
      mu.addEventListener('click', function () { v.muted = !v.muted; mu.setAttribute('aria-pressed', v.muted ? 'true' : 'false'); });
      fs.addEventListener('click', function () { if (doc.fullscreenElement) doc.exitFullscreen(); else if (wrap.requestFullscreen) wrap.requestFullscreen(); else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); });
      paint();
    });
  })();

  /* ---------- for the curious ---------- */
  try { console.log('%c\u25a0 %cYou opened the hood.', 'color:#c2360f;font-size:14px', 'font:600 14px system-ui'); console.log('Every number on this site can be rebuilt from a fresh copy of its repository:\nhttps://github.com/munawarkazmi\nThe site itself is hand-written HTML, CSS and JavaScript, with no build step.\nPress / to jump anywhere.'); } catch (e) { /* no console */ }
  (function () {
    var want = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'], at = 0;
    doc.addEventListener('keydown', function (e) {
      var k = e.key.length === 1 ? e.key.toLowerCase() : e.key; at = k === want[at] ? at + 1 : k === want[0] ? 1 : 0;
      if (at === want.length) { at = 0; S.low(); toast('HALT. No verified path to that.', true, 4200); var st = doc.getElementById('status'); if (st) { var box = st.closest('.box'); if (box) { box.style.transition = 'transform .12s'; box.style.transform = 'translateX(-5px)'; setTimeout(function () { box.style.transform = 'translateX(5px)'; }, 120); setTimeout(function () { box.style.transform = ''; }, 240); } } }
    });
  })();
})();
