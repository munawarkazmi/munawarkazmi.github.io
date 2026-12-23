"""Adds the theme script to the head of every page, and the night stylesheet to the
project and guide pages. Safe to run again: a page that already has them is left alone.

    python tools/apply_theme.py
"""
import re, glob, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
n = 0
for p in sorted(glob.glob(os.path.join(root, '*.html')) + glob.glob(os.path.join(root, 'projects', '*.html'))):
    raw = open(p, encoding='utf-8', newline='').read(); new = raw
    nl = '\r\n' if '\r\n' in raw else '\n'
    m = re.search(r'<link rel="stylesheet" href="([^"]*)assets/(?:paper-pages|paper)\.css">', raw)
    if not m: continue
    pre = m.group(1)
    if 'assets/theme.js' not in new:
        t = re.search(r'<meta name="theme-color"[^>]*>', new)
        if not t: continue
        new = new[:t.end()] + nl + '<script src="%sassets/theme.js"></script>' % pre + new[t.end():]
    if 'paper-pages.css' in new and 'paper-dark.css' not in new:
        k = re.search(r'<link rel="stylesheet" href="[^"]*assets/paper-pages\.css">', new)
        new = new[:k.end()] + nl + '<link rel="stylesheet" href="%sassets/paper-dark.css">' % pre + new[k.end():]
    if new != raw:
        open(p, 'w', encoding='utf-8', newline='').write(new); n += 1
print('pages changed:', n)
