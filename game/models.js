// VAZ avtomobilləri və insan fiqurları. Hamısı koddan qurulur, kənar model faylı yoxdur.
// Maşının ön tərəfi +x, sol tərəfi -z; hündürlük y. Ölçülər metrlədir.
(function (root) {
  "use strict";
  // Zavod ölçüləri: uzunluq, en, hündürlük, oxlar arası; kütlə və güc fizikaya gedir.
  const CARS = {
    "2101": { name: "VAZ-2101", L: 4.07, W: 1.61, H: 1.44, wb: 2.42, belt: .93, hood: .86, trunk: .89, r: .29, spec: { mass: 955, inertia: 1300, a: 1.16, b: 1.26, drag: .43, power: .82, cg: .52 },
      colors: ["#c9b98f", "#7f9aa8", "#a3352a", "#e8e4d6", "#5d7a55"] },
    "2106": { name: "VAZ-2106", L: 4.17, W: 1.61, H: 1.44, wb: 2.42, belt: .93, hood: .87, trunk: .9, r: .29, spec: { mass: 1035, inertia: 1420, a: 1.17, b: 1.25, drag: .43, power: 1, cg: .53 },
      colors: ["#7a1420", "#e9e5d8", "#b8a06a", "#1f3f6b", "#2f5a45", "#17181b"] },
    "2107": { name: "VAZ-2107", L: 4.15, W: 1.62, H: 1.44, wb: 2.42, belt: .93, hood: .88, trunk: .91, r: .29, spec: { mass: 1030, inertia: 1410, a: 1.17, b: 1.25, drag: .44, power: 1.02, cg: .53 },
      colors: ["#f1f0ea", "#17181b", "#6d1622", "#2b4f7c", "#4d5b4a", "#8f979c"] },
    "2121": { name: "VAZ-2121 Niva", L: 3.74, W: 1.68, H: 1.64, wb: 2.2, belt: 1.09, hood: 1.0, trunk: 1.06, r: .34, lift: .13, spec: { mass: 1150, inertia: 1450, a: 1.02, b: 1.18, drag: .58, power: 1.04, cg: .6, offroad: true },
      colors: ["#e7e2d2", "#b5432c", "#3d5b3f", "#c7a24a", "#3a5f86"] },
  };

  function create(T) {
    const V3 = (x, y, z) => new T.Vector3(x, y, z), UP = V3(0, 1, 0), col = new T.Color();
    // Rəngi təpələrdə saxlanan birləşdirilmiş həndəsə: hər maşına az çəkiliş düşür
    class Mix {
      constructor() { this.p = []; this.n = []; this.c = []; }
      add(g, color = "#fff", m) {
        const q = g.index ? g.toNonIndexed() : g.clone(); if (m) q.applyMatrix4(m); if (!q.attributes.normal || m) q.computeVertexNormals();
        const a = q.attributes.position.array, b = q.attributes.normal.array; col.set(color);
        for (let i = 0; i < a.length; i++) { this.p.push(a[i]); this.n.push(b[i]); } for (let i = 0; i < a.length; i += 3) this.c.push(col.r, col.g, col.b); return this;
      }
      box(w, h, d, x, y, z, color, rz = 0, ry = 0) { return this.add(new T.BoxGeometry(w, h, d), color, new T.Matrix4().compose(V3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, rz)), V3(1, 1, 1))); }
      disc(r, t, x, y, z, color, seg = 18) { return this.add(new T.CylinderGeometry(r, r, t, seg).rotateZ(Math.PI / 2), color, new T.Matrix4().makeTranslation(x, y, z)); } // oxu x boyunca
      bar(a, b, w, d, color) { const A = V3(...a), B = V3(...b), q = new T.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize()); return this.add(new T.BoxGeometry(w, A.distanceTo(B) + .02, d), color, new T.Matrix4().compose(A.clone().add(B).multiplyScalar(.5), q, V3(1, 1, 1))); }
      quad(a, b, c, d, color) { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.computeVertexNormals(); return this.add(g, color); }
      done() { const g = new T.BufferGeometry(); for (const [k, v] of [["position", this.p], ["normal", this.n], ["color", this.c]]) g.setAttribute(k, new T.Float32BufferAttribute(v, 3)); g.computeBoundingSphere(); return g; }
    }
    const CH = "#c8ccd0", BL = "#141517", RUB = "#1d1e20", AMB = "#e08a1e", RED = "#8d1613";
    const mats = {
      trim: new T.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .35 }),
      glass: new T.MeshStandardMaterial({ color: 0x1b262b, roughness: .06, metalness: .5, transparent: true, opacity: .62, side: T.DoubleSide }),
      head: new T.MeshBasicMaterial({ color: 0xe6e8e2 }), tail: new T.MeshBasicMaterial({ color: 0x7a1210 }), stop: new T.MeshBasicMaterial({ color: 0xff2a1c }),
      cloth: new T.MeshLambertMaterial({ vertexColors: true }), paint: new Map(),
    };
    const paint = c => { let m = mats.paint.get(c); if (!m) mats.paint.set(c, m = new T.MeshStandardMaterial({ color: c, vertexColors: true, roughness: .24, metalness: .22, envMapIntensity: 1.15 })); return m; };

    function wheel(r) { const m = new Mix(), z = g => g.rotateX(Math.PI / 2);
      m.add(z(new T.CylinderGeometry(r, r, .175, 22)), RUB).add(z(new T.CylinderGeometry(r * .64, r * .64, .185, 20)), "#9da2a6").add(z(new T.CylinderGeometry(r * .5, r * .56, .19, 20)), "#6b7074").add(z(new T.CylinderGeometry(r * .24, r * .27, .215, 14)), CH);
      for (let i = 0; i < 8; i++) m.box(.045, .03, .196, Math.cos(i * .7854) * r * .42, Math.sin(i * .7854) * r * .42, 0, BL, i * .7854);
      return m.done(); }

    function build(id) {
      const C = CARS[id], niva = id === "2121", li = C.lift || 0, x1 = C.L / 2, x0 = -x1, fw = C.wb / 2 + .02, rw = -C.wb / 2 + .02, wa = C.r + .075, wy = C.r, w = C.W / 2, sill = .27 + li, B = C.belt, hw = w - .05;
      const nose = B - (niva ? .1 : .06), p = new Mix(), t = new Mix(), g = new Mix(), hd = new Mix(), tl = new Mix();
      // Kabinə: ön şüşənin altı, damın önü, damın arxası, arxa şüşənin altı
      const wsB = niva ? .5 : .62, wsT = niva ? .1 : .13, rwT = niva ? -1.12 : -.92, rwB = niva ? -1.62 : -1.31, rz = w - .19, bz = w - .07, top = C.H - .035;
      // Gövdənin yan profili, təkər yuvaları ilə
      const s = new T.Shape(); const pts = [[x0 + .03, sill + .12], [x0, B - .3], [x0 + .03, C.trunk - .02], [x0 + .1, C.trunk], [rwB, B], [wsB, B], [wsB + .12, B - .015], [x1 - .12, C.hood], [x1 - .03, nose - .05], [x1, nose - .25], [x1 - .03, sill + .14]];
      pts.forEach((q, i) => i ? s.lineTo(...q) : s.moveTo(...q));
      s.lineTo(fw + wa + .02, sill); s.lineTo(fw + Math.sqrt(wa * wa - (sill - wy) ** 2), sill);
      const arc = cx => { const a = Math.asin(clampA((sill - wy) / wa)); s.absarc(cx, wy, wa, a, Math.PI - a, false); };
      arc(fw); s.lineTo(rw + Math.sqrt(wa * wa - (sill - wy) ** 2), sill); arc(rw); s.lineTo(x0 + .2, sill); s.closePath();
      const body = new T.ExtrudeGeometry(s, { depth: C.W - .14, bevelEnabled: true, bevelSize: .035, bevelThickness: .07, bevelSegments: 3, curveSegments: 14 }); body.translate(0, 0, -(C.W - .14) / 2); p.add(body);
      // Təkər yuvalarının içi və altlıq
      for (const x of [fw, rw]) t.box(wa * 1.95, .34, C.W - .5, x, wy + .14, 0, "#0b0b0c"); t.box(C.L - .7, .1, C.W - .5, 0, sill - .02, 0, "#101012");
      // Dam, dirəklər, şüşələr
      const roof = new T.Shape(); [[rwT - .06, top - .03], [rwT + .1, top + .005], [(wsT + rwT) / 2, top + .035], [wsT - .1, top + .01], [wsT + .06, top - .035], [wsT, top - .055], [rwT, top - .05]].forEach((q, i) => i ? roof.lineTo(...q) : roof.moveTo(...q)); roof.closePath();
      const rg = new T.ExtrudeGeometry(roof, { depth: rz * 2 - .06, bevelEnabled: true, bevelSize: .02, bevelThickness: .045, bevelSegments: 3 }); rg.translate(0, 0, -(rz * 2 - .06) / 2); p.add(rg);
      const bp = niva ? -.52 : -.36, cz = y => bz + (rz - bz) * (y - B) / (top - B);
      for (const k of [1, -1]) {
        const Z = y => k * cz(y);
        p.bar([wsB - .01, B, k * bz], [wsT, top - .02, k * rz], .05, .05); p.bar([bp, B, k * bz], [bp, top - .02, k * rz], .07, .045); { const zb = k * (bz + .022), zt = k * (rz + .022), wd = niva ? .34 : .2, q = [[rwB - .01, B - .03, zb], [rwB + wd + .06, B - .03, zb], [rwT + wd * .75, top - .02, zt], [rwT - .02, top - .02, zt]], inn = q.map(v => [v[0], v[1], v[2] - k * .05]); // arxa dirək
          k > 0 ? (p.quad(...q), p.quad(...inn.slice().reverse())) : (p.quad(...q.slice().reverse()), p.quad(...inn)); p.quad(q[0], q[3], inn[3], inn[0]); p.quad(inn[0], inn[3], q[3], q[0]); }
        g.quad([wsB - .04, B, k * (bz - .015)], [bp, B, k * (bz - .015)], [bp, top - .04, k * (rz - .01)], [wsT - .02, top - .04, k * (rz - .01)]); g.quad([bp, B, k * (bz - .015)], [rwB + .12, B, k * (bz - .015)], [rwT + .04, top - .04, k * (rz - .01)], [bp, top - .04, k * (rz - .01)]);
        // Xrom kəmər, dəstəklər, qapı xətləri, güzgü, yan qoruyucu
        t.box(wsB - rwB - .02, .016, .02, (wsB + rwB) / 2, B + .006, k * (bz + .012), CH); t.bar([wsB - .02, B, k * (bz + .02)], [wsT + .02, top - .01, k * (rz + .02)], .014, .014, CH);
        for (const x of niva ? [bp] : [bp, rwB + .28]) { t.box(.008, B - sill - .16, .012, x, (B + sill) / 2 + .03, k * (w + .006), "#0c0c0d"); t.box(.13, .026, .03, x + .13, B - .1, k * (w + .012), CH); }
        t.box(.008, B - sill - .16, .012, wsB - .06, (B + sill) / 2 + .03, k * (w + .006), "#0c0c0d");
        t.box(.13, .1, .06, wsB - .13, B + .07, k * (w + .06), id === "2101" ? CH : BL);
        const my = niva ? .74 : id === "2107" ? .56 : .6; t.box(fw - rw - 2 * wa - .06, id === "2107" ? .05 : .026, .018, (fw + rw) / 2, my, k * (w + .008), id === "2106" ? CH : BL); if (id !== "2101") t.box(.1, .035, .02, fw + wa + .1, .72 + li, k * (w + .004), AMB);
        t.box(fw - rw - 2 * wa, .05, .03, (fw + rw) / 2, sill + .02, k * (w - .02), "#222325");
      }
      g.quad([wsB, B, -bz + .02], [wsB, B, bz - .02], [wsT + .03, top - .03, rz - .02], [wsT + .03, top - .03, -rz + .02]); g.quad([rwB + .02, B, bz - .04], [rwB + .02, B, -bz + .04], [rwT - .03, top - .03, -rz + .04], [rwT - .03, top - .03, rz - .04]);
      for (const z of [-.42, .1]) t.bar([wsB + .035, B + .02, z], [wsB - .12, B + .16, z + .38], .012, .012, BL); // şüşəsilən
      // Salon: oturacaqlar və panel
      const seat = "#3a2f2a", sy = .5 + li; for (const z of [.36, -.36]) { t.box(.5, .14, .5, -.12, sy + .02, z, seat); t.box(.13, .56, .5, -.42, sy + .32, z, seat, -.2); }
      t.box(.5, .14, 1.2, niva ? -.98 : -.85, sy + .02, 0, seat); t.box(.12, .5, 1.2, niva ? -1.24 : -1.12, sy + .28, 0, seat, -.25); t.box(.3, .16, C.W - .3, .5, B - .06, 0, "#1b1c1f"); t.box(rwB * -1 + .55, .03, C.W - .22, -.4, sy - .12, 0, "#17181a");
      // Ön hissə
      const F = x1 + .03, fy = nose - .2;
      if (id === "2106") { t.box(.04, .24, 1.34, F - .012, fy, 0, BL); for (let i = 0; i < 6; i++) t.box(.012, .008, .66, F + .012, fy - .085 + i * .034, 0, "#54585c"); t.box(.02, .018, 1.36, F + .01, fy + .125, 0, CH); t.box(.02, .018, 1.36, F + .01, fy - .125, 0, CH);
        for (const k of [1, -1]) for (const z of [.58, .4]) { t.disc(.092, .05, F, fy, k * z, CH); hd.disc(.074, .06, F + .003, fy, k * z); } t.box(.02, .06, .06, F + .02, fy, 0, "#7a1420"); }
      else if (id === "2107") { t.box(.05, .33, .5, F, fy + .01, 0, CH); for (let i = 0; i < 11; i++) t.box(.012, .27, .018, F + .025, fy + .01, -.2 + i * .04, "#34373a"); for (const k of [1, -1]) { t.box(.04, .23, .46, F - .012, fy, k * .5, BL); hd.box(.05, .17, .3, F, fy, k * .45); t.box(.05, .17, .1, F, fy, k * .67, AMB); } p.box(.5, .025, .42, x1 - .34, C.hood + .022, 0); }
      else if (id === "2101") { t.box(.04, .22, .86, F - .012, fy, 0, "#2a2c2f"); for (let i = 0; i < 12; i++) t.box(.014, .012, .84, F + .01, fy - .1 + i * .018, 0, i % 2 ? CH : "#54585c"); for (const k of [1, -1]) { t.disc(.115, .05, F - .002, fy, k * .59, CH); hd.disc(.09, .06, F + .004, fy, k * .59); t.box(.03, .05, .13, F - .012, fy - .19, k * .6, "#e9e4d2"); } }
      else { t.box(.04, .26, 1.2, F - .012, fy - .02, 0, BL); for (let i = 0; i < 5; i++) t.box(.014, .014, .74, F + .012, fy - .11 + i * .045, 0, "#4c5054"); for (const k of [1, -1]) { t.disc(.12, .05, F, fy - .02, k * .56, CH); hd.disc(.096, .06, F + .005, fy - .02, k * .56); t.box(.03, .06, .2, F - .012, fy + .16, k * .58, AMB); } }
      // Bamperlər, arxa fənərlər, nömrə yeri
      const by = .46 + li, bc = niva ? "#9a9fa3" : CH; t.box(.09, .1, C.W - .02, x1 + .09, by, 0, bc); t.box(.09, .1, C.W - .02, x0 - .09, by, 0, bc); t.box(.03, .035, C.W, x1 + .135, by, 0, BL); t.box(.03, .035, C.W, x0 - .135, by, 0, BL); for (const k of [1, -1]) { t.box(.22, .1, .06, x1 - .02, by, k * (w - .005), bc); t.box(.22, .1, .06, x0 + .02, by, k * (w - .005), bc); }
      const R = x0 - .03, ry = B - .2; t.box(.02, .13, .56, R - .005, niva ? ry - .06 : .62, 0, "#1a1a1c");
      for (const k of [1, -1]) {
        if (id === "2101") { t.box(.03, .2, .12, R, ry, k * .66, CH); tl.box(.045, .12, .09, R, ry - .03, k * .66); t.box(.045, .05, .09, R, ry + .06, k * .66, AMB); }
        else if (id === "2106") { t.box(.03, .17, .42, R, ry, k * .52, BL); tl.box(.045, .13, .17, R, ry, k * .46); t.box(.045, .13, .1, R, ry, k * .66, AMB); t.box(.045, .06, .08, R, ry - .035, k * .34, "#e9e4d2"); }
        else if (id === "2107") { t.box(.03, .2, .46, R, ry, k * .52, BL); tl.box(.045, .16, .2, R, ry, k * .44); t.box(.045, .16, .11, R, ry, k * .66, AMB); t.box(.045, .16, .07, R, ry, k * .3, "#e9e4d2"); }
        else { tl.box(.045, .1, .16, R, ry - .02, k * .52); t.box(.045, .1, .1, R, ry - .02, k * .67, AMB); t.box(.045, .06, .12, R, ry - .12, k * .52, "#e9e4d2"); }
      }
      t.box(.02, .02, .9, R - .004, C.trunk - .06, 0, id === "2107" ? BL : CH);
      return { C, fw, rw, tz: w - .13, paint: p.done(), trim: t.done(), glass: g.done(), head: hd.done(), tail: tl.done(), wheel: wheel(C.r) };
    }
    const clampA = v => Math.max(-1, Math.min(1, v)), cache = {}, model = id => cache[id] || (cache[id] = build(id));
    const PL = ["10", "66"], plates = [];
    function plateMat(i) { // Azərbaycan nömrəsi: 66 Yevlaxın kodudur
      if (plates[i]) return plates[i]; const c = document.createElement("canvas"); c.width = 256; c.height = 56; const g = c.getContext("2d"), L = "ABCDEFHKLMNPRSTVXZ"; g.fillStyle = "#f6f6f2"; g.fillRect(0, 0, 256, 56); g.strokeStyle = "#111"; g.lineWidth = 4; g.strokeRect(3, 3, 250, 50); g.fillStyle = "#1c4fa0"; g.fillRect(6, 6, 22, 14); g.fillStyle = "#111"; g.font = "700 38px Arial"; g.textAlign = "center";
      g.fillText(`${PL[i % 4 === 0 ? 0 : 1]} ${L[i * 7 % 18]}${L[i * 5 % 18]} ${String(101 + i * 73).slice(-3)}`, 142, 42); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return plates[i] = new T.MeshLambertMaterial({ map: t }); }
    const plG = new T.PlaneGeometry(.52, .112), blobT = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), k = g.createRadialGradient(32, 32, 6, 32, 32, 32); k.addColorStop(0, "rgba(0,0,0,.75)"); k.addColorStop(.6, "rgba(0,0,0,.45)"); k.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = k; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
    const blobM = new T.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), blobG = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    let serial = 0;
    function car(id, color) {
      const m = model(id), g = new T.Group(), body = new T.Group(); g.add(body); const mk = (geo, mat, sh, par = body) => { const o = new T.Mesh(geo, mat); o.castShadow = sh; par.add(o); return o; };
      const pm = mk(m.paint, paint(color), true); pm.receiveShadow = true; mk(m.trim, mats.trim, false); const gl = mk(m.glass, mats.glass, false); gl.renderOrder = 2; mk(m.head, mats.head, false); const tail = mk(m.tail, mats.tail, false);
      const n = plateMat(serial++ % 12); for (const s of [1, -1]) { const o = mk(plG, n, false), niv = id === "2121"; o.position.set(s * (m.C.L / 2 + .155), s > 0 ? .47 + (m.C.lift || 0) : niv ? .85 : .62, 0); if (s < 0) o.position.x = -(m.C.L / 2 + .046); o.rotation.y = s * Math.PI / 2; }
      const wheels = [[m.fw, m.tz], [m.fw, -m.tz], [m.rw, m.tz], [m.rw, -m.tz]].map(([x, z], i) => { const a = new T.Group(); a.position.set(x, m.C.r, z); const o = mk(m.wheel, mats.trim, true, a); g.add(a); return { a, o, front: i < 2 }; });
      const b = mk(blobG, blobM, false, g); b.scale.set(m.C.L * 1.12, 1, m.C.W * 1.3); b.position.y = .015; b.renderOrder = 1;
      const dr = human(serial * 13 + 5, true); dr.g.position.set(-.2, -.3 + (m.C.lift || 0), -.36); dr.g.scale.setScalar(.93); body.add(dr.g); dr.sit(); dr.g.visible = false;
      return { id, color, C: m.C, g, body, wheels, tail, glass: gl, driver: dr.g, paintMesh: pm, setColor(c) { this.color = c; pm.material = paint(c); }, brake(on) { tail.material = on ? mats.stop : mats.tail; } };
    }

    // ---- insan: oynaqlı fiqur (çiyin, dirsək, omba, diz)
    const SKIN = ["#c99a75", "#b98760", "#d7ab88"], HAIR = ["#1a1512", "#2b2019", "#4a4541"], TOP = ["#2b2d31", "#4c5a69", "#6a3a34", "#8b8472", "#23405e", "#d8d3c6", "#50563c"], LEG = ["#25282e", "#33425a", "#4b443b", "#1b1c1f"];
    const part = new Map();
    function human(seed, plain) {
      const r = k => (Math.abs(Math.sin(seed * 12.9898 + k * 78.233)) * 43758.5453) % 1, pk = (a, k) => a[r(k) * a.length | 0];
      const hero = seed === 0, skin = hero ? "#c99a75" : pk(SKIN, 1), hair = hero ? "#1a1512" : pk(HAIR, 2), topc = hero ? "#1f2023" : pk(TOP, 3), leg = hero ? "#33425a" : pk(LEG, 4), cap = hero || r(5) < .35, woman = !hero && r(6) < .4, sc = hero ? 1 : woman ? .94 : .97 + r(7) * .07;
      const cyl = (a, b, h, s = 9) => new T.CylinderGeometry(a, b, h, s), at = (x, y, z, sx = 1, sy = 1, sz = 1) => new T.Matrix4().compose(V3(x, y, z), new T.Quaternion(), V3(sx, sy, sz));
      const geo = (k, f) => { const id = [k, skin, hair, topc, leg, cap, woman, hero].join(); let q = part.get(id); if (!q) { const m = new Mix(); f(m); part.set(id, q = m.done()); } return q; };
      const g = new T.Group(), mk = (geom, par, x, y, z) => { const o = new T.Mesh(geom, mats.cloth); o.castShadow = !plain; o.position.set(x, y, z); par.add(o); return o; };
      const torso = mk(geo("t", m => {
        m.add(cyl(.2, .155, .5, 12), topc, at(0, .27, 0, .68, 1, 1.08)).add(new T.SphereGeometry(.2, 12, 8), topc, at(0, .5, 0, .66, .42, 1.12)).add(cyl(.155, .165, .16, 12), leg, at(0, .0, 0, .8, 1, 1.02));
        if (hero) m.box(.02, .44, .12, .137, .3, 0, "#d9d6cd"); m.add(cyl(.05, .06, .12), skin, at(0, .6, 0)).add(new T.SphereGeometry(.105, 14, 12), skin, at(.012, .745, 0, 1, 1.2, .88)).box(.03, .04, .024, .122, .735, 0, skin);
        if (cap) { m.add(new T.SphereGeometry(.118, 14, 8, 0, 6.3, 0, 1.6), hero ? "#17181a" : "#3a3631", at(-.004, .775, 0, 1.06, .72, .96)).box(.1, .012, .15, .125, .785, 0, hero ? "#17181a" : "#3a3631"); m.add(new T.SphereGeometry(.108, 12, 8), hair, at(-.016, .745, 0, .98, 1, .9)); }
        else m.add(new T.SphereGeometry(.116, 14, 10, 0, 6.3, 0, 1.75), hair, at(-.018, .77, 0, 1, 1.12, .95)); if (woman) m.add(new T.SphereGeometry(.12, 12, 10), hair, at(-.055, .68, 0, .72, 1.45, .95));
        for (const k of [1, -1]) m.box(.012, .014, .022, .11, .765, k * .038, "#14100e");
      }), g, 0, .95, 0);
      const limb = (z, y, a, b, ca, cb, la, lb, foot, par) => { const up = mk(geo("l" + [a, b, ca, cb, foot], m => m.add(cyl(a, b, la), ca, at(0, -la / 2, 0)).add(new T.SphereGeometry(a, 8, 6), ca)), par, 0, y, z);
        const lo = mk(geo("m" + [a, b, ca, cb, foot], m => { m.add(cyl(b, b * .74, lb), cb, at(0, -lb / 2, 0)).add(new T.SphereGeometry(b, 8, 6), cb); if (foot) m.box(.26, .08, .1, .05, -lb - .02, 0, hero ? "#e6e3da" : "#17140f"); else m.add(new T.SphereGeometry(.045, 8, 6), skin, at(0, -lb - .04, 0, .9, 1.35, .6)); }), up, 0, -la, 0); return [up, lo]; };
      const short = r(8) < .3 && !hero, A = [1, -1].map(k => limb(k * .235, .5, .062, .05, topc, short ? skin : topc, .28, .25, false, torso)), L = [1, -1].map(k => limb(k * .095, .93, .088, .066, leg, leg, .43, .4, true, g)); g.scale.setScalar(sc);
      return { g, torso, A, L, ph: r(9) * 6,
        walk(v, dt) { // v m/s: addım və əl hərəkəti
          const k = Math.min(1, v / 1.2), run = Math.min(1, Math.max(0, (v - 2.2) / 2.5)); this.ph += dt * (v > .1 ? 3.4 + v * 1.55 : 0); const s = Math.sin(this.ph), amp = k * (.5 + run * .45);
          for (const [i, q] of [[0, 1], [1, -1]]) { const u = s * q; L[i][0].rotation.z = u * amp + run * .12; L[i][1].rotation.z = -Math.max(0, Math.cos(this.ph) * q) * (.75 * k + run * .75) - .04; A[i][0].rotation.z = -u * amp * .85; A[i][0].rotation.x = -q * .07; A[i][1].rotation.z = .12 + k * .12 + run * 1.15; }
          torso.rotation.z = -run * .16 - k * .02; torso.position.y = .95 + Math.abs(Math.cos(this.ph)) * .03 * k; },
        sit() { torso.rotation.z = .14; for (const i of [0, 1]) { L[i][0].rotation.z = 1.4; L[i][1].rotation.z = -.95; A[i][0].rotation.z = .95; A[i][1].rotation.z = .5; } } };
    }
    return { CARS, car, human, mats, model };
  }
  root.YevlaxModels = { CARS, create };
})(typeof window !== "undefined" ? window : globalThis);
