// Şəhərin canlı hissəsi: küçədəki maşınlar, saxlanmış maşınlar və piyadalar.
// Yollar qrafikdir: eyni nöqtəni bölüşən yollar yolayrıcı sayılır.
(function (root) {
  "use strict";
  root.YevlaxLife = function (o) {
    const { T, scene, V, roads, road, near, touch, honk } = o, R = Math.random, MAIN = new Set(["trunk", "primary", "secondary", "tertiary"]), SKIP = new Set(["service", "track", "unknown"]);
    const MAXT = touch ? 11 : 20, MAXP = touch ? 7 : 12, MAXH = touch ? 9 : 18, FAR = touch ? 190 : 240, ids = ["2107", "2106", "2107", "2106", "2101", "2121"];
    const key = p => p[0] + "," + p[1], nodes = new Map(); roads.forEach(r => r.p.forEach((p, i) => { const k = key(p); let a = nodes.get(k); if (!a) nodes.set(k, a = []); a.push([r, i]); }));
    const cars = [], peds = [], wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot;
    let night = false, seed = 1, tick = 0;
    const glow = (() => { const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d"), k = g.createRadialGradient(32, 104, 2, 32, 76, 60); k.addColorStop(0, "rgba(255,240,200,.85)"); k.addColorStop(.4, "rgba(255,232,180,.32)"); k.addColorStop(1, "rgba(255,225,170,0)"); g.scale(.62, 1); g.translate(19.5, 0); g.fillStyle = k; g.fillRect(-32, 0, 140, 128); return new T.CanvasTexture(c); })();
    const beamM = new T.MeshBasicMaterial({ map: glow, transparent: true, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), beamG = new T.PlaneGeometry(8, 17).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(9.4, .03, 0);

    // ---- yol boyu hərəkət
    const seg = a => { const p = a.r.p, u = p[a.i], v = p[a.i + a.d], l = hyp(v[0] - u[0], v[1] - u[1]) || .01; a.u = u; a.l = l; a.dx = (v[0] - u[0]) / l; a.dy = (v[1] - u[1]) / l; };
    function choose(a, foot) { // növbəti yol: yolayrıcında təsadüfi, əsas küçələrə üstünlüklə
      const at = a.r.p[a.i + a.d], list = []; let sum = 0;
      for (const [r, j] of nodes.get(key(at))) for (const d of [1, -1]) {
        const q = r.p[j + d]; if (!q || (r === a.r && d === -a.d && j === a.i + a.d)) continue; const l = hyp(q[0] - at[0], q[1] - at[1]) || .01, c = ((q[0] - at[0]) * a.dx + (q[1] - at[1]) * a.dy) / l; if (c < -.75) continue;
        const w = (SKIP.has(r.c) ? foot ? .3 : .01 : MAIN.has(r.c) ? 5 : 1) * (r === a.r ? 2 : 1) * (c > .8 ? 2 : 1); list.push([w, r, j, d, c]); sum += w;
      }
      let k = R() * sum; for (const e of list) if ((k -= e[0]) <= 0) return e; return null;
    }
    const enter = (a, foot) => { seg(a); a.next = choose(a, foot); };
    function advance(a, ds, foot) { a.s += ds; let n = 0; while (a.s >= a.l && n++ < 9) { a.s -= a.l; if (a.next) { a.r = a.next[1]; a.i = a.next[2]; a.d = a.next[3]; } else { a.i += a.d; a.d = -a.d; } enter(a, foot); } }
    const spot = (a, off) => [a.u[0] + a.dx * a.s + a.dy * off, a.u[1] + a.dy * a.s - a.dx * off];
    const lane = r => Math.max(1.15, r.w / 4);
    function join(a, x, y, foot, h) { const q = road(x, y, 2, r => !SKIP.has(r.c)); if (!q) return false; a.r = q.r; const d = h == null ? R() < .5 ? 1 : -1 : Math.cos(q.h - h) >= 0 ? 1 : -1; a.d = d; a.i = d > 0 ? q.i - 1 : q.i; seg(a); a.s = Math.min(a.l * .98, Math.max(0, (q.x - a.u[0]) * a.dx + (q.y - a.u[1]) * a.dy)); enter(a, foot); return true; }

    const free = (x, y, r) => { const [s, p] = near(x, y); for (const e of s) { const dx = e[2] - e[0], dy = e[3] - e[1], t = Math.max(0, Math.min(1, ((x - e[0]) * dx + (y - e[1]) * dy) / (dx * dx + dy * dy || 1))); if (hyp(x - e[0] - t * dx, y - e[1] - t * dy) < r) return false; } for (const e of p) if (hyp(x - e[0], y - e[1]) < r + e[2]) return false; return true; };
    const apart = (x, y, r) => cars.every(c => hyp(c.x - x, c.y - y) > r);
    function addCar(id, color, x, y, h, mode) { const m = V.car(id, color); scene.add(m.g); const c = { m, x, y, h, mode, v: 0, vx: 0, vy: 0, w: 0, spin: 0, st: 0, t: 0, stuck: 0, driver: mode === "traffic" }; const b = new T.Mesh(beamG, beamM); b.renderOrder = 2; b.visible = false; b.position.x = m.C.L / 2 - 1; m.g.add(b); c.beam = b; cars.push(c); show(c); return c; }
    function drop(c) { scene.remove(c.m.g); cars.splice(cars.indexOf(c), 1); }
    function show(c) { c.m.g.position.set(c.x, 0, -c.y); c.m.g.rotation.y = c.h; for (const w of c.m.wheels) { w.o.rotation.z = -c.spin; w.a.rotation.y = w.front ? c.st : 0; } }
    function where(f, min) { // kameranın görmədiyi yerdə yer seç
      const a = R() * 6.28, d = min + R() * (FAR * .85 - min), x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d; if (d < 110 && min > 30 && Math.cos(a - f.look) > .35) return null; return [x, y]; }
    function spawnTraffic(f, min) { const p = where(f, min); if (!p) return; const a = { s: 0 }; if (!join(a, ...p)) return; if (a.r.w < 4.5) return; const [x, y] = spot(a, lane(a.r)); if (hyp(x - f.x, y - f.y) < min || !apart(x, y, 16)) return; const id = ids[R() * ids.length | 0], cl = V.CARS[id].colors; Object.assign(addCar(id, cl[R() * cl.length | 0], x, y, Math.atan2(a.dy, a.dx), "traffic"), a, { v: 6, cruise: .8 + R() * .35 }); }
    function spawnParked(f, min) { const p = where(f, min); if (!p) return; const q = road(...p, 1, r => !SKIP.has(r.c) && r.w >= 5); if (!q) return; const k = R() < .5 ? 1 : -1, off = q.r.w / 2 + .45, x = q.x - Math.sin(q.h) * off * k, y = q.y + Math.cos(q.h) * off * k, h = q.h + (k > 0 ? Math.PI : 0); if (hyp(x - f.x, y - f.y) < Math.max(9, min) || !apart(x, y, 7)) return;
      for (const e of [-1.5, 0, 1.5]) { const X = x + Math.cos(h) * e, Y = y + Math.sin(h) * e; if (!free(X, Y, 1)) return; const z = road(X, Y, 1, r => r !== q.r); if (z && z.d < 2.5) return; } const id = ids[R() * ids.length | 0], cl = V.CARS[id].colors; addCar(id, cl[R() * cl.length | 0], x, y, h, "parked"); }
    function addPed(x, y, a) { const m = V.human(1 + seed++ % 40); scene.add(m.g); const p = Object.assign({ m, x, y, h: 0, v: 0, pace: 1.1 + R() * .5, side: R() < .5 ? 1 : -1, t: 0, st: "walk" }, a); peds.push(p); return p; }
    function spawnPed(f, min) { const p = where(f, min); if (!p) return; const a = { s: 0 }; if (!join(a, p[0], p[1], true)) return; const k = R() < .5 ? 1 : -1, [x, y] = spot(a, (a.r.w / 2 + 1.1) * k); if (hyp(x - f.x, y - f.y) < min || !free(x, y, .35)) return; addPed(x, y, { ...a, side: k }); }

    // ---- hər kadr
    function drive(c, dt, f, all) {
      const top = (MAIN.has(c.r.c) ? 11.5 : 7) * c.cruise; let want = top; const turn = c.next ? c.next[4] : -1, left = c.l - c.s; if (turn < .86 && left < 16) want = Math.min(want, 3.6 + left * .35);
      const ch = Math.cos(c.h), sh = Math.sin(c.h); let block = null; c.ghost = Math.max(0, (c.ghost || 0) - dt);
      for (const e of all) { if (e === c || (c.ghost && !e.me)) continue; const dx = e.x - c.x, dy = e.y - c.y, fr = dx * ch + dy * sh, la = Math.abs(-dx * sh + dy * ch); if (fr < .5 || fr > 7 + c.v * 1.7 || la > (e.ped ? 1.3 : 1.65)) continue; const g = Math.max(0, (fr - (e.ped ? 4 : 6)) * .8); if (g < want) { want = g; block = e; } }
      c.v += Math.max(-7.5 * dt, Math.min(2.4 * dt, want - c.v)); c.stuck = block && c.v < .4 ? c.stuck + dt : 0;
      if (c.stuck > 2.2 && block && block.me && !(c.hk > 0)) { honk(hyp(c.x - f.x, c.y - f.y)); c.hk = 3 + R() * 3; } c.hk = Math.max(0, (c.hk || 0) - dt); if (c.stuck > 7) { c.ghost = 3; c.stuck = 0; }
      advance(c, c.v * dt); const [lx, ly] = spot(c, lane(c.r)), k = 1 - Math.exp(-dt * 3.6), ox = c.x, oy = c.y; c.x += (lx - c.x) * k; c.y += (ly - c.y) * k; const mx = c.x - ox, my = c.y - oy, ml = hyp(mx, my);
      if (ml > .004) { const dh = wrap(Math.atan2(my, mx) - c.h) * (1 - Math.exp(-dt * 9)); c.h += dh; c.st += (Math.max(-.5, Math.min(.5, dh / Math.max(ml, .02) * c.m.C.wb)) - c.st) * Math.min(1, dt * 8); } c.spin += ml / c.m.C.r; c.m.brake(want < c.v - .6 || c.v < .3); }
    function loose(c, dt) { // vurulmuş maşın sürüşüb dayanır
      const v = hyp(c.vx, c.vy); if (v > .15) { const k = Math.max(0, 1 - 5.2 * dt / v); c.x += c.vx * dt; c.y += c.vy * dt; c.h += c.w * dt; c.vx *= k; c.vy *= k; c.w *= Math.exp(-2.2 * dt); if (!free(c.x, c.y, 1.05)) { c.x -= c.vx * dt * 1.5; c.y -= c.vy * dt * 1.5; c.vx *= -.2; c.vy *= -.2; } c.t = 0; }
      else if ((c.t += dt) > 4) { if (c.driver && join(c, c.x, c.y, false, c.h)) { c.mode = "traffic"; c.v = 0; c.cruise = c.cruise || 1; } else c.mode = "parked"; } }
    function strike(c, vx, vy, px, py) { const dx = c.x - px, dy = c.y - py; const own = c.mode === "traffic" ? c.v * .3 : 0; c.mode = "loose"; c.t = 0; c.vx = vx * .6 + Math.cos(c.h) * own; c.vy = vy * .6 + Math.sin(c.h) * own; c.w = Math.max(-2.4, Math.min(2.4, (dx * vy - dy * vx) * -.05)); c.v = 0; }
    function person(p, dt, f, fast) {
      const m = p.m;
      if (p.st === "down") { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; const k = Math.exp(-dt * 3); p.vx *= k; p.vy *= k; const q = Math.min(1, (3.8 - p.t) * 4), up = Math.min(1, Math.max(0, p.t) * 1.6); m.g.rotation.z = 1.5 * q * up; m.g.position.set(p.x, .12 * q * up, -p.y); if (p.t <= 0) { m.g.rotation.z = 0; p.st = "flee"; p.t = 3; p.fh = R() * 6.28; } return; }
      for (const c of fast) { const dx = p.x - c.x, dy = p.y - c.y, d = hyp(dx, dy); if (d > 13) continue; const v = hyp(c.wx, c.wy), fr = (dx * c.wx + dy * c.wy) / v, la = (-dx * c.wy + dy * c.wx) / v;
        if (d < 2.3 && Math.abs(la) < 1.05 && Math.abs(fr) < 2.35 && v > 2.4) { p.st = "down"; p.t = 3.8; p.vx = c.wx * .7; p.vy = c.wy * .7; return; } if (fr > 0 && fr < 3 + v * .7 && Math.abs(la) < 2.1 && v > 4) { p.st = "flee"; p.t = .8; p.fh = Math.atan2(c.wx * Math.sign(la || 1), -c.wy * Math.sign(la || 1)); } }
      if (p.st === "flee") { p.v += (4.6 - p.v) * Math.min(1, dt * 9); const x = p.x + Math.cos(p.fh) * p.v * dt, y = p.y + Math.sin(p.fh) * p.v * dt; if (free(x, y, .3)) { p.x = x; p.y = y; } else p.fh += 1.7; p.h += wrap(p.fh - p.h) * Math.min(1, dt * 10); if ((p.t -= dt) <= 0) { p.st = "walk"; if (!join(p, p.x, p.y, true, p.h)) p.t = 1; } }
      else { p.v += (p.pace - p.v) * Math.min(1, dt * 4); advance(p, p.v * dt, true); const [lx, ly] = spot(p, (p.r.w / 2 + 1.1) * p.side), dx = lx - p.x, dy = ly - p.y, d = hyp(dx, dy) || 1, st = Math.min(d, p.v * 1.35 * dt), x = p.x + dx / d * st, y = p.y + dy / d * st;
        if (free(x, y, .26)) { p.x = x; p.y = y; p.bad = 0; } else if ((p.bad = (p.bad || 0) + dt) > .6) { p.bad = 0; p.i += p.d; p.d = -p.d; p.s = Math.max(0, p.l - p.s); enter(p, true); p.side = -p.side; if (R() < .4) p.side = -p.side; } if (d > .3) p.h += wrap(Math.atan2(dy, dx) - p.h) * Math.min(1, dt * 7); }
      m.g.position.set(p.x, 0, -p.y); m.g.rotation.y = p.h; m.walk(p.v, dt); }
    let started = false;
    function update(dt, f) { // f: {x, y, look, car: aktiv maşın və ya null, foot, vx, vy}
      if (!started) { started = true; for (let i = 0; i < 260; i++) { if (cars.filter(c => c.mode === "traffic").length < MAXT * .8) spawnTraffic(f, 16); if (cars.filter(c => c.mode === "parked").length < MAXP) spawnParked(f, 9); if (peds.length < MAXH * .9) spawnPed(f, 6); } }
      if (++tick % 9 === 0) { let t = 0, p = 0; for (const c of [...cars]) { if (c.mode === "player") continue; if (hyp(c.x - f.x, c.y - f.y) > (c.keep ? 900 : FAR)) { drop(c); continue; } c.mode === "parked" ? p++ : t++; } for (const h of [...peds]) if (hyp(h.x - f.x, h.y - f.y) > FAR * .8) { scene.remove(h.m.g); peds.splice(peds.indexOf(h), 1); }
        if (t < MAXT) spawnTraffic(f, 70); if (p < MAXP) spawnParked(f, 60); if (peds.length < MAXH) spawnPed(f, 45); }
      const all = cars.map(c => c), me = { x: f.x, y: f.y, me: true, ped: f.foot }; all.push(me); for (const p of peds) all.push({ x: p.x, y: p.y, ped: true });
      const fast = []; for (const c of cars) { if (c.mode === "player") { c.wx = f.vx; c.wy = f.vy; } else if (c.mode === "traffic") { c.wx = Math.cos(c.h) * c.v; c.wy = Math.sin(c.h) * c.v; } else { c.wx = c.vx; c.wy = c.vy; } if (hyp(c.wx, c.wy) > 2.4) fast.push(c); }
      for (const c of cars) { if (c.mode === "player") { c.beam.visible = night; continue; } if (c.mode === "traffic") drive(c, dt, f, all.filter(e => Math.abs(e.x - c.x) < 32 && Math.abs(e.y - c.y) < 32 && !(e.mode === "player"))); else if (c.mode === "loose") loose(c, dt);
        show(c); const d = hyp(c.x - f.x, c.y - f.y); c.m.driver.visible = !!c.driver && d < 60; c.beam.visible = night && !!c.driver; }
      for (const p of peds) person(p, dt, f, fast);
    }
    const posts = (x, y, R0 = 9) => { const o = []; for (const c of cars) if (c.mode !== "player" && hyp(c.x - x, c.y - y) < R0) for (const k of [-1.32, 0, 1.32]) o.push([c.x + Math.cos(c.h) * k, c.y + Math.sin(c.h) * k, .8]); return o; };
    function contact(x, y, h, vx, vy) { let hit = 0; for (const c of cars) { if (c.mode === "player" || hyp(c.x - x, c.y - y) > 5) continue; let d = 9; for (const a of [-1.35, 0, 1.35]) for (const b of [-1.32, 0, 1.32]) d = Math.min(d, hyp(x + Math.cos(h) * a - c.x - Math.cos(c.h) * b, y + Math.sin(h) * a - c.y - Math.sin(c.h) * b)); if (d < 1.72 && (vx * (c.x - x) + vy * (c.y - y)) > 1.2 * hyp(c.x - x, c.y - y)) { strike(c, vx, vy, x, y); hit = 1; } } return hit; }
    const nearest = (x, y, r) => { let b = null, bd = r; for (const c of cars) { const d = Math.min(...[-1.2, 0, 1.2].map(k => hyp(c.x + Math.cos(c.h) * k - x, c.y + Math.sin(c.h) * k - y))); if (d < bd) { bd = d; b = c; } } return b; };
    function eject(c) { c.driver = false; const a = { s: 0 }; if (!join(a, c.x, c.y, true)) return; const s = c.h - Math.PI / 2; addPed(c.x + Math.cos(s) * 1.5, c.y + Math.sin(s) * 1.5, { ...a, st: "flee", t: 2.5, fh: s }); }
    return { cars, peds, update, posts, contact, nearest, eject, addCar, drop, show, free, setNight(v) { night = v; }, clear(f) { for (const c of [...cars]) if (c.mode !== "player" && !c.keep) drop(c); for (const p of peds.splice(0)) scene.remove(p.m.g); started = false; } };
  };
})(typeof window !== "undefined" ? window : globalThis);
