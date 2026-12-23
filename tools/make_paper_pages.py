"""Builds assets/paper-pages.css: the drafting-paper look for the project and guide pages.

Those pages are styled by site.css, project.css, premium.css, guide.css and
project-page.css, written for a dark ground. This reads the last three, finds every
declaration that names a colour, maps that colour to its paper counterpart, and writes
the changed declarations out under the same selectors. Loaded after them, the result
overrides the colours and nothing else. The tokens at the top and the few rules at the
bottom are written by hand.
"""
import re, sys, os

HEX = re.compile(r'#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b')
RGB = re.compile(r'rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)')

def fmt(rgb, a):
    r, g, b = rgb
    if a >= 0.999: return '#%02x%02x%02x' % (r, g, b)
    return 'rgba(%d,%d,%d,%s)' % (r, g, b, ('%.3f' % a).rstrip('0').rstrip('.'))

INK, HEAD, BODY, MUTE = (31, 42, 68), (20, 26, 43), (58, 66, 86), (92, 100, 120)
PAPER, SHEET, TRACK, RULE = (242, 238, 228), (251, 248, 241), (227, 221, 208), (190, 183, 168)
VERM, VERM_D, GREEN = (194, 54, 15), (165, 44, 11), (47, 143, 91)

def remap(r, g, b, a, shadow):
    mx, mn = max(r, g, b), min(r, g, b); L = (r + g + b) / 3 / 255
    if mx - mn < 26:                                   # a neutral
        if a < 0.999:
            if shadow: return fmt(INK, a * 0.22)
            if L > 0.7: return fmt(INK, min(1, a * 1.7))
            if L < 0.2: return fmt(PAPER, a)
            return fmt(MUTE, a)
        if shadow: return fmt(INK, 0.16)
        if L < 0.055: return fmt(PAPER, 1)
        if L < 0.10: return fmt(SHEET, 1)
        if L < 0.16: return fmt(TRACK, 1)
        if L < 0.35: return fmt(RULE, 1)
        if L < 0.62: return fmt(MUTE, 1)
        if L < 0.86: return fmt(BODY, 1)
        return fmt(HEAD, 1)
    if b >= r and b >= g:                              # the blues
        if shadow: return fmt(INK, a * 0.2)
        if a < 0.999: return fmt(INK, a)
        if L > 0.55: return fmt(INK, 1)
        if L > 0.3: return '#8f9cc2'
        return '#d5dcea'
    if r >= g >= b:                                    # oranges and browns
        if shadow: return fmt(VERM, a * 0.3)
        if a < 0.999: return fmt(VERM, a)
        if r > 180: return fmt(VERM_D if g > 160 else VERM, 1)
        return '#f3d9cf' if L < 0.2 else '#d9502a'
    if g >= r and g >= b:                              # greens
        return fmt(GREEN, a * (0.3 if shadow else 1))
    return fmt(INK, a)

def colours(value, prop):
    shadow = 'shadow' in prop or 'drop-shadow' in value
    def hx(m):
        h = m.group(1)
        if len(h) in (3, 4): h = ''.join(c * 2 for c in h)
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1
        return remap(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a, shadow)
    def rg(m):
        return remap(int(float(m.group(1))), int(float(m.group(2))), int(float(m.group(3))), float(m.group(4)) if m.group(4) else 1, shadow)
    return RGB.sub(rg, HEX.sub(hx, value))

def strip_comments(css): return re.sub(r'/\*.*?\*/', '', css, flags=re.S)

def blocks(css):
    """Yield (prelude, body) for each top-level block."""
    i, n = 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0: break
        k, depth = j + 1, 1
        while k < n and depth:
            depth += css[k] == '{'; depth -= css[k] == '}'; k += 1
        yield css[i:j].strip().split(';')[-1].strip(), css[j + 1:k - 1]
        i = k

def decls(body):
    out, depth, cur = [], 0, ''
    for ch in body:
        if ch == '(': depth += 1
        elif ch == ')': depth -= 1
        if ch == ';' and depth == 0: out.append(cur); cur = ''
        else: cur += ch
    if cur.strip(): out.append(cur)
    return [d.strip() for d in out if ':' in d]

def convert(css):
    out = []
    for pre, body in blocks(css):
        if pre.startswith('@font-face') or pre.startswith('@view-transition'): continue
        if pre.startswith('@media') or pre.startswith('@supports'):
            inner = convert(body)
            if inner: out.append('%s{\n%s\n}' % (pre, '\n'.join('  ' + l for l in inner)))
            continue
        if pre.startswith('@keyframes'):
            inner = convert(body)
            if inner:                                   # a keyframe set is replaced whole
                whole = ['%s{%s}' % (p, ';'.join('%s:%s' % (d.split(':', 1)[0].strip(), colours(d.split(':', 1)[1].strip(), d.split(':', 1)[0])) for d in decls(b))) for p, b in blocks(body)]
                out.append('%s{%s}' % (pre, ''.join(whole)))
            continue
        if pre.startswith('@'): continue
        changed = []
        for d in decls(body):
            prop, val = d.split(':', 1); prop = prop.strip(); val = val.strip()
            if prop.startswith('--') and (pre.startswith(':root') or pre == '.g'): continue   # the page's tokens are set by hand
            new = colours(val, prop)
            if new != val: changed.append('%s:%s' % (prop, new))
        if any(c.startswith('background:') for c in changed):
            # the shorthand resets the longhands that followed it in the original rule, so they are said again
            for d in decls(body):
                prop = d.split(':', 1)[0].strip()
                if (prop.startswith('background-') or prop.startswith('-webkit-background-')) and not any(c.startswith(prop + ':') for c in changed): changed.append(d)
        if changed: out.append('%s{%s}' % (pre, ';'.join(changed)))
    return out

HEAD_CSS = '''/* The drafting-paper look for the project and guide pages.
   Generated by tools/make_paper_pages.py from premium.css, guide.css and project-page.css:
   same selectors, colours only. Load it last, on a page with class="on-paper" on <html>.
   Edit the generator, not this file. */
html.on-paper:root{
  color-scheme:light;
  --bg:#f2eee4; --panel:#fbf8f1; --track:#e3ddd0; --ink:#141a2b; --text:#3a4256; --muted:#5c6478; --line:rgba(31,42,68,.24);
  --accent:#1f2a44; --on-accent:#fbf8f1; --warn:#c2360f; --warn-ink:#a52c0b; --ok:#2f8f5b; --neutral:#7c838d;
  --inverse-bg:#1f2a44; --inverse-ink:#fbf8f1; --inverse-text:#e6e2d8; --inverse-muted:#b9c3d6; --inverse-line:#5c6478;
  --chart-dark-filter:invert(1) hue-rotate(180deg) brightness(1.03) sepia(.14); --chart-dark-plate:#f6f2e8; --chart-light-filter:sepia(.1); --chart-light-plate:#fbf8f1;
  --peri:#1f2a44; --peri-t:#1f2a44; --plate:#fbf8f1;
}
.on-paper .g{
  --paper:#fbf8f1; --paper2:#f6f2e8;
  --ln:#1f2a44; --ln-soft:rgba(31,42,68,.42); --ln-faint:rgba(31,42,68,.14);
  --solid:#e9b949; --solid-side:#d29a22; --orange:#c2360f; --gbody:#3a4256; --ghead:#141a2b;
}
'''
TAIL_CSS = '''
/* ---- by hand: what a colour-for-colour swap cannot know ---- */
/* words that sit on the ochre solid stay dark */
.gfig .lab.dark,.gfig .num.dark,.gfig .code.dark,.gfig .cmn.dark{fill:#141a2b}
/* flat paper: no vignette behind the page, and the same red mark by the name as on the other pages */
html.on-paper body{background:#f2eee4}
.on-paper .pnav .logo i{background:#c2360f}
/* one voice with the main pages: red italics in headlines, no glow under them, and the same buttons */
.on-paper h1,.on-paper .g h1{text-shadow:none}
.on-paper h1 em,.on-paper h2 em,.on-paper .g h1 em,.on-paper .g h2 em{color:#c2360f}
.on-paper .g-btn,.on-paper .btn-primary,.on-paper .btn-secondary,.on-paper .p-ctas .g-btn{display:inline-flex;align-items:center;gap:12px;min-height:50px;padding:0 24px;font:600 15.5px/1.2 "IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:0;text-transform:none;border-radius:0;border:1px solid #1f2a44;background:#f2eee4;color:#141a2b;transition:background .2s,border-color .2s,color .2s,transform .28s cubic-bezier(.2,.7,.2,1)}
.on-paper .g-btn:hover,.on-paper .btn-secondary:hover{background:#fbf8f1;border-color:#c2360f;color:#c2360f}
.on-paper .g-btn.pri,.on-paper .btn-primary{background:#1f2a44;color:#fbf8f1}
.on-paper .g-btn.pri:hover,.on-paper .btn-primary:hover{background:#c2360f;border-color:#c2360f;color:#fbf8f1}
@media (max-width:620px){.on-paper .g-btn,.on-paper .btn-primary,.on-paper .btn-secondary,.on-paper .p-ctas .g-btn{min-height:48px;padding:0 20px;font-size:15px}}
'''

if __name__ == '__main__':
    root = sys.argv[1] if len(sys.argv) > 1 else '.'
    parts = [HEAD_CSS]
    for f in ['assets/premium.css', 'assets/guide.css', 'assets/project-page.css']:
        css = strip_comments(open(os.path.join(root, f), encoding='utf-8').read().replace('\r\n', '\n'))
        rules = convert(css)
        parts.append('\n/* ---- from %s ---- */\n%s\n' % (f, '\n'.join(rules)))
        print(f, len(rules), 'rules')
    parts.append(TAIL_CSS)
    extra = os.path.join(root, 'tools/paper_pages_extra.css')
    if os.path.exists(extra): parts.append(open(extra, encoding='utf-8').read())
    open(os.path.join(root, 'assets/paper-pages.css'), 'w', encoding='utf-8').write(''.join(parts))
