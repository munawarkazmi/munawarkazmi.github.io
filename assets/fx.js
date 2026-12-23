/* Site-wide touches, on every page.
 *
 * 1. A backdrop on the top bar once the page has moved.
 * 2. Buttons that lean towards the cursor.
 * 3. (The cover between pages is in theme.js, which runs before the page paints.)
 *
 * The leaning is skipped on touch screens and under prefers-reduced-motion.
 */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  function store(k, v) { try { if (v === undefined) return window.localStorage.getItem(k); window.localStorage.setItem(k, v); } catch (e) { return null; } }
  function sess(k, v) { try { if (v === undefined) return window.sessionStorage.getItem(k); window.sessionStorage.setItem(k, v); } catch (e) { return null; } }

  /* ---------- the bar at the top: a backdrop once the page has moved, and its height for anything that sticks below it ---------- */
  (function () {
    var bar = doc.querySelector('.pnav') || doc.querySelector('nav.wrap'); if (!bar) return;
    function tick() {
      bar.classList.toggle('stuck', window.scrollY > 12);
      var p = window.getComputedStyle(bar).position;
      root.style.setProperty('--navh', (p === 'sticky' || p === 'fixed' ? bar.offsetHeight : 0) + 'px');
    }
    window.addEventListener('scroll', tick, { passive: true }); window.addEventListener('resize', tick);
    bar.addEventListener('transitionend', tick); tick();
  })();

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

  setTimeout(function () { root.classList.add('fx-ready'); }, 50);
})();
