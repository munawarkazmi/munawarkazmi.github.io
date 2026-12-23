"""Moves legible-motion-bench and hri-companionship onto the layout the other ten project pages share:
the same top bar strip, masthead with a figure beside the headline, row of numbers, numbered
chapters and closing block. The words are the pages' own; nothing is added. A page that is
already converted is left alone.

    python tools/convert_long_page.py
"""
import re, os, html
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PAGES = {
    'legible-motion-bench': {'tag': 'LEGIBLE', 'lede': [2, 3], 'film': '2 min 13 s'},
    'hri-companionship': {'tag': 'HRI', 'lede': [0, 2, 3], 'film': None},
}
def text(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
def sentences(s): return [x.strip() for x in re.split(r'(?<=[.?!])\s+(?=[A-Z])', s.strip()) if x.strip()]

for slug, cfg in PAGES.items():
    p = os.path.join(root, 'projects', slug + '.html'); raw = open(p, encoding='utf-8', newline='').read()
    if 'p-mast' in raw: print(slug, 'already converted'); continue
    nl = '\r\n' if '\r\n' in raw else '\n'; s = raw.replace('\r\n', '\n')
    name = text(re.search(r'<title>(.*?)</title>', s, re.S).group(1)).split(' \u00b7 ')[0]
    # head
    s = s.replace('<link rel="stylesheet" href="../assets/premium.css">', '<link rel="stylesheet" href="../assets/premium.css">\n<link rel="stylesheet" href="../assets/guide.css">\n<link rel="stylesheet" href="../assets/project-page.css">', 1)
    if 'assets/guide.js' not in s: s = s.replace('<script src="../assets/fx.js" defer></script>', '<script src="../assets/guide.js" defer></script>\n<script src="../assets/fx.js" defer></script>', 1)
    # the masthead
    h = re.search(r'<header class="hero">(.*?)</header>', s, re.S); H = h.group(1)
    canvas = re.search(r'<canvas[^>]*></canvas>', H).group(0); label = re.search(r'aria-label="([^"]*)"', canvas).group(1)
    eyebrow = [x.strip() for x in text(re.search(r'<div class="eyebrow">(.*?)</div>', H, re.S).group(1)).split('\u00b7')]
    facts = re.search(r'<p class="fact-line">(.*?)</p>', H, re.S); h1 = re.search(r'<h1>.*?</h1>', H, re.S).group(0)
    lede = sentences(re.search(r'<p class="lede">(.*?)</p>', H, re.S).group(1)); keep = ' '.join(lede[i] for i in cfg['lede']); moved = ' '.join(x for i, x in enumerate(lede) if i not in cfg['lede'])
    btns = re.findall(r'<a class="btn-(primary|secondary)"([^>]*)>(.*?)</a>', re.search(r'<div class="cta-row">(.*?)</div>', H, re.S).group(1), re.S)
    acts = ''.join('<a class="g-btn%s"%s>%s</a>' % (' pri' if k == 'primary' else '', a, t) for k, a, t in btns if 'Jump to results' not in t)
    card = re.search(r'<div class="rc-card">.*?</div></div></div>', H, re.S); gh = re.search(r'href="(https://github\.com/[^"]+)"', H)
    metrics = re.findall(r'<div class="metric-num">(.*?)</div><div class="metric-label">(.*?)</div>', H, re.S)
    mast = ('<div class="g-bar" aria-hidden="true"><b>%s</b><span class="t">%s</span><a class="hide-s" href="#results">Results</a>%s<i></i></div>\n\n' % (cfg['tag'], name, '<a class="hide-s" href="%s" target="_blank" rel="noopener">GitHub</a>' % gh.group(1) if gh else '')
        + '  <header class="g-mast p-mast" id="top-project">\n    <div>\n      <div class="g-kicker"><span>Project</span><span>%s</span></div>\n      %s\n      <p class="p-lede">%s</p>\n      <div class="g-actions p-ctas">%s</div>%s\n      <p class="p-sub"><a href="#results">Jump to results</a></p>\n%s    </div>\n' % (' \u00b7 '.join(eyebrow), h1, keep, acts, card.group(0) if card else '', '      <p class="p-facts">%s</p>\n' % facts.group(1) if facts else '')
        + '    <figure class="g-mast-fig g-fig p-live" style="position:relative;top:0"><div class="live3">%s</div><figcaption><b>FIG_01</b>%s</figcaption></figure>\n  </header>\n\n  <div class="g-rule" aria-hidden="true"></div>\n  <div class="g-nums">%s</div>\n' % (canvas, label.replace('A live 3D ink drawing. ', '').replace('A live 3D ink drawing of ', 'A '), ''.join('<div class="g-num g-rise"><b>%s</b><span>%s</span></div>' % m for m in metrics)))
    s = s[:h.start()] + mast + s[h.end():]
    s = s.replace('<main class="wrap" id="main-content">', '<main class="g p-page p-long" id="main-content">', 1)
    # the chapters
    n = [0]; first = [True]
    def chapter(m):
        attrs, body = m.group(1), m.group(2); n[0] += 1; no = '%02d' % n[0]
        h2 = re.search(r'<h2>(.*?)</h2>', body, re.S); title = text(h2.group(1)); rest = body[:h2.start()] + body[h2.end():]
        sid = re.search(r'id="([^"]+)"', attrs); sid = sid.group(1) if sid else 's' + no
        v = re.search(r'<video.*?</video>', rest, re.S)
        if sid == 'watch' and v:
            return '<section class="p-film" id="watch" data-chapter="The film" data-no="%s">\n  <div class="g-chno g-rise">%s \u00b7 The film</div>\n  <div class="p-film-frame g-rise">%s</div>\n  <p class="p-film-cap">A narrated walk-through of this project, %s, with subtitles.</p>\n</section>' % (no, no, v.group(0), cfg['film'])
        intro = ''
        if first[0] and moved: intro = '\n    <p>%s</p>' % moved
        first[0] = False
        return '<section class="g-ch solo" id="%s" data-chapter="%s" data-no="%s"><div class="g-txt g-rise"><div class="g-chno">%s \u00b7 %s</div><h2 class="g-h">%s</h2>%s%s</div></section>' % (sid, html.escape(title, quote=True), no, no, title, h2.group(1), intro, rest)
    s = re.sub(r'<section class="block"([^>]*)>(.*?)</section>', chapter, s, flags=re.S)
    # the close
    f = re.search(r'<footer class="footer">(.*?)</footer>', s, re.S); F = f.group(1); priv = re.search(r'<span class="footer-privacy">(.*?)</span>', F, re.S)
    links = re.findall(r'<a ([^>]*)>(.*?)</a>', F, re.S)
    end = ('<section class="p-end g-rise">\n    <div class="g-actions">\n%s      <a class="g-btn" href="../work.html">All work</a>\n    </div>\n  </section>\n  <footer class="g-foot">\n    <span>%s \u00b7 <a href="../work.html">Back to all work</a></span>\n%s  </footer>'
        % (''.join('      <a class="g-btn%s" %s>%s</a>\n' % (' pri' if i == 0 else '', a, t) for i, (a, t) in enumerate(links) if 'Back to all' not in t), name, '    <span class="p-privacy">%s</span>\n' % priv.group(1) if priv else ''))
    s = s[:f.start()] + end + s[f.end():]
    open(p, 'w', encoding='utf-8', newline='').write(s.replace('\n', nl)); print(slug, 'converted:', n[0], 'chapters')
