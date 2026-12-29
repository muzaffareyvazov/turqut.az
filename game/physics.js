// Avtomobil fizikası. DOM və Three.js-dən asılı deyil: Node-da da sınaqdan keçir.
// Koordinatlar: x şərq, y şimal, h istiqamət (radian, saat əqrəbinin əksinə), metr və saniyə.
(function (root) {
  "use strict";
  const G = 9.81;
  const SPEC = {
    mass: 1080, inertia: 1500, a: 1.18, b: 1.24, cg: 0.53, // a, b: ağırlıq mərkəzindən oxlara
    wheelR: 0.3, gears: [3.67, 2.1, 1.36, 1.0, 0.82], reverse: 3.53, final: 3.9, eff: 0.88,
    idle: 850, redline: 6000, drag: 0.42, maxSteer: 0.62, length: 4.1, width: 1.62,
  };
  // dövr/dəq -> Nm (təxminən 75 a.g. klassik sedan)
  const TORQUE = [[0, 60], [850, 78], [2000, 104], [3000, 116], [4000, 112], [5000, 99], [5800, 84], [6300, 40], [6800, 0]];
  function torque(rpm) {
    for (let i = 1; i < TORQUE.length; i++)
      if (rpm <= TORQUE[i][0]) {
        const [x0, y0] = TORQUE[i - 1], [x1, y1] = TORQUE[i];
        return (y0 + (y1 - y0) * (rpm - x0) / (x1 - x0)) * (SPEC.power || 1);
      }
    return 0;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Sadələşdirilmiş Pacejka: bucaq -> yan qüvvə
  const tyre = (slip, load, mu) => -load * mu * Math.sin(1.45 * Math.atan(9.5 * slip));

  function create(x, y, h) {
    return { x, y, h, vx: 0, vy: 0, r: 0, steer: 0, gear: 1, rpm: SPEC.idle, manual: false, shiftT: 0,
      ax: 0, ay: 0, skid: 0, pitch: 0, roll: 0, pv: 0, rv: 0, spin: 0, odo: 0, hit: 0 };
  }

  // in: throttle 0..1, brake 0..1, steer -1..1 (sol müsbət), hand bool; ground: {mu, roll}
  function step(c, inp, ground, dt) {
    const S = SPEC, L = S.a + S.b, spd = Math.abs(c.vx);
    let thr = inp.throttle, brk = inp.brake;
    // Avtomat rejim: dayananda əyləc geri ötürücüyə keçirir
    if (!c.manual) {
      if (c.gear > 0 && brk > 0.1 && thr < 0.05 && c.vx < 0.4) c.gear = -1;
      else if (c.gear < 0 && thr > 0.1 && brk < 0.05 && c.vx > -0.4) c.gear = 1;
      if (c.gear < 0) [thr, brk] = [brk, thr];
    }
    // Sükan: sürət artdıqca bucaq tutuş həddinə qədər azalır, çarx ani dönmür
    const lim = Math.min(S.maxSteer, L * ground.mu * G / Math.max(1, spd * spd) + 0.05);
    const target = inp.steer * lim, rate = (Math.abs(inp.steer) < 0.05 ? 1.9 : 1.25) * (1 / (1 + spd / 45));
    c.steer += clamp(target - c.steer, -rate * dt, rate * dt);

    // Mühərrik və ötürücü
    const ratio = (c.gear < 0 ? -S.reverse : c.gear === 0 ? 0 : S.gears[c.gear - 1]) * S.final;
    const wheelRpm = c.vx / S.wheelR * ratio * 60 / (2 * Math.PI);
    const launch = S.idle + thr * 1700; // debriyaj sürüşməsi
    const want = c.gear === 0 ? S.idle + thr * (S.redline - S.idle) : Math.max(wheelRpm, launch * (Math.abs(wheelRpm) < launch ? 1 : 0), S.idle);
    c.rpm += (Math.min(want, 6700) - c.rpm) * Math.min(1, dt * 9);
    c.shiftT = Math.max(0, c.shiftT - dt);
    if (!c.manual && c.gear > 0 && c.shiftT === 0) {
      const up = 2500 + thr * 3100, down = 1250 + thr * 1500;
      if (wheelRpm > up && c.gear < S.gears.length) { c.gear++; c.shiftT = 0.32; }
      else if (c.gear > 1 && wheelRpm < down) {
        const next = wheelRpm * S.gears[c.gear - 2] / S.gears[c.gear - 1];
        if (next < up * 0.92) { c.gear--; c.shiftT = 0.25; }
      }
    }
    let drive = 0;
    if (c.shiftT < 0.08 && c.gear !== 0) {
      const over = wheelRpm > 6500;
      drive = (over ? 0 : thr * torque(Math.max(c.rpm, S.idle))) * ratio * S.eff / S.wheelR;
      if (thr < 0.05 && spd > 1.5) drive -= Math.sign(c.vx) * Math.min(38, 10 + c.rpm * 0.006) * Math.abs(ratio) / S.wheelR; // mühərriklə əyləc
    }

    // Oxlara düşən yük
    const W = S.mass * G, shift = S.mass * clamp(c.ax, -9, 9) * S.cg / L;
    const Nf = Math.max(300, W * S.b / L - shift), Nr = Math.max(300, W * S.a / L + shift), mu = ground.mu;

    // Uzununa qüvvələr (arxa ötürücülü); təkər tutuşunu aşa bilməz
    const dir = Math.abs(c.vx) < 0.05 ? 0 : Math.sign(c.vx);
    const bf = Math.min(brk * W * 0.62, Nf * mu * 0.96), br = Math.min(brk * W * 0.3, Nr * mu * 0.9);
    let Fxr = clamp(drive, -Nr * mu, Nr * mu) - dir * br, Fxf = -dir * bf;
    const wheelspin = Math.abs(drive) > Nr * mu;
    if (inp.hand) Fxr = -dir * Nr * mu * 0.85;
    const resist = S.drag * c.vx * Math.abs(c.vx) + dir * ground.roll * W;

    // Yan qüvvələr
    const vxs = Math.max(spd, 1.2), sgn = c.vx < 0 ? -1 : 1;
    const af = Math.atan2(c.vy + S.a * c.r, vxs) - c.steer * sgn, ar = Math.atan2(c.vy - S.b * c.r, vxs);
    const ell = (fx, n) => Math.sqrt(Math.max(0.12, 1 - Math.pow(fx / (n * mu), 2)));
    const Fyf = tyre(af, Nf, mu) * ell(Fxf, Nf);
    const Fyr = tyre(ar, Nr, mu * (inp.hand ? 0.55 : 1.04)) * (inp.hand ? 1 : ell(Fxr, Nr));

    const cs = Math.cos(c.steer), sn = Math.sin(c.steer);
    const fx = Fxr + Fxf * cs - Fyf * sn - resist, fy = Fyr + Fyf * cs + Fxf * sn;
    const ax = fx / S.mass, ay = fy / S.mass;
    const old = c.vx;
    c.vx += (ax + c.r * c.vy) * dt;
    c.vy += (ay - c.r * c.vx) * dt;
    c.r += (S.a * (Fyf * cs + Fxf * sn) - S.b * Fyr) / S.inertia * dt;
    // Əyləc və müqavimət maşını geri itələməsin
    if (old !== 0 && Math.sign(c.vx) !== Math.sign(old) && Math.abs(drive) < resist * dir + brk * W * 0.5 + (inp.hand ? W : 0) + ground.roll * W) c.vx = 0;
    if (spd < 0.05 && (brk > 0.1 || inp.hand) && Math.abs(drive) < W * 0.3) c.vx = 0;
    // Yüngül sabitlik köməyi: əl əyləci çəkilməyibsə, maşın öz oxu ətrafında asan fırlanmır
    const rmax = ground.mu * G / Math.max(spd, 4);
    if (!inp.hand && Math.abs(c.r) > rmax) c.r += (Math.sign(c.r) * rmax - c.r) * Math.min(1, dt * 7);
    // Aşağı sürətdə kinematik model: təkər modeli orada sabit deyil
    const k = clamp(1 - (spd - 1) / 3, 0, 1);
    if (k > 0) {
      const rk = c.vx * Math.tan(c.steer) / L, m = 1 - Math.exp(-k * 30 * dt);
      c.r += (rk - c.r) * m;
      c.vy += (rk * S.b - c.vy) * m;
    }
    const ch = Math.cos(c.h), sh = Math.sin(c.h);
    c.x += (c.vx * ch - c.vy * sh) * dt;
    c.y += (c.vx * sh + c.vy * ch) * dt;
    c.h += c.r * dt;
    c.ax += (ax - c.ax) * Math.min(1, dt * 12);
    c.ay += (c.vx * c.r - c.ay) * Math.min(1, dt * 12);
    c.odo += Math.hypot(c.vx, c.vy) * dt;
    c.spin += (inp.hand ? 0 : c.vx) / S.wheelR * dt;
    const slide = Math.max(Math.abs(ar), Math.abs(af)) - 0.13;
    c.skid = spd > 3 ? clamp(slide * 5, 0, 1) : 0;
    if (wheelspin && spd < 14) c.skid = Math.max(c.skid, 0.5);
    if (brk > 0.9 && spd > 4) c.skid = Math.max(c.skid, 0.35);
    if (inp.hand && spd > 3) c.skid = Math.max(c.skid, 0.7);
    // Asqı: gövdənin yırğalanması
    c.pv += ((c.ax * 0.0075 - c.pitch) * 85 - c.pv * 9) * dt; c.pitch += c.pv * dt;
    c.rv += ((c.ay * 0.0085 - c.roll) * 85 - c.rv * 9) * dt; c.roll += c.rv * dt;
  }

  // Toqquşma: maşın üç dairədir, maneələr parça və dairələrdir.
  const CIRC = [1.35, 0, -1.35], CR = 0.84;
  function collide(c, segs, posts) {
    let worst = 0;
    for (const off of CIRC) {
      const px = c.x + Math.cos(c.h) * off, py = c.y + Math.sin(c.h) * off;
      const push = (nx, ny, depth) => {
        c.x += nx * depth; c.y += ny * depth;
        const ch = Math.cos(c.h), sh = Math.sin(c.h), rx = px - c.x, ry = py - c.y;
        let wx = c.vx * ch - c.vy * sh, wy = c.vx * sh + c.vy * ch;
        const vn = (wx - c.r * ry) * nx + (wy + c.r * rx) * ny;
        if (vn >= 0) return;
        const rn = rx * ny - ry * nx, j = -(1.18) * vn / (1 / SPEC.mass + rn * rn / SPEC.inertia);
        wx += j * nx / SPEC.mass; wy += j * ny / SPEC.mass;
        c.r = clamp(c.r + rn * j / SPEC.inertia, -3, 3);
        const tx = -ny, ty = nx, vt = wx * tx + wy * ty, f = Math.min(Math.abs(vt), 0.25 * -vn) * Math.sign(vt);
        wx -= f * tx; wy -= f * ty;
        c.vx = wx * ch + wy * sh; c.vy = -wx * sh + wy * ch;
        worst = Math.max(worst, -vn);
      };
      for (const s of segs) {
        const dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy || 1e-6;
        const t = clamp(((px - s[0]) * dx + (py - s[1]) * dy) / l2, 0, 1);
        const ex = px - s[0] - t * dx, ey = py - s[1] - t * dy, d = Math.hypot(ex, ey);
        if (d < CR && d > 1e-6) push(ex / d, ey / d, CR - d);
      }
      for (const p of posts) {
        const ex = px - p[0], ey = py - p[1], d = Math.hypot(ex, ey), R = CR + p[2];
        if (d < R && d > 1e-6) push(ex / d, ey / d, R - d);
      }
    }
    return worst;
  }

  root.CarPhysics = { SPEC, create, step, collide, clamp };
})(typeof window !== "undefined" ? window : globalThis);
