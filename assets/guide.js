/* Plain-language guide pages: figures assemble as they scroll in, routes draw themselves,
   and a slim bar tracks the chapter. Without this file every figure is simply shown. */
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');

  var draws = document.querySelectorAll('.gfig .draw');
  for (var i = 0; i < draws.length; i++) {
    var el = draws[i], len = 0;
    try { len = Math.ceil(el.getTotalLength()); } catch (e) { len = 0; }
    if (!len) continue;
    var dash = getComputedStyle(el).strokeDasharray;
    if (dash && dash !== 'none') continue; /* dashed routes fade with their layer instead */
    el.style.strokeDasharray = len;
    el.style.setProperty('--len', len);
  }

  var watch = document.querySelectorAll('.gfig, .g-rise');
  if (!('IntersectionObserver' in window)) {
    for (var j = 0; j < watch.length; j++) watch[j].classList.add('in');
  } else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
    for (var k = 0; k < watch.length; k++) io.observe(watch[k]);
  }

  /* hero: once assembled, layers answer to hover */
  var hero = document.querySelector('.gfig.tall');
  if (hero) setTimeout(function () { hero.classList.add('ready'); }, 2200);

  /* key numbers count up once, the first time they are seen */
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nums = document.querySelectorAll('.g-num b');
  function countUp(b) {
    var node = b.firstChild; if (!node || node.nodeType !== 3) return;
    var raw = node.nodeValue, commas = raw.indexOf(',') !== -1;
    var target = parseFloat(raw.replace(/,/g, '')), dec = (raw.split('.')[1] || '').length;
    if (!target) return;
    var fmt = function (v) { return commas ? Math.round(v).toLocaleString('en-GB') : v.toFixed(dec); };
    var t0 = null, D = 1400;
    function step(t) {
      if (t0 === null) t0 = t;
      var k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3);
      node.nodeValue = fmt(target * e);
      if (k < 1) requestAnimationFrame(step); else node.nodeValue = raw;
    }
    node.nodeValue = fmt(0);
    requestAnimationFrame(step);
  }
  if (!reduce && 'IntersectionObserver' in window) {
    var nio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { countUp(e.target); nio.unobserve(e.target); } });
    }, { threshold: 0.6 });
    for (var n = 0; n < nums.length; n++) nio.observe(nums[n]);
  }

  var bar = document.querySelector('.g-bar'), title = bar && bar.querySelector('.t'), no = bar && bar.querySelector('b');
  var chapters = Array.prototype.slice.call(document.querySelectorAll('[data-chapter]'));
  var mast = document.querySelector('.g-toc');
  var ticking = false;
  function update() {
    ticking = false;
    if (!bar) return;
    var y = window.scrollY, h = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.setProperty('--p', h > 0 ? Math.min(1, y / h) : 0);
    bar.classList.toggle('on', mast ? mast.getBoundingClientRect().bottom < 60 : y > 400);
    var cur = null;
    for (var c = 0; c < chapters.length; c++) if (chapters[c].getBoundingClientRect().top < window.innerHeight * 0.4) cur = chapters[c];
    if (cur) { title.textContent = cur.getAttribute('data-chapter'); no.textContent = cur.getAttribute('data-no'); }
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
