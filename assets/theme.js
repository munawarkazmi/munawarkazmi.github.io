/* Light and dark, on every page.
 *
 * Loaded in the head, before the stylesheets paint, so the right theme is on
 * the page from the first frame and a visitor who chose dark never sees a
 * flash of paper.
 *
 * The choice is the visitor's own and stays on their device: one word in
 * localStorage, read by nothing but this file and sent nowhere. With no
 * stored choice the page follows the system setting and keeps following it.
 *
 * It also carries a visitor from one page of the site to the next under a
 * sheet (styled in fx.css), which has to be up before the new page paints.
 */
(function () {
  'use strict';
  var KEY = 'theme', root = document.documentElement;
  var system = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function stored() { try { var v = localStorage.getItem(KEY); return v === 'dark' || v === 'light' ? v : null; } catch (e) { return null; } }
  function current() { return stored() || (system && system.matches ? 'dark' : 'light'); }
  function apply(theme) {
    root.setAttribute('data-mode', theme);
    /* the demos redraw when data-theme is touched; the project pages pin that attribute for their base stylesheets */
    if (root.hasAttribute('data-theme')) root.setAttribute('data-theme', root.getAttribute('data-theme'));
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0f1420' : '#f2eee4');
    var b = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < b.length; i++) b[i].setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
  }
  apply(current());

  /* ---------- from page to page ----------
     Leaving: a sheet comes up and a route is drawn half way across it. Arriving: the same
     sheet is already there before the page paints, the route is finished, and it lifts.
     The sheet hangs from <html>, not <body>, so it can exist before the body does. */
  (function () {
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches, veil = null;
    var NAMES = { index: 'Home', work: 'Work', research: 'Research', about: 'About', guides: 'Guides' }, PATH = 'M44 118 C 190 118 232 30 340 42 S 470 66 540 40';
    function sess(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { return null; } }
    var LOOP = 'M44 118 C 150 118 196 64 256 60 C 330 56 332 132 276 130 C 222 128 236 50 340 42 S 470 66 540 40';   /* now and then it takes the scenic way */
    function build(label, cls, scenic) {
      var v = document.createElement('div'); v.className = 'fx-veil ' + (cls || ''); v.setAttribute('aria-hidden', 'true');
      v.innerHTML = '<div class="fx-card"><div class="fx-name"><i></i>Munawar Kazmi</div>' +
        '<svg viewBox="0 0 584 150"><defs><mask id="fx-m" maskUnits="userSpaceOnUse" x="0" y="0" width="584" height="150"><path class="m" pathLength="100" d="' + PATH + '"/></mask></defs>' +
        '<circle class="ring" cx="44" cy="118" r="17"/><g class="goal"><circle class="ring" cx="540" cy="40" r="20"/><circle class="ring" cx="540" cy="40" r="11.5"/><circle class="dot" cx="540" cy="40" r="4.5"/></g>' +
        '<path class="r" mask="url(#fx-m)" d="' + PATH + '"/>' +
        '<g class="bot"><rect x="-9" y="-13.5" width="12" height="5"/><rect x="-9" y="8.5" width="12" height="5"/><circle r="10"/><rect x="6" y="-2" width="7" height="4"/><circle class="eye" r="3"/></g></svg>' +
        '<div class="fx-to"><span>Heading to</span><b></b></div></div>';
      if (scenic) { v.querySelector('.m').setAttribute('d', LOOP); v.querySelector('.r').setAttribute('d', LOOP); v.querySelector('.bot').style.offsetPath = 'path("' + LOOP + '")'; }
      v.querySelector('b').textContent = label; root.appendChild(v); return v;
    }
    function drop(v) { if (v && v.parentNode) v.parentNode.removeChild(v); if (veil === v) veil = null; }
    function label(a, url) {
      var t = (a.textContent || '').replace(/\s+/g, ' ').trim(), slug = (url.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
      if (NAMES[slug]) return NAMES[slug];
      if (/-guide$/.test(slug)) return 'The guide';
      if (t && t.length <= 26 && !/^(read|open|view|see|watch|back|more|try|next|all)\b/i.test(t) && !a.querySelector('img,svg,canvas,h2,h3,p')) return t;
      return slug;
    }
    if (calm) { sess('fx-go', null); return; }

    var go = null; try { go = JSON.parse(sess('fx-go') || 'null'); } catch (e) { go = null; } sess('fx-go', null);
    if (go && Date.now() - go.t < 9000) {
      var v = veil = build(go.label || '', 'held', go.scenic), lifted = false;
      var lift = function () {
        if (lifted) return; lifted = true;
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          v.classList.add('done');
          setTimeout(function () { v.classList.remove('held'); v.classList.add('out'); setTimeout(function () { drop(v); }, 640); }, 540);
        }); });
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lift); else lift();
      setTimeout(lift, 6000);
    }

    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null; if (!a || a.target || a.hasAttribute('download')) return;
      var url; try { url = new URL(a.href, location.href); } catch (err) { return; }
      if (url.origin !== location.origin || !/^(https?|file):$/.test(url.protocol)) return;
      if (url.pathname === location.pathname && url.search === location.search) return;       /* a jump within this page */
      if (!/(\/|\.html)$/.test(url.pathname)) return;                                           /* a file, not a page */
      e.preventDefault(); if (veil) return;
      var name = label(a, url), scenic = Math.random() < 0.05; sess('fx-go', JSON.stringify({ t: Date.now(), label: name, scenic: scenic }));
      veil = build(name, '', scenic); veil.getBoundingClientRect(); veil.classList.add('in');
      setTimeout(function () { location.href = url.href; }, 640);
    });
    /* back from the history cache: no sheet left behind */
    window.addEventListener('pageshow', function (e) { if (e.persisted) { drop(veil); sess('fx-go', null); } });
  })();

  if (system) {
    var follow = function () { if (!stored()) apply(current()); };
    if (system.addEventListener) system.addEventListener('change', follow); else if (system.addListener) system.addListener(follow);
  }

  /* The new theme opens as a circle from the button that was pressed. Where the
     browser cannot do that, or the visitor has asked for less motion, it simply changes. */
  function reveal(button, theme) {
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || calm) { apply(theme); return; }
    var r = button.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    var far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    root.style.setProperty('--reveal-x', x + 'px'); root.style.setProperty('--reveal-y', y + 'px'); root.style.setProperty('--reveal-r', Math.ceil(far) + 'px');
    root.classList.add('theme-reveal');
    var done = function () { root.classList.remove('theme-reveal'); };
    try { document.startViewTransition(function () { apply(theme); }).finished.then(done, done); } catch (e) { apply(theme); done(); }
  }

  /* the button is in the page; it is made here only on a page that lacks one */
  function wire() {
    var b = document.querySelector('[data-theme-toggle]'), links = document.querySelector('nav.wrap .links') || document.querySelector('.pnav .links');
    if (!b && links) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'theme-btn'; b.setAttribute('data-theme-toggle', '');
      b.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="7.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 2.8a7.2 7.2 0 0 1 0 14.4z" fill="currentColor"/></svg>';
      links.appendChild(b);
    }
    if (b) b.addEventListener('click', function () {
      var next = root.getAttribute('data-mode') === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(KEY, next); } catch (e) { /* private mode: the choice lasts for this page */ }
      reveal(b, next);
    });
    apply(root.getAttribute('data-mode') || current());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
