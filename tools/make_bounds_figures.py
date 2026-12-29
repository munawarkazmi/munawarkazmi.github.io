"""Draw the legibility-bounds figures from the paper's summary, and put them in both pages.

    python tools/make_bounds_figures.py

Reads paper_iros/generated/summary.json in legibility-bounds checked out beside
this site, so every figure carries the numbers the paper prints. Each figure
replaces the <svg> inside the plate with the given data-fig on each page.
"""
import json
import re
from decimal import Decimal
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
SUMMARY = SITE.parent / "legibility-bounds" / "paper_iros" / "generated" / "summary.json"
S = json.loads(SUMMARY.read_text(encoding="utf-8"))
N = {k: v.replace("\\,", ",").replace("\\_", "_") for k, v in S["numbers"].items()}

DEFS = ('<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" '
        'markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9" class="arrowhead"/>'
        '</marker><marker id="arrowW" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" '
        'markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9" class="arrowhead-w"/>'
        '</marker></defs>')


def svg(view, label, body):
    return (f'<svg class="gfig " viewBox="{view}" role="img" aria-label="{label}" '
            f'xmlns="http://www.w3.org/2000/svg">{DEFS}' + "\n".join(body) + "</svg>")


def t(x, y, s, cls="lab", anchor="start"):
    return f'<text class="{cls}" x="{x:.1f}" y="{y:.1f}" text-anchor="{anchor}">{s}</text>'


def intervals():
    x = lambda v: 200 + (float(v) - 0.4) * 1000
    worlds = []
    for r in S["designed"]:
        if r["world"] not in worlds:
            worlds.append(r["world"])
    body = []
    for v in (0.4, 0.5, 0.6, 0.7, 0.8, 0.9):
        body += [f'<line class="gridv" x1="{x(v):.1f}" y1="20" x2="{x(v):.1f}" y2="532"/>',
                 t(x(v), 556, f"{v:g}", "lab mute", "middle")]
    for k, w in enumerate(worlds):
        body.append(t(182, 56 + 64 * k, w.replace("_", " ").upper(), "lab", "end"))
        for j, r in enumerate(r for r in S["designed"] if r["world"] == w):
            y = 38 + 64 * k + 11 * j
            a, b, s = x(r["achieved"]), x(r["bound"]), x(r["shortest"])
            body.append(
                f'<g class="layer" style="--i:{k}"><line class="band" x1="{a:.1f}" y1="{y}" x2="{b:.1f}" y2="{y}"/>'
                f'<line class="tick-s" x1="{s:.1f}" y1="{y - 4}" x2="{s:.1f}" y2="{y + 4}"/>'
                f'<circle class="mk-ach" cx="{a:.1f}" cy="{y}" r="3.4"/>'
                f'<polygon class="mk-bound" points="{b:.1f},{y - 4} {b + 4:.1f},{y} {b:.1f},{y + 4} {b - 4:.1f},{y}"/></g>')
    body += ['<circle class="mk-ach" cx="200" cy="588" r="5"/>', t(212, 593, "EXISTS"),
             '<polygon class="mk-bound" points="320,582 326,588 320,594 314,588"/>', t(334, 593, "NOTHING EXCEEDS"),
             '<line class="tick-s" x1="510" y1="582" x2="510" y2="594"/>', t(522, 593, "SHORTEST ROUTE", "lab mute")]
    label = (f"Thirty-two certified intervals, four per world for eight designed worlds, at path budgets of "
             f"1.05, 1.1, 1.25 and 1.5. Each runs from a trajectory that exists to a level nothing can exceed, "
             f"with a tick at the shortest route. The widest is {N['SuiteGapMax']}, in {N['SuiteGapMaxWorld']}.")
    return svg("-14 -14 742 625", label, body)


def safety():
    priced = [r for r in S["safety"] if r["at_least"] != "0"]
    priced.sort(key=lambda r: -Decimal(r["at_least"]))
    lo = 0.70
    x = lambda v: 40 + (float(v) - lo) * 3500
    body = []
    for v in (0.70, 0.75, 0.80, 0.85):
        body += [f'<line class="gridv" x1="{x(v):.1f}" y1="10" x2="{x(v):.1f}" y2="{24 + 92 * len(priced)}"/>',
                 t(x(v), 46 + 92 * len(priced), f"{v:.2f}", "lab mute", "middle")]
    for k, r in enumerate(priced):
        y = 30 + 92 * k
        sb, fr = x(r["safe_bound"]), x(r["free"])
        body += [t(40, y, f"{r['world'].replace('_', '-').upper()}  ·  BUDGET {r['ceiling']:.2f}"),
                 f'<g class="layer" style="--i:{k}">',
                 f'<rect class="bar-ghost2" x="40.0" y="{y + 12}" width="{sb - 40:.1f}" height="18.0" />',
                 f'<rect class="bar-solid" x="40.0" y="{y + 36}" width="{fr - 40:.1f}" height="18.0" />',
                 f'<rect class="zone-no" x="{sb:.1f}" y="{y + 8}" width="{fr - sb:.1f}" height="50.0" />', "</g>",
                 t(sb - 8, y + 26, "SAFE CEILING", "lab mute", "end"),
                 t(48, y + 50, "ACHIEVABLE", "lab dark"),
                 t(fr + 10, y + 40, f"COSTS ≥ {r['at_least']}", "lab warn")]
    label = (f"{len(priced)} cases where respecting a keep-out zone has a certified minimum cost. In each, an "
             "achievable unrestricted value sits above the ceiling for every safe route, and the gap is the cost: "
             + ", ".join(r["at_least"] for r in priced) + ".")
    return svg(f"8 3 800 {60 + 92 * len(priced)}", label, body)


def searches():
    rows = [("GRADIENT ASCENT, FROM THE SHORTEST PATH", N["RandGradNearShare"], N["RandGradShortBigShare"]),
            ("THE LOCAL SEARCH", N["RandSearchNearShare"], N["RandShortBigShare"]),
            ("GRADIENT ASCENT, FROM EVERY ROUTE", N["RandGradRoutesNearShare"],
             f"{100 * int(N['RandGradRoutesShortBig']) / int(N['RandPairs']):.1f}"),
            ("CMA-ES", N["RandEvolveNearShare"], "0")]
    x = lambda p: 40 + float(p) * 6.2
    body = []
    for p in (0, 25, 50, 75, 100):
        body += [f'<line class="gridv" x1="{x(p):.1f}" y1="10" x2="{x(p):.1f}" y2="372"/>',
                 t(x(p), 394, f"{p}%", "lab mute", "middle")]
    for k, (name, near, short) in enumerate(rows):
        y = 30 + 88 * k
        body += [t(40, y, name), f'<g class="layer" style="--i:{k}">',
                 f'<rect class="bar-solid" x="40.0" y="{y + 12}" width="{x(near) - 40:.1f}" height="18.0" />',
                 f'<rect class="zone-no" x="40.0" y="{y + 36}" width="{max(x(short) - 40, 2):.1f}" height="18.0" />', "</g>",
                 t(x(near) + 10, y + 26, f"{near}% WITHIN 0.03", "lab dark"),
                 t(max(x(short), 42) + 10, y + 50,
                   (f"{N['RandGradRoutesShortBig']} OF {N['RandPairs']} WELL SHORT" if "EVERY" in name
                    else "NEVER WELL SHORT" if short == "0" else f"{short}% WELL SHORT"), "lab warn")]
    body.append(t(660, 420, f"SHARE OF {N['RandPairs']} CASES", "lab mute", "end"))
    label = (f"Four searches graded against the interval on {N['RandPairs']} cases. Gradient ascent from the shortest "
             f"path is certified within 0.03 of the optimum in {N['RandGradNearShare']} per cent and at least 0.05 short "
             f"in {N['RandGradShortBigShare']} per cent. Started from every route it is well short in "
             f"{N['RandGradRoutesShortBig']} of {N['RandPairs']}. CMA-ES is within 0.03 in {N['RandEvolveNearShare']} "
             "per cent and never well short.")
    return svg("8 3 800 432", label, body)


def families():
    rows = [(f"{N['RandWorlds']} SIMPLE ROOMS", None, N["RandGapMedian"], N["RandGapMax"]),
            (f"{N['NoncWorlds']} WITH CROOKED OBSTACLES", None, N["NoncGapMedian"], N["NoncGapMax"]),
            (f"{N['ClutWorlds']} CLUTTERED FLOORS", N["ClutGapMin"], N["ClutGapMedian"], N["ClutGapMax"]),
            ("ONE FLOOR OF A BUILDING", N["FloorGapLow"], None, N["FloorGapHigh"])]
    x = lambda v: 40 + float(v) * 10000
    body = []
    for v in (0, 0.02, 0.04, 0.06):
        body += [f'<line class="gridv" x1="{x(v):.1f}" y1="10" x2="{x(v):.1f}" y2="340"/>',
                 t(x(v), 362, f"{v:.2f}", "lab mute", "middle")]
    for k, (name, low, med, high) in enumerate(rows):
        y = 30 + 80 * k
        start = x(low) if low else x(0)
        body += [t(40, y, name), f'<g class="layer" style="--i:{k}">',
                 f'<line class="band" x1="{start:.1f}" y1="{y + 24}" x2="{x(high):.1f}" y2="{y + 24}"/>']
        if med:
            body.append(f'<circle class="mk-ach" cx="{x(med):.1f}" cy="{y + 24}" r="5"/>')
        body.append(f'<polygon class="mk-bound" points="{x(high):.1f},{y + 18} {x(high) + 6:.1f},{y + 24} '
                    f'{x(high):.1f},{y + 30} {x(high) - 6:.1f},{y + 24}"/></g>')
        note = (f"MEDIAN {med}, WIDEST {high}" if med else f"{low} TO {high}")
        body.append(t(x(high) + 14, y + 29, note, "lab mute"))
    body += ['<circle class="mk-ach" cx="40" cy="392" r="5"/>', t(52, 397, "MEDIAN GAP"),
             '<polygon class="mk-bound" points="190,386 196,392 190,398 184,392"/>', t(204, 397, "WIDEST")]
    label = (f"The gap between the two ends across {N['AllRandomWorlds']} random worlds and a building floor. Median "
             f"{N['RandGapMedian']} in simple rooms, {N['NoncGapMedian']} with crooked obstacles and "
             f"{N['ClutGapMedian']} on cluttered floors; the widest anywhere is {N['ClutGapMax']}.")
    return svg("8 3 840 412", label, body)


def example():
    r = next(r for r in S["designed"] if r["world"] == "wall_choice" and r["ceiling"] == 1.5)
    x = lambda v: 30 + (float(v) - 0.5) * 1722.2
    a, b, sp = x(r["achieved"]), x(r["bound"]), x(r["shortest"])
    body = ['<line class="axis" x1="30" y1="120" x2="650" y2="120"/>']
    for v in (0.5, 0.6, 0.7, 0.8):
        body += [f'<line class="axis" x1="{x(v):.1f}" y1="115" x2="{x(v):.1f}" y2="125"/>',
                 t(x(v), 148, f"{v:g}", "lab mute", "middle")]
    body += [f'<rect class="zone-no" x="{b:.1f}" y="80.0" width="{650 - b:.1f}" height="80.0" />',
             t((b + 650) / 2, 70, "PROVABLY UNREACHABLE", "lab warn", "middle"),
             f'<rect class="zone-yes" x="30.0" y="80.0" width="{a - 30:.1f}" height="80.0" />',
             t((30 + a) / 2, 70, "DEFINITELY REACHED", "lab", "middle"),
             f'<line class="tick-s" x1="{sp:.1f}" y1="100" x2="{sp:.1f}" y2="140"/>',
             t(sp, 178, f"SHORTEST ROUTE {r['shortest']}", "lab mute", "middle"),
             f'<circle class="mk-ach" cx="{a:.1f}" cy="120" r="8"/>',
             f'<polygon class="mk-bound" points="{b:.1f},110 {b + 10:.1f},120 {b:.1f},130 {b - 10:.1f},120"/>',
             f'<polyline class="lead" points="{a:.1f},134.0 408.9,212.0"/>',
             f'<polyline class="lead" points="{b:.1f},134.0 615.6,212.0"/>',
             '<rect class="zoombox" x="408.9" y="212.0" width="206.7" height="56.0" />',
             '<circle class="mk-ach" cx="430.9" cy="240" r="7"/>',
             '<polygon class="mk-bound" points="593.6,230 603.6,240 593.6,250 583.6,240"/>',
             '<line class="dimln" x1="442.9" y1="240" x2="579.6" y2="240" marker-end="url(#arrowW)" marker-start="url(#arrowW)"/>',
             t(512.2, 228, f"{r['gap']} APART", "lab", "middle"),
             t(430.9, 284, f"{r['achieved']} EXISTS", "lab", "middle"),
             t(593.6, 284, f"{N['ExampleThreshold']} NEVER", "lab warn", "middle")]
    label = (f"A number line for the wall_choice room at a 50 per cent budget. A circle at {r['achieved']} marks a "
             f"trajectory that exists. A diamond at {r['bound']} marks a level no trajectory can reach; everything above "
             f"it is shaded as provably unreachable. The shortest route scores {r['shortest']}. A zoomed inset shows the "
             f"two ends are only {r['gap']} apart.")
    return svg("-1 43 709 259", label, body)


PLACES = {
    "projects/legibility-bounds.html": {"FIG_04": intervals, "FIG_05": safety, "FIG_06": searches},
    "projects/legibility-bounds-guide.html": {"FIG_04": example, "FIG_08": intervals, "FIG_09": safety,
                                              "FIG_10": families, "FIG_11": searches},
}

for page, figs in PLACES.items():
    path = SITE / page
    text = path.read_text(encoding="utf-8")
    for fig, make in figs.items():
        start = text.index(f'data-fig="{fig}">') + len(f'data-fig="{fig}">')
        end = text.index("</svg>", start) + len("</svg>")
        if not text[start:end].startswith("<svg"):
            raise SystemExit(f"{page} {fig}: no figure where one was expected")
        text = text[:start] + make() + text[end:]
    path.write_text(text, encoding="utf-8")
    print(f"{page}: {', '.join(figs)}")
