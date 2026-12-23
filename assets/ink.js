/* Ink drawings that are really 3D scenes.
 * Each scene is drawn once into a buffer that stores, for every pixel, the surface
 * normal, which part it belongs to and which colour family that part uses. A second
 * pass turns that buffer into a drawing: an ink line wherever the part, the colour or
 * the surface direction changes, flat fills, and halftone dots where a face turns
 * away from the light. Nothing is a picture; every line moves with the model.
 *
 * new InkScene(canvas, { scene: 'hero' | 'shield' | 'legible' | 'planfail' | 'path' | 'jd' | 'go1' | 'base' | 'camnode' }).start()
 * The scenes are illustrations of the projects, not results from them.
 */
(function () {
  'use strict';
  var T = window.THREE;
  if (!T) return;
  var PAL = { paper: 1, ochre: 2, verm: 3, ink: 4, tint: 5, shadow: 6, hatch: 7, fan: 8 };
  var UP = new T.Vector3(0, 1, 0);

  var GV = 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  var GF = 'varying vec3 vN; uniform float uId; uniform float uPal; void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; gl_FragColor = vec4(n.xy * 0.5 + 0.5, uId, uPal); }';

  var CV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  function compFrag(ns) { var NSDEF = '#define NS ' + ns; return [
    'precision highp float;', NSDEF,
    'uniform sampler2D tG; uniform vec2 uRes; uniform float uT; uniform float uT2; uniform vec3 uL; uniform float uDpr;',
    'uniform vec3 cInk; uniform vec3 cPaperL; uniform vec3 cPaperD; uniform vec3 cOchL; uniform vec3 cOchD; uniform vec3 cVerL; uniform vec3 cVerD; uniform vec3 cInkL; uniform vec3 cTintL; uniform vec3 cTintD; uniform vec3 cShd; uniform vec3 cInkD;',
    'varying vec2 vUv;',
    'float pal(float a){ return floor(a * 16.0 + 0.5); }',
    'float solid(float p){ return (p >= 1.0 && p <= 5.0) ? 1.0 : 0.0; }',
    'float inner(vec2 uv, vec4 c, float cs, vec2 o){',
    '  vec4 q = texture2D(tG, uv + o); float qs = solid(pal(q.a));',
    '  if (cs + qs < 0.5) return 0.0;',
    '  if (abs(q.a - c.a) > 0.03 || abs(q.b - c.b) > 0.002) return 1.0;',
    '  return distance(q.rg, c.rg) > 0.22 ? 1.0 : 0.0;',
    '}',
    'float outer(vec2 uv, float cs, vec2 o){ return abs(cs - solid(pal(texture2D(tG, uv + o).a))); }',
    'float dots(vec2 fc, float cell, float rad){',
    '  vec2 g = vec2(fc.x + fc.y, fc.x - fc.y) * 0.7071 / (cell * uDpr);',
    '  float r = length(fract(g) - 0.5); float aa = 0.75 / (cell * uDpr);',
    '  return 1.0 - smoothstep(rad - aa, rad + aa, r);',
    '}',
    'vec4 fill(vec4 c, vec2 fc){',
    '  float p = pal(c.a);',
    '  if (p < 0.5) return vec4(0.0);',
    '  if (p > 5.5 && p < 6.5) { float m = dots(fc, 4.6, 0.30); return vec4(cShd * m * 0.6, m * 0.6); }',
    '  if (p > 6.5 && p < 7.5) { float s = fract((fc.x + fc.y) / (9.0 * uDpr)); float m = 1.0 - smoothstep(0.26, 0.34, abs(s - 0.5) * 2.0); float a = 0.08 + m * 0.8; return vec4(cVerL * a, a); }',
    '  if (p > 7.5) { float m = dots(fc, 5.2, 0.22); float a = 0.16 + m * 0.5; return vec4(cOchL * a, a); }',
    '  vec2 nx = c.rg * 2.0 - 1.0; vec3 n = vec3(nx, sqrt(max(0.0, 1.0 - dot(nx, nx))));',
    '  float lam = dot(n, uL);',
    '  vec3 L; vec3 D;',
    '  if (p < 1.5) { L = cPaperL; D = cPaperD; } else if (p < 2.5) { L = cOchL; D = cOchD; } else if (p < 3.5) { L = cVerL; D = cVerD; } else if (p < 4.5) { L = cInkL; D = cInkD; } else { L = cTintL; D = cTintD; }',
    '  vec3 col;',
    '  if (lam > 0.42) { col = L; if (p > 1.5 && p < 2.5) col = mix(col, D, dots(fc, 4.2, 0.2)); }',
    '  else if (lam > 0.02) { col = mix(L, D, dots(fc, 4.2, 0.34)); }',
    '  else { col = mix(D, cShd, dots(fc, 4.2, 0.24) * (p < 4.5 && p > 3.5 ? 0.0 : 0.55)); }',
    '  return vec4(col, 1.0);',
    '}',
    'void main(){',
    '  vec2 px = 1.0 / uRes; float cov = 0.0; vec4 acc = vec4(0.0);',
    '  for (int i = 0; i < NS; i++) {',
    '    #if NS == 4', '    vec2 so = i == 0 ? vec2(-0.125, -0.375) : (i == 1 ? vec2(0.375, -0.125) : (i == 2 ? vec2(-0.375, 0.125) : vec2(0.125, 0.375)));', '    #else', '    vec2 so = i == 0 ? vec2(-0.25, -0.25) : vec2(0.25, 0.25);', '    #endif',
    '    vec2 uv = vUv + so * px; vec4 c = texture2D(tG, uv); float cs = solid(pal(c.a)); float e = 0.0;',
    '    vec2 a = px * uT; vec2 b = px * uT2; vec2 d = b * 0.7071;',
    '    e = max(e, inner(uv, c, cs, vec2(a.x, 0.0))); e = max(e, inner(uv, c, cs, vec2(-a.x, 0.0)));',
    '    e = max(e, inner(uv, c, cs, vec2(0.0, a.y))); e = max(e, inner(uv, c, cs, vec2(0.0, -a.y)));',
    '    e = max(e, outer(uv, cs, vec2(b.x, 0.0))); e = max(e, outer(uv, cs, vec2(-b.x, 0.0)));',
    '    e = max(e, outer(uv, cs, vec2(0.0, b.y))); e = max(e, outer(uv, cs, vec2(0.0, -b.y)));',
    '    e = max(e, outer(uv, cs, vec2(d.x, d.y))); e = max(e, outer(uv, cs, vec2(-d.x, d.y)));',
    '    e = max(e, outer(uv, cs, vec2(d.x, -d.y))); e = max(e, outer(uv, cs, vec2(-d.x, -d.y)));',
    '    cov += e / float(NS); acc += fill(c, gl_FragCoord.xy) / float(NS);',
    '  }',
    '  vec4 o = acc * (1.0 - cov) + vec4(cInk, 1.0) * cov;',
    '  gl_FragColor = o;',
    '}'
  ].join('\n'); }

  function hex(h) { var c = new T.Color(h); return new T.Vector3(c.r, c.g, c.b); }

  function InkScene(canvas, opt) {
    opt = opt || {};
    var self = this;
    var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: !!opt.preserve });
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    var scene = new T.Scene(), gridScene = new T.Scene();
    var cam = new T.PerspectiveCamera(24, 1.6, 0.5, 160);
    var idc = 0;
    function mat(p) {
      idc = (idc % 254) + 1;
      return new T.ShaderMaterial({ uniforms: { uId: { value: idc / 255 }, uPal: { value: p / 16 } }, vertexShader: GV, fragmentShader: GF, side: T.DoubleSide, blending: T.NoBlending });
    }
    function add(parent, geo, p, x, y, z) { var m = new T.Mesh(geo, mat(p)); m.position.set(x || 0, y || 0, z || 0); parent.add(m); return m; }
    function cyl(r1, r2, h, s) { return new T.CylinderGeometry(r1, r2, h, s || 20); }
    function box(w, h, d) { return new T.BoxGeometry(w, h, d); }
    function V(x, y, z) { return new T.Vector3(x, y, z); }
    function strut(parent, a, b, r, p, seg) {
      var d = new T.Vector3().subVectors(b, a), L = d.length();
      var m = add(parent, cyl(r, r, L, seg || 8), p);
      m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); return m;
    }
    function ball(parent, v, r, p) { return add(parent, new T.SphereGeometry(r, 14, 10), p, v.x, v.y, v.z); }
    function flat(parent, geo, p, x, y, z) { var m = add(parent, geo, p, x, y, z); m.rotation.x = -Math.PI / 2; return m; }
    function paint(m, p) { m.material.uniforms.uPal.value = p / 16; }
    function seg(t, a, b) { return Math.max(0, Math.min(1, (t - a) / (b - a))); }
    function ease(x) { return x * x * (3 - 2 * x); }
    function pop(x) { return x <= 0 ? 0.0001 : (x >= 1 ? 1 : 1 + 1.4 * Math.pow(x - 1, 3) + 0.4 * Math.pow(x - 1, 2) * 2.5); }
    function tiny(s) { return Math.max(0.0001, s); }

    /* ---------------- parts the scenes share ---------------- */
    function wall(ax, az, bx, bz, h, th) {
      var dx = bx - ax, dz = bz - az, L = Math.sqrt(dx * dx + dz * dz), g = new T.Group();
      g.position.set((ax + bx) / 2, 0, (az + bz) / 2); g.rotation.y = -Math.atan2(dz, dx); scene.add(g);
      add(g, box(L, h, th), PAL.paper, 0, h / 2, 0); add(g, box(L + 0.05, 0.06, th + 0.07), PAL.tint, 0, h + 0.03, 0); return g;
    }
    function pad(c, r, p, dot) {
      var a = flat(scene, new T.RingGeometry(r - 0.09, r, 56), p, c.x, 0.006, c.z), b = flat(scene, new T.RingGeometry(r * 0.6 - 0.07, r * 0.6, 44), p, c.x, 0.006, c.z);
      flat(scene, new T.CircleGeometry(0.17, 24), dot, c.x, 0.008, c.z); a.userData.live = b.userData.live = true; return [a, b];
    }
    function dashes(curve, n, r, p, y, on) {
      var out = [];
      for (var i = 0; i < n; i++) { var u0 = (i + 0.2) / n, d = strut(scene, curve.getPointAt(u0).setY(y), curve.getPointAt(Math.min(1, (i + (on || 0.72)) / n)).setY(y), r, p, 6); d.userData.u = u0; d.userData.story = true; d.visible = false; out.push(d); }
      return out;
    }
    function hexes(curve, n, r, u0, u1) {
      var out = [];
      for (var i = 0; i < n; i++) { var u = u0 + i / (n - 1) * (u1 - u0), pt = curve.getPointAt(u), t = add(scene, cyl(r, r, 0.05, 6), PAL.ochre, pt.x, 0.03, pt.z); t.rotation.y = i * 0.35; t.userData.story = true; t.visible = false; out.push(t); }
      return out;
    }
    function marker(x, z, h) {
      var g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
      add(g, cyl(0.2, 0.2, 0.06, 20), PAL.verm, 0, 0.05, 0);
      var ring = flat(g, new T.RingGeometry(0.3, 0.36, 32), PAL.verm, 0, 0.03, 0);
      strut(g, V(0, 0.05, 0), V(0, h, 0), 0.014, PAL.verm, 6); ball(g, V(0, h + 0.04, 0), 0.07, PAL.verm);
      g.traverse(function (o) { o.userData.story = true; }); g.visible = false; return { g: g, ring: ring };
    }
    function pennant(x, z, h) {
      strut(scene, V(x, 0, z), V(x, h, z), 0.03, PAL.paper, 10); add(scene, cyl(0.12, 0.15, 0.06, 14), PAL.tint, x, 0.03, z); ball(scene, V(x, h + 0.03, z), 0.06, PAL.ochre);
      var sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0.75, -0.22); sh.lineTo(0, -0.46); sh.lineTo(0, 0);
      var m = add(scene, new T.ShapeGeometry(sh), PAL.ochre, x + 0.03, h - 0.05, z); m.rotation.y = -0.5; m.userData.keepRot = true; return m;
    }
    function camHead(p, look) {
      var g = new T.Group(); g.position.copy(p); scene.add(g);
      add(g, box(0.5, 0.3, 0.34), PAL.paper);
      add(g, box(0.2, 0.06, 0.38), PAL.ink, -0.08, 0.17, 0);
      var l = add(g, cyl(0.13, 0.13, 0.2, 18), PAL.tint, 0.33, 0, 0); l.rotation.z = Math.PI / 2;
      for (var k = 0; k < 3; k++) { var r = add(g, new T.TorusGeometry(0.135, 0.02, 6, 22), PAL.ink, 0.27 + k * 0.06, 0, 0); r.rotation.y = Math.PI / 2; }
      var h = add(g, cyl(0.17, 0.17, 0.05, 6), PAL.ochre, 0.44, 0, 0); h.rotation.z = Math.PI / 2;
      g.lookAt(look); g.rotateY(-Math.PI / 2); return g;
    }
    function crate(x, z, s, rot, lid) {
      var g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
      add(g, box(s, s * 0.8, s), PAL.paper, 0, s * 0.4, 0); add(g, box(s + 0.05, 0.06, s + 0.05), lid, 0, s * 0.8 + 0.03, 0); add(g, box(s + 0.03, s * 0.8 + 0.02, 0.09), PAL.tint, 0, s * 0.4, 0);
      flat(g, new T.PlaneGeometry(s + 0.5, s + 0.4), PAL.shadow, 0.24, 0.004, 0.2); return g;
    }
    function placeOn(rb, RS, curve, u, time, follow) {
      var p = curve.getPointAt(u), tan = curve.getTangentAt(u);
      rb.g.position.set(p.x, 0, p.z); rb.g.rotation.y = Math.atan2(-tan.z, tan.x); if (follow) follow.position.set(p.x, 0, p.z);
      var dist = u * curve.getLength(); rb.wheels.forEach(function (w) { w.rotation.y = -dist / (0.34 * RS); });
      rb.head.rotation.y = -time * 2.6; rb.crown.forEach(function (b, i) { b.scale.setScalar(1 + 0.06 * Math.sin(time * 3 + i)); });
      return p;
    }
    function showDashes(arr, k, fade) { arr.forEach(function (d) { var s = seg(k, d.userData.u * 0.88, d.userData.u * 0.88 + 0.1) * fade; d.visible = s > 0.01; d.scale.set(1, tiny(s), 1); }); }
    function showHexes(arr, k, fade) { arr.forEach(function (ti, i) { var s = pop(seg(k, i / arr.length * 0.85, i / arr.length * 0.85 + 0.2)) * fade; ti.visible = s > 0.01; ti.scale.set(tiny(s), 1, tiny(s)); ti.position.y = 0.03 + (1 - Math.min(1, s)) * 0.5; }); }
    function showMarker(mk, s, time) { mk.g.visible = s > 0.01; mk.g.scale.setScalar(tiny(s)); mk.ring.scale.setScalar(1 + 0.35 * (0.5 + 0.5 * Math.sin(time * 6))); }

    /* ---------------- the robot ---------------- */
    function buildRobot(RS) {
    var robot = new T.Group(), wheels = [], lidarHead, crown = [];
    (function () {
      var g = robot, i, a, c, s;
      add(g, cyl(1.06, 1.1, 0.2, 44), PAL.tint, 0, 0.24, 0);
      var bump = add(g, new T.TorusGeometry(1.1, 0.055, 10, 56), PAL.ink, 0, 0.19, 0); bump.rotation.x = Math.PI / 2;
      add(g, cyl(1.0, 1.0, 0.06, 44), PAL.paper, 0, 0.37, 0);
      for (i = 0; i < 16; i++) { a = i / 16 * Math.PI * 2; add(g, cyl(0.035, 0.035, 0.03, 8), PAL.tint, Math.cos(a) * 0.93, 0.415, Math.sin(a) * 0.93); }
      for (i = 0; i < 12; i++) {
        a = (i + 0.5) / 12 * Math.PI * 2; c = Math.cos(a); s = Math.sin(a);
        if (Math.abs(s) > 0.9) continue;                       /* the wheels are there */
        var u = add(g, cyl(0.07, 0.07, 0.1, 12), PAL.paper, c * 1.1, 0.27, s * 1.1); u.quaternion.setFromUnitVectors(UP, V(c, 0, s));
        var ul = add(g, cyl(0.04, 0.04, 0.03, 10), PAL.ink, c * 1.16, 0.27, s * 1.16); ul.quaternion.copy(u.quaternion);
      }
      [-1, 1].forEach(function (sd) {
        var w = new T.Group(); w.position.set(0, 0.34, sd * 1.0); g.add(w);
        var sp = new T.Group(); w.add(sp); sp.rotation.x = Math.PI / 2; wheels.push(sp);
        add(sp, cyl(0.34, 0.34, 0.17, 30), PAL.ink);
        add(sp, cyl(0.21, 0.21, 0.19, 24), PAL.paper);
        add(sp, cyl(0.075, 0.075, 0.23, 12), PAL.ochre);
        for (var k = 0; k < 5; k++) { var b = k / 5 * Math.PI * 2; add(sp, cyl(0.028, 0.028, 0.21, 8), PAL.tint, Math.cos(b) * 0.14, 0, Math.sin(b) * 0.14); }
        var arch = add(g, new T.TorusGeometry(0.4, 0.035, 8, 20, Math.PI), PAL.paper, 0, 0.34, sd * 1.0);
      });
      add(g, new T.SphereGeometry(0.11, 14, 10), PAL.ink, 0.82, 0.11, 0);
      add(g, cyl(0.05, 0.05, 0.12, 10), PAL.paper, 0.82, 0.2, 0);
      /* standoffs and cross-bracing between the two decks */
      var ring = [];
      for (i = 0; i < 6; i++) { a = i / 6 * Math.PI * 2 + Math.PI / 6; ring.push([Math.cos(a) * 0.8, Math.sin(a) * 0.8]); }
      for (i = 0; i < 6; i++) {
        var p0 = ring[i], p1 = ring[(i + 1) % 6];
        strut(g, V(p0[0], 0.4, p0[1]), V(p0[0], 0.93, p0[1]), 0.032, PAL.paper, 10);
        ball(g, V(p0[0], 0.43, p0[1]), 0.055, PAL.tint); ball(g, V(p0[0], 0.9, p0[1]), 0.055, PAL.tint);
        strut(g, V(p0[0], 0.43, p0[1]), V(p1[0], 0.9, p1[1]), 0.016, PAL.ink, 6);
        strut(g, V(p1[0], 0.43, p1[1]), V(p0[0], 0.9, p0[1]), 0.016, PAL.ink, 6);
      }
      add(g, new T.BoxGeometry(0.62, 0.3, 0.42), PAL.ochre, -0.3, 0.56, 0.16);
      add(g, new T.BoxGeometry(0.66, 0.04, 0.46), PAL.ink, -0.3, 0.73, 0.16);
      add(g, new T.BoxGeometry(0.46, 0.24, 0.38), PAL.paper, 0.36, 0.53, -0.2);
      for (i = 0; i < 6; i++) add(g, new T.BoxGeometry(0.03, 0.09, 0.36), PAL.tint, 0.18 + i * 0.072, 0.695, -0.2);
      var cable = add(g, new T.TorusGeometry(0.2, 0.022, 8, 18, Math.PI), PAL.ink, 0.05, 0.58, 0.2); cable.rotation.y = 0.5;
      /* upper deck */
      var top = add(g, cyl(0.88, 0.88, 0.055, 6), PAL.paper, 0, 0.955, 0); top.rotation.y = Math.PI / 6;
      for (i = 0; i < 6; i++) add(g, cyl(0.04, 0.04, 0.03, 8), PAL.tint, ring[i][0], 0.995, ring[i][1]);
      /* lidar: a ribbed barrel with a spinning head */
      add(g, cyl(0.36, 0.42, 0.1, 28), PAL.tint, 0, 1.03, 0);
      add(g, cyl(0.285, 0.285, 0.36, 28), PAL.tint, 0, 1.26, 0);
      for (i = 0; i < 5; i++) { var rb = add(g, new T.TorusGeometry(0.3, 0.032, 8, 36), i % 2 ? PAL.tint : PAL.ink, 0, 1.12 + i * 0.07, 0); rb.rotation.x = Math.PI / 2; }
      lidarHead = new T.Group(); lidarHead.position.y = 1.51; g.add(lidarHead);
      add(lidarHead, cyl(0.31, 0.31, 0.15, 28), PAL.paper);
      add(lidarHead, new T.BoxGeometry(0.08, 0.085, 0.32), PAL.ink, 0.285, 0, 0);
      add(lidarHead, cyl(0.2, 0.25, 0.05, 24), PAL.ochre, 0, 0.1, 0);
      add(lidarHead, cyl(0.05, 0.05, 0.06, 10), PAL.ink, 0, 0.15, 0);
      /* a crown of tracking markers, on stalks */
      for (i = 0; i < 9; i++) {
        a = i / 9 * Math.PI * 2 + 0.2; c = Math.cos(a); s = Math.sin(a);
        var base = V(c * 0.8, 0.98, s * 0.8), len = 0.5 + (i % 3) * 0.16, tip = V(c * (0.8 + len), 0.98 + 0.42 + (i % 2) * 0.3, s * (0.8 + len));
        add(g, cyl(0.045, 0.055, 0.07, 10), PAL.tint, base.x, base.y + 0.03, base.z);
        strut(g, base, tip, 0.017, PAL.ink, 6);
        var mid = base.clone().lerp(tip, 0.72), col = add(g, cyl(0.03, 0.03, 0.1, 8), PAL.paper, mid.x, mid.y, mid.z); col.quaternion.setFromUnitVectors(UP, tip.clone().sub(base).normalize());
        var cb = ball(g, tip, 0.085, PAL.paper); cb.userData.live = true; crown.push(cb);
      }
      /* stereo camera bar at the front */
      add(g, new T.BoxGeometry(0.14, 0.2, 0.72), PAL.tint, 0.93, 0.62, 0);
      [-0.22, 0.22].forEach(function (z) {
        var l = add(g, cyl(0.1, 0.1, 0.1, 18), PAL.ink, 1.02, 0.62, z); l.rotation.z = Math.PI / 2;
        var r = add(g, cyl(0.065, 0.065, 0.12, 14), PAL.ochre, 1.03, 0.62, z); r.rotation.z = Math.PI / 2;
      });
      /* antenna, stop button, handle */
      strut(g, V(-0.62, 0.98, -0.36), V(-0.8, 2.35, -0.42), 0.014, PAL.ink, 6); ball(g, V(-0.8, 2.35, -0.42), 0.05, PAL.verm);
      add(g, cyl(0.12, 0.12, 0.035, 16), PAL.ochre, -0.45, 1.0, 0.36); add(g, cyl(0.085, 0.085, 0.07, 16), PAL.verm, -0.45, 1.05, 0.36);
      var handle = add(g, new T.TorusGeometry(0.3, 0.03, 8, 20, Math.PI), PAL.paper, -0.98, 0.5, 0); handle.rotation.y = Math.PI / 2;
      g.scale.setScalar(RS);
    })();
    return { g: robot, wheels: wheels, head: lidarHead, crown: crown };
    }

    var SCENES = {};
    /* ---------------- hero: a proposal is rejected, a verified route is laid, the robot drives it ---------------- */
    SCENES.hero = function () {
      var RS = 1.18, rb = buildRobot(RS), robot = rb.g, wheels = rb.wheels, lidarHead = rb.head, crown = rb.crown, INTRO = 0, LOOP = 15;
      scene.add(robot);
      var follow = new T.Group(); scene.add(follow);
      var shadow = flat(follow, new T.CircleGeometry(1.1 * RS, 40), PAL.shadow, 0.3, 0.004, 0.22);
      var fan = flat(follow, new T.CircleGeometry(4.0, 28, 0, 0.62), PAL.fan, 0, 0.008, 0);

      /* ---------------- the floor: start, zone, goals, routes ---------------- */
      var START = V(-4.1, 0, 1.9), GOAL = V(4.4, 0, -1.7), GOALB = V(5.3, 0, 2.2), ZONE = { x: 0.1, z: -0.15, w: 2.5, d: 1.8 };
      flat(scene, new T.RingGeometry(1.38, 1.47, 56), PAL.ink, START.x, 0.006, START.z);
      flat(scene, new T.PlaneGeometry(ZONE.w, ZONE.d), PAL.hatch, ZONE.x, 0.005, ZONE.z);
      (function () {
        var hw = ZONE.w / 2, hd = ZONE.d / 2, cs = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]], i;
        for (i = 0; i < 4; i++) {
          var p = cs[i], q = cs[(i + 1) % 4];
          strut(scene, V(ZONE.x + p[0], 0.02, ZONE.z + p[1]), V(ZONE.x + q[0], 0.02, ZONE.z + q[1]), 0.022, PAL.verm, 6);
          strut(scene, V(ZONE.x + p[0], 0, ZONE.z + p[1]), V(ZONE.x + p[0], 0.55, ZONE.z + p[1]), 0.04, PAL.paper, 10);
          add(scene, cyl(0.09, 0.11, 0.05, 12), PAL.tint, ZONE.x + p[0], 0.025, ZONE.z + p[1]);
          ball(scene, V(ZONE.x + p[0], 0.58, ZONE.z + p[1]), 0.065, PAL.verm);
          strut(scene, V(ZONE.x + p[0], 0.5, ZONE.z + p[1]), V(ZONE.x + q[0], 0.5, ZONE.z + q[1]), 0.012, PAL.ink, 6);
        }
      })();
      var goalRings = [];
      goalRings.push(flat(scene, new T.RingGeometry(1.38, 1.48, 56), PAL.ink, GOAL.x, 0.006, GOAL.z));
      goalRings.push(flat(scene, new T.RingGeometry(0.84, 0.91, 44), PAL.ink, GOAL.x, 0.006, GOAL.z));
      flat(scene, new T.CircleGeometry(0.2, 24), PAL.ochre, GOAL.x, 0.008, GOAL.z);
      strut(scene, V(GOAL.x + 1.55, 0, GOAL.z - 0.75), V(GOAL.x + 1.55, 2.3, GOAL.z - 0.75), 0.03, PAL.paper, 10);
      add(scene, cyl(0.12, 0.15, 0.06, 14), PAL.tint, GOAL.x + 1.55, 0.03, GOAL.z - 0.75);
      ball(scene, V(GOAL.x + 1.55, 2.33, GOAL.z - 0.75), 0.06, PAL.ochre);
      var flag = (function () { var sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0.75, -0.22); sh.lineTo(0, -0.46); sh.lineTo(0, 0); var m = add(scene, new T.ShapeGeometry(sh), PAL.ochre, GOAL.x + 1.58, 2.25, GOAL.z - 0.75); m.rotation.y = -0.5; return m; })();
      flat(scene, new T.RingGeometry(1.2, 1.27, 48), PAL.tint, GOALB.x, 0.006, GOALB.z);
      flat(scene, new T.CircleGeometry(0.1, 20), PAL.tint, GOALB.x, 0.008, GOALB.z);

      var curve = new T.CatmullRomCurve3([START.clone(), V(-1.7, 0, 3.0), V(1.4, 0, 2.6), V(3.3, 0, 0.6), GOAL.clone()], false, 'catmullrom', 0.5);
      var tiles = [], NT = 8, i;
      for (i = 0; i < NT; i++) {
        var pt = curve.getPointAt(0.13 + i / (NT - 1) * 0.74);
        var t = add(scene, cyl(0.5, 0.5, 0.05, 6), PAL.ochre, pt.x, 0.03, pt.z); t.rotation.y = i * 0.35; t.userData.u = 0.13 + i / (NT - 1) * 0.74; t.userData.story = true; tiles.push(t);
      }
      var okDash = [], ND = 46;
      for (i = 0; i < ND; i++) {
        var u0 = (i + 0.2) / ND, u1 = (i + 0.72) / ND, d = strut(scene, curve.getPointAt(u0).setY(0.075), curve.getPointAt(u1).setY(0.075), 0.02, PAL.ink, 6);
        d.userData.u = u0; d.userData.u1 = u1; d.userData.L = curve.getPointAt(u0).distanceTo(curve.getPointAt(u1)); d.userData.ky = 1; d.userData.story = true; okDash.push(d);
      }
      var badDash = [], NB = 15, bx = null;
      for (i = 0; i < NB; i++) {
        var a0 = START.clone().lerp(GOAL, (i + 0.15) / NB).setY(0.04), a1 = START.clone().lerp(GOAL, (i + 0.7) / NB).setY(0.04);
        var bd = strut(scene, a0, a1, 0.03, PAL.verm, 6); bd.userData.u = i / NB; bd.userData.story = true; badDash.push(bd);
      }
      var hit = START.clone().lerp(GOAL, 0.335);
      var xmark = new T.Group(); xmark.position.set(hit.x, 0, hit.z); scene.add(xmark);
      add(xmark, cyl(0.2, 0.2, 0.06, 20), PAL.verm, 0, 0.05, 0);
      var xr = flat(xmark, new T.RingGeometry(0.3, 0.36, 32), PAL.verm, 0, 0.03, 0);
      strut(xmark, V(0, 0.05, 0), V(0, 1.3, 0), 0.014, PAL.verm, 6); ball(xmark, V(0, 1.34, 0), 0.07, PAL.verm);
      xmark.traverse(function (o) { o.userData.story = true; });

      /* ---------------- the rig: two truss towers and a boom, with tracking cameras ---------------- */
      function truss(a, b, w, bays, upAxis) {
        var g = new T.Group(); scene.add(g);
        var ax = new T.Vector3().subVectors(b, a), L = ax.length(); ax.normalize();
        var e1 = new T.Vector3().crossVectors(ax, upAxis).normalize(), e2 = new T.Vector3().crossVectors(ax, e1).normalize();
        function node(k, c) { var o = a.clone().addScaledVector(ax, L * k / bays); var sx = (c === 0 || c === 3) ? -1 : 1, sy = (c < 2) ? -1 : 1; return o.addScaledVector(e1, sx * w / 2).addScaledVector(e2, sy * w / 2); }
        for (var c = 0; c < 4; c++) strut(g, node(0, c), node(bays, c), 0.034, PAL.paper, 8);
        for (var k = 0; k <= bays; k++) for (c = 0; c < 4; c++) {
          ball(g, node(k, c), 0.058, PAL.tint);
          strut(g, node(k, c), node(k, (c + 1) % 4), 0.018, PAL.ink, 6);
          if (k < bays) strut(g, node(k, c), node(k + 1, (c + (k % 2 ? 3 : 1)) % 4), 0.016, PAL.ink, 6);
        }
        return g;
      }
      function camHead(p, look) {
        var g = new T.Group(); g.position.copy(p); scene.add(g);
        add(g, new T.BoxGeometry(0.5, 0.3, 0.34), PAL.paper);
        add(g, new T.BoxGeometry(0.2, 0.06, 0.38), PAL.ink, -0.08, 0.17, 0);
        var l = add(g, cyl(0.13, 0.13, 0.2, 18), PAL.tint, 0.33, 0, 0); l.rotation.z = Math.PI / 2;
        for (var k = 0; k < 3; k++) { var r = add(g, new T.TorusGeometry(0.135, 0.02, 6, 22), PAL.ink, 0.27 + k * 0.06, 0, 0); r.rotation.y = Math.PI / 2; }
        var h = add(g, cyl(0.17, 0.17, 0.05, 6), PAL.ochre, 0.44, 0, 0); h.rotation.z = Math.PI / 2;
        g.lookAt(look); g.rotateY(-Math.PI / 2); return g;
      }
      var TA = V(-5.6, 0, -3.3), TB = V(5.9, 0, -4.1), TH = 4.0;
      truss(TA, V(TA.x, TH, TA.z), 0.5, 7, V(1, 0, 0)); truss(TB, V(TB.x, TH, TB.z), 0.5, 7, V(1, 0, 0));
      truss(V(TA.x, TH + 0.25, TA.z), V(TB.x, TH + 0.25, TB.z), 0.46, 16, UP);
      [TA, TB].forEach(function (p) { add(scene, new T.BoxGeometry(0.95, 0.08, 0.95), PAL.tint, p.x, 0.04, p.z); add(scene, new T.BoxGeometry(0.7, 0.1, 0.7), PAL.paper, p.x, TH + 0.02, p.z); });
      [0.2, 0.5, 0.8].forEach(function (k) {
        var p = V(TA.x, TH - 0.35, TA.z).lerp(V(TB.x, TH - 0.35, TB.z), k);
        strut(scene, p.clone().setY(TH + 0.05), p.clone().setY(TH - 0.2), 0.03, PAL.paper, 8);
        camHead(p, V(0, 0.4, 0.4));
      });
      /* a dock by the start, and two crates */
      (function () {
        var g = new T.Group(); g.position.set(START.x - 1.9, 0, START.z - 1.9); g.rotation.y = 0.12; scene.add(g);
        add(g, new T.BoxGeometry(0.5, 0.9, 1.2), PAL.paper, 0, 0.45, 0);
        add(g, new T.BoxGeometry(0.06, 0.5, 0.8), PAL.ochre, 0.27, 0.5, 0);
        add(g, new T.BoxGeometry(0.54, 0.06, 1.24), PAL.ink, 0, 0.93, 0);
        for (var k = 0; k < 4; k++) add(g, new T.BoxGeometry(0.03, 0.3, 0.05), PAL.ink, 0.31, 0.5, -0.27 + k * 0.18);
        add(g, cyl(0.05, 0.05, 0.05, 10), PAL.verm, 0.1, 0.98, 0.42);
        flat(g, new T.PlaneGeometry(0.9, 1.5), PAL.shadow, 0.3, 0.004, 0.22);
      })();
      [[-2.6, -3.0, 0.95, 0.3], [-1.65, -3.5, 0.64, -0.2], [2.6, -3.9, 0.8, 0.1]].forEach(function (c, k) {
        var g = new T.Group(); g.position.set(c[0], 0, c[1]); g.rotation.y = c[3]; scene.add(g);
        add(g, new T.BoxGeometry(c[2], c[2] * 0.8, c[2]), PAL.paper, 0, c[2] * 0.4, 0);
        add(g, new T.BoxGeometry(c[2] + 0.05, 0.06, c[2] + 0.05), k ? PAL.tint : PAL.ochre, 0, c[2] * 0.8 + 0.03, 0);
        add(g, new T.BoxGeometry(c[2] + 0.03, c[2] * 0.8 + 0.02, 0.09), PAL.tint, 0, c[2] * 0.4, 0);
        flat(g, new T.PlaneGeometry(c[2] + 0.5, c[2] + 0.4), PAL.shadow, 0.24, 0.004, 0.2);
      });

      /* ---------------- the visitor's crates, and a planner that goes round them ----------------
         Clicking the floor drops a crate. The route is then planned again with A* on a 25 cm grid
         of the floor, every obstacle grown by the robot's radius. If the robot is already driving it
         replans from where it stands. If no route exists it halts: that is the point of the site. */
      var HOME = curve, active = curve, pending = null, crates = [], halted = false, replanned = false, loopNo = 0, MARGIN = 0.85, CS = 0.25, X0 = -6.6, X1 = 7.4, Z0 = -4.6, Z1 = 5.4;
      var FIXED = [[ZONE.x, ZONE.z, ZONE.w / 2, ZONE.d / 2], [-2.6, -3.0, 0.5, 0.5], [-1.65, -3.5, 0.35, 0.35], [2.6, -3.9, 0.42, 0.42], [START.x - 1.9, START.z - 1.9, 0.3, 0.65], [TA.x, TA.z, 0.5, 0.5], [TB.x, TB.z, 0.5, 0.5]];
      var haltRing = flat(scene, new T.RingGeometry(1.5, 1.62, 56), PAL.verm, 0, 0.007, 0); haltRing.userData.story = true; haltRing.visible = false;
      function blocked(x, z, m) {
        if (x < X0 || x > X1 || z < Z0 || z > Z1) return true;
        var i, f; for (i = 0; i < FIXED.length; i++) { f = FIXED[i]; if (Math.abs(x - f[0]) < f[2] + m && Math.abs(z - f[1]) < f[3] + m) return true; }
        for (i = 0; i < crates.length; i++) if (Math.abs(x - crates[i].x) < 0.8 + m && Math.abs(z - crates[i].z) < 0.8 + m) return true;
        return false;
      }
      function sight(a, b) { var n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1), i; for (i = 1; i < n; i++) if (blocked(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, MARGIN)) return false; return true; }
      function plan(from, to) {
        var NX = Math.round((X1 - X0) / CS), NZ = Math.round((Z1 - Z0) / CS), N = NX * NZ, occ = new Uint8Array(N), i, j;
        for (j = 0; j < NZ; j++) for (i = 0; i < NX; i++) occ[j * NX + i] = blocked(X0 + (i + 0.5) * CS, Z0 + (j + 0.5) * CS, MARGIN) ? 1 : 0;
        function cell(v) { var ci = Math.max(0, Math.min(NX - 1, Math.floor((v.x - X0) / CS))), cj = Math.max(0, Math.min(NZ - 1, Math.floor((v.z - Z0) / CS))), r, a, b, best = -1, bd = 1e9;
          if (!occ[cj * NX + ci]) return cj * NX + ci;
          for (r = 1; r < 7 && best < 0; r++) for (b = -r; b <= r; b++) for (a = -r; a <= r; a++) { var x = ci + a, y = cj + b; if (x < 0 || y < 0 || x >= NX || y >= NZ || occ[y * NX + x]) continue; var dd = a * a + b * b; if (dd < bd) { bd = dd; best = y * NX + x; } }
          return best; }
        var s = cell(from), t = cell(to); if (s < 0 || t < 0) return null;
        var g = new Float32Array(N).fill(1e9), came = new Int32Array(N).fill(-1), open = [s], closed = new Uint8Array(N), f = new Float32Array(N), tx = t % NX, tz = (t / NX) | 0;
        function h(c) { var dx = Math.abs(c % NX - tx), dz = Math.abs(((c / NX) | 0) - tz); return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz); }
        g[s] = 0; f[s] = h(s);
        while (open.length) {
          var bi = 0, k; for (k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
          var c = open[bi]; open[bi] = open[open.length - 1]; open.pop(); if (c === t) break; if (closed[c]) continue; closed[c] = 1;
          var cx = c % NX, cz = (c / NX) | 0, a2, b2;
          for (b2 = -1; b2 <= 1; b2++) for (a2 = -1; a2 <= 1; a2++) {
            if (!a2 && !b2) continue; var nx = cx + a2, nz = cz + b2; if (nx < 0 || nz < 0 || nx >= NX || nz >= NZ) continue; var n = nz * NX + nx; if (occ[n] || closed[n]) continue;
            if (a2 && b2 && (occ[cz * NX + nx] || occ[nz * NX + cx])) continue;
            var ng = g[c] + (a2 && b2 ? 1.4142 : 1); if (ng < g[n]) { g[n] = ng; came[n] = c; f[n] = ng + h(n); open.push(n); }
          }
        }
        if (t !== s && came[t] < 0) return null;
        var raw = [], q = t; while (q >= 0) { raw.push([X0 + (q % NX + 0.5) * CS, Z0 + (((q / NX) | 0) + 0.5) * CS]); q = came[q]; } raw.reverse();
        raw[0] = [from.x, from.z]; raw[raw.length - 1] = [to.x, to.z];
        var pts = [raw[0]], at = 0; while (at < raw.length - 1) { var far = at + 1; for (k = raw.length - 1; k > at + 1; k--) if (sight(raw[at], raw[k])) { far = k; break; } pts.push(raw[far]); at = far; }
        /* the corners are rounded: points every 70 cm, then two passes of corner cutting */
        var dense = [pts[0]]; for (i = 1; i < pts.length; i++) { var A = pts[i - 1], B = pts[i], m = Math.max(1, Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) / 0.7)); for (j = 1; j <= m; j++) dense.push([A[0] + (B[0] - A[0]) * j / m, A[1] + (B[1] - A[1]) * j / m]); }
        for (var pass = 0; pass < 2 && dense.length > 2; pass++) { var o = [dense[0]]; for (i = 0; i < dense.length - 1; i++) { var P = dense[i], Q = dense[i + 1]; o.push([P[0] * 0.75 + Q[0] * 0.25, P[1] * 0.75 + Q[1] * 0.25], [P[0] * 0.25 + Q[0] * 0.75, P[1] * 0.25 + Q[1] * 0.75]); } o.push(dense[dense.length - 1]); dense = o; }
        if (dense.length < 2) dense = [[from.x, from.z], [to.x + 0.01, to.z]];
        return new T.CatmullRomCurve3(dense.map(function (d) { return V(d[0], 0, d[1]); }), false, 'catmullrom', 0.5);
      }
      function lay(c) {
        active = c;
        tiles.forEach(function (ti) { var q = c.getPointAt(ti.userData.u); ti.position.x = q.x; ti.position.z = q.z; });
        okDash.forEach(function (d) { var a = c.getPointAt(d.userData.u).setY(0.075), b = c.getPointAt(d.userData.u1).setY(0.075), dir = b.clone().sub(a), L = dir.length(); d.position.copy(a).addScaledVector(dir, 0.5); if (L > 1e-5) d.quaternion.setFromUnitVectors(UP, dir.normalize()); d.userData.ky = L / d.userData.L; });
      }
      function crateAt(x, z, time) {
        var g = new T.Group(), sz = 0.8; g.position.set(x, 0, z); g.rotation.y = (x * 7.3 + z * 3.1) % 0.6 - 0.3; scene.add(g);
        add(g, box(sz, sz * 0.8, sz), PAL.paper, 0, sz * 0.4, 0); add(g, box(sz + 0.05, 0.06, sz + 0.05), PAL.verm, 0, sz * 0.8 + 0.03, 0); add(g, box(sz + 0.03, sz * 0.8 + 0.02, 0.09), PAL.tint, 0, sz * 0.4, 0);
        var sh = flat(g, new T.PlaneGeometry(sz + 0.5, sz + 0.4), PAL.shadow, 0.24, 0.004, 0.2);
        g.traverse(function (o) { o.userData.story = true; });
        return { g: g, sh: sh, x: x, z: z, born: time };
      }
      function tap(pt, t, time) {
        var i, hitCrate = -1; for (i = 0; i < crates.length; i++) if (Math.hypot(pt.x - crates[i].x, pt.z - crates[i].z) < 0.8) hitCrate = i;
        if (hitCrate >= 0) { scene.remove(crates[hitCrate].g); crates.splice(hitCrate, 1); }
        else {
          if (blocked(pt.x, pt.z, 0.5) || pt.x < X0 + 0.6 || pt.x > X1 - 0.6 || pt.z < Z0 + 0.6 || pt.z > Z1 - 0.6) return null;
          if (Math.hypot(pt.x - robot.position.x, pt.z - robot.position.z) < 1.55 || Math.hypot(pt.x - START.x, pt.z - START.z) < 1.9 || Math.hypot(pt.x - GOAL.x, pt.z - GOAL.z) < 1.9) return null;
          if (crates.length >= 7) { scene.remove(crates[0].g); crates.shift(); }
          crates.push(crateAt(pt.x, pt.z, time));
        }
        var full = crates.length ? plan(START, GOAL) : HOME, here = V(robot.position.x, 0, robot.position.z);
        if (!full) { halted = true; pending = null; return { changed: true }; }
        var wasHalted = halted; halted = false;
        if (here.distanceTo(GOAL) < 0.35) { pending = full; return { changed: true, jump: Math.max(t, 14.0) }; }
        if (here.distanceTo(START) < 0.35) { pending = null; lay(full); replanned = t >= 4.4 || wasHalted; return { changed: true, jump: replanned ? 4.4 : t }; }
        var detour = plan(here, GOAL); if (!detour) { halted = true; pending = null; return { changed: true }; }
        pending = full; lay(detour); replanned = true; return { changed: true, jump: 4.4 };
      }
      goalRings.forEach(function (r) { r.userData.live = true; }); flag.userData.keepRot = true; fan.userData.keepRot = true;
      return {
        LOOP: LOOP, INTRO: 4.6, grid: 44, robots: [robot], tap: tap,
        cam: { az: 0.6, el: 0.5, R: 26, y: 1.1, fx: 0.16, fz: 0.25, fit: 1.55 },
        start: function () { var p0 = curve.getPointAt(0.001), tn = curve.getTangentAt(0.001); robot.position.set(p0.x, 0, p0.z); robot.rotation.y = Math.atan2(-tn.z, tn.x); follow.position.set(p0.x, 0, p0.z); },
        classify: function (wp, rnd) {
          if (wp.y > 3.25) return { d: 2.1 + (wp.x - TA.x) / (TB.x - TA.x) * 1.5 + rnd() * 0.12, dur: 0.7, from: [0, 1.3, 0] };
          if (Math.min(Math.hypot(wp.x - TA.x, wp.z - TA.z), Math.hypot(wp.x - TB.x, wp.z - TB.z)) < 0.95) return { d: 0.3 + wp.y / TH * 1.8 + rnd() * 0.15, dur: 0.7, from: [0, -1.1, 0] };
          return null;
        },
        pose: function (time, st, t) {
          var ln = Math.floor(st / LOOP); if (ln !== loopNo) { loopNo = ln; replanned = false; if (pending) { lay(pending); pending = null; } }
          crates.forEach(function (c) { var a = seg(time, c.born, c.born + 0.42), e2 = 1 - Math.pow(1 - a, 3); c.g.position.y = (1 - e2) * 3.2; c.g.scale.setScalar(tiny(pop(Math.min(1, a * 1.6)))); c.sh.visible = a > 0.9; });
          haltRing.visible = halted;
          if (halted) {
            haltRing.position.set(robot.position.x, 0.007, robot.position.z); haltRing.scale.setScalar(1 + 0.1 * Math.sin(time * 5));
            badDash.forEach(function (d) { d.visible = false; }); xmark.visible = false; tiles.forEach(function (ti) { ti.visible = false; }); okDash.forEach(function (d) { d.visible = false; });
            lidarHead.rotation.y = -time * 2.6; fan.rotation.z = time * 2.6 + 0.3; flag.rotation.y = -0.5 + Math.sin(time * 2.2) * 0.18;
            return { phase: 7, x: robot.position.x, z: robot.position.z };
          }
          var drive = ease(seg(t, 6.6, 12.2)), u = 0.001 + drive * 0.998;
          var p = active.getPointAt(u), tan = active.getTangentAt(u);
          robot.position.set(p.x, 0, p.z); robot.rotation.y = Math.atan2(-tan.z, tan.x);
          follow.position.set(p.x, 0, p.z);
          var dist = drive * active.getLength();
          wheels.forEach(function (w) { w.rotation.y = -dist / (0.34 * RS); });
          lidarHead.rotation.y = -time * 2.6; fan.rotation.z = time * 2.6 - robot.rotation.y * 0 + 0.3;
          var showBad = replanned ? 0 : seg(t, 1.0, 3.0), hideBad = seg(t, 4.6, 5.4);
          badDash.forEach(function (d) { var s = pop(seg(showBad, d.userData.u, d.userData.u + 0.12)) * (1 - ease(hideBad)); d.scale.set(Math.max(0.0001, s), 1, Math.max(0.0001, s)); d.visible = s > 0.01; });
          var xs = replanned ? 0 : pop(seg(t, 3.0, 3.5)) * (1 - ease(seg(t, 5.2, 5.9))); xmark.visible = xs > 0.01; xmark.scale.setScalar(Math.max(0.0001, xs));
          xr.scale.setScalar(1 + 0.35 * (0.5 + 0.5 * Math.sin(time * 6)));
          var lay = seg(t, 4.4, 6.5), fadeAll = 1 - ease(seg(t, 14.0, 14.7));
          tiles.forEach(function (ti, i) { var s = pop(seg(lay, i / NT * 0.85, i / NT * 0.85 + 0.2)) * fadeAll; ti.visible = s > 0.01; ti.scale.set(Math.max(0.0001, s), 1, Math.max(0.0001, s)); ti.position.y = 0.03 + (1 - Math.min(1, s)) * 0.5; });
          okDash.forEach(function (d) { var s = seg(lay, d.userData.u * 0.85, d.userData.u * 0.85 + 0.08) * fadeAll; d.visible = s > 0.01; d.scale.set(1, Math.max(0.0001, s * d.userData.ky), 1); });
          var g = seg(t, 12.0, 14.0), pulse = g > 0 && g < 1 ? Math.sin(g * Math.PI * 3) * 0.12 : 0;
          goalRings[0].scale.setScalar(1 + pulse); goalRings[1].scale.setScalar(1 - pulse * 0.8);
          flag.rotation.y = -0.5 + Math.sin(time * 2.2) * 0.18;
          crown.forEach(function (b, i) { b.scale.setScalar(1 + 0.06 * Math.sin(time * 3 + i)); });
          return { phase: replanned && t < 6.6 ? 6 : t < 1 ? 0 : t < 3 ? 1 : t < 4.6 ? 2 : t < 6.6 ? 3 : t < 12.2 ? 4 : 5, x: p.x, z: p.z };
        },
        anchors: function () { return { robot: V(robot.position.x, 1.62 * RS, robot.position.z), zone: V(ZONE.x + ZONE.w / 2, 0.55, ZONE.z - ZONE.d / 2), goal: V(GOAL.x + 1.55, 2.36, GOAL.z - 0.75), hit: V(hit.x, 1.34, hit.z), rig: V(0.1, TH - 0.2, (TA.z + TB.z) / 2 - 0.05), tile: tiles[4].position.clone().setY(0.1) }; }
      };
    };

    /* ---------------- shield: a route that leaves the map is refused, a verified one goes through the door ---------------- */
    SCENES.shield = function () {
      var RS = 0.62, rb = buildRobot(RS), LOOP = 12; scene.add(rb.g);
      var follow = new T.Group(); scene.add(follow); flat(follow, new T.CircleGeometry(1.1 * RS, 32), PAL.shadow, 0.18, 0.004, 0.14);
      var X0 = -4.6, X1 = 4.6, Z0 = -3, Z1 = 3, H = 0.6;
      wall(X0, Z0, X1, Z0, H, 0.14); wall(X0, Z1, X1, Z1, H, 0.14); wall(X0, Z0, X0, Z1, H, 0.14); wall(X1, Z0, X1, Z1, H, 0.14);
      wall(-1.1, Z0, -1.1, 0.25, H, 0.12); wall(-1.1, 1.75, -1.1, Z1, H, 0.12); wall(1.7, -0.9, 1.7, Z1, H, 0.12);
      crate(-3.2, -1.8, 0.8, 0.2, PAL.ochre); crate(-2.3, -2.2, 0.55, -0.3, PAL.tint); crate(0.4, 2.1, 0.7, 0.1, PAL.tint); crate(3.2, 1.6, 0.9, -0.15, PAL.ochre);
      var START = V(-3.3, 0, 1.5), GOAL = V(3.3, 0, -1.7);
      flat(scene, new T.RingGeometry(0.72, 0.8, 48), PAL.ink, START.x, 0.006, START.z);
      var rings = pad(GOAL, 0.85, PAL.ink, PAL.ochre), flag = pennant(GOAL.x + 0.95, GOAL.z - 0.75, 1.7);
      var bad = new T.CatmullRomCurve3([START.clone(), V(-1.1, 0, 0.98), V(0.6, 0, -0.9), V(3.0, 0, -1.78), V(6.3, 0, -2.05)], false, 'catmullrom', 0.5);
      var good = new T.CatmullRomCurve3([START.clone(), V(-1.1, 0, 0.98), V(0.5, 0, -0.75), V(1.9, 0, -1.72), GOAL.clone()], false, 'catmullrom', 0.5);
      var badD = dashes(bad, 22, 0.028, PAL.verm, 0.04, 0.6), okD = dashes(good, 34, 0.02, PAL.ink, 0.075), tiles = hexes(good, 7, 0.36, 0.14, 0.86), mk = marker(5.25, -1.98, 1.15);
      return {
        LOOP: LOOP, INTRO: 2.8, grid: 16, robots: [rb.g], cam: { az: -0.52, el: 0.8, R: 23, y: 0.3, fx: 0.08, fz: 0.08, fit: 1.4, tx: 0.5 },
        start: function () { placeOn(rb, RS, good, 0.001, 0, follow); },
        pose: function (time, st, t) {
          var u = 0.001 + ease(seg(t, 5.6, 10)) * 0.998, p = placeOn(rb, RS, good, u, time, follow), fade = 1 - ease(seg(t, 11.3, 11.9));
          var hide = 1 - ease(seg(t, 3.9, 4.6)); badD.forEach(function (d) { var s = pop(seg(seg(t, 0.6, 2.6), d.userData.u, d.userData.u + 0.1)) * hide; d.visible = s > 0.01; d.scale.set(tiny(s), 1, tiny(s)); });
          showMarker(mk, pop(seg(t, 2.6, 3.1)) * (1 - ease(seg(t, 4.3, 4.9))), time);
          var lay = seg(t, 4.0, 5.7); showHexes(tiles, lay, fade); showDashes(okD, lay, fade);
          var g = seg(t, 10, 11.4), pulse = g > 0 && g < 1 ? Math.sin(g * Math.PI * 3) * 0.12 : 0; rings[0].scale.setScalar(1 + pulse); rings[1].scale.setScalar(1 - pulse * 0.8);
          flag.rotation.y = -0.5 + Math.sin(time * 2.2) * 0.18;
          return { phase: t < 0.6 ? 0 : t < 2.6 ? 1 : t < 4 ? 2 : t < 5.6 ? 3 : t < 10 ? 4 : 5, x: p.x, z: p.z };
        },
        anchors: function () { return {}; }
      };
    };

    /* ---------------- legible: of many ways to goal A, the one a watcher reads soonest ---------------- */
    SCENES.legible = function () {
      var RS = 0.7, rb = buildRobot(RS), LOOP = 11.5; scene.add(rb.g);
      var follow = new T.Group(); scene.add(follow); flat(follow, new T.CircleGeometry(1.1 * RS, 32), PAL.shadow, 0.2, 0.004, 0.15);
      var START = V(-3.9, 0, 0.3), A = V(3.5, 0, -1.9), B = V(3.5, 0, 1.9), i;
      wall(0.2, -0.75, 0.2, 0.95, 0.8, 0.16);
      flat(scene, new T.RingGeometry(0.8, 0.88, 48), PAL.ink, START.x, 0.006, START.z);
      var ringsA = pad(A, 0.95, PAL.ink, PAL.ochre); pad(B, 0.95, PAL.tint, PAL.tint); var flag = pennant(A.x + 1.05, A.z - 0.7, 1.7);
      var cands = [];
      for (i = 0; i < 5; i++) {
        var zc = -1.05 - i * 0.42, c = new T.CatmullRomCurve3([START.clone(), V(-1.6, 0, zc * 0.7), V(0.6, 0, zc - 0.25), A.clone()], false, 'catmullrom', 0.5), n = 30, arr = [];
        for (var k = 0; k < n; k++) { var d = strut(scene, c.getPointAt(k / n).setY(0.03), c.getPointAt((k + 1) / n).setY(0.03), 0.013, PAL.tint, 5); d.userData.u = k / n; d.userData.story = true; d.visible = false; arr.push(d); }
        cands.push(arr);
      }
      var chosen = new T.CatmullRomCurve3([START.clone(), V(-1.7, 0, -1.75), V(0.7, 0, -2.75), A.clone()], false, 'catmullrom', 0.5), okD = dashes(chosen, 30, 0.024, PAL.ink, 0.06);
      /* the watcher: a camera on a tripod, and its guess as two columns */
      var apex = V(0.5, 1.35, 3.4);
      [[-0.45, 0.3], [0.45, 0.3], [0, -0.5]].forEach(function (o) { strut(scene, V(apex.x + o[0], 0, apex.z + o[1]), apex, 0.022, PAL.ink, 6); ball(scene, V(apex.x + o[0], 0.04, apex.z + o[1]), 0.05, PAL.tint); });
      camHead(V(apex.x, apex.y + 0.2, apex.z), V(0.6, 0.3, -0.6));
      add(scene, box(1.5, 0.08, 0.75), PAL.tint, -1.5, 0.04, 3.4);
      var barA = add(scene, box(0.46, 1, 0.46), PAL.ochre, -1.85, 0.58, 3.4), barB = add(scene, box(0.46, 1, 0.46), PAL.paper, -1.15, 0.58, 3.4); barA.userData.story = barB.userData.story = true;
      function bars(s) { var ha = 0.25 + 1.7 * s, hb = 0.25 + 1.7 * (1 - s); barA.scale.y = ha; barA.position.y = 0.08 + ha / 2; barB.scale.y = hb; barB.position.y = 0.08 + hb / 2; }
      return {
        LOOP: LOOP, INTRO: 2.8, grid: 16, robots: [rb.g], cam: { az: 0.42, el: 0.6, R: 23.5, y: 0.5, fx: 0.08, fz: 0.08, fit: 1.4, tz: 0.6 },
        start: function () { placeOn(rb, RS, chosen, 0.001, 0, follow); bars(0.5); },
        pose: function (time, st, t) {
          var u = 0.001 + ease(seg(t, 3.4, 8.4)) * 0.998, p = placeOn(rb, RS, chosen, u, time, follow), fade = 1 - ease(seg(t, 10.6, 11.3));
          cands.forEach(function (arr, j) { var kk = seg(t, 0.3 + j * 0.25, 1.5 + j * 0.25); arr.forEach(function (d) { var s = seg(kk, d.userData.u * 0.9, d.userData.u * 0.9 + 0.1) * fade; d.visible = s > 0.01; d.scale.set(1, tiny(s), 1); }); });
          showDashes(okD, seg(t, 2.2, 3.4), fade);
          bars(0.5 + 0.46 * ease(seg(u, 0.04, 0.55)));
          var g = seg(t, 8.4, 10.2), pulse = g > 0 && g < 1 ? Math.sin(g * Math.PI * 3) * 0.12 : 0; ringsA[0].scale.setScalar(1 + pulse); ringsA[1].scale.setScalar(1 - pulse * 0.8);
          flag.rotation.y = -0.5 + Math.sin(time * 2.2) * 0.18;
          return { phase: t < 2.2 ? 0 : t < 3.4 ? 1 : t < 8.4 ? 2 : 3, x: p.x, z: p.z };
        },
        anchors: function () { return {}; }
      };
    };

    /* ---------------- planfail: a plan is walked step by step, and the checker names the step that breaks ---------------- */
    SCENES.planfail = function () {
      var RS = 0.6, rb = buildRobot(RS), LOOP = 11.5, i; scene.add(rb.g);
      var follow = new T.Group(); scene.add(follow); flat(follow, new T.CircleGeometry(1.1 * RS, 32), PAL.shadow, 0.18, 0.004, 0.14);
      var X0 = -4.2, X1 = 4.2, Z0 = -2.9, Z1 = 2.9, H = 0.6;
      wall(X0, Z0, X1, Z0, H, 0.14); wall(X0, Z1, X1, Z1, H, 0.14); wall(X0, Z0, X0, Z1, H, 0.14); wall(X1, Z0, X1, Z1, H, 0.14);
      wall(0.6, Z0, 0.6, 0.3, H, 0.12); wall(0.6, 1.6, 0.6, Z1, H, 0.12); wall(0.6, -0.3, 2.1, -0.3, H, 0.12); wall(3.1, -0.3, X1, -0.3, H, 0.12);
      /* a sofa, a table, a bed, a shelf */
      add(scene, box(1.7, 0.36, 0.72), PAL.tint, -2.6, 0.18, -2.25); add(scene, box(1.7, 0.5, 0.18), PAL.paper, -2.6, 0.5, -2.56); add(scene, box(0.16, 0.5, 0.72), PAL.paper, -3.42, 0.3, -2.25); add(scene, box(0.16, 0.5, 0.72), PAL.paper, -1.78, 0.3, -2.25);
      add(scene, cyl(0.52, 0.52, 0.06, 28), PAL.paper, -2.5, 0.46, -0.75); add(scene, cyl(0.07, 0.12, 0.43, 12), PAL.ink, -2.5, 0.22, -0.75); add(scene, cyl(0.1, 0.1, 0.12, 12), PAL.ochre, -2.4, 0.55, -0.8);
      add(scene, box(1.5, 0.34, 2.0), PAL.paper, 3.2, 0.17, 1.5); add(scene, box(1.5, 0.14, 1.3), PAL.tint, 3.2, 0.41, 1.8); add(scene, box(1.1, 0.14, 0.4), PAL.ochre, 3.2, 0.43, 0.75);
      add(scene, box(0.4, 0.9, 1.4), PAL.paper, 1.05, 0.45, -1.9); for (i = 0; i < 3; i++) add(scene, box(0.44, 0.04, 1.44), PAL.ink, 1.05, 0.25 + i * 0.3, -1.9);
      flat(scene, new T.PlaneGeometry(2.6, 1.9), PAL.fan, -2.3, 0.004, 1.5);
      /* the door the plan may not use */
      var DOOR = V(0.6, 0, 0.95), bar = add(scene, box(0.1, 0.44, 1.28), PAL.verm, DOOR.x, 0.22, DOOR.z); add(scene, box(0.16, 0.16, 0.2), PAL.ink, DOOR.x, 0.26, DOOR.z);
      var START = V(-3.2, 0, 1.9), route = new T.CatmullRomCurve3([START.clone(), V(-1.7, 0, 1.55), V(-0.5, 0, 1.0), V(0.02, 0, 0.95)], false, 'catmullrom', 0.5);
      flat(scene, new T.RingGeometry(0.7, 0.78, 48), PAL.ink, START.x, 0.006, START.z);
      var okD = dashes(route, 16, 0.02, PAL.ink, 0.06), mk = marker(0.02, 0.95, 1.2);
      /* the plan: five steps on a spindle beside the house */
      var cards = [], CX = -5.5, CZ = 0.6;
      add(scene, cyl(0.5, 0.56, 0.08, 6), PAL.tint, CX, 0.04, CZ); strut(scene, V(CX, 0.08, CZ), V(CX, 2.75, CZ), 0.022, PAL.ink, 6); ball(scene, V(CX, 2.78, CZ), 0.06, PAL.ink);
      for (i = 0; i < 5; i++) { var c = add(scene, box(1.25, 0.07, 0.8), PAL.paper, CX, 2.35 - i * 0.46, CZ); c.rotation.y = 0.25 + (i % 2 ? 0.07 : -0.05); cards.push(c); }
      return {
        LOOP: LOOP, INTRO: 2.8, grid: 16, robots: [rb.g], cam: { az: -0.42, el: 0.8, R: 24, y: 0.3, fx: 0.06, fz: 0.06, fit: 1.4, tx: -0.7 },
        start: function () { placeOn(rb, RS, route, 0.001, 0, follow); },
        pose: function (time, st, t) {
          var dr = ease(seg(t, 1.8, 6.4)), u = 0.001 + dr * 0.998, p = placeOn(rb, RS, route, u, time, follow), fade = 1 - ease(seg(t, 10.6, 11.3)), failed = t >= 6.4 && t < 10.6;
          showDashes(okD, seg(t, 0.4, 1.8), fade);
          var step = t < 1.8 ? -1 : Math.min(3, Math.floor(dr * 3.999));
          cards.forEach(function (c, j) { paint(c, j < step ? PAL.tint : j === step ? (failed && j === 3 ? PAL.verm : PAL.ochre) : PAL.paper); c.position.x = CX + (j === step ? 0.22 : 0); });
          showMarker(mk, pop(seg(t, 6.4, 6.9)) * fade, time);
          bar.scale.x = failed ? 1 + 0.5 * (0.5 + 0.5 * Math.sin(time * 6)) : 1;
          return { phase: t < 1.8 ? 0 : t < 6.4 ? 1 : 2, x: p.x * 0.5, z: p.z * 0.5 };
        },
        anchors: function () { return {}; }
      };
    };

    /* ---------------- path: one route, and a post for each stop along it ---------------- */
    SCENES.path = function () {
      var RS = 0.66, rb = buildRobot(RS), LOOP = 13, i; scene.add(rb.g);
      var follow = new T.Group(); scene.add(follow); flat(follow, new T.CircleGeometry(1.1 * RS, 32), PAL.shadow, 0.18, 0.004, 0.14);
      var pts = [[-4.6, 1.3], [-3.1, -0.5], [-1.5, 0.9], [0, -0.4], [1.5, 0.8], [2.9, -0.6], [4.5, 0.3]].map(function (p) { return V(p[0], 0, p[1]); });
      var route = new T.CatmullRomCurve3(pts, false, 'catmullrom', 0.5), okD = dashes(route, 44, 0.022, PAL.ink, 0.06), posts = [];
      flat(scene, new T.RingGeometry(0.7, 0.78, 48), PAL.ink, pts[0].x, 0.006, pts[0].z);
      var rings = pad(pts[6], 0.85, PAL.ink, PAL.ochre), flag = pennant(pts[6].x + 0.9, pts[6].z - 0.7, 1.7);
      for (i = 0; i < 7; i++) {
        var u = 0.06 + i / 6 * 0.84, p = route.getPointAt(u), tn = route.getTangentAt(u), x = p.x - tn.z * 0.75, z = p.z + tn.x * 0.75, h = 0.8 + i * 0.13;
        add(scene, cyl(0.13, 0.16, 0.06, 14), PAL.tint, x, 0.03, z); strut(scene, V(x, 0.06, z), V(x, h, z), 0.026, PAL.paper, 8); add(scene, cyl(0.07, 0.07, 0.05, 12), PAL.ink, x, h * 0.55, z);
        posts.push({ u: u, b: ball(scene, V(x, h + 0.08, z), 0.11, PAL.paper) });
      }
      return {
        LOOP: LOOP, INTRO: 2.8, grid: 16, robots: [rb.g], cam: { az: 0.3, el: 0.55, R: 23, y: 0.5, fx: 0.1, fz: 0.1, fit: 1.4 },
        start: function () { placeOn(rb, RS, route, 0.001, 0, follow); },
        pose: function (time, st, t) {
          var u = 0.001 + ease(seg(t, 1.6, 10.6)) * 0.998, p = placeOn(rb, RS, route, u, time, follow), fade = 1 - ease(seg(t, 12.2, 12.9));
          showDashes(okD, seg(t, 0.2, 1.6), fade);
          posts.forEach(function (q) { paint(q.b, u > q.u && t < 12.2 ? PAL.ochre : PAL.paper); });
          var g = seg(t, 10.6, 12.2), pulse = g > 0 && g < 1 ? Math.sin(g * Math.PI * 3) * 0.12 : 0; rings[0].scale.setScalar(1 + pulse); rings[1].scale.setScalar(1 - pulse * 0.8);
          flag.rotation.y = -0.5 + Math.sin(time * 2.2) * 0.18;
          return { phase: 0, x: p.x, z: p.z };
        },
        anchors: function () { return {}; }
      };
    };

    /* ---------------- the robots on the About page: one model each, on a slow turntable ---------------- */
    function plinth(r) { add(scene, cyl(r, r + 0.08, 0.1, 40), PAL.tint, 0, 0.05, 0); add(scene, cyl(r - 0.12, r - 0.12, 0.03, 40), PAL.paper, 0, 0.115, 0); flat(scene, new T.CircleGeometry(r + 0.5, 40), PAL.shadow, 0.3, 0.004, 0.24); }
    function turn(build, R, y) {
      return function () {
        var g = new T.Group(); g.position.y = 0.13; scene.add(g); var out = build(g) || {};
        return { LOOP: 12, INTRO: 2.4, grid: 7, robots: out.robots || [], cam: { az: 0.6, el: 0.42, R: R, y: y, fx: 0, fz: 0, fit: 0.9, spin: 0.32 }, start: function () {}, pose: function (time) { if (out.step) out.step(time); return { phase: 0, x: 0, z: 0 }; }, anchors: function () { return {}; } };
      };
    }
    SCENES.jd = turn(function (g) {
      plinth(0.95);
      var arms = [];
      [-1, 1].forEach(function (s) {
        add(g, box(0.34, 0.1, 0.52), PAL.ink, s * 0.24, 0.05, 0.05);
        add(g, box(0.2, 0.44, 0.22), PAL.paper, s * 0.24, 0.34, 0); var k = add(g, cyl(0.12, 0.12, 0.26, 16), PAL.tint, s * 0.24, 0.6, 0); k.rotation.z = Math.PI / 2;
        add(g, box(0.2, 0.42, 0.22), PAL.paper, s * 0.24, 0.86, 0); var h = add(g, cyl(0.12, 0.12, 0.26, 16), PAL.tint, s * 0.24, 1.1, 0); h.rotation.z = Math.PI / 2;
        var sh = add(g, cyl(0.13, 0.13, 0.18, 16), PAL.tint, s * 0.52, 1.86, 0); sh.rotation.z = Math.PI / 2;
        var arm = new T.Group(); arm.position.set(s * 0.66, 1.86, 0); g.add(arm); arms.push(arm);
        add(arm, box(0.17, 0.42, 0.19), PAL.paper, 0, -0.24, 0); var e = add(arm, cyl(0.1, 0.1, 0.22, 14), PAL.tint, 0, -0.5, 0); e.rotation.z = Math.PI / 2;
        add(arm, box(0.15, 0.36, 0.17), PAL.paper, 0, -0.72, 0); add(arm, box(0.05, 0.16, 0.14), PAL.ink, -0.06, -0.97, 0); add(arm, box(0.05, 0.16, 0.14), PAL.ink, 0.06, -0.97, 0);
      });
      add(g, box(0.72, 0.2, 0.32), PAL.tint, 0, 1.24, 0); add(g, box(0.84, 0.68, 0.42), PAL.paper, 0, 1.68, 0); add(g, box(0.44, 0.32, 0.03), PAL.ochre, 0, 1.72, 0.225);
      for (var i = 0; i < 4; i++) add(g, cyl(0.03, 0.03, 0.03, 8), PAL.ink, (i % 2 ? 0.3 : -0.3), 1.44 + (i > 1 ? 0.5 : 0), 0.22).rotation.x = Math.PI / 2;
      add(g, cyl(0.09, 0.11, 0.1, 14), PAL.tint, 0, 2.07, 0);
      var head = new T.Group(); head.position.y = 2.32; g.add(head);
      add(head, box(0.5, 0.38, 0.4), PAL.paper); [-0.12, 0.12].forEach(function (x) { var eye = add(head, cyl(0.07, 0.07, 0.04, 16), PAL.ink, x, 0.02, 0.21); eye.rotation.x = Math.PI / 2; });
      [-1, 1].forEach(function (s) { var ear = add(head, cyl(0.08, 0.08, 0.06, 14), PAL.ochre, s * 0.28, 0, 0); ear.rotation.z = Math.PI / 2; });
      strut(head, V(0.14, 0.19, -0.05), V(0.2, 0.5, -0.08), 0.012, PAL.ink, 6); ball(head, V(0.2, 0.52, -0.08), 0.04, PAL.verm);
      return { step: function (t) { arms[0].rotation.x = Math.sin(t * 1.3) * 0.35; arms[1].rotation.z = 0.5 + 0.5 * Math.sin(t * 1.3) * 1.1; head.rotation.y = Math.sin(t * 0.8) * 0.4; } };
    }, 9.4, 1.42);
    SCENES.go1 = turn(function (g) {
      plinth(1.3);
      add(g, box(1.5, 0.3, 0.5), PAL.paper, 0, 0.95, 0); add(g, box(1.1, 0.05, 0.36), PAL.ink, 0, 1.125, 0); add(g, box(0.5, 0.1, 0.3), PAL.ochre, -0.2, 1.2, 0);
      add(g, box(0.34, 0.3, 0.44), PAL.tint, 0.9, 0.98, 0); [-0.1, 0.1].forEach(function (z) { var l = add(g, cyl(0.06, 0.06, 0.05, 14), PAL.ink, 1.08, 1.0, z); l.rotation.z = Math.PI / 2; });
      var legs = [];
      [[0.55, 0.33], [0.55, -0.33], [-0.55, 0.33], [-0.55, -0.33]].forEach(function (c, i) {
        var hip = add(g, cyl(0.13, 0.13, 0.16, 16), PAL.tint, c[0], 0.9, c[1] * 1.15); hip.rotation.x = Math.PI / 2;
        var L = new T.Group(); L.position.set(c[0], 0.9, c[1] * 1.35); g.add(L); legs.push(L);
        strut(L, V(0, 0, 0), V(-0.2, -0.45, 0), 0.075, PAL.paper, 10); ball(L, V(-0.2, -0.45, 0), 0.085, PAL.tint); strut(L, V(-0.2, -0.45, 0), V(0.02, -0.86, 0), 0.05, PAL.ink, 8); ball(L, V(0.02, -0.86, 0), 0.07, PAL.ink);
      });
      strut(g, V(-0.75, 1.0, 0), V(-0.95, 1.25, 0), 0.02, PAL.ink, 6); ball(g, V(-0.95, 1.27, 0), 0.04, PAL.verm);
      return { step: function (t) { legs.forEach(function (L, i) { L.rotation.z = Math.sin(t * 2.4 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.16; }); } };
    }, 7.6, 0.75);
    SCENES.base = turn(function (g) { plinth(1.4); var rb = buildRobot(1.0); g.add(rb.g); return { robots: [rb.g], step: function (t) { rb.head.rotation.y = -t * 2.6; rb.crown.forEach(function (b, i) { b.scale.setScalar(1 + 0.06 * Math.sin(t * 3 + i)); }); } }; }, 8.8, 1.0);
    SCENES.camnode = turn(function (g) {
      plinth(0.9);
      strut(g, V(0, 0, 0), V(0, 0.75, 0), 0.05, PAL.ink, 10); add(g, cyl(0.3, 0.36, 0.06, 20), PAL.tint, 0, 0.03, 0); add(g, cyl(0.1, 0.1, 0.1, 14), PAL.tint, 0, 0.78, 0);
      var n = new T.Group(); n.position.y = 1.2; g.add(n);
      add(n, box(1.1, 0.7, 0.5), PAL.paper); add(n, box(1.14, 0.06, 0.54), PAL.ink, 0, 0.38, 0); add(n, box(0.8, 0.44, 0.03), PAL.tint, 0, -0.02, 0.265);
      var lens = add(n, cyl(0.2, 0.2, 0.24, 24), PAL.tint, -0.2, 0, 0.38); lens.rotation.x = Math.PI / 2;
      for (var i = 0; i < 3; i++) { var r = add(n, new T.TorusGeometry(0.205, 0.024, 8, 26), PAL.ink, -0.2, 0, 0.32 + i * 0.07); }
      var gl = add(n, cyl(0.13, 0.13, 0.03, 20), PAL.ochre, -0.2, 0, 0.51); gl.rotation.x = Math.PI / 2;
      var led = add(n, cyl(0.045, 0.045, 0.04, 12), PAL.verm, 0.3, 0.12, 0.285); led.rotation.x = Math.PI / 2; led.userData.live = true;
      for (i = 0; i < 5; i++) add(n, box(0.035, 0.1, 0.035), PAL.ink, 0.16 + i * 0.07, -0.14, 0.29);
      add(n, box(0.5, 0.04, 0.34), PAL.ochre, 0.2, 0.43, 0); add(n, box(0.16, 0.06, 0.16), PAL.ink, 0.12, 0.47, 0.02); add(n, box(0.1, 0.05, 0.2), PAL.tint, 0.34, 0.47, -0.02);
      strut(n, V(-0.42, 0.41, -0.12), V(-0.42, 1.25, -0.12), 0.022, PAL.ink, 8); add(n, cyl(0.04, 0.04, 0.1, 10), PAL.ochre, -0.42, 0.46, -0.12); ball(n, V(-0.42, 1.28, -0.12), 0.045, PAL.ink);
      return { step: function (t) { led.scale.setScalar(0.8 + 0.5 * (Math.sin(t * 5) > 0.3 ? 1 : 0)); n.rotation.y = Math.sin(t * 0.5) * 0.25; } };
    }, 7.4, 1.05);

    var def = (SCENES[opt.scene] || SCENES.hero)(), LOOP = def.LOOP, INTRO = opt.intro === 0 ? 0 : def.INTRO;

    /* ---------------- the paper's grid ---------------- */
    var gridMats = [];
    (function () {
      function lines(step, ext, alpha) {
        var pts = [], n = Math.round(ext / step);
        for (var k = -n; k <= n; k++) { pts.push(k * step, 0, -ext, k * step, 0, ext, -ext, 0, k * step, ext, 0, k * step); }
        var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
        var gm = new T.LineBasicMaterial({ color: opt.ink || 0x1f2a44, transparent: true, opacity: alpha }); gridMats.push(gm); gridScene.add(new T.LineSegments(geo, gm));
      }
      lines(0.5, def.grid, 0.085); lines(2, def.grid, 0.2);
    })();

    /* ---------------- the opening: every part floats into place ---------------- */
    var parts = [], introDone = INTRO === 0, F = INTRO / 4.6;
    (function () {
      def.start(); scene.updateMatrixWorld(true);
      var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return (seed & 0xffff) / 0xffff; }
      var wp = new T.Vector3(), xs = [];
      scene.traverse(function (m) { if (m.isMesh && !m.userData.story) { m.getWorldPosition(wp); xs.push(wp.x); } });
      var xmin = Math.min.apply(null, xs), xspan = Math.max(1, Math.max.apply(null, xs) - xmin);
      scene.traverse(function (m) {
        if (!m.isMesh || m.userData.story) return;
        m.getWorldPosition(wp);
        var palv = Math.round(m.material.uniforms.uPal.value * 16), decal = palv >= 6, lying = Math.abs(m.rotation.x + Math.PI / 2) < 1e-6;
        var home = null, o = m; while (o) { if (def.robots.indexOf(o) >= 0) home = o; o = o.parent; }
        var d, dur = 0.95, from = new T.Vector3(), spin = 0, c = !home && !decal && !lying && def.classify ? def.classify(wp, rnd) : null;
        if (decal) { d = 2.9 + rnd() * 0.5; dur = 0.6; }
        else if (home) {
          var dx = wp.x - home.position.x, dz = wp.z - home.position.z, L = Math.sqrt(dx * dx + dz * dz), a = L > 0.05 ? Math.atan2(dz, dx) : rnd() * 6.283, R = (1.1 + rnd() * 1.0) * home.scale.x / 1.18, top = 2.3 * home.scale.x / 1.18;
          d = 0.25 + Math.min(wp.y, top) / top * 2.2 + rnd() * 0.25;
          from.set(Math.cos(a) * R, -wp.y + 0.06, Math.sin(a) * R); spin = (rnd() - 0.5) * 3;
        }
        else if (lying) { d = 0.5 + rnd() * 0.9; dur = 0.8; }
        else if (c) { d = c.d; dur = c.dur; from.set(c.from[0], c.from[1], c.from[2]); }
        else { d = 0.6 + (wp.x - xmin) / xspan * 1.3 + rnd() * 0.3; from.set(0, 2.0 + rnd() * 1.2, 0); spin = (rnd() - 0.5) * 2; }
        /* the offset is chosen in the world, then expressed in the part's own parent */
        var target = m.parent.worldToLocal(wp.clone().add(from)).sub(m.position);
        parts.push({ m: m, home: m.position.clone(), q: m.quaternion.clone(), s: m.scale.clone(), from: target, d: d * F, dur: dur * F, spin: spin, live: !!m.userData.live, keepRot: !!m.userData.keepRot });
      });
    })();
    var qSpin = new T.Quaternion();
    function assemble(time) {
      if (introDone) return;
      var done = time >= INTRO;
      for (var i = 0; i < parts.length; i++) {
        var P = parts[i], m = P.m, x = done ? 1 : seg(time, P.d, P.d + P.dur), e = 1 - Math.pow(1 - x, 3), g = Math.min(1, x * 3.2), gs = g * g * (3 - 2 * g);
        m.visible = x > 0;
        m.position.copy(P.home).addScaledVector(P.from, 1 - e);
        if (P.live) m.scale.multiplyScalar(tiny(gs)); else m.scale.copy(P.s).multiplyScalar(tiny(gs));
        if (!P.keepRot) { if (P.spin && x < 1) m.quaternion.copy(P.q).multiply(qSpin.setFromAxisAngle(UP, P.spin * (1 - e))); else m.quaternion.copy(P.q); }
      }
      if (done) introDone = true;
    }
    /* once built, a drawing can be pulled a little way apart again: each part back along the way it came */
    var boom = { v: 0, t: 0 };
    function explode() {
      if (!introDone) return; var was = boom.v; boom.v += (boom.t - boom.v) * 0.1; if (Math.abs(boom.t - boom.v) < 0.003) boom.v = boom.t; if (boom.v === 0 && was === 0) return;
      var k = boom.v * boom.v * (3 - 2 * boom.v);
      /* each part moves out from the middle and up, the higher ones further, like an exploded drawing */
      for (var i = 0; i < parts.length; i++) { var P = parts[i]; if (P.live) continue; if (!P.ex) { var h = P.home, flatLen = Math.sqrt(h.x * h.x + h.z * h.z); P.ex = new T.Vector3(h.x, 0, h.z); if (flatLen > 0.001) P.ex.setLength(Math.min(flatLen, 1.4) * 0.42); P.ex.y = 0.1 + 0.55 * Math.min(Math.max(h.y, 0), 1.6); } P.m.position.copy(P.home).addScaledVector(P.ex, k); }
    }

    /* ---------------- the drawing pass ---------------- */
    var rt = new T.WebGLRenderTarget(4, 4, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, format: T.RGBAFormat, depthBuffer: true });
    var hiDpr = Math.min(opt.dpr || window.devicePixelRatio || 1, 1.5) >= 1.4;
    var comp = new T.ShaderMaterial({
      uniforms: {
        tG: { value: rt.texture }, uRes: { value: new T.Vector2(1, 1) }, uT: { value: 1 }, uT2: { value: 1.6 }, uL: { value: new T.Vector3() }, uDpr: { value: 1 },
        cInk: { value: hex(opt.ink || 0x1f2a44) }, cPaperL: { value: hex(0xfdfbf5) }, cPaperD: { value: hex(0xc3cbe0) },
        cOchL: { value: hex(0xf2c14e) }, cOchD: { value: hex(0xd29a22) }, cVerL: { value: hex(0xd9502a) }, cVerD: { value: hex(0xa52c0b) },
        cInkL: { value: hex(0x3d4a78) }, cTintL: { value: hex(0xd3daeb) }, cTintD: { value: hex(0x8f9cc2) },
        cShd: { value: hex(opt.ink || 0x1f2a44) }, cInkD: { value: hex(opt.ink || 0x1f2a44) }
      },
      vertexShader: CV, fragmentShader: compFrag(hiDpr ? 2 : 4), depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true
    });
    /* ---------------- two palettes: ink on paper by day, pale line on a dark desk by night ---------------- */
    var UN = ['cInk', 'cPaperL', 'cPaperD', 'cOchL', 'cOchD', 'cVerL', 'cVerD', 'cInkL', 'cInkD', 'cTintL', 'cTintD', 'cShd'];
    var DAY = [0x1f2a44, 0xfdfbf5, 0xc3cbe0, 0xf2c14e, 0xd29a22, 0xd9502a, 0xa52c0b, 0x3d4a78, 0x1f2a44, 0xd3daeb, 0x8f9cc2, 0x1f2a44];
    var NIGHT = [0xdfe5f4, 0x2c3856, 0x1a2338, 0xf2c14e, 0xc9982e, 0xff6b3d, 0xc9431b, 0x93a1c8, 0x6877a3, 0x3d4b74, 0x263151, 0x04060c];
    function night() { return !opt.ink && document.documentElement.getAttribute('data-mode') === 'dark'; }
    function palette() { var P = night() ? NIGHT : DAY; UN.forEach(function (k, i) { comp.uniforms[k].value.copy(hex(opt.ink && (k === 'cInk' || k === 'cShd' || k === 'cInkD') ? opt.ink : P[i])); }); gridMats.forEach(function (m) { m.color.set(opt.ink || P[0]); }); }
    palette();
    if (window.MutationObserver) new MutationObserver(function () { palette(); if (self.resize) self.resize(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
    var quadScene = new T.Scene(), quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quadScene.add(new T.Mesh(new T.PlaneGeometry(2, 2), comp));
    var LIGHT = V(-0.55, 0.78, 0.5).normalize();

    var W = 0, H = 0, dpr = 1;
    function resize() {
      var w = canvas.clientWidth || 800, h = canvas.clientHeight || 500;
      if (w === W && h === H) return; W = w; H = h;
      dpr = Math.min(opt.dpr || window.devicePixelRatio || 1, 1.5);
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
      var ss = hiDpr ? 1.34 : 2;
      rt.setSize(Math.round(w * dpr * ss), Math.round(h * dpr * ss));
      comp.uniforms.uRes.value.set(w * dpr, h * dpr); comp.uniforms.uDpr.value = dpr;
      var thin = w < 620 ? 0.8 : 1;
      comp.uniforms.uT.value = 0.85 * dpr * thin; comp.uniforms.uT2.value = 1.5 * dpr * thin;
      cam.aspect = w / h;
      /* screenX slides the whole picture sideways on the canvas, as a fraction of its width, without changing the view */
      if (opt.screenX) cam.setViewOffset(w, h, -opt.screenX * w, 0, w, h); else cam.clearViewOffset();
      cam.updateProjectionMatrix();
    }

    /* ---------------- time: the opening once, then the story on a loop ---------------- */
    var pointer = { x: 0, y: 0, sx: 0, sy: 0 }, state = { phase: -1 }, orbit = { az: 0, el: 0, taz: 0, tel: 0 }, lift = { v: 0, t: 0 }, progress = 0;
    function pose(time) {
      var st = Math.max(0, time - INTRO), t = ((st % LOOP) + LOOP) % LOOP;
      var r = def.pose(time, st, t), C = def.cam;
      state.intro = time < INTRO - 0.3; state.phase = state.intro ? -1 : r.phase; state.t = t;
      assemble(time);
      explode();
      /* camera: a slow sway, a lean towards the pointer, and it keeps the robot in frame */
      pointer.sx += (pointer.x - pointer.sx) * 0.06; pointer.sy += (pointer.y - pointer.sy) * 0.06;
      orbit.az += (orbit.taz - orbit.az) * 0.16; orbit.el += (orbit.tel - orbit.el) * 0.16; lift.v += (lift.t - lift.v) * 0.12;
      var swing = 1 - ease(seg(time, 0, INTRO + 1.2)), az = C.az + (C.spin ? time * C.spin : Math.sin(st * 0.21) * 0.1) + swing * 0.28 + pointer.sx * 0.22 + orbit.az + lift.v * 0.3, el = Math.min(1.45, C.el - pointer.sy * 0.07 + orbit.el + lift.v * 0.62);
      var fit = Math.max(1, C.fit / cam.aspect), R = (opt.distance || C.R) * fit * (1 - swing * 0.07) * (1 + lift.v * 0.08);
      var tx = r.x * C.fx + (C.tx || 0) + (opt.shiftX || 0) / fit, tz = r.z * C.fz + (C.tz || 0) + (opt.shiftZ || 0);
      cam.position.set(tx + Math.sin(az) * Math.cos(el) * R, C.y + Math.sin(el) * R, tz + Math.cos(az) * Math.cos(el) * R);
      cam.lookAt(tx, C.y, tz);
      return state;
    }
    function draw() {
      resize();
      cam.updateMatrixWorld();
      comp.uniforms.uL.value.copy(LIGHT).transformDirection(cam.matrixWorldInverse);
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
      renderer.setRenderTarget(null); renderer.clear(); renderer.render(gridScene, cam); renderer.render(quadScene, quadCam);
    }
    this.project = function (v) { var q = v.clone().project(cam); return { x: (q.x * 0.5 + 0.5) * W, y: (-q.y * 0.5 + 0.5) * H }; };
    this.anchors = function () { return def.anchors(); };
    this.renderAt = function (time) { var s = pose(time); draw(); if (opt.onFrame) opt.onFrame(s, self); return s; };
    var raf = 0, last = 0, clock = opt.startAt || 0, running = false, still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    function frame(now) { if (!running) return; if (opt.scrub && !introDone) { var goal = Math.min(1, progress) * INTRO; clock += (goal - clock) * 0.14; if (progress >= 1 && INTRO - clock < 0.03) clock = INTRO; } else if (last) clock += Math.min(0.1, (now - last) / 1000); last = now; self.renderAt(clock); raf = requestAnimationFrame(frame); }
    /* start and stop keep the clock, so a scene scrolled away picks up where it was */
    this.start = function () { if (still && still.matches) { self.renderAt((opt.stillAt || LOOP * 0.62) + INTRO); return; } if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); };
    this.stop = function () { running = false; cancelAnimationFrame(raf); };
    this.setExplode = function (k) { boom.t = Math.max(0, Math.min(1, k)); };
    this.setPointer = function (x, y) { pointer.x = x; pointer.y = y; };
    /* turned by hand: an angle added to the camera's own, with the tilt kept above the floor */
    this.turn = function (daz, del) { orbit.taz += daz; orbit.tel = Math.max(-0.3, Math.min(0.55, orbit.tel + del)); };
    /* 0 to 1: the camera rises towards a plan view, as the page scrolls on */
    this.setLift = function (u) { lift.t = Math.max(0, Math.min(1, u)); };
    /* 0 to 1: how far the opening has got, when the page's scroll drives it (opt.scrub) */
    this.setProgress = function (u) { progress = u; };
    /* a click on the floor: where the ray from the camera meets it is handed to the scene */
    var ray = new T.Raycaster(), ndc = new T.Vector2(), floor = new T.Plane(UP, 0), hitPt = new T.Vector3();
    this.tap = function (cx, cy) {
      if (!def.tap || !running || !introDone) return null;
      var b = canvas.getBoundingClientRect(); ndc.set((cx - b.left) / b.width * 2 - 1, -((cy - b.top) / b.height * 2 - 1));
      cam.updateMatrixWorld(); ray.setFromCamera(ndc, cam); if (!ray.ray.intersectPlane(floor, hitPt)) return null;
      var st = Math.max(0, clock - INTRO), t = ((st % LOOP) + LOOP) % LOOP, r = def.tap(hitPt, t, clock);
      if (r && r.jump != null) clock += r.jump - t;
      return r;
    };
    this.setScreenX = function (f) { opt.screenX = f; W = 0; };
    this.resize = function () { W = 0; if (!running) self.renderAt(clock || ((opt.stillAt || LOOP * 0.62) + INTRO)); };
    if (still && still.addEventListener) still.addEventListener('change', function () { self.stop(); self.start(); });
    this.loop = LOOP; this.intro = INTRO;
  }
  window.InkScene = InkScene;
})();
