"""Adds reach.css, site-index.js and reach.js to every page, a Demos link and the CV, jump, sound and theme
buttons to every top bar,
font preloads so the headline does not move when its typeface arrives, and the notebook to
the About page. Safe to run again: what is already there is left alone.

    python tools/apply_reach.py
"""
import re, glob, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
NOTEBOOK = ('<section class="sec wrap" id="notebook"><div class="inner"><div class="kick mono">Notebook</div><h2>What changed, <em>and when.</em></h2><ul class="nb">'
    '<li><time datetime="2026-12">December 2026</time><p>This site was redrawn.<small>Every page is now an ink drawing that assembles itself, the project films were remade to match, and there is a night version of all of it.</small></p></li>'
    '<li><time datetime="2026-09">September 2026</time><p>llm-nav-shield is complete.<small>Every result in it is replayed in CI.</small></p></li>'
    '<li><time datetime="2026-08">August 2026</time><p>Certified bounds on achievable legibility, out as a preprint on Zenodo.</p></li>'
    '</ul></div></section>')
BAR = ('<span class="rc-cv"><button type="button" class="rc-btn" aria-haspopup="true" aria-expanded="false">CV</button><div class="rc-pop"><a href="%s">One-page resume<span>PDF, for hiring teams</span></a><a href="%s">Academic CV<span>PDF, for supervisors</span></a></div></span>'
    '<span class="rc-set" data-v="2"><button type="button" class="rc-btn" data-jump aria-label="Jump to anything on this site"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12.8 12.8 17.5 17.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg><kbd>/</kbd></button>'
    '<span class="rc-cv rc-more"><button type="button" class="rc-btn" aria-haspopup="true" aria-expanded="false" aria-label="Theme and sound"><svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M3 6h9M16 6h1M3 14h1M8 14h9" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="14" cy="6" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="6" cy="14" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>'
    '<div class="rc-pop"><button type="button" class="rc-row" data-theme-toggle aria-pressed="false"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="7.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 2.8a7.2 7.2 0 0 1 0 14.4z" fill="currentColor"/></svg><span>Dark theme</span><i></i></button>'
    '<button type="button" class="rc-row" data-sound aria-pressed="false"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 7.6h3.2L10.4 4v12l-4.2-3.6H3z" fill="currentColor"/><path d="M13 7.2a4 4 0 0 1 0 5.6M15.2 5a7 7 0 0 1 0 10" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><span>Sound</span><i></i></button></div></span></span>')
SET2 = BAR[BAR.index('<span class="rc-set"'):]
LATEST = '<a class="rc-latest mono" href="about.html#notebook"><b>Latest</b><span>December 2026. This site was redrawn.</span><u>Notebook</u></a>'
GUIDE = '<a class="rc-guide" href="%s"><span>Plain-language guide</span><b>Read this project without the jargon</b><i aria-hidden="true">\u2192</i></a>'
CARD = ('<div class="rc-card"><a class="thumb" href="{pre}assets/cards/{slug}.png" download="{slug}-card.png" aria-label="Save the one-page card of this project"><img src="{pre}assets/cards/thumb/{slug}.jpg" alt="" width="88" height="125"></a>'
    '<div><span>Sheet {n} of 12</span><b>This project on one card</b><div class="row"><a class="rc-btn" href="{pre}assets/cards/{slug}.png" download="{slug}-card.png">Save</a><a class="rc-btn" href="{pre}assets/cards/{slug}.pdf" target="_blank" rel="noopener">Print</a><button type="button" class="rc-btn" data-share>Pass it on</button></div></div></div>')
_w = open(os.path.join(root, 'work.html'), encoding='utf-8').read(); PROJECTS = []
for _m in re.finditer(r'href="projects/([a-z0-9-]+)\.html"', _w):
    if _m.group(1) not in PROJECTS and _m.group(1) != 'guides' and not _m.group(1).endswith('-guide'): PROJECTS.append(_m.group(1))
n = 0
for p in sorted(glob.glob(os.path.join(root, '*.html')) + glob.glob(os.path.join(root, 'projects', '*.html'))):
    raw = open(p, encoding='utf-8', newline='').read(); new = raw
    m = re.search(r'<link rel="stylesheet" href="([^"]*)assets/fx\.css">', new)
    if not m: continue
    pre = m.group(1)
    if 'assets/reach.css' not in new: new = new[:m.end()] + '<link rel="stylesheet" href="%sassets/reach.css">' % pre + new[m.end():]
    if 'assets/reach.js' not in new:
        k = new.rfind('</body>'); new = new[:k] + '<script src="%sassets/site-index.js" defer></script><script src="%sassets/reach.js" defer></script>' % (pre, pre) + new[k:]
    cut = min([i for i in (new.find('</nav>'), new.find('</header>')) if i >= 0] or [0]); top = new[:cut]
    if '>Demos</a>' not in top:
        w = re.search(r'<a\b[^>]*\bhref="([^"]*)"[^>]*>Work</a>', top)
        if w:
            h = w.group(1); d = h + '#try' if h.endswith('work.html') else '#try'
            new = new[:w.end()] + '<a href="%s">Demos</a>' % d + new[w.end():]
    t = re.search(r'<script src="[^"]*assets/theme\.js"></script>', new)
    if t:
        fonts = ['instrument-serif-400', 'instrument-serif-400-italic', 'ibm-plex-sans-400-latin'] + (['source-serif-4-latin-400-normal'] if 'premium.css' in new else [])
        add = ''.join('<link rel="preload" as="font" type="font/woff2" crossorigin href="%sassets/fonts/%s.woff2">' % (pre, f) for f in fonts if not re.search(r'rel="preload"[^>]*fonts/%s\.woff2' % re.escape(f), new))
        new = new[:t.end()] + add + new[t.end():]
    if 'class="rc-set" data-v="2"' not in new and 'class="rc-set"' in new:                         # the first set of buttons, replaced by search plus one small menu
        new = re.sub(r'<span class="rc-set">.*?</button></span>', lambda m: SET2, new, count=1, flags=re.S)
    if os.path.basename(p) == 'index.html' and 'class="rc-latest' not in new:
        av = re.search(r'<div class="avail mono">.*?</div>', new, re.S)
        if av: new = new[:av.end()] + LATEST + new[av.end():]
    k2 = re.search(r'<a class="(?:link )?keep" href="([^"]*)">Resume</a><a class="(?:link )?keep" href="([^"]*)">CV</a>', new)
    if k2:
        new = new[:k2.start()] + BAR % (k2.group(1), k2.group(2)) + new[k2.end():]
    # project pages: the guide as a button nobody can miss, and the one-page card, both at the top
    slug = os.path.basename(p)[:-5]
    if os.path.exists(os.path.join(root, 'assets', 'cards', slug + '.png')):
        sheet = PROJECTS.index(slug) + 1 if slug in PROJECTS else 0
        if 'class="rc-guide"' not in new:
            g = re.search(r'<a href="(%s-guide\.html)">Read the plain-language guide</a>' % re.escape(slug), new); acts = re.search(r'<div class="g-actions p-ctas">.*?</div>', new, re.S)
            if g and acts and g.start() > acts.end():
                new = new[:g.start()] + new[g.end():]
                new = new.replace('<p class="p-sub"></p>', '', 1)
                new = new[:acts.end()] + GUIDE % g.group(1) + new[acts.end():]
            elif acts and os.path.exists(os.path.join(root, 'projects', slug + '-guide.html')):          # a guide the page never linked to
                new = new[:acts.end()] + GUIDE % (slug + '-guide.html') + new[acts.end():]
        new = re.sub(r'<div class="rc-card">.*?</div></div></div>', '', new, flags=re.S)       # taken out and put back, so it can be moved
        at = re.search(r'<a class="rc-guide".*?</a>', new, re.S) or re.search(r'<div class="g-actions p-ctas">.*?</div>', new, re.S) or re.search(r'<div class="cta-row">.*?</div>', new, re.S)
        if at: new = new[:at.end()] + CARD.replace('{pre}', pre).replace('{slug}', slug).replace('{n}', '%02d' % sheet) + new[at.end():]
    # the icons: a version on each address, so a browser that kept the old one fetches the new, and the manifest beside them
    new = re.sub(r'(assets/favicon(?:-48|-180)?\.(?:svg|png))"', r'\1?v=2"', new)
    ic = re.search(r'<link rel="icon" type="image/svg\+xml" href="([^"]*)assets/favicon\.svg\?v=2">', new)
    if ic and 'rel="manifest"' not in new: new = new[:ic.end()] + '<link rel="manifest" href="%ssite.webmanifest">' % ic.group(1) + new[ic.end():]
    if os.path.basename(p) == 'about.html' and 'id="notebook"' not in new:
        k = new.find('</main>'); new = new[:k] + NOTEBOOK + new[k:]
    if new != raw: open(p, 'w', encoding='utf-8', newline='').write(new); n += 1
print('pages changed:', n)
