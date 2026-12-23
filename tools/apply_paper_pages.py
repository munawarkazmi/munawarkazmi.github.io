"""Moves the project pages, the guides and the 404 page onto the drafting-paper look.

For each page: mark <html> with class="on-paper", set the theme colour, and load
assets/paper-pages.css after the other stylesheets. Colours written into a page's own
markup are mapped with the same function the stylesheet generator uses. The three pages
whose header was a dark 3D scene get an ink drawing in its place.
Safe to run twice: a page already on paper is left alone.
"""
import re, glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_paper_pages import remap, HEX

INK_SCENE = {'guides': ('path', 'A live 3D ink drawing of one winding route with a post at each stop. A small robot drives it, and each post lights as it passes.'),
             'hri': ('jd', 'A live 3D ink drawing of a small humanoid robot on a turntable, raising one arm and turning its head.'),
             'legible': ('legible', 'A live 3D ink drawing. Several faint paths lead from a robot to goal A, and it takes the one a watching camera reads soonest.')}

def hexmap(m):
    h = m.group(1)
    if len(h) == 3: h = ''.join(c * 2 for c in h)
    return remap(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 1, False)

def convert(path):
    raw = open(path, encoding='utf-8', newline='').read(); crlf = '\r\n' in raw; s = raw.replace('\r\n', '\n')
    if 'on-paper' in s: return 'already'
    notes = []
    s, n = re.subn(r'<html lang="en">', '<html lang="en" class="on-paper">', s, count=1); assert n == 1, path
    s = re.sub(r'<meta name="theme-color" content="[^"]*">', '<meta name="theme-color" content="#f2eee4">', s)
    links = list(re.finditer(r'<link rel="stylesheet" href="([^"]*)fx\.css">', s)); assert len(links) == 1, path
    pre = '/assets/' if path.endswith('404.html') else links[0].group(1)
    s = s[:links[0].end()] + '\n<link rel="stylesheet" href="%spaper-pages.css">' % pre + s[links[0].end():]
    # heat maps and tile fields drawn in the old accent become ochre, so the dark figures on them stay readable
    s, n = re.subn(r'(style="fill:)rgba\(111,135,255,', r'\1rgba(214,160,34,', s)
    if n: notes.append('%d cells to ochre' % n)
    # the gaps between camera-frame cells are the page colour
    s, n = re.subn(r'(style="fill:rgb\(\d+,\d+,\d+\);stroke:)#08090b', r'\1#f2eee4', s)
    if n: notes.append('%d cell outlines' % n)
    # colours written as SVG attributes
    def attr(m): return '%s="%s"' % (m.group(1), HEX.sub(hexmap, m.group(2)))
    s, n = re.subn(r'\b(fill|stroke|stop-color)="(#[0-9a-fA-F]{3,6})"', attr, s)
    if n: notes.append('%d svg colours' % n)
    # a dark 3D header scene becomes an ink drawing
    m = re.search(r'<canvas id="scene3" data-scene="(\w+)" role="img" aria-label="[^"]*"></canvas>', s)
    if m:
        sc, alt = INK_SCENE[m.group(1)]
        s = s[:m.start()] + '<canvas data-ink="%s" role="img" aria-label="%s"></canvas>' % (sc, alt) + s[m.end():]
        s, n = re.subn(r'<script src="\.\./assets/scene\.js"></script>', '<script src="../assets/ink.js"></script>\n<script src="../assets/paper.js"></script>', s); assert n == 1, path
        notes.append('header drawing: ' + sc)
    open(path, 'w', encoding='utf-8', newline='').write(s.replace('\n', '\r\n') if crlf else s)
    return ', '.join(notes) or 'colours only'

if __name__ == '__main__':
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    for f in sorted(glob.glob(os.path.join(root, 'projects', '*.html'))) + [os.path.join(root, '404.html')]:
        print('%-42s %s' % (os.path.relpath(f, root), convert(f)))
