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
  const VIEW = touch ? 620 : 1000, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const rnd = (seed => () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646)(66);
  const pick = a => a[rnd() * a.length | 0];
  const dec = a => { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) o.push([(x += a[i]) / 10, (y += a[i + 1]) / 10]); return o; };

  // ---------------------------------------------------------------- səhnə
  let ren;
  try { ren = new T.WebGLRenderer({ canvas: $("view"), antialias: true, powerPreference: "high-performance" }); }
  catch { $("go").textContent = "Bu cihazda 3D (WebGL) açılmadı"; return; }
  ren.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
  ren.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(62, 1, 0.35, 4600);
  scene.fog = new T.Fog(0xcfd8da, VIEW * 0.35, VIEW);
  const hemi = new T.HemisphereLight(0xcfe3f5, 0xa8946a, 1.5), sun = new T.DirectionalLight(0xffeccb, 2.7);
  sun.castShadow = true; sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 260 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.14;
  scene.add(hemi, sun, sun.target);
  const SUN = new T.Vector3();
  // Günün vaxtları: qürub GTA-dakı kimi alçaq, isti işıqdır
  const TIMES = [
    { n: "Qürub", dir: [-.78, .33, .42], sky: [[0, "#2a5a98"], [.5, "#5f90ba"], [.74, "#a9b9bd"], [.87, "#e6c296"], [.96, "#f5a860"], [1, "#efae78"]], glow: "255,196,120", fog: 0xe0b48a, hemi: [0xb4c4e0, 0xa98a68, 2.1], sun: [0xffab62, 4.1], exp: 1.02, hill: ["#b98f7c", "#9d7a70"], gnd: "#6e5a46" },
    { n: "Gündüz", dir: [-.55, .74, .4], sky: [[0, "#2569b0"], [.55, "#76aed8"], [.88, "#c3d9e2"], [1, "#d9dfda"]], glow: "255,250,230", fog: 0xccd8dc, hemi: [0xcfe3f5, 0xa8946a, 1.5], sun: [0xfff0d2, 3.3], exp: 1, hill: ["#b4c5d2", "#a3b6c3"], gnd: "#80745a" },
    { n: "Gecə", dir: [-.5, .7, .5], sky: [[0, "#050a18"], [.7, "#101d38"], [1, "#2a3550"]], glow: "190,205,255", fog: 0x1b263b, hemi: [0x8fa8d8, 0x33333c, 1.25], sun: [0x9db7ff, .32], exp: 1.05, hill: ["#1a2740", "#141e33"], gnd: "#15171d" },
  ];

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
  const sky = t => tex(2048, 1024, (g, w, h) => {
    const night = t.n === "Gecə", k = g.createLinearGradient(0, 0, 0, h / 2); t.sky.forEach(q => k.addColorStop(...q)); g.fillStyle = k; g.fillRect(0, 0, w, h / 2 + 2); g.fillStyle = t.gnd; g.fillRect(0, h / 2, w, h / 2);
    const d = new T.Vector3(...t.dir).normalize(), sx = ((Math.atan2(d.y * 0 + d.z, -d.x) / 6.28318 + 1) % 1) * w, sy = Math.acos(d.y) / Math.PI * h;
    const disc = (r, stops) => [sx - w, sx, sx + w].forEach(sx => { const q = g.createRadialGradient(sx, sy, 0, sx, sy, r); stops.forEach(e => q.addColorStop(e[0], `rgba(${e[1] || t.glow},${e[2]})`)); g.fillStyle = q; g.fillRect(sx - r, Math.max(0, sy - r), r * 2, Math.min(r * 2, h / 2 - Math.max(0, sy - r))); });
    if (night) { for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * .8})`; g.fillRect(rnd() * w, rnd() * h * .44, 1.6, 1.6); } disc(60, [[0, 0, .4], [1, 0, 0]]); disc(13, [[0, "245,245,235", 1], [.85, "240,240,230", 1], [1, 0, 0]]); }
    else { disc(520, [[0, 0, .75], [.25, 0, .32], [1, 0, 0]]);
      for (let i = 0; i < 30; i++) { const x = 330 + rnd() * (w - 660), y = h * (.2 + rnd() * .24), near = Math.max(0, 1 - Math.abs(x - sx) / 700), warm = t.n === "Qürub";
        for (let j = 0; j < 26; j++) { const X = x + (rnd() - .5) * 300, Y = y + (rnd() - .5) * 16, a = 30 + rnd() * 70, b = 4 + rnd() * 9; g.fillStyle = warm ? `rgba(${120 + near * 90 | 0},${95 + near * 50 | 0},${110 - near * 20 | 0},.07)` : "rgba(170,185,200,.05)"; g.beginPath(); g.ellipse(X, Y + 5, a, b, 0, 0, 7); g.fill(); g.fillStyle = warm ? `rgba(255,${190 + near * 30 | 0},${150 + near * 20 | 0},.1)` : "rgba(255,255,255,.11)"; g.beginPath(); g.ellipse(X, Y, a * .9, b * .8, 0, 0, 7); g.fill(); } }
      disc(34, [[0, "255,255,245", 1], [.5, "255,250,225", 1], [1, 0, 0]]); }
    for (let l = 0; l < 2; l++) {
      g.fillStyle = t.hill[l]; g.beginPath(); g.moveTo(0, h / 2 + 4);
      for (let x = 0; x <= w; x += 4) { const a = x / w * 6.2832; g.lineTo(x, h / 2 - 3 - (l ? 9 : 20) * Math.abs(Math.sin(a * 3 + l) * .6 + Math.sin(a * 11 + 2 * l) * .3 + Math.sin(a * 29) * .12)); }
      g.lineTo(w, h / 2 + 4); g.fill();
    }
  }, false);
  const skies = [];
  const dome = new T.Mesh(new T.SphereGeometry(4000, 40, 24), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false, depthTest: false, toneMapped: false }));
  const pmrem = new T.PMREMGenerator(ren), envs = [];
  const skyOf = i => skies[i] || (skies[i] = sky(TIMES[i])), envOf = i => { if (!envs[i]) { const q = new T.Scene(); q.add(new T.Mesh(new T.SphereGeometry(50, 32, 20), new T.MeshBasicMaterial({ map: skyOf(i), side: T.BackSide }))); envs[i] = pmrem.fromScene(q, .01).texture; } return envs[i]; };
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
  const nGrass = noise(214, 60, 60), nTar = noise(205, 70, 50), nRoad = tex(512, 512, (g, w) => { // köhnə asfalt: yamaqlar və çatlar
    g.drawImage(nTar.image, 0, 0); g.drawImage(nTar.image, 256, 0); g.drawImage(nTar.image, 0, 256); g.drawImage(nTar.image, 256, 256);
    for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${rnd() < .6 ? "20,20,24" : "255,250,240"},${.08 + rnd() * .12})`; g.fillRect(rnd() * w, rnd() * w, 30 + rnd() * 110, 24 + rnd() * 60); }
    g.strokeStyle = "rgba(15,15,18,.5)"; for (let i = 0; i < 16; i++) { let x = rnd() * w, y = rnd() * w, a = rnd() * 6.3; g.lineWidth = .6 + rnd() * 1.2; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 14; j++) { a += (rnd() - .5) * 1.1; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); }
  }), nWalk = tex(128, 128, g => {
    g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 205 + rnd() * 45 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); }
  });
  const tick = () => new Promise(r => setTimeout(r));
  const say = t => { $("go").textContent = t; return tick(); };
  await say("Yollar çəkilir…");
  const base = flat(-60, 0xb9a77c, nGrass, 9); base.quad([-9000, -9000], [9000, -9000], [9000, 9000], [-9000, 9000]); base.done();
  for (const [order, key, color, map, s] of [[-55, "fields", 0xa3a55e, nGrass, 14], [-54, "green", 0x7d9a4c, nGrass, 7], [-50, "water", 0x5d8179, nGrass, 30], [-46, "walk", 0xc3b9a6, nWalk, 2], [-45, "dirt", 0xa8936a, nTar, 5], [-40, "paved", 0x6d6c6b, nRoad, 11]]) {
    const f = flat(order, color, map, s); M[key].forEach(p => f.poly(p)); f.done();
  }
  const roads = M.roads.map(r => ({ n: r[0], c: r[1], w: r[2], b: r[3], p: dec(r[4]) }));
  const kerb = flat(-39, 0xb4ae9f); // yol kənarı
  for (const poly of M.paved) for (const ring of poly) { const q = dec(ring); q.push(q[0]); for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i]; if ((a[0] === b[0] && a[0] % 250 === 0) || (a[1] === b[1] && a[1] % 250 === 0)) continue; kerb.ribbon([a, b], .2); } }
  kerb.done();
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
  const wall = (a, b, h = 0) => put(grid, HC, a[0], a[1], b[0], b[1], "s", [a[0], a[1], b[0], b[1], h]);
  const post = (x, y, r) => put(grid, HC, x - r, y - r, x + r, y + r, "p", [x, y, r]);
  function near(x, y) { const s = new Set(), p = new Set(); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const e = grid.get((Math.floor((x + i * 3) / HC)) * 100003 + Math.floor((y + j * 3) / HC)); if (e) { e.s.forEach(v => s.add(v)); e.p.forEach(v => p.add(v)); } } return [s, p]; }
  for (const r of roads) for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i]; put(rgrid, RC, a[0], a[1], b[0], b[1], "s", [a[0], a[1], b[0], b[1], r, i]); }
  function road(x, y, R = 1, ok = () => true) {
    let best = null, bd = 1e9; const cx = Math.floor(x / RC), cy = Math.floor(y / RC);
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const e = rgrid.get((cx + i) * 100003 + cy + j); if (e) for (const s of e.s) {
      if (!ok(s[4])) continue;
      const dx = s[2] - s[0], dy = s[3] - s[1], t = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), qx = s[0] + dx * t, qy = s[1] + dy * t, d = Math.hypot(x - qx, y - qy) - s[4].w / 2;
      if (d < bd) { bd = d; best = { d, x: qx, y: qy, h: Math.atan2(dy, dx), r: s[4], i: s[5] }; } } }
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
  const SHOPS = new Set(["Heydər Əliyev küç.", "Heydər Əliev küç.", "Nizami küç.", "Qanboy Quliyev küç.", "Səmed Vurgun", "Füzuli küç."]), signs = [], shops = [], shopF = "#d9d6cc";
  const slab = (b, a, u, nr, s0, s1, z0, z1, off, color, uv) => { const q = (t, z) => [a[0] + u[0] * t + nr[0] * off, a[1] + u[1] * t + nr[1] * off, z]; face(b, [q(s0, z0), q(s1, z0), q(s1, z1), q(s0, z1)], nr, color, uv); };
  const sb = { p: [], n: [], u: [], c: [], i: [] };
  for (const [kind, h10, e] of M.builds) {
    const p = dec(e), h = h10 / 10, n = p.length; let cx = 0, cy = 0; p.forEach(v => { cx += v[0] / n; cy += v[1] / n; });
    const c = chunk(cx, cy), tone = kind === 2 ? pick(["#d3d0c8", "#c4ccd0", "#d8cdb6", "#b9c4c0"]) : kind === 1 ? pick(["#ece0c6", "#e3d2b0", "#dcd6ca", "#e8d3b8"]) : pick(STONE);
    const fl = Math.max(1, Math.round(h / 3.2)), u0 = rnd() * 4 | 0, v0 = rnd() * 4 | 0, step = kind === 2 ? 5 : 3.4;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < .05) continue;
      wall(a, b, h); const k = l < 1.8 ? 0.12 : Math.max(1, Math.round(l / step));
      face(c.b[kind], [[...a, 0], [...b, 0], [...b, h], [...a, h]], [dy / l, -dx / l, 0], tone, [[u0 / 4, v0 / 4], [(u0 + k) / 4, v0 / 4], [(u0 + k) / 4, (v0 + fl) / 4], [u0 / 4, (v0 + fl) / 4]]);
      const U = [dx / l, dy / l], N = [dy / l, -dx / l, 0], B = c.b[3];
      slab(B, a, U, N, 0, l, 0, kind === 1 ? .9 : .55, .04, kind === 2 ? "#8c8b86" : "#a3937a"); // sokol
      if (kind === 1 && l > 9) for (let f = 1; f < fl; f++) for (let j = 0; j < k; j++) if ((u0 + j) % 2) { // eyvanlar
        const m = (j + .5) * l / k, w = l / k * .4, z = f * h / fl + .08, bc = ["#d9cdb4", "#b9a88a", "#9fb0b8", "#c9b691"][(i * 7 + f * 3 + j) % 4], S = d => [a[0] + U[0] * (m + d) , a[1] + U[1] * (m + d)], O = (d, o, z) => { const q = S(d); return [q[0] + N[0] * o, q[1] + N[1] * o, z]; };
        slab(B, a, U, N, m - w, m + w, z, z + 1.05, 1, bc); face(B, [O(-w, 0, z), O(-w, 1, z), O(-w, 1, z + 1.05), O(-w, 0, z + 1.05)], [-U[0], -U[1], 0], bc); face(B, [O(w, 1, z), O(w, 0, z), O(w, 0, z + 1.05), O(w, 1, z + 1.05)], [U[0], U[1], 0], bc); face(B, [O(-w, 0, z), O(w, 0, z), O(w, 1, z), O(-w, 1, z)], [0, 0, -1], "#8f887a");
        if ((f + j) % 3 === 0) { slab(B, a, U, N, m - w, m + w, z + 1.05, z + 2.5, .97, "#6f8796"); face(B, [O(-w, 1, z + 2.5), O(w, 1, z + 2.5), O(w, 0, z + 2.5), O(-w, 0, z + 2.5)], [0, 0, 1], "#9aa0a0"); }
      }
      if (kind !== 2 && l > 6 && h > 3) { // mərkəzi küçələrdə birinci mərtəbə mağazaları
        const mx = (a[0] + b[0]) / 2 + N[0] * 3, my = (a[1] + b[1]) / 2 + N[1] * 3, r = road(mx, my, 1, q => SHOPS.has(q.n)); if (r && r.d < 9 && (r.x - mx) * N[0] + (r.y - my) * N[1] > .6 * Math.hypot(r.x - mx, r.y - my)) {
          const cnt = Math.max(1, Math.floor(l / 7)), sw = l / cnt; for (let j = 0; j < cnt; j++) { const s0 = j * sw + .5, s1 = (j + 1) * sw - .5, md = (s0 + s1) / 2, sl = Math.min(s1 - s0, 5.2) / 2, sg = signs.length % 16, sx = sg % 2, sy = sg >> 1; signs.push(sg); shops.push([mx, my, Math.atan2(-N[1], -N[0]), r.r.n]);
            slab(B, a, U, N, s0, s1, .1, 2.75, .07, shopF); for (let g = s0 + .12; g < s1 - .5; g += 1.35) slab(B, a, U, N, g, Math.min(s1 - .1, g + 1.22), .35, 2.6, .1, "#2b3d48"); slab(B, a, U, N, md - .5, md + .5, .1, 2.45, .12, "#1d272e");
            slab(sb, a, U, N, md - sl, md + sl, 2.85, 2.85 + sl / 4, .3, "#ffffff", [[sx / 2, 1 - (sy + 1) / 8], [(sx + 1) / 2, 1 - (sy + 1) / 8], [(sx + 1) / 2, 1 - sy / 8], [sx / 2, 1 - sy / 8]]);
            const A = t => [a[0] + U[0] * t, a[1] + U[1] * t], P0 = A(s0), P1 = A(s1); face(B, [[P0[0] + N[0] * 1.1, P0[1] + N[1] * 1.1, 2.62], [P1[0] + N[0] * 1.1, P1[1] + N[1] * 1.1, 2.62], [...P1, 2.86], [...P0, 2.86]], [N[0] * .3, N[1] * .3, .95], ["#8c2f2a", "#2f5d7c", "#3b6b4a", "#b9a88a"][sg % 4]); }
        } }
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
  const signMat = new T.MeshLambertMaterial({ map: tex(1024, 512, g => { ["MARKET", "APTEK", "ÇAY EVİ", "ÇÖRƏK", "MOBİL", "GÜL", "BƏRBƏR", "ŞİRNİYYAT", "DÖNƏR", "PAL-PALTAR", "TƏSƏRRÜFAT", "KİTAB", "OPTİKA", "AVTO HİSSƏ", "MEBEL", "KAFE"].forEach((t, i) => { const x = i % 2 * 512, y = (i >> 1) * 64; g.fillStyle = ["#0f4c8a", "#1c7a43", "#7a2a1c", "#c98a1b", "#22252b", "#a8285a"][i * 5 % 6]; g.fillRect(x, y, 512, 64); g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, 502, 54); g.fillStyle = "#fff"; g.font = '800 42px "Roboto Condensed",Arial'; g.textAlign = "center"; g.fillText(t, x + 256, y + 47); }); }, false), emissive: 0x000000 }); signMat.emissiveMap = signMat.map;
  if (sb.i.length) { const g = new T.BufferGeometry(); for (const [n, a, q] of [["position", sb.p, 3], ["normal", sb.n, 3], ["uv", sb.u, 2]]) g.setAttribute(n, new T.Float32BufferAttribute(a, q)); g.setIndex(sb.i); scene.add(new T.Mesh(g, signMat)); }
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
  const treeGeo = [merge([trunk(3.2)]), merge([trunk(2.2)]), merge([trunk(2.2)])];
  // Yarpaqlar: şəffaf kənarlı kiçik lövhələr, işıq tacın mərkəzindən kənara doğru hesablanır
  const leafMat = needle => new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, alphaTest: .4, map: tex(256, 256, g => { g.clearRect(0, 0, 256, 256); for (let i = 0; i < 520; i++) { const a = rnd() * 6.3, r = Math.sqrt(rnd()) * 108, v = 105 + rnd() * 150 | 0; g.fillStyle = `rgb(${v},${v},${v * .92 | 0})`; g.beginPath(); g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, needle ? 15 : 10, needle ? 2.2 : 5.4, rnd() * 3.2, 0, 7); g.fill(); } }, false) });
  function crown(n, cy, rx, ry, size, color, cone) {
    const p = [], q = [], u = [], c = [], ix = [], A = new T.Vector3(), X = new T.Vector3(), Y = new T.Vector3(), N = new T.Vector3();
    for (let i = 0; i < n; i++) {
      const t = i / n, a = i * 2.39996, yy = cone ? t * 2 - 1 : 1 - 2 * (i + .5) / n, rr = cone ? (1 - t) * .92 + .06 : Math.sqrt(1 - yy * yy) * (.62 + rnd() * .3); A.set(Math.cos(a) * rr * rx, cy + yy * ry * (cone ? 1 : .8), Math.sin(a) * rr * rx);
      N.set(rnd() - .5, (rnd() - .5) * .7, rnd() - .5).normalize(); X.set(-N.z, 0, N.x).normalize(); Y.crossVectors(N, X); const z = size * (.8 + rnd() * .5) * (cone ? 1.15 - t * .6 : 1), b = p.length / 3, k = .55 + .5 * (yy * .5 + .5) + rnd() * .12; col.set(color);
      for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const V3 = A.clone().addScaledVector(X, e * z).addScaledVector(Y, f * z); p.push(V3.x, V3.y, V3.z); V3.sub(new T.Vector3(0, cy - ry * .5, 0)).normalize(); q.push(V3.x, V3.y, V3.z); u.push((e + 1) / 2, (f + 1) / 2); c.push(col.r * k, col.g * k, col.b * k); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new T.BufferGeometry(); for (const [m, v, z] of [["position", p, 3], ["normal", q, 3], ["uv", u, 2], ["color", c, 3]]) g.setAttribute(m, new T.Float32BufferAttribute(v, z)); g.setIndex(ix); return g;
  }
  const leaf = leafMat(false), needle = leafMat(true), crowns = [[crown(touch ? 26 : 40, 4.5, 2.1, 2, 1.05, "#8fae52"), leaf], [crown(touch ? 26 : 38, 4.1, 1.9, 2.7, 1, "#5f8a55", true), needle], [crown(touch ? 24 : 34, 5.8, .85, 4.2, .85, "#9ab558"), leaf]];
  const plain = new T.MeshLambertMaterial({ vertexColors: true }), inst = [new Map(), new Map(), new Map()], CC = 420;
  const bucket = (m, x, y) => { const id = Math.floor(x / CC) * 1009 + Math.floor(y / CC); let a = m.get(id); if (!a) m.set(id, a = []); return a; };
  for (const [x, y] of dec(M.trees)) { const k = rnd() < .62 ? 0 : rnd() < .6 ? 1 : 2; bucket(inst[k], x, y).push([x, y, rnd() * 6.28, .75 + rnd() * .55]); post(x, y, .22); }
  const mtx = new T.Matrix4(), qt = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), groups = [];
  function place(geo, mat, list, shadow) {
    const m = new T.InstancedMesh(geo, mat, list.length); let sx = 0, sy = 0;
    list.forEach(([x, y, a, s], i) => { m.setMatrixAt(i, mtx.compose(new T.Vector3(x, 0, -y), qt.setFromAxisAngle(UP, a), new T.Vector3(s, s, s))); sx += x; sy += y; });
    m.castShadow = shadow; scene.add(m); groups.push({ x: sx / list.length, y: sy / list.length, m });
  }
  inst.forEach((m, k) => m.forEach(l => { place(treeGeo[k], plain, l, true); place(...crowns[k], l, true); }));
  const lampGeo = (() => { const arm = new T.BoxGeometry(1.7, .07, .07); arm.translate(.8, 0, 0); return merge([[new T.CylinderGeometry(.06, .1, 7, 6), "#8c9296", 3.5], [arm, "#8c9296", 6.95]]); })();
  const headGeo = new T.BoxGeometry(.7, .1, .24); headGeo.translate(1.7, 6.9, 0);
  const headMat = new T.MeshBasicMaterial({ color: 0xb9bdbf }), lampB = new Map();
  for (const [x, y, a] of M.lamps) { bucket(lampB, x / 10, y / 10).push([x / 10, y / 10, a, 1]); post(x / 10, y / 10, .12); }
  lampB.forEach(l => { place(lampGeo, plain, l, true); place(headGeo, headMat, l, false); });
  const glowTex = tex(128, 128, g => { const k = g.createRadialGradient(64, 64, 0, 64, 64, 64); k.addColorStop(0, "rgba(255,205,130,.75)"); k.addColorStop(.5, "rgba(255,190,110,.28)"); k.addColorStop(1, "rgba(255,180,90,0)"); g.fillStyle = k; g.fillRect(0, 0, 128, 128); }, false);
  const pool = new T.InstancedMesh(new T.PlaneGeometry(19, 19).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: glowTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: -2 }), M.lamps.length);
  M.lamps.forEach(([x, y, a], i) => pool.setMatrixAt(i, mtx.makeTranslation(x / 10 + Math.cos(a) * 1.7, .02, -y / 10 - Math.sin(a) * 1.7))); pool.visible = false; pool.renderOrder = 1; scene.add(pool);

  // Tanınan yerlərin yazıları
  const labels = [...M.places, ["Heydər Əliyev Sarayı", -148, 234]].map(([t, x, y]) => {
    let w = 0; const c = canvas(512, 96, (g, W, H) => { g.font = '600 44px "Roboto Condensed",Arial'; w = Math.min(500, g.measureText(t).width + 40); g.fillStyle = "#12468f"; g.strokeStyle = "#fff"; g.lineWidth = 5; g.beginPath(); g.roundRect((W - w) / 2, 8, w, H - 16, 12); g.fill(); g.stroke(); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, W / 2, H / 2 + 2, 460); });
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: tx, fog: false, toneMapped: false, depthTest: false })); s.position.set(x, 17, -y); s.scale.set(26, 4.9, 1); s.renderOrder = 5; scene.add(s); return { x, y, s };
  });

  // ---------------------------------------------------------------- maşınlar: modellər models.js-də, küçə həyatı life.js-dədir
  const Z = window.YevlaxModels.create(T), black = new T.MeshLambertMaterial({ color: 0x17181a });
  const honk = d => { if (d < 60) horn(.35 * (1 - d / 60)); };
  const life = window.YevlaxLife({ T, scene, V: Z, roads, road, near, touch, honk });
  const box = (w, h, d, x, y, z, m, par) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); par.add(o); return o; };
  const sw = new T.Group(); sw.rotation.order = "ZYX"; sw.rotation.z = .38;
  const swr = new T.Group(); swr.rotation.y = Math.PI / 2; sw.add(swr); const rim = new T.Group(); swr.add(rim);
  rim.add(new T.Mesh(new T.TorusGeometry(.18, .012, 8, 28), black)); box(.35, .025, .015, 0, 0, 0, black, rim); box(.025, .18, .015, 0, -.09, 0, black, rim);
  // Salon: tavan, panel, cihazlar (yalnız içəridən baxanda görünür)
  const cabin = new T.Group(), dark = new T.MeshLambertMaterial({ color: 0x2b2c31, emissive: 0x0e0f12 }), liner = new T.MeshLambertMaterial({ color: 0x8d8574, side: T.DoubleSide, emissive: 0x2a2620 }); let cabF = 0;
  function trimCabin(C) { if (cabF === C) return; cabF = C; cabin.clear(); const n = C.name.includes("Niva"), wx = n ? .5 : .62, tx = n ? .1 : .13, bz = C.W / 2 - .07, rz = C.W / 2 - .19, t = C.H - .035;
    box(2.2, .02, C.W - .14, wx - 1.12, C.belt + .048, 0, dark, cabin); box(.26, .13, C.W - .2, wx - .15, C.belt + .035, 0, dark, cabin); box(.2, .07, .44, wx - .2, C.belt + .115, -.36, dark, cabin); box(1.2, .01, rz * 2 - .02, tx - .58, t - .07, 0, liner, cabin); box(.05, .06, rz * 2, tx, t - .055, 0, liner, cabin); box(.02, .06, .24, tx - .06, t - .13, 0, dark, cabin);
    for (const k of [1, -1]) { const A = new T.Vector3(wx - .035, C.belt, k * (bz - .02)), D = new T.Vector3(tx - .03, t - .04, k * (rz - .02)), o = box(.045, A.distanceTo(D), .035, 0, 0, 0, dark, cabin); o.position.copy(A).add(D).multiplyScalar(.5); o.quaternion.setFromUnitVectors(UP, D.clone().sub(A).normalize()); }
    for (const z of [-.45, -.27]) { const d = new T.Mesh(new T.CircleGeometry(.048, 20).rotateY(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x9fb3a6 })); d.position.set(wx - .302, C.belt + .113, z); cabin.add(d); box(.002, .05, .004, wx - .304, C.belt + .12, z, new T.MeshBasicMaterial({ color: 0xd0402a }), cabin); } }
  const lamp = new T.SpotLight(0xfff0cf, 0, 85, .5, .55, 1.1);
  let me, body, foot = null; const hero = Z.human(0); hero.g.visible = false; scene.add(hero.g);
  function board(v) { // aktiv maşını dəyiş
    if (me && me !== v) { me.mode = "parked"; me.keep = true; me.driver = false; me.m.brake(false); me.m.glass.visible = true; }
    life.cars.forEach(c => { if (c !== v && c !== me) c.keep = false; }); me = v; v.mode = "player"; v.driver = true; body = v.m.body; const C = v.m.C; Object.assign(P.SPEC, C.spec, { wheelR: C.r, length: C.L, width: C.W });
    trimCabin(C); body.add(lamp, lamp.target, sw, cabin); lamp.position.set(C.L / 2 - .1, .8, 0); lamp.target.position.set(16, -.4, 0); sw.position.set(.24, C.belt + .02, -.36); view();
  }

  // Təkər izləri
  const SK = 700, skG = new T.BufferGeometry(), skP = new Float32Array(SK * 18); let skN = 0, skLast = [null, null];
  skG.setAttribute("position", new T.BufferAttribute(skP, 3).setUsage(T.DynamicDrawUsage));
  const skM = new T.Mesh(skG, new T.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: .62, depthWrite: false, side: T.DoubleSide })); skM.frustumCulled = false; scene.add(skM);
  skM.material.transparent = true; skM.renderOrder = -1;

  // ---------------------------------------------------------------- vəziyyət və düymələr
  const start = [["Heydər Əliyev küç.", -95, -420, 1.4], ["Vağzal", 248, 1040, -1.7], ["Nizami küç.", 900, 420, 0], ["Kür körpüsü", 1480, -1630, 0], ["Bakı küç.", -900, -1000, 0], ["Aeroport yolu", 1000, 1560, 0]];
  let car, last, mode = 0, model = "2107", tone = Z.CARS["2107"].colors[0], playing = false, spot = 0, sound = true, lastSafe, wetT = 0, toastT = 0;
  const isMain = r => ["trunk", "primary", "secondary", "tertiary"].includes(r.c);
  function spawn(x, y, h, ok = isMain) {
    const q = road(x, y, 6, ok) || road(x, y, 40) || { x: 0, y: 0, h: 0, r: { w: 6 } }; let a = q.h; if (Math.cos(a - h) < 0) a += Math.PI;
    const off = -q.r.w / 4, man = car && car.manual; // sağ zolaq
    car = P.create(q.x - Math.sin(a) * off, q.y + Math.cos(a) * off, a); car.manual = !!man; last = { ...car }; lastSafe = [car.x, car.y, a]; skLast = [null, null]; camPos = null;
    if (!me) board(life.addCar(model, tone, car.x, car.y, a, "player")); if (foot) { foot = null; hero.g.visible = false; board(me); } mark();
  }
  const mark = () => { document.body.classList.toggle("foot", !!foot); };
  function view() { const c = mode === 1 && !foot && playing; cam.near = c ? .08 : .35; cam.updateProjectionMatrix(); me.m.glass.visible = !c; cabin.visible = c; me.m.driver.visible = !foot && !c; }
  function setModel(id, c) { model = id; tone = c; const old = me; me = null; const v = life.addCar(id, c, car.x, car.y, car.h, "player"); if (old) life.drop(old); board(v); }
  function use() { // maşından düş və ya yaxındakı maşına min
    if (!playing) return;
    if (!foot) {
      if (Math.hypot(car.vx, car.vy) > 3.5) return toast("Əvvəlcə dayanın"); const C = me.m.C; let ok = null;
      for (const [f, k] of [[-.1, 1], [-.1, -1], [C.L / 2 + .7, 0], [-C.L / 2 - .7, 0]]) { const d = C.W / 2 + .5, x = car.x + Math.cos(car.h) * f - Math.sin(car.h) * d * k, y = car.y + Math.sin(car.h) * f + Math.cos(car.h) * d * k; if (life.free(x, y, .32)) { ok = [x, y]; break; } }
      if (!ok) return toast("Qapını açmağa yer yoxdur"); car.vx = car.vy = car.r = 0; Object.assign(me, { x: car.x, y: car.y, h: car.h, mode: "parked", keep: true, driver: false, v: 0, vx: 0, vy: 0, spin: car.spin }); me.m.body.rotation.set(0, 0, 0); me.m.brake(false);
      foot = { x: ok[0], y: ok[1], h: car.h, v: 0 }; yaw = car.h; pitch = .16; hero.g.visible = true; body.remove(sw); Object.assign(inp, { throttle: 0, brake: 0, steer: 0, hand: false }); tp.gas = tp.brk = tp.hand = tp.steer = 0; audio(0, 0);
    } else {
      const v = life.nearest(foot.x, foot.y, 2.6); if (!v) return toast("Yaxında maşın yoxdur"); if (v.mode === "traffic" && v.v > 4) return toast("Maşın hərəkətdədir"); if (v.driver) life.eject(v);
      foot = null; hero.g.visible = false; board(v); const man = car.manual; car = P.create(v.x, v.y, v.h); car.manual = man; last = { ...car }; skLast = [null, null]; toast(v.m.C.name);
    }
    camPos = null; orbit = 0; mark(); view();
  }
  let camPos = null;
  const toast = t => { $("toast").textContent = t; $("toast").classList.add("on"); toastT = 2.4; };
  const reset = () => { spawn(car.x, car.y, car.h, r => r.c !== "track" && r.c !== "service"); };
  let when = 0;
  const setTime = i => {
    when = i; const t = TIMES[i], v = i === 2; night.on = v; $("bNight").textContent = t.n; dome.material.map = skyOf(i); dome.material.needsUpdate = true; scene.environment = envOf(i); scene.environmentIntensity = v ? .55 : 1; ren.toneMappingExposure = t.exp;
    SUN.set(...t.dir).normalize(); scene.fog.color.set(t.fog); hemi.color.set(t.hemi[0]); hemi.groundColor.set(t.hemi[1]); hemi.intensity = t.hemi[2]; sun.color.set(t.sun[0]); sun.intensity = t.sun[1];
    wallMat.forEach(m => m.emissive.set(v ? 0xffffff : 0)); signMat.emissive.set(v ? 0xd0d0d0 : 0); headMat.color.set(v ? 0xffe2a8 : 0xb9bdbf); pool.visible = v; lamp.intensity = v ? 160 : 0; Z.mats.head.color.set(v ? 0xffffff : 0xdcdeda); Z.mats.tail.color.set(v ? 0xb01a14 : 0x7a1210); life.setNight(v);
  };
  const setMan = v => { car.manual = v; if (v && car.gear < 1) car.gear = 1; $("bGear").setAttribute("aria-pressed", v); $("shift").classList.toggle("on", v); toast(v ? "Mexanika: Q və E, ya da − və + düymələri" : "Avtomat ötürücü"); };
  const shift = d => { if (!car.manual) return; const g = clamp(car.gear + d, -1, 5); if (g === -1 && car.vx > 1.5) return toast("Əvvəlcə dayanın"); if (g !== car.gear) { car.gear = g; car.shiftT = .22; } };
  const camNext = () => { mode = (mode + 1) % 3; camPos = null; view(); toast(["Arxadan görünüş", "Salondan görünüş", "Kapotdan görünüş"][mode]); };
  const menu = v => { playing = !v; $("menu").hidden = !v; $("hud").hidden = v; if (v) { audio(0, 0); $("go").textContent = "Davam et"; } view(); };
  const picks = (el, list, fn, cur) => { el.innerHTML = list.map((t, i) => `<button data-i="${i}" aria-pressed="${i === cur}"${t[0] === "#" ? ` style="background:${t};--c:${t}" aria-label="Rəng ${i + 1}"` : ""}>${t[0] === "#" ? "" : t}</button>`).join(""); el.onclick = e => { const b = e.target.closest("button"); if (!b) return; [...el.children].forEach(c => c.setAttribute("aria-pressed", c === b)); fn(+b.dataset.i); }; };
  picks($("spots"), start.map(s => s[0]), i => { spot = i; spawn(...start[i].slice(1)); $("go").textContent = "Sür"; if (life.cars.length > 1) life.clear(); }, 0);
  const ids = ["2107", "2106", "2101", "2121"], cols = () => { const c = Z.CARS[model].colors; picks($("cols"), c, i => { tone = c[i]; me.color = tone; me.m.setColor(tone); }, Math.max(0, c.indexOf(tone))); };
  spawn(...start[0].slice(1)); cols();
  picks($("cars"), ids.map(i => Z.CARS[i].name), i => { if (foot) spawn(car.x, car.y, car.h, () => true); setModel(ids[i], Z.CARS[ids[i]].colors[0]); cols(); }, 0);
  $("go").onclick = () => { menu(false); audioStart(); };
  $("bCam").onclick = camNext; $("bNight").onclick = () => setTime((when + 1) % 3); $("bUse").onclick = use; $("bGear").onclick = () => setMan(!car.manual); $("bReset").onclick = reset; $("bMenu").onclick = () => menu(true);
  $("bSnd").onclick = () => { sound = !sound; $("bSnd").setAttribute("aria-pressed", sound); };
  $("sUp").onclick = () => shift(1); $("sDn").onclick = () => shift(-1);

  // ---------------------------------------------------------------- giriş
  let yaw = 0, pitch = .16, orbit = 0, orbitT = 0; const stick = { x: 0, y: 0 };
  { // görüntünü barmaqla və ya siçanla çevirmək
    const c = $("view"); let id = null, px = 0, py = 0; c.addEventListener("pointerdown", e => { id = e.pointerId; px = e.clientX; py = e.clientY; c.setPointerCapture(id); });
    c.addEventListener("pointermove", e => { if (e.pointerId !== id || !playing) return; const k = touch ? .0065 : .005, dx = (e.clientX - px) * k, dy = (e.clientY - py) * k; px = e.clientX; py = e.clientY; if (foot) { yaw -= dx; pitch = clamp(pitch + dy, -.25, .95); } else { orbit = clamp(orbit - dx, -3.1, 3.1); orbitT = 1.6; } });
    for (const n of ["pointerup", "pointercancel"]) c.addEventListener(n, e => { if (e.pointerId === id) id = null; });
    const s = $("stick"), nub = $("nub"); let on = null; const mv = e => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = -y; nub.style.transform = `translate(${x * 46}px,${y * 46}px)`; };
    s.addEventListener("pointerdown", e => { e.preventDefault(); on = e.pointerId; s.setPointerCapture(on); mv(e); }); s.addEventListener("pointermove", e => { if (e.pointerId === on) mv(e); }); for (const n of ["pointerup", "pointercancel"]) s.addEventListener(n, () => { on = null; stick.x = stick.y = 0; nub.style.transform = ""; });
  }
  const key = {}, tp = { gas: 0, brk: 0, hand: 0, steer: 0 }, inp = { throttle: 0, brake: 0, steer: 0, hand: false };
  addEventListener("keydown", e => {
    if (!playing) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; key[e.code] = 1;
    ({ KeyC: camNext, KeyN: () => setTime((when + 1) % 3), KeyF: use, KeyH: () => horn(.5), KeyG: () => setMan(!car.manual), KeyR: reset, KeyE: () => shift(1), KeyQ: () => shift(-1), Escape: () => menu(true) })[e.code]?.();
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
  let ac, eng, sq, hit, hornG;
  const horn = v => { if (hornG && sound) { const t = ac.currentTime; hornG.gain.cancelScheduledValues(t); hornG.gain.setTargetAtTime(v, t, .01); hornG.gain.setTargetAtTime(0, t + .45, .03); } };
  function audioStart() {
    if (ac) { ac.resume(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination);
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500; const g = ac.createGain(); g.gain.value = 0; lp.connect(g).connect(out);
    const os = [[1, "sawtooth", .5], [.5, "square", .35], [2.01, "sawtooth", .16]].map(([m, t, v]) => { const o = ac.createOscillator(), q = ac.createGain(); o.type = t; q.gain.value = v; o.connect(q).connect(lp); o.start(); return [o, m]; }); eng = { os, g, lp };
    const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = (f, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = buf; s.loop = true; b.type = "bandpass"; b.frequency.value = f; b.Q.value = q; v.gain.value = 0; s.connect(b).connect(v).connect(out); s.start(); return v; }; sq = [n(950, 7), n(260, .6)]; hit = n(130, 1); hornG = ac.createGain(); hornG.gain.value = 0; hornG.connect(out); for (const f of [415, 494]) { const o = ac.createOscillator(), q = ac.createGain(); o.type = "square"; o.frequency.value = f; q.gain.value = .22; o.connect(q).connect(hornG); o.start(); }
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
    const z = foot ? 2 : 1.25, { x: px, y: py } = foot || car; mg.save(); mg.fillStyle = "#d8cba6"; mg.fillRect(0, 0, 264, 264); mg.translate(132, 150); mg.rotate((foot ? yaw : car.h) - Math.PI / 2); mg.scale(z, z); mg.drawImage(big, -(px - bx0) * MS, -(by1 - py) * MS); for (const c of life.cars) if (c.mode !== "player" && (c.keep || c.mode === "traffic")) { mg.fillStyle = c.keep ? "#12468f" : "#3b3b40"; mg.beginPath(); mg.arc((c.x - px) * MS, -(c.y - py) * MS, c.keep ? 5 : 2.2, 0, 7); mg.fill(); } mg.restore();
    mg.fillStyle = "#12468f"; mg.strokeStyle = "#fff"; mg.lineWidth = 3; mg.beginPath(); { const r = foot ? yaw - foot.h : 0, c = Math.cos(r), n = Math.sin(r); [[0, -18], [12, 14], [0, 7], [-12, 14]].forEach(([a, b], i) => mg[i ? "lineTo" : "moveTo"](132 + a * c - b * n, 150 + a * n + b * c)); } mg.closePath(); mg.fill(); mg.stroke();
  }
  const pol = (d, r) => { const a = (d - 90) * Math.PI / 180; return [92 + Math.cos(a) * r, 90 + Math.sin(a) * r]; }, DEG = v => -120 + v / 180 * 240;
  $("ticks").innerHTML = Array.from({ length: 19 }, (_, i) => { const d = DEG(i * 10), [a, b] = pol(d, 73), [c, e] = pol(d, i % 2 ? 68 : 63), [x, y] = pol(d, 53); return `<path d="M${a} ${b}L${c} ${e}" stroke="#fff" stroke-width="${i % 2 ? 1.2 : 2.4}"/>` + (i % 4 || !i ? "" : `<text x="${x}" y="${y + 4}" text-anchor="middle" fill="#fff" font-size="13">${i * 10}</text>`); }).join("");
  let uiT = 0, gr = null;
  function ui() {
    const v = Math.hypot(car.vx, car.vy) * 3.6, r = Math.min(1, car.rpm / 6500); $("needle").setAttribute("transform", `rotate(${DEG(Math.min(180, v))} 92 90)`); $("spd").textContent = Math.round(v); $("gear").textContent = car.gear < 0 ? "R" : car.gear || "N";
    const e = -120 + r * 240, [a, b] = pol(-120, 79), [c, d] = pol(e, 79); $("rev").setAttribute("d", `M${a} ${b}A79 79 0 ${e > 60 ? 1 : 0} 1 ${c} ${d}`); $("rev").setAttribute("stroke", r > .88 ? "#ff4b3e" : "#ffb13d");
    if (foot && frame++ % 6 === 0) gr = road(foot.x, foot.y, 1) || road(foot.x, foot.y, 3); const n = gr && gr.d < 6 ? gr.r.n || (gr.r.c === "track" ? "Torpaq yol" : "Adsız küçə") : "Yoldan kənar"; if ($("street").textContent !== n) $("street").textContent = n;
    $("wrot").setAttribute("transform", `rotate(${-(touch ? tp.steer : inp.steer) * 109})`); drawMap();
  }

  // ---------------------------------------------------------------- oyun dövrü
  let edge = 0, ckS = 1; const ground = { mu: .95, roll: .014 };
  let carPosts = [], useT = 0, frame = 0;
  function walk(dt) { // piyada
    const k = (...c) => c.some(x => key[x]) ? 1 : 0; let mx = k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft") + stick.x, my = k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") + stick.y; const p = navigator.getGamepads?.()[0]; if (p && Math.hypot(p.axes[0], p.axes[1]) > .15) { mx += p.axes[0]; my -= p.axes[1]; }
    const l = Math.min(1, Math.hypot(mx, my)), run = k("ShiftLeft", "ShiftRight") || Math.hypot(stick.x, stick.y) > .93, to = l < .12 ? 0 : run ? 5.6 : 1.9 * Math.max(.5, l); foot.v += clamp(to - foot.v, -14 * dt, 9 * dt);
    if (l >= .12) foot.h += wrap(yaw + Math.atan2(-mx, my) - foot.h) * Math.min(1, dt * 11);
    foot.x += Math.cos(foot.h) * foot.v * dt; foot.y += Math.sin(foot.h) * foot.v * dt; const [s, q] = near(foot.x, foot.y), r = .32; for (const e of life.posts(foot.x, foot.y, 7)) q.add([e[0], e[1], .74]);
    for (let n = 0; n < 2; n++) { for (const e of s) { const dx = e[2] - e[0], dy = e[3] - e[1], t = clamp(((foot.x - e[0]) * dx + (foot.y - e[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), ex = foot.x - e[0] - t * dx, ey = foot.y - e[1] - t * dy, d = Math.hypot(ex, ey); if (d < r && d > 1e-6) { foot.x += ex / d * (r - d); foot.y += ey / d * (r - d); } } for (const e of q) { const ex = foot.x - e[0], ey = foot.y - e[1], d = Math.hypot(ex, ey), w = r + e[2]; if (d < w && d > 1e-6) { foot.x += ex / d * (w - d); foot.y += ey / d * (w - d); } } }
    foot.x = clamp(foot.x, bx0 + 15, bx1 - 15); foot.y = clamp(foot.y, by0 + 15, by1 - 15); if (wet(foot.x, foot.y) && !(road(foot.x, foot.y, 1)?.d < .5)) { foot.x -= Math.cos(foot.h) * foot.v * dt * 1.5; foot.y -= Math.sin(foot.h) * foot.v * dt * 1.5; }
    hero.g.position.set(foot.x, 0, -foot.y); hero.g.rotation.y = foot.h; hero.walk(foot.v, dt);
  }
  // Kamera divarın içinə girməsin: hədəfdən kameraya qədər ilk hündür divarı tap
  function clip(x, y, cx, cy, hz) { let t = 1; const dx = cx - x, dy = cy - y, l = Math.hypot(dx, dy) || 1, seen = new Set(); for (const k of [0, .5, 1]) for (const e of near(x + dx * k, y + dy * k)[0]) { if (e[4] < hz || seen.has(e)) continue; seen.add(e); const ux = e[2] - e[0], uy = e[3] - e[1], q = dx * uy - dy * ux; if (Math.abs(q) < 1e-6) continue; const a = ((e[0] - x) * uy - (e[1] - y) * ux) / q, b = ((e[0] - x) * dy - (e[1] - y) * dx) / q; if (a > 0 && a < t && b >= 0 && b <= 1) t = a; } return t < 1 ? Math.max(.12, t - .35 / l) : 1; }
  const DT = 1 / 240; let acc = 0, prev = performance.now(), menuA = 0;
  function sim() {
    if (frame++ % 12 === 0 || !gr) gr = road(car.x, car.y, 1) || road(car.x, car.y, 3);
    const on = gr && Math.hypot(car.x - gr.x, car.y - gr.y) < 30 && gr.d < .3, dirt = on && gr.r.c === "track";
    // Yol kənarında səth qəfil yox, tədricən dəyişir: maşın silkələnmir
    const O = P.SPEC.offroad, A = dirt ? [O ? .82 : .7, .03] : [.95, .014], B = O ? [.74, .045] : [.58, .075], w = gr ? clamp((Math.hypot(car.x - gr.x, car.y - gr.y) - gr.r.w / 2 + .4) / 1.6, 0, 1) : 1; edge += (w - edge) * DT * 7;
    ground.mu = A[0] + (B[0] - A[0]) * edge; ground.roll = A[1] + (B[1] - A[1]) * edge; P.step(car, inp, ground, DT);
    const [s, p] = near(car.x, car.y); for (const q of carPosts) p.add(q); const hv = s.size || p.size ? P.collide(car, s, p) : 0; if (hv > 1.2) bang(hv); car.off = edge > .55;
    car.x = clamp(car.x, bx0 + 15, bx1 - 15); car.y = clamp(car.y, by0 + 15, by1 - 15);
  }
  const lerp = (a, b, t) => a + (b - a) * t, look = new T.Vector3(), fwd = new T.Vector3(), tmp = new T.Vector3(), up2 = new T.Vector3();
  function skids() {
    const on = car.skid > .25 && !car.off; for (const [i, z] of [[0, .7], [1, -.7]]) {
      const c = Math.cos(car.h), s = Math.sin(car.h), x = car.x - c * 1.2 - s * z, y = car.y - s * 1.2 + c * z, q = [x - s * .08, y + c * .08, x + s * .08, y - c * .08], l = skLast[i];
      if (!on) { skLast[i] = null; continue; } if (l && Math.hypot(l[0] - q[0], l[1] - q[1]) < .25) continue;
      if (l) { const o = (skN++ % SK) * 18; [[l[0], l[1]], [l[2], l[3]], [q[2], q[3]], [l[0], l[1]], [q[2], q[3]], [q[0], q[1]]].forEach((v, k) => { skP[o + k * 3] = v[0]; skP[o + k * 3 + 1] = 0; skP[o + k * 3 + 2] = -v[1]; }); skG.attributes.position.needsUpdate = true; } skLast[i] = q;
    }
  }
  function draw(a, dt) {
    const x = lerp(last.x, car.x, a), y = lerp(last.y, car.y, a), h = lerp(last.h, car.h, a); if (!foot) { me.m.g.position.set(x, 0, -y); me.m.g.rotation.y = h; body.rotation.set(car.roll, 0, car.pitch); me.x = x; me.y = y; me.h = h; }
    if (!foot) for (const w of me.m.wheels) { w.a.rotation.y = w.front ? car.steer : 0; w.o.rotation.z = -car.spin; } rim.rotation.z = car.steer * 5;
if (!foot) me.m.brake(inp.brake > .1 && car.gear > 0 || car.gear < 0 && inp.throttle > .1);
    fwd.set(Math.cos(h), 0, -Math.sin(h)); const v = Math.hypot(car.vx, car.vy); let fov = 60;
    if (!playing) { menuA += dt * .12; const r = innerWidth < innerHeight ? 9 : 6.6; cam.position.set(x + Math.cos(menuA + h + .7) * r, 2.1, -y + Math.sin(menuA + h + .7) * r); look.set(x, .7, -y); const sd = tmp.subVectors(look, cam.position).normalize().cross(UP).multiplyScalar(innerWidth > 820 ? -2 : 0); look.add(sd); if (innerWidth < innerHeight) look.y = -1.1; cam.up.set(0, 1, 0); cam.lookAt(look); fov = 48; }
    else if (foot) {
      const D = 3.5, cp = Math.cos(pitch), sx = foot.x + Math.sin(yaw) * .38, sy = foot.y - Math.cos(yaw) * .38, cx = sx - Math.cos(yaw) * D * cp, cy = sy - Math.sin(yaw) * D * cp, k = clip(foot.x, foot.y, cx, cy, 2.4);
      cam.position.set(foot.x + (cx - foot.x) * k, Math.max(.35, 1.52 + Math.sin(pitch) * D * k), -(foot.y + (cy - foot.y) * k)); look.set(sx + Math.cos(yaw) * 6 * cp, 1.52 - Math.sin(pitch) * 6, -(sy + Math.sin(yaw) * 6 * cp)); cam.up.set(0, 1, 0); cam.lookAt(look); fov = 60 + foot.v; hero.g.visible = k > .25;
    }
    else if (mode === 0) {
      const mv = v > 2 && car.vx > 0 ? Math.atan2(car.vy, car.vx) * .45 : 0; tmp.set(Math.cos(h + mv), 0, -Math.sin(h + mv)); const D = 5.6 + v * .035, tx = x - tmp.x * D, tz = -y - tmp.z * D; if (!camPos) camPos = new T.Vector3(tx, 2.05, tz);
      const k = 1 - Math.exp(-dt * 9); camPos.x += (tx - camPos.x) * k; camPos.z += (tz - camPos.z) * k; const dx = camPos.x - x, dz = camPos.z + y, d = Math.hypot(dx, dz) || 1, m = clamp(d, 4.6, 8.5) / d; camPos.x = x + dx * m; camPos.z = -y + dz * m; camPos.y = me.m.C.H + .62;
      if ((orbitT -= dt) < 0) orbit *= Math.exp(-dt * 3.2); const co = Math.cos(orbit), so = Math.sin(orbit), ox = camPos.x - x, oz = camPos.z + y, qx = x + ox * co + oz * so, qz = -y - ox * so + oz * co, c1 = clip(x, y, qx, -qz, 2.3), ck = ckS = c1 < ckS ? c1 : ckS + (c1 - ckS) * Math.min(1, dt * 3), ah = 2.2 * Math.max(0, co);
      cam.position.set(x + (qx - x) * ck, camPos.y, -y + (qz + y) * ck); look.set(x + fwd.x * ah, 1.05, -y + fwd.z * ah); cam.up.set(0, 1, 0); cam.lookAt(look); fov = 58 + v * .28;
    } else { me.m.g.updateMatrixWorld(true); const by = me.m.C.belt; cam.position.set(...(mode === 1 ? [-.22, by + .29, -.36] : [.95, by + .2, 0])); body.localToWorld(cam.position); look.set(...(mode === 1 ? [10, .72, -.36 ] : [12, .7, 0])); body.localToWorld(look); cam.up.set(0, 1, 0).applyAxisAngle(fwd, car.roll * .7); cam.lookAt(look); fov = (mode === 1 ? 68 : 64) + v * .15; }
    if (innerWidth < innerHeight) fov += 10; if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); }
    dome.position.copy(cam.position); const fx = foot ? foot.x + Math.cos(yaw) * 14 : x + fwd.x * 22, fy = foot ? foot.y + Math.sin(yaw) * 14 : y - fwd.z * 22; sun.target.position.set(fx, 0, -fy);
    { // kölgə xəritəsi yalnız bütöv piksel addımı ilə sürüşür: kənarlar titrəmir
      const u = 110 / sun.shadow.mapSize.x, r = tmp.crossVectors(UP, SUN).normalize(), a = r.dot(sun.target.position), o = up2.crossVectors(SUN, r), b = o.dot(sun.target.position); sun.target.position.addScaledVector(r, Math.round(a / u) * u - a).addScaledVector(o, Math.round(b / u) * u - b); } sun.position.copy(sun.target.position).addScaledVector(SUN, 130);
    const cx = cam.position.x, cy = -cam.position.z; for (const c of chunks.values()) { const s = Math.hypot(c.x - cx, c.y - cy) < VIEW + CH * .7; for (const o of c.o) o.visible = s; }
    for (const g of groups) g.m.visible = Math.hypot(g.x - cx, g.y - cy) < VIEW * .8 + CC * .5;
    for (const l of labels) { const d = Math.hypot(l.x - cx, l.y - cy); l.s.visible = playing && d < 420 && d > 25; l.s.material.opacity = clamp((420 - d) / 120, 0, 1); const k = clamp(d / 170, .35, 1.5); l.s.scale.set(26 * k, 4.9 * k, 1); }
  }
  // Telefon çatdırmasa, təsvirin keyfiyyəti öz-özünə azalır
  let ft = 0, fn = 0, ratio = ren.getPixelRatio(); const rmax = ratio, rmin = touch ? .75 : 1;
  function tune(dt) { ft += dt; if (++fn < 60) return; const a = ft / fn; ft = fn = 0; const n = a > .03 ? Math.max(rmin, ratio * .86) : a < .0175 ? Math.min(rmax, ratio * 1.05) : ratio; if (Math.abs(n - ratio) > .02) { ratio = n; ren.setPixelRatio(n); size(); } }
  function loop(now) {
    requestAnimationFrame(loop); const dt = Math.min(.1, (now - prev) / 1000); prev = now;
    if (playing) {
      if (foot) walk(dt);
      else {
        input(dt); acc += dt; carPosts = life.posts(car.x, car.y); const c0 = Math.cos(car.h), s0 = Math.sin(car.h), wx = car.vx * c0 - car.vy * s0, wy = car.vx * s0 + car.vy * c0;
        while (acc >= DT) { last = { x: car.x, y: car.y, h: car.h }; sim(); acc -= DT; } if (carPosts.length) life.contact(car.x, car.y, car.h, wx, wy);
        skids(); audio(1, car.off);
        if (car.off && wet(car.x, car.y)) { car.vx *= Math.exp(-2.5 * dt); if ((wetT += dt) > .9) { spawn(...lastSafe, () => true); toast("Suya düşdünüz! Yola qaytarıldınız"); wetT = 0; } } else { wetT = 0; if (!car.off) lastSafe = [car.x, car.y, car.h]; }
      }
      if ((uiT += dt) > 1 / 30) { uiT = 0; ui(); } if (toastT > 0 && (toastT -= dt) <= 0) $("toast").classList.remove("on");
      if ((useT -= dt) < 0) { useT = .2; const v = foot && life.nearest(foot.x, foot.y, 2.6), t = foot ? v ? "Min" : "" : Math.hypot(car.vx, car.vy) < 3.5 ? "Düş" : ""; $("bUse").hidden = !t; if (t) $("bUse").textContent = touch ? t : t + " (F)"; }
    }
    { const f = foot || car, c0 = Math.cos(car.h), s0 = Math.sin(car.h); life.update(dt, { x: f.x, y: f.y, foot: !!foot, look: Math.atan2(-(look.z - cam.position.z), look.x - cam.position.x), vx: foot ? 0 : car.vx * c0 - car.vy * s0, vy: foot ? 0 : car.vx * s0 + car.vy * c0 }); }
    tune(dt);
    draw(playing ? acc / DT : 1, dt); ren.render(scene, cam);
  }
  const size = () => { ren.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener("resize", size); size(); setTime(0);
  window.GAME = { get car() { return car; }, set(x, y, h) { spawn(x, y, h, () => true); }, inp, tp, info: ren.info, road, sim, menu, near, sun, scene, roads, start, cam, T, chunks, life, shops, use, setTime, setModel, stick, board, get foot() { return foot; }, get me() { return me; }, set yaw(v) { yaw = v; } };
  // Səhifə yenilənəndə mövqeyi saxlamaq
  const hot = window.claude?.hot; hot?.snapshot?.(() => ({ x: car.x, y: car.y, h: car.h, n: when, playing }));
  const back = d => { if (d && d.x != null) { spawn(d.x, d.y, d.h, () => true); setTime(+d.n || 0); if (d.playing) menu(false); } }; hot?.ready ? hot.ready(back) : back(hot?.data);
  $("go").disabled = false; if (!playing) $("go").textContent = "Sür"; requestAnimationFrame(loop);
})();
