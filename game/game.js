// Driver Yevlax: səhnə, idarəetmə və oyun dövrü. Fizika physics.js-də, xəritə map.js-dədir.
// Dünya: x şərq, y şimal (metr). Three.js-də (x, hündürlük, -y).
(async function () {
  "use strict";
  const $ = id => document.getElementById(id), M = window.YEVLAX, P = window.CarPhysics, { clamp } = P;
  const V = "three@0.180.0/build/three.module.min.js";
  let T;
  try { T = await import("https://cdn.jsdelivr.net/npm/" + V); }
  catch { try { T = await import("https://unpkg.com/" + V); } catch { $("go").textContent = "3D kitabxana yüklənmədi. İnterneti yoxlayın"; return; } }

  const touch = matchMedia("(pointer:coarse)").matches;
  if (touch) document.body.classList.add("touch");
  const VIEW = touch ? 620 : 1000;
  const rnd = (seed => () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646)(66);
  const pick = a => a[rnd() * a.length | 0];
  const dec = a => { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) o.push([(x += a[i]) / 10, (y += a[i + 1]) / 10]); return o; };

  // ---------------------------------------------------------------- səhnə
  let ren;
  try { ren = new T.WebGLRenderer({ canvas: $("view"), antialias: !touch || devicePixelRatio < 2, powerPreference: "high-performance" }); }
  catch { $("go").textContent = "Bu cihazda 3D (WebGL) açılmadı"; return; }
  ren.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
  ren.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(62, 1, 0.12, 6000);
  scene.fog = new T.Fog(0xcfd8da, VIEW * 0.35, VIEW);
  const hemi = new T.HemisphereLight(0xcfe3f5, 0xa8946a, 1.5), sun = new T.DirectionalLight(0xffeccb, 2.7);
  sun.castShadow = true; sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 260 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);
  const SUN = new T.Vector3(-0.55, 0.62, 0.56);

  function canvas(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return c; }
  function tex(w, h, draw, rep = true) {
    const t = new T.CanvasTexture(canvas(w, h, draw));
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    if (rep) t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }
  const noise = (base, amp, spots) => tex(256, 256, (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const v = base + (rnd() - .5) * amp; im.data.set([v, v, v, 255], i * 4); }
    g.putImageData(im, 0, 0);
    for (let i = 0; i < spots; i++) { g.fillStyle = `rgba(${rnd() < .5 ? "0,0,0" : "255,255,255"},${rnd() * .07})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 30, 4 + rnd() * 18, rnd() * 3, 0, 7); g.fill(); }
  });

  // Səma: üfüqdə alçaq dağ xətti
  const sky = night => tex(1024, 512, (g, w, h) => {
    const k = g.createLinearGradient(0, 0, 0, h / 2);
    (night ? [[0, "#050a18"], [.7, "#101d38"], [1, "#26324a"]] : [[0, "#3f79b8"], [.6, "#93bbd9"], [1, "#d6dcd9"]]).forEach(s => k.addColorStop(...s));
    g.fillStyle = k; g.fillRect(0, 0, w, h);
    if (night) for (let i = 0; i < 380; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * .8})`; g.fillRect(rnd() * w, rnd() * h * .44, 1.2, 1.2); }
    else for (let i = 0; i < 26; i++) {
      const x = 60 + rnd() * (w - 120), y = h * (.24 + rnd() * .18);
      for (let j = 0; j < 9; j++) { g.fillStyle = "rgba(255,255,255,.09)"; g.beginPath(); g.ellipse(x + (rnd() - .5) * 80, y + (rnd() - .5) * 7, 14 + rnd() * 26, 3 + rnd() * 5, 0, 0, 7); g.fill(); }
    }
    for (let l = 0; l < 2; l++) {
      g.fillStyle = night ? ["#1a2740", "#141e33"][l] : ["#b4c5d2", "#a3b6c3"][l]; g.beginPath(); g.moveTo(0, h / 2 + 4);
      for (let x = 0; x <= w; x += 4) { const a = x / w * 6.2832; g.lineTo(x, h / 2 - 2 - (l ? 5 : 11) * Math.abs(Math.sin(a * 3 + l) * .6 + Math.sin(a * 11 + 2 * l) * .3 + Math.sin(a * 29) * .12)); }
      g.lineTo(w, h / 2 + 4); g.fill();
    }
  }, false);
  const skyDay = sky(false), skyNight = sky(true);
  const dome = new T.Mesh(new T.SphereGeometry(4000, 40, 24), new T.MeshBasicMaterial({ map: skyDay, side: T.BackSide, fog: false, depthWrite: false, depthTest: false, toneMapped: false }));
  dome.renderOrder = -100; dome.frustumCulled = false; scene.add(dome);

  // ---------------------------------------------------------------- yer: qat-qat, dərinlik yoxlamasız (titrəmə olmur)
  function flat(order, color, map, scale = 6, extra = {}) {
    const m = new T.MeshLambertMaterial({ color, map: map || null, side: T.DoubleSide, depthTest: false, depthWrite: false, ...extra });
    return { pos: [], idx: [], tri(a, b, c) { const n = this.pos.length / 3; for (const p of [a, b, c]) this.pos.push(p[0], 0, -p[1]); this.idx.push(n, n + 1, n + 2); },
      quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); },
      poly(rings) {
        const [o, ...hs] = rings.map(r => dec(r).map(p => new T.Vector2(...p))), all = [o, ...hs].flat(), n = this.pos.length / 3;
        for (const p of all) this.pos.push(p.x, 0, -p.y);
        for (const f of T.ShapeUtils.triangulateShape(o, hs)) this.idx.push(n + f[0], n + f[1], n + f[2]);
      },
      ribbon(pts, w, off = 0) {
        for (let i = 1; i < pts.length; i++) {
          const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, p = off + w / 2, q = off - w / 2;
          this.quad([a[0] + nx * p, a[1] + ny * p], [a[0] + nx * q, a[1] + ny * q], [b[0] + nx * q, b[1] + ny * q], [b[0] + nx * p, b[1] + ny * p]);
        }
      },
      done() {
        const g = new T.BufferGeometry(), n = this.pos.length / 3, nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) { nor[i * 3 + 1] = 1; uv[i * 2] = this.pos[i * 3] / scale; uv[i * 2 + 1] = this.pos[i * 3 + 2] / scale; }
        g.setAttribute("position", new T.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new T.BufferAttribute(nor, 3)); g.setAttribute("uv", new T.BufferAttribute(uv, 2)); g.setIndex(this.idx);
        const mesh = new T.Mesh(g, m); mesh.renderOrder = order; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); return mesh;
      } };
  }
  const nGrass = noise(214, 60, 60), nTar = noise(205, 70, 50), nWalk = tex(128, 128, g => {
    g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 205 + rnd() * 45 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); }
  });
  const tick = () => new Promise(r => setTimeout(r));
  const say = t => { $("go").textContent = t; return tick(); };
  await say("Yollar çəkilir…");
  const base = flat(-60, 0xb9a77c, nGrass, 9); base.quad([-9000, -9000], [9000, -9000], [9000, 9000], [-9000, 9000]); base.done();
  for (const [order, key, color, map, s] of [[-55, "fields", 0xa3a55e, nGrass, 14], [-54, "green", 0x7d9a4c, nGrass, 7], [-50, "water", 0x5d8179, nGrass, 30], [-46, "walk", 0xc3b9a6, nWalk, 2], [-45, "dirt", 0xa8936a, nTar, 5], [-40, "paved", 0x5d5f63, nTar, 5]]) {
    const f = flat(order, color, map, s); M[key].forEach(p => f.poly(p)); f.done();
  }
  const roads = M.roads.map(r => ({ n: r[0], c: r[1], w: r[2], b: r[3], p: dec(r[4]) }));
  const rails = M.rails.map(dec);
  const bal = flat(-42, 0x8a8175, nTar, 3), stl = flat(-30, 0x9a9aa0);
  for (const r of rails) { bal.ribbon(r, 3.2); stl.ribbon(r, .13, .76); stl.ribbon(r, .13, -.76); }
  bal.done(); stl.done();
  const paint = flat(-35, 0xe9e6da);
  const along = (pts, on, gap, fn) => { // qırıq xətt
    let d = 0, draw = true, left = on;
    for (let i = 1; i < pts.length; i++) {
      let [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = 0;
      while (l - t > 1e-3) { const s = Math.min(left, l - t), q = k => [a[0] + (b[0] - a[0]) * k / l, a[1] + (b[1] - a[1]) * k / l]; if (draw) fn([q(t), q(t + s)]); t += s; left -= s; if (left < 1e-3) { draw = !draw; left = draw ? on : gap; } }
    }
  };
  for (const [w, e] of M.marks) { const p = dec(e); along(p, 3, 5, s => paint.ribbon(s, .14)); if (w >= 11) { paint.ribbon(p, .12, w / 2 - .45); paint.ribbon(p, .12, -w / 2 + .45); } }
  for (const [x, y, a, w] of M.zebras) for (let o = -w / 2 + .9; o < w / 2 - .4; o += 1) {
    const c = Math.cos(a), s = Math.sin(a), X = x / 10, Y = y / 10, q = (u, v) => [X + c * u - s * v, Y + s * u + c * v];
    paint.quad(q(0, o), q(3, o), q(3, o + .5), q(0, o + .5));
  }
  paint.done();

  // ---------------------------------------------------------------- toqquşma və yol axtarışı üçün tor
  const grid = new Map(), HC = 20, rgrid = new Map(), RC = 40;
  const put = (g, c, x0, y0, x1, y1, k, v) => { for (let i = Math.floor(Math.min(x0, x1) / c); i <= Math.floor(Math.max(x0, x1) / c); i++) for (let j = Math.floor(Math.min(y0, y1) / c); j <= Math.floor(Math.max(y0, y1) / c); j++) { const id = i * 100003 + j; let e = g.get(id); if (!e) g.set(id, e = { s: [], p: [] }); e[k].push(v); } };
  const wall = (a, b) => put(grid, HC, a[0], a[1], b[0], b[1], "s", [a[0], a[1], b[0], b[1]]);
  const post = (x, y, r) => put(grid, HC, x - r, y - r, x + r, y + r, "p", [x, y, r]);
  function near(x, y) { const s = new Set(), p = new Set(); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const e = grid.get((Math.floor((x + i * 3) / HC)) * 100003 + Math.floor((y + j * 3) / HC)); if (e) { e.s.forEach(v => s.add(v)); e.p.forEach(v => p.add(v)); } } return [s, p]; }
  for (const r of roads) for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i]; put(rgrid, RC, a[0], a[1], b[0], b[1], "s", [a[0], a[1], b[0], b[1], r]); }
  function road(x, y, R = 1, ok = () => true) {
    let best = null, bd = 1e9; const cx = Math.floor(x / RC), cy = Math.floor(y / RC);
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const e = rgrid.get((cx + i) * 100003 + cy + j); if (e) for (const s of e.s) {
      if (!ok(s[4])) continue;
      const dx = s[2] - s[0], dy = s[3] - s[1], t = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), qx = s[0] + dx * t, qy = s[1] + dy * t, d = Math.hypot(x - qx, y - qy) - s[4].w / 2;
      if (d < bd) { bd = d; best = { d, x: qx, y: qy, h: Math.atan2(dy, dx), r: s[4] }; } } }
    return best;
  }
  const waters = M.water.map(p => { const q = dec(p[0]); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; q.forEach(v => { a = Math.min(a, v[0]); b = Math.min(b, v[1]); c = Math.max(c, v[0]); d = Math.max(d, v[1]); }); return { q, a, b, c, d }; });
  const wet = (x, y) => waters.some(w => { if (x < w.a || x > w.c || y < w.b || y > w.d) return false; let k = false; for (let i = 0, j = w.q.length - 1; i < w.q.length; j = i++) { const [a, b] = w.q[i], [c, d] = w.q[j]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) k = !k; } return k; });

  // ---------------------------------------------------------------- binalar
  await say("Binalar tikilir…");
  const facade = (kind, lit) => tex(512, 512, (g, w) => {
    const c = w / 4; g.fillStyle = lit ? "#000" : kind === 2 ? "#e6e6e6" : "#f4f1ea"; g.fillRect(0, 0, w, w);
    if (!lit) {
      g.strokeStyle = kind === 0 ? "rgba(120,95,60,.22)" : "rgba(60,60,60,.18)"; g.lineWidth = 1; // daş hörgü
      if (kind === 0) for (let y = 0; y < w; y += 9) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (y / 9 % 2) * 11; x < w; x += 22) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 9); g.stroke(); } }
      if (kind === 1) for (let i = 0; i <= 4; i++) { g.fillStyle = "rgba(70,60,50,.28)"; g.fillRect(0, i * c - 2, w, 4); }
      if (kind === 2) for (let x = 0; x < w; x += 12) { g.fillStyle = "rgba(0,0,0,.08)"; g.fillRect(x, 0, 5, w); }
    }
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const X = x * c, Y = y * c, on = rnd() < .38;
      const win = (a, b, ww, hh) => {
        if (lit) { if (on) { g.fillStyle = pick(["#ffd58a", "#ffe6b0", "#ffc56b"]); g.fillRect(X + a, Y + b, ww, hh); } return; }
        g.fillStyle = "#fffdf6"; g.fillRect(X + a - 5, Y + b - 5, ww + 10, hh + 10);
        const k = g.createLinearGradient(0, Y + b, 0, Y + b + hh); k.addColorStop(0, "#5f7c93"); k.addColorStop(1, "#2c3d4c"); g.fillStyle = k; g.fillRect(X + a, Y + b, ww, hh);
        g.fillStyle = "#fffdf6"; g.fillRect(X + a + ww / 2 - 2, Y + b, 4, hh); if (rnd() < .4) { g.fillStyle = "rgba(255,250,235,.55)"; g.fillRect(X + a, Y + b, ww * (.2 + rnd() * .25), hh); }
      };
      if (kind === 0) win(38, 34, 52, 58);
      else if (kind === 2) { if (y % 2 === 0) win(16, 26, 96, 34); }
      else if (x % 2) { win(26, 30, 76, 56); if (!lit) { g.fillStyle = pick(["#c9b691", "#9fb0b8", "#d9cdb4", "#b98f6d"]); g.fillRect(X + 12, Y + 80, 104, 40); g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(X + 12, Y + 116, 104, 5); } }
      else win(36, 32, 56, 60);
    }
  });
  const night = { on: false }, wallMat = [0, 1, 2].map(k => new T.MeshLambertMaterial({ map: facade(k, false), vertexColors: true, emissiveMap: facade(k, true), emissive: 0x000000 }));
  const plainMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const CH = 260, chunks = new Map(), col = new T.Color();
  function chunk(x, y) { const i = Math.floor(x / CH), j = Math.floor(y / CH), id = i * 1009 + j; let c = chunks.get(id); if (!c) chunks.set(id, c = { x: (i + .5) * CH, y: (j + .5) * CH, b: [0, 1, 2, 3].map(() => ({ p: [], n: [], u: [], c: [], i: [] })), o: [] }); return c; }
  function face(b, pts, nor, color, uv) { const n = b.p.length / 3; col.set(color); pts.forEach((p, k) => { b.p.push(p[0], p[2], -p[1]); b.n.push(nor[0], nor[2], -nor[1]); b.c.push(col.r, col.g, col.b); b.u.push(...(uv ? uv[k] : [0, 0])); }); for (let k = 2; k < pts.length; k++) b.i.push(n, n + k - 1, n + k); }
  const STONE = ["#ead9b5", "#e2cda3", "#f0e4c8", "#d9c49c", "#efe6d6", "#d8b98f", "#e6d8c2"], ROOF = ["#8d959b", "#7b858d", "#8c4a3a", "#74402f", "#5a7a63", "#a3a8a8", "#6b7c8f", "#9b5a44"], GATE = ["#2f5d7c", "#3b6b4a", "#6b3b2a", "#4a4a4f", "#24446b"];
  for (const [kind, h10, e] of M.builds) {
    const p = dec(e), h = h10 / 10, n = p.length; let cx = 0, cy = 0; p.forEach(v => { cx += v[0] / n; cy += v[1] / n; });
    const c = chunk(cx, cy), tone = kind === 2 ? pick(["#d3d0c8", "#c4ccd0", "#d8cdb6", "#b9c4c0"]) : kind === 1 ? pick(["#ece0c6", "#e3d2b0", "#dcd6ca", "#e8d3b8"]) : pick(STONE);
    const fl = Math.max(1, Math.round(h / 3.2)), u0 = rnd() * 4 | 0, v0 = rnd() * 4 | 0, step = kind === 2 ? 5 : 3.4;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < .05) continue;
      wall(a, b); const k = l < 1.8 ? 0.12 : Math.max(1, Math.round(l / step));
      face(c.b[kind], [[...a, 0], [...b, 0], [...b, h], [...a, h]], [dy / l, -dx / l, 0], tone, [[u0 / 4, v0 / 4], [(u0 + k) / 4, v0 / 4], [(u0 + k) / 4, (v0 + fl) / 4], [u0 / 4, (v0 + fl) / 4]]);
    }
    const rc = pick(ROOF), R = c.b[3];
    if (kind === 0 && n === 4) { // çardaq: dörd yamaclı dam
      const L = i => Math.hypot(p[(i + 1) % 4][0] - p[i][0], p[(i + 1) % 4][1] - p[i][1]), s = L(0) + L(2) >= L(1) + L(3) ? 0 : 1, q = [0, 1, 2, 3].map(i => p[(i + s) % 4]);
      const o = q.map(v => { const d = Math.hypot(v[0] - cx, v[1] - cy) || 1, k = 1 + .5 / d; return [cx + (v[0] - cx) * k, cy + (v[1] - cy) * k, h - .12]; });
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m1 = mid(q[1], q[2]), m2 = mid(q[3], q[0]), wd = Math.min(L(1), L(3), L(0), L(2)), len = Math.hypot(m1[0] - m2[0], m1[1] - m2[1]) || 1, t = Math.min(.48, wd * .5 / len), z = h + Math.min(2.4, wd * .24);
      const r1 = [m1[0] + (m2[0] - m1[0]) * t, m1[1] + (m2[1] - m1[1]) * t, z], r2 = [m2[0] + (m1[0] - m2[0]) * t, m2[1] + (m1[1] - m2[1]) * t, z];
      for (const f of [[o[0], o[1], r1, r2], [o[1], o[2], r1], [o[2], o[3], r2, r1], [o[3], o[0], r2]]) {
        const u = new T.Vector3(f[1][0] - f[0][0], f[1][1] - f[0][1], f[1][2] - f[0][2]), w = new T.Vector3(f[2][0] - f[0][0], f[2][1] - f[0][1], f[2][2] - f[0][2]).crossVectors(u, new T.Vector3(f[2][0] - f[0][0], f[2][1] - f[0][1], f[2][2] - f[0][2])).normalize();
        face(R, f, [w.x, w.y, w.z], rc);
      }
    } else {
      const v = p.map(q => new T.Vector2(...q)), n0 = R.p.length / 3; col.set(kind === 0 ? rc : kind === 1 ? "#8f8a80" : pick(["#9aa3a8", "#8b9298", "#a59d90"]));
      const z = h - (kind === 1 ? .5 : 0); p.forEach(q => { R.p.push(q[0], z, -q[1]); R.n.push(0, 1, 0); R.u.push(0, 0); R.c.push(col.r, col.g, col.b); });
      T.ShapeUtils.triangulateShape(v, []).forEach(f => R.i.push(n0 + f[0], n0 + f[1], n0 + f[2]));
    }
  }
  // Həyət hasarları və darvazalar
  for (const e of M.fences) {
    const p = dec(e), tone = pick(STONE); let d = rnd() * 9;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .1) continue; wall(a, b);
      const q = t => [a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l], nor = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0]; let t = 0;
      while (t < l - .01) {
        const gate = d % 15 < 3, s = Math.min(l - t, (gate ? 3 : 15) - d % 15 + .001), z = gate ? 2.2 : 1.9, A = q(t), B = q(t + s), c = chunk(...A).b[3];
        face(c, [[...A, 0], [...B, 0], [...B, z], [...A, z]], nor, gate ? GATE[(d / 15 + i | 0) % GATE.length] : tone); t += s; d += s;
      }
    }
  }
  for (const r of roads) if (r.b) for (let i = 1; i < r.p.length; i++) { // Kür körpülərinin məhəccəri
    const a = r.p[i - 1], b = r.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(l / 12)), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    for (let j = 0; j < k; j++) for (const s of [1, -1]) {
      const o = s * (r.w / 2 + .25), q = t => [a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + ny * o], A = q(j / k), B = q((j + 1) / k); if (!wet((A[0] + B[0]) / 2, (A[1] + B[1]) / 2)) continue;
      wall(A, B); for (const [z0, z1] of [[.15, .4], [.75, 1]]) face(chunk(...A).b[3], [[...A, z0], [...B, z0], [...B, z1], [...A, z1]], [nx, ny, 0], "#d9dde0");
    }
  }
  for (const c of chunks.values()) c.b.forEach((b, k) => {
    if (!b.i.length) return; const g = new T.BufferGeometry();
    for (const [n, a, s] of [["position", b.p, 3], ["normal", b.n, 3], ["uv", b.u, 2], ["color", b.c, 3]]) g.setAttribute(n, new T.Float32BufferAttribute(a, s));
    g.setIndex(b.i); const m = new T.Mesh(g, k < 3 ? wallMat[k] : plainMat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); c.o.push(m); c.b[k] = null;
  });

  // ---------------------------------------------------------------- ağaclar və işıq dirəkləri
  await say("Ağaclar əkilir…");
  function merge(list) { const p = [], n = [], c = []; for (const [g, color, y, sx = 1, sy = 1] of list) { const q = g.index ? g.toNonIndexed() : g; q.scale(sx, sy, sx); q.translate(0, y, 0); q.computeVertexNormals(); const a = q.attributes.position.array, m = q.attributes.normal.array; col.set(color); for (let i = 0; i < a.length; i += 3) { p.push(a[i], a[i + 1], a[i + 2]); n.push(m[i], m[i + 1], m[i + 2]); const k = .82 + .3 * (Math.sin(i * 12.9) * .5 + .5); c.push(col.r * k, col.g * k, col.b * k); } } const o = new T.BufferGeometry(); o.setAttribute("position", new T.Float32BufferAttribute(p, 3)); o.setAttribute("normal", new T.Float32BufferAttribute(n, 3)); o.setAttribute("color", new T.Float32BufferAttribute(c, 3)); return o; }
  const trunk = h => [new T.CylinderGeometry(.13, .2, h, 5), "#6e5a43", h / 2];
  const treeGeo = [
    merge([trunk(2.4), [new T.IcosahedronGeometry(1.9, 1), "#5f8038", 4, 1, .95], [new T.IcosahedronGeometry(1.2, 1), "#6f9142", 5.2]]),
    merge([trunk(1.4), [new T.ConeGeometry(1.7, 3.4, 8), "#3f6238", 3], [new T.ConeGeometry(1.2, 2.8, 8), "#486d3d", 4.9]]),
    merge([trunk(1.8), [new T.IcosahedronGeometry(1, 1), "#6d8c3f", 5.6, 1.05, 4.2]]),
  ];
  const plain = new T.MeshLambertMaterial({ vertexColors: true }), inst = [new Map(), new Map(), new Map()], CC = 420;
  const bucket = (m, x, y) => { const id = Math.floor(x / CC) * 1009 + Math.floor(y / CC); let a = m.get(id); if (!a) m.set(id, a = []); return a; };
  for (const [x, y] of dec(M.trees)) { const k = rnd() < .62 ? 0 : rnd() < .6 ? 1 : 2; bucket(inst[k], x, y).push([x, y, rnd() * 6.28, .75 + rnd() * .55]); post(x, y, .22); }
  const mtx = new T.Matrix4(), qt = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), groups = [];
  function place(geo, mat, list, shadow) {
    const m = new T.InstancedMesh(geo, mat, list.length); let sx = 0, sy = 0;
    list.forEach(([x, y, a, s], i) => { m.setMatrixAt(i, mtx.compose(new T.Vector3(x, 0, -y), qt.setFromAxisAngle(UP, a), new T.Vector3(s, s, s))); sx += x; sy += y; });
    m.castShadow = shadow; scene.add(m); groups.push({ x: sx / list.length, y: sy / list.length, m });
  }
  inst.forEach((m, k) => m.forEach(l => place(treeGeo[k], plain, l, true)));
  const lampGeo = (() => { const arm = new T.BoxGeometry(1.7, .07, .07); arm.translate(.8, 0, 0); return merge([[new T.CylinderGeometry(.06, .1, 7, 6), "#8c9296", 3.5], [arm, "#8c9296", 6.95]]); })();
  const headGeo = new T.BoxGeometry(.7, .1, .24); headGeo.translate(1.7, 6.9, 0);
  const headMat = new T.MeshBasicMaterial({ color: 0xb9bdbf }), lampB = new Map();
  for (const [x, y, a] of M.lamps) { bucket(lampB, x / 10, y / 10).push([x / 10, y / 10, a, 1]); post(x / 10, y / 10, .12); }
  lampB.forEach(l => { place(lampGeo, plain, l, true); place(headGeo, headMat, l, false); });
  const glowTex = tex(128, 128, g => { const k = g.createRadialGradient(64, 64, 0, 64, 64, 64); k.addColorStop(0, "rgba(255,205,130,.75)"); k.addColorStop(.5, "rgba(255,190,110,.28)"); k.addColorStop(1, "rgba(255,180,90,0)"); g.fillStyle = k; g.fillRect(0, 0, 128, 128); }, false);
  const pool = new T.InstancedMesh(new T.PlaneGeometry(19, 19).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: glowTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: -2 }), M.lamps.length);
  M.lamps.forEach(([x, y, a], i) => pool.setMatrixAt(i, mtx.makeTranslation(x / 10 + Math.cos(a) * 1.7, .02, -y / 10 - Math.sin(a) * 1.7))); pool.visible = false; pool.renderOrder = 1; scene.add(pool);

  // Tanınan yerlərin yazıları
  const labels = M.places.map(([t, x, y]) => {
    let w = 0; const c = canvas(512, 96, (g, W, H) => { g.font = '600 44px "Roboto Condensed",Arial'; w = Math.min(500, g.measureText(t).width + 40); g.fillStyle = "#12468f"; g.strokeStyle = "#fff"; g.lineWidth = 5; g.beginPath(); g.roundRect((W - w) / 2, 8, w, H - 16, 12); g.fill(); g.stroke(); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, W / 2, H / 2 + 2, 460); });
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: tx, fog: false, toneMapped: false, depthTest: false })); s.position.set(x, 17, -y); s.scale.set(26, 4.9, 1); s.renderOrder = 5; scene.add(s); return { x, y, s };
  });

  // ---------------------------------------------------------------- maşın
  const COLORS = ["#f2f0e8", "#a11f1f", "#1f4f86", "#d9b04a", "#3f6b4a", "#26282b"];
  const paintMat = new T.MeshPhongMaterial({ color: COLORS[0], shininess: 80, specular: 0x666666 }), black = new T.MeshLambertMaterial({ color: 0x17181a }), chrome = new T.MeshPhongMaterial({ color: 0xc9ced2, shininess: 120, specular: 0xffffff }), glass = new T.MeshPhongMaterial({ color: 0x1d2b36, shininess: 140, specular: 0xaaccee });
  const headL = new T.MeshBasicMaterial({ color: 0xe8ecec }), tailL = new T.MeshBasicMaterial({ color: 0x7a1512 }), revL = new T.MeshBasicMaterial({ color: 0x999999 });
  const car3 = new T.Group(), body = new T.Group(); car3.add(body); scene.add(car3);
  const box = (w, h, d, x, y, z, m, par = body) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
  { // gövdənin yan profili
    const s = new T.Shape(); [[-2.0, .36], [-2.04, .62], [-1.98, .9], [-1.15, .95], [.72, .95], [1.9, .87], [2.02, .8], [2.02, .4], [1.86, .3], [1.63, .3]].forEach((q, i) => i ? s.lineTo(...q) : s.moveTo(...q));
    s.absarc(1.22, .3, .38, 0, Math.PI, false); s.lineTo(-.82, .3); s.absarc(-1.2, .3, .38, 0, Math.PI, false); s.lineTo(-1.85, .3); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelSize: .04, bevelThickness: .05, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -.75);
    const m = new T.Mesh(g, paintMat); m.castShadow = true; body.add(m);
    const b = [[.72, .95, .73], [-1.2, .95, .73], [-.86, 1.4, .6], [.18, 1.4, .6]], v = []; // şüşə kabinə
    const F = (...q) => { for (const k of [0, 1, 2, 0, 2, 3]) v.push(...q[k]); }, L = b.map(q => [q[0], q[1], -q[2]]), R = b;
    F(L[0], L[1], L[2], L[3]); F(R[1], R[0], R[3], R[2]); F(R[0], L[0], L[3], R[3]); F(L[1], R[1], R[2], L[2]);
    const cg = new T.BufferGeometry(); cg.setAttribute("position", new T.Float32BufferAttribute(v, 3)); cg.computeVertexNormals(); const cm = new T.Mesh(cg, glass); cm.castShadow = true; body.add(cm);
    box(1.08, .05, 1.24, -.34, 1.42, 0, paintMat);
    const bar = (a, c, w) => { const A = new T.Vector3(...a), C = new T.Vector3(...c), o = box(w, A.distanceTo(C), .05, 0, 0, 0, paintMat); o.position.copy(A).add(C).multiplyScalar(.5); o.quaternion.setFromUnitVectors(UP, C.sub(A).normalize()); };
    for (const z of [1, -1]) { bar([.72, .95, .735 * z], [.18, 1.41, .605 * z], .05); bar([-.36, .95, .735 * z], [-.36, 1.41, .605 * z], .06); bar([-1.2, .95, .735 * z], [-.86, 1.41, .605 * z], .13); box(.16, .1, .07, .55, 1.0, .84 * z, black); box(3.0, .03, .02, 0, .62, .805 * z, chrome); box(.14, .03, .03, -.12, .8, .81 * z, chrome); box(.14, .03, .03, -.95, .8, .81 * z, chrome); }
    box(.12, .11, 1.62, 2.07, .47, 0, chrome); box(.12, .11, 1.62, -2.08, .47, 0, chrome);
    box(.05, .22, 1.0, 2.05, .69, 0, black); for (let i = 0; i < 5; i++) box(.02, .015, .98, 2.08, .61 + i * .04, 0, chrome);
    for (const z of [.6, -.6]) { box(.05, .2, .26, 2.05, .69, z, headL); box(.05, .16, .34, -2.07, .72, z * .98, tailL); }
    box(.05, .06, .2, -2.075, .6, .32, revL);
    const pl = tex(256, 56, g => { g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 56); g.strokeStyle = "#111"; g.lineWidth = 4; g.strokeRect(3, 3, 250, 50); g.fillStyle = "#111"; g.font = "700 40px Arial"; g.textAlign = "center"; g.fillText("YEVLAX", 128, 43); }, false);
    for (const s of [1, -1]) { const o = new T.Mesh(new T.PlaneGeometry(.52, .11), new T.MeshLambertMaterial({ map: pl })); o.position.set(s > 0 ? 2.14 : -2.15, .47, 0); o.rotation.y = s * Math.PI / 2; body.add(o); }
  }
  // Salon
  const inside = new T.Group(); body.add(inside); inside.visible = false;
  const trim = new T.MeshLambertMaterial({ color: 0x2b2c30 }); box(1.98, .02, 1.6, -.25, 1.0, 0, trim, inside); box(.3, .12, 1.4, .56, 1.0, 0, trim, inside); box(.02, .09, .34, .405, 1.0, -.36, new T.MeshBasicMaterial({ color: 0x20303d }), inside);
  const sw = new T.Group(); sw.position.set(.27, 1.0, -.36); sw.rotation.order = "ZYX"; sw.rotation.z = .38; inside.add(sw);
  const swr = new T.Group(); swr.rotation.y = Math.PI / 2; sw.add(swr); const rim = new T.Group(); swr.add(rim);
  rim.add(new T.Mesh(new T.TorusGeometry(.18, .014, 8, 28), black)); box(.35, .025, .015, 0, 0, 0, black, rim); box(.025, .18, .015, 0, -.09, 0, black, rim);
  const wheels = [[1.22, .7], [1.22, -.7], [-1.2, .7], [-1.2, -.7]].map(([x, z]) => {
    const g = new T.Group(), s = new T.Group(); g.position.set(x, .3, z); g.add(s); car3.add(g);
    const ty = new T.Mesh(new T.CylinderGeometry(.3, .3, .19, 20).rotateX(Math.PI / 2), black), rm = new T.Mesh(new T.CylinderGeometry(.18, .18, .2, 14).rotateX(Math.PI / 2), chrome); ty.castShadow = true; s.add(ty, rm);
    for (let i = 0; i < 4; i++) { const h = new T.Mesh(new T.BoxGeometry(.06, .06, .205), black); h.position.set(Math.cos(i * 1.571) * .11, Math.sin(i * 1.571) * .11, 0); s.add(h); }
    return { g, s, front: x > 0 };
  });
  const lamp = new T.SpotLight(0xfff0cf, 0, 85, .5, .55, 1.1); lamp.position.set(1.9, .8, 0); lamp.target.position.set(16, -.4, 0); body.add(lamp, lamp.target);

  // Təkər izləri
  const SK = 700, skG = new T.BufferGeometry(), skP = new Float32Array(SK * 18); let skN = 0, skLast = [null, null];
  skG.setAttribute("position", new T.BufferAttribute(skP, 3).setUsage(T.DynamicDrawUsage));
  const skM = new T.Mesh(skG, new T.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: .45, depthTest: false, depthWrite: false, side: T.DoubleSide })); skM.frustumCulled = false; scene.add(skM);
  skM.material.transparent = true; skM.renderOrder = -1;

  // ---------------------------------------------------------------- vəziyyət və düymələr
  const start = [["Heydər Əliyev küç.", -95, -420, 1.4], ["Vağzal", 248, 1040, -1.7], ["Nizami küç.", 900, 420, 0], ["Kür körpüsü", 1480, -1630, 0], ["Bakı küç.", -900, -1000, 0], ["Aeroport yolu", 1000, 1560, 0]];
  let car, last, mode = 0, playing = false, spot = 0, sound = true, lastSafe, wetT = 0, toastT = 0;
  const isMain = r => ["trunk", "primary", "secondary", "tertiary"].includes(r.c);
  function spawn(x, y, h, ok = isMain) {
    const q = road(x, y, 6, ok) || road(x, y, 40) || { x: 0, y: 0, h: 0, r: { w: 6 } }; let a = q.h; if (Math.cos(a - h) < 0) a += Math.PI;
    const off = -q.r.w / 4, man = car && car.manual; // sağ zolaq
    car = P.create(q.x - Math.sin(a) * off, q.y + Math.cos(a) * off, a); car.manual = !!man; last = { ...car }; lastSafe = [car.x, car.y, a]; skLast = [null, null]; camPos = null;
  }
  let camPos = null;
  const toast = t => { $("toast").textContent = t; $("toast").classList.add("on"); toastT = 2.4; };
  const reset = () => { spawn(car.x, car.y, car.h, r => r.c !== "track" && r.c !== "service"); };
  const setNight = v => {
    night.on = v; $("bNight").setAttribute("aria-pressed", v); dome.material.map = v ? skyNight : skyDay;
    scene.fog.color.set(v ? 0x1b263b : 0xd0d8d8); hemi.intensity = v ? .8 : 1.5; hemi.color.set(v ? 0x8fa8d8 : 0xcfe3f5); hemi.groundColor.set(v ? 0x2a2a33 : 0xa8946a); sun.intensity = v ? .28 : 2.7; sun.color.set(v ? 0x9db7ff : 0xffeccb);
    wallMat.forEach(m => m.emissive.set(v ? 0xffffff : 0)); headMat.color.set(v ? 0xffe2a8 : 0xb9bdbf); pool.visible = v; lamp.intensity = v ? 160 : 0; headL.color.set(v ? 0xffffff : 0xd9dddd);
  };
  const setMan = v => { car.manual = v; if (v && car.gear < 1) car.gear = 1; $("bGear").setAttribute("aria-pressed", v); $("shift").classList.toggle("on", v); toast(v ? "Mexanika: Q və E, ya da − və + düymələri" : "Avtomat ötürücü"); };
  const shift = d => { if (!car.manual) return; const g = clamp(car.gear + d, -1, 5); if (g === -1 && car.vx > 1.5) return toast("Əvvəlcə dayanın"); if (g !== car.gear) { car.gear = g; car.shiftT = .22; } };
  const camNext = () => { mode = (mode + 1) % 3; camPos = null; inside.visible = mode === 1; toast(["Arxadan görünüş", "Salondan görünüş", "Kapotdan görünüş"][mode]); };
  const menu = v => { playing = !v; $("menu").hidden = !v; $("hud").hidden = v; if (v) { audio(0, 0); $("go").textContent = "Davam et"; if (mode === 1) inside.visible = false; } else inside.visible = mode === 1; };
  const picks = (el, list, fn, cur) => { el.innerHTML = list.map((t, i) => `<button data-i="${i}" aria-pressed="${i === cur}"${t[0] === "#" ? ` style="background:${t};--c:${t}" aria-label="Rəng ${i + 1}"` : ""}>${t[0] === "#" ? "" : t}</button>`).join(""); el.onclick = e => { const b = e.target.closest("button"); if (!b) return; [...el.children].forEach(c => c.setAttribute("aria-pressed", c === b)); fn(+b.dataset.i); }; };
  picks($("spots"), start.map(s => s[0]), i => { spot = i; spawn(...start[i].slice(1)); $("go").textContent = "Sür"; }, 0);
  picks($("cols"), COLORS, i => paintMat.color.set(COLORS[i]), 0);
  spawn(...start[0].slice(1));
  $("go").onclick = () => { menu(false); audioStart(); };
  $("bCam").onclick = camNext; $("bNight").onclick = () => setNight(!night.on); $("bGear").onclick = () => setMan(!car.manual); $("bReset").onclick = reset; $("bMenu").onclick = () => menu(true);
  $("bSnd").onclick = () => { sound = !sound; $("bSnd").setAttribute("aria-pressed", sound); };
  $("sUp").onclick = () => shift(1); $("sDn").onclick = () => shift(-1);

  // ---------------------------------------------------------------- giriş
  const key = {}, tp = { gas: 0, brk: 0, hand: 0, steer: 0 }, inp = { throttle: 0, brake: 0, steer: 0, hand: false };
  addEventListener("keydown", e => {
    if (!playing) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; key[e.code] = 1;
    ({ KeyC: camNext, KeyN: () => setNight(!night.on), KeyG: () => setMan(!car.manual), KeyR: reset, KeyE: () => shift(1), KeyQ: () => shift(-1), Escape: () => menu(true) })[e.code]?.();
  });
  addEventListener("keyup", e => { key[e.code] = 0; }); addEventListener("blur", () => { for (const k in key) key[k] = 0; tp.gas = tp.brk = tp.hand = tp.steer = 0; });
  document.addEventListener("contextmenu", e => e.preventDefault());
  for (const id of ["gas", "brk", "hand"]) { const b = $(id), s = v => e => { e.preventDefault(); if (v) b.setPointerCapture(e.pointerId); tp[id] = v; b.classList.toggle("on", !!v); }; b.addEventListener("pointerdown", s(1)); for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(n, s(0)); }
  { // barmaqla sükan: mərkəz ətrafında fırlatma
    const w = $("wheel"); let a0 = 0, rot = 0, on = false; const ang = e => { const r = w.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
    w.addEventListener("pointerdown", e => { e.preventDefault(); w.setPointerCapture(e.pointerId); a0 = ang(e); rot = -tp.steer * 1.9; on = true; });
    w.addEventListener("pointermove", e => { if (!on) return; const a = ang(e); let d = a - a0; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; a0 = a; rot = clamp(rot + d, -1.9, 1.9); tp.steer = -rot / 1.9; });
    for (const n of ["pointerup", "pointercancel"]) w.addEventListener(n, () => { on = false; tp.steer = 0; });
  }
  function input(dt) {
    const k = (...c) => c.some(x => key[x]) ? 1 : 0; let g = Math.max(k("KeyW", "ArrowUp"), tp.gas), b = Math.max(k("KeyS", "ArrowDown"), tp.brk), s = k("KeyA", "ArrowLeft") - k("KeyD", "ArrowRight") || tp.steer, h = k("Space") || tp.hand;
    const p = navigator.getGamepads?.()[0]; if (p) { g = Math.max(g, p.buttons[7]?.value || 0); b = Math.max(b, p.buttons[6]?.value || 0); if (Math.abs(p.axes[0]) > .08) s = -p.axes[0]; h = h || p.buttons[0]?.pressed; }
    const go = (v, t, r) => v + clamp(t - v, -r * dt, r * dt); inp.throttle = go(inp.throttle, g, g ? 3.5 : 8); inp.brake = go(inp.brake, b, b ? 4 : 10); inp.steer = s; inp.hand = !!h;
  }

  // ---------------------------------------------------------------- səs
  let ac, eng, sq, hit;
  function audioStart() {
    if (ac) { ac.resume(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination);
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500; const g = ac.createGain(); g.gain.value = 0; lp.connect(g).connect(out);
    const os = [[1, "sawtooth", .5], [.5, "square", .35], [2.01, "sawtooth", .16]].map(([m, t, v]) => { const o = ac.createOscillator(), q = ac.createGain(); o.type = t; q.gain.value = v; o.connect(q).connect(lp); o.start(); return [o, m]; }); eng = { os, g, lp };
    const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = (f, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = buf; s.loop = true; b.type = "bandpass"; b.frequency.value = f; b.Q.value = q; v.gain.value = 0; s.connect(b).connect(v).connect(out); s.start(); return v; }; sq = [n(950, 7), n(260, .6)]; hit = n(130, 1);
  }
  function audio(on, off) {
    if (!eng) return; const t = ac.currentTime, v = on && sound ? 1 : 0, f = car.rpm / 30; eng.os.forEach(([o, m]) => o.frequency.setTargetAtTime(f * m, t, .03));
    eng.lp.frequency.setTargetAtTime(260 + car.rpm * .16 + inp.throttle * 700, t, .05); eng.g.gain.setTargetAtTime(v * (.13 + inp.throttle * .16), t, .05);
    sq[0].gain.setTargetAtTime(v * (off ? 0 : car.skid * .5), t, .04); sq[1].gain.setTargetAtTime(v * Math.min(.32, Math.abs(car.vx) * .006 + (off ? Math.min(.2, Math.abs(car.vx) * .02) : 0)), t, .08);
  }
  const bang = v => { if (hit && sound) { const t = ac.currentTime; hit.gain.cancelScheduledValues(t); hit.gain.setValueAtTime(Math.min(3, v * .4), t); hit.gain.exponentialRampToValueAtTime(.001, t + .3); hit.gain.setValueAtTime(0, t + .31); } };

  // ---------------------------------------------------------------- kiçik xəritə və cihazlar paneli
  const MS = .4, [bx0, by0, bx1, by1] = M.bounds, big = canvas((bx1 - bx0) * MS, (by1 - by0) * MS, (g, w, h) => {
    const X = x => (x - bx0) * MS, Y = y => (by1 - y) * MS; g.fillStyle = "#d8cba6"; g.fillRect(0, 0, w, h);
    const area = (l, c) => { g.fillStyle = c; for (const p of l) { g.beginPath(); dec(p[0]).forEach((q, i) => g[i ? "lineTo" : "moveTo"](X(q[0]), Y(q[1]))); g.fill(); } }; area(M.green, "#a9bf80"); area(M.water, "#7fb0cf");
    const line = (p, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.lineJoin = g.lineCap = "round"; g.beginPath(); p.forEach((q, i) => g[i ? "lineTo" : "moveTo"](X(q[0]), Y(q[1]))); g.stroke(); };
    rails.forEach(p => line(p, "#7a6f86", 1.4)); roads.forEach(r => !isMain(r) && line(r.p, r.c === "track" ? "#c2b288" : "#fff", 3)); roads.forEach(r => isMain(r) && line(r.p, r.c === "trunk" || r.c === "primary" ? "#f0a93b" : "#f7dd7a", 6));
    g.fillStyle = "#c9302c"; M.places.forEach(p => { g.beginPath(); g.arc(X(p[1]), Y(p[2]), 6, 0, 7); g.fill(); });
  }), mg = $("map").getContext("2d");
  function drawMap() {
    const z = 1.25; mg.save(); mg.fillStyle = "#d8cba6"; mg.fillRect(0, 0, 264, 264); mg.translate(132, 150); mg.rotate(car.h - Math.PI / 2); mg.scale(z, z); mg.drawImage(big, -(car.x - bx0) * MS, -(by1 - car.y) * MS); mg.restore();
    mg.fillStyle = "#12468f"; mg.strokeStyle = "#fff"; mg.lineWidth = 3; mg.beginPath(); mg.moveTo(132, 132); mg.lineTo(144, 164); mg.lineTo(132, 157); mg.lineTo(120, 164); mg.closePath(); mg.fill(); mg.stroke();
  }
  const pol = (d, r) => { const a = (d - 90) * Math.PI / 180; return [92 + Math.cos(a) * r, 90 + Math.sin(a) * r]; }, DEG = v => -120 + v / 180 * 240;
  $("ticks").innerHTML = Array.from({ length: 19 }, (_, i) => { const d = DEG(i * 10), [a, b] = pol(d, 73), [c, e] = pol(d, i % 2 ? 68 : 63), [x, y] = pol(d, 53); return `<path d="M${a} ${b}L${c} ${e}" stroke="#fff" stroke-width="${i % 2 ? 1.2 : 2.4}"/>` + (i % 4 || !i ? "" : `<text x="${x}" y="${y + 4}" text-anchor="middle" fill="#fff" font-size="13">${i * 10}</text>`); }).join("");
  let uiT = 0, gr = null;
  function ui() {
    const v = Math.hypot(car.vx, car.vy) * 3.6, r = Math.min(1, car.rpm / 6500); $("needle").setAttribute("transform", `rotate(${DEG(Math.min(180, v))} 92 90)`); $("spd").textContent = Math.round(v); $("gear").textContent = car.gear < 0 ? "R" : car.gear || "N";
    const e = -120 + r * 240, [a, b] = pol(-120, 79), [c, d] = pol(e, 79); $("rev").setAttribute("d", `M${a} ${b}A79 79 0 ${e > 60 ? 1 : 0} 1 ${c} ${d}`); $("rev").setAttribute("stroke", r > .88 ? "#ff4b3e" : "#ffb13d");
    const n = gr && gr.d < 6 ? gr.r.n || (gr.r.c === "track" ? "Torpaq yol" : "Adsız küçə") : "Yoldan kənar"; if ($("street").textContent !== n) $("street").textContent = n;
    $("wrot").setAttribute("transform", `rotate(${-(touch ? tp.steer : inp.steer) * 109})`); drawMap();
  }

  // ---------------------------------------------------------------- oyun dövrü
  const DT = 1 / 240; let acc = 0, prev = performance.now(), menuA = 0, frame = 0;
  function sim() {
    if (frame++ % 12 === 0 || !gr) gr = road(car.x, car.y, 1) || road(car.x, car.y, 3);
    const on = gr && Math.hypot(car.x - gr.x, car.y - gr.y) < 30 && gr.d < .3, dirt = on && gr.r.c === "track";
    P.step(car, inp, on ? dirt ? { mu: .7, roll: .03 } : { mu: .95, roll: .014 } : { mu: .58, roll: .075 }, DT);
    const [s, p] = near(car.x, car.y), hv = s.size || p.size ? P.collide(car, s, p) : 0; if (hv > 1.2) bang(hv); car.off = !on;
    car.x = clamp(car.x, bx0 + 15, bx1 - 15); car.y = clamp(car.y, by0 + 15, by1 - 15);
  }
  const lerp = (a, b, t) => a + (b - a) * t, look = new T.Vector3(), fwd = new T.Vector3(), tmp = new T.Vector3();
  function skids() {
    const on = car.skid > .25 && !car.off; for (const [i, z] of [[0, .7], [1, -.7]]) {
      const c = Math.cos(car.h), s = Math.sin(car.h), x = car.x - c * 1.2 - s * z, y = car.y - s * 1.2 + c * z, q = [x - s * .08, y + c * .08, x + s * .08, y - c * .08], l = skLast[i];
      if (!on) { skLast[i] = null; continue; } if (l && Math.hypot(l[0] - q[0], l[1] - q[1]) < .25) continue;
      if (l) { const o = (skN++ % SK) * 18; [[l[0], l[1]], [l[2], l[3]], [q[2], q[3]], [l[0], l[1]], [q[2], q[3]], [q[0], q[1]]].forEach((v, k) => { skP[o + k * 3] = v[0]; skP[o + k * 3 + 1] = 0; skP[o + k * 3 + 2] = -v[1]; }); skG.attributes.position.needsUpdate = true; } skLast[i] = q;
    }
  }
  function draw(a, dt) {
    const x = lerp(last.x, car.x, a), y = lerp(last.y, car.y, a), h = lerp(last.h, car.h, a); car3.position.set(x, 0, -y); car3.rotation.y = h; body.rotation.set(car.roll, 0, car.pitch);
    for (const w of wheels) { w.g.rotation.y = w.front ? car.steer : 0; w.s.rotation.z = -car.spin; } rim.rotation.z = car.steer * 5;
    tailL.color.set(inp.brake > .1 && car.gear > 0 || car.gear < 0 && inp.throttle > .1 ? 0xff2a1c : night.on ? 0xa01a14 : 0x7a1512); revL.color.set(car.gear < 0 ? 0xffffff : 0x999999);
    fwd.set(Math.cos(h), 0, -Math.sin(h)); const v = Math.hypot(car.vx, car.vy); let fov = 60;
    if (!playing) { menuA += dt * .12; const r = innerWidth < innerHeight ? 9 : 6.6; cam.position.set(x + Math.cos(menuA + h + .7) * r, 2.1, -y + Math.sin(menuA + h + .7) * r); look.set(x, .7, -y); const sd = tmp.subVectors(look, cam.position).normalize().cross(UP).multiplyScalar(innerWidth > 820 ? -2 : 0); look.add(sd); if (innerWidth < innerHeight) look.y = -1.1; cam.up.set(0, 1, 0); cam.lookAt(look); fov = 48; }
    else if (mode === 0) {
      const mv = v > 2 && car.vx > 0 ? Math.atan2(car.vy, car.vx) * .45 : 0; tmp.set(Math.cos(h + mv), 0, -Math.sin(h + mv)); const D = 5.6 + v * .035, tx = x - tmp.x * D, tz = -y - tmp.z * D; if (!camPos) camPos = new T.Vector3(tx, 2.25, tz);
      const k = 1 - Math.exp(-dt * 9); camPos.x += (tx - camPos.x) * k; camPos.z += (tz - camPos.z) * k; const dx = camPos.x - x, dz = camPos.z + y, d = Math.hypot(dx, dz) || 1, m = clamp(d, 4.6, 8.5) / d; camPos.x = x + dx * m; camPos.z = -y + dz * m; camPos.y = 2.25;
      cam.position.copy(camPos); look.set(x + fwd.x * 2.2, 1.05, -y + fwd.z * 2.2); cam.up.set(0, 1, 0); cam.lookAt(look); fov = 58 + v * .28;
    } else { car3.updateMatrixWorld(true); cam.position.set(...(mode === 1 ? [-.22, 1.25, -.36] : [.95, 1.12, 0])); body.localToWorld(cam.position); look.set(...(mode === 1 ? [10, .72, -.36] : [12, .7, 0])); body.localToWorld(look); cam.up.set(0, 1, 0).applyAxisAngle(fwd, car.roll * .7); cam.lookAt(look); fov = (mode === 1 ? 68 : 64) + v * .15; }
    if (innerWidth < innerHeight) fov += 10; if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); }
    dome.position.copy(cam.position); sun.target.position.set(x + fwd.x * 22, 0, -y + fwd.z * 22); sun.position.copy(sun.target.position).addScaledVector(SUN, 130);
    const cx = cam.position.x, cy = -cam.position.z; for (const c of chunks.values()) { const s = Math.hypot(c.x - cx, c.y - cy) < VIEW + CH * .7; for (const o of c.o) o.visible = s; }
    for (const g of groups) g.m.visible = Math.hypot(g.x - cx, g.y - cy) < VIEW * .8 + CC * .5;
    for (const l of labels) { const d = Math.hypot(l.x - cx, l.y - cy); l.s.visible = playing && d < 420 && d > 25; l.s.material.opacity = clamp((420 - d) / 120, 0, 1); const k = clamp(d / 170, .35, 1.5); l.s.scale.set(26 * k, 4.9 * k, 1); }
  }
  function loop(now) {
    requestAnimationFrame(loop); const dt = Math.min(.1, (now - prev) / 1000); prev = now;
    if (playing) { input(dt); acc += dt; while (acc >= DT) { last = { x: car.x, y: car.y, h: car.h }; sim(); acc -= DT; }
      skids(); audio(1, car.off); if ((uiT += dt) > 1 / 30) { uiT = 0; ui(); } if (toastT > 0 && (toastT -= dt) <= 0) $("toast").classList.remove("on");
      if (car.off && wet(car.x, car.y)) { car.vx *= Math.exp(-2.5 * dt); if ((wetT += dt) > .9) { spawn(...lastSafe, () => true); toast("Suya düşdünüz! Yola qaytarıldınız"); wetT = 0; } } else { wetT = 0; if (!car.off) lastSafe = [car.x, car.y, car.h]; } }
    draw(playing ? acc / DT : 1, dt); ren.render(scene, cam);
  }
  const size = () => { ren.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener("resize", size); size(); setNight(false);
  window.GAME = { get car() { return car; }, set(x, y, h) { spawn(x, y, h, () => true); }, inp, tp, info: ren.info, road, sim, menu, near, sun, scene, roads, start, cam, T, chunks };
  // Səhifə yenilənəndə mövqeyi saxlamaq
  const hot = window.claude?.hot; hot?.snapshot?.(() => ({ x: car.x, y: car.y, h: car.h, n: night.on, playing }));
  const back = d => { if (d && d.x != null) { spawn(d.x, d.y, d.h, () => true); setNight(!!d.n); if (d.playing) menu(false); } }; hot?.ready ? hot.ready(back) : back(hot?.data);
  $("go").disabled = false; if (!playing) $("go").textContent = "Sür"; requestAnimationFrame(loop);
})();
