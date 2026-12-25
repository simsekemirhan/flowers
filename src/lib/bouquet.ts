import * as THREE from "three";
import {
  Builder,
  V3,
  addLeaf,
  addStem,
  clamp,
  mix,
  mix3,
  mulberry32,
  sm,
  norm,
  cross,
  sub,
  add3,
  scl,
} from "./builder";

/* reference-image pixel -> world units */
export const PX = (px: number, py: number, z = 0): V3 => [(px - 512) / 105, (800 - py) / 105, z];

const DENSITY = 250;

/* ------------------------------------------------------------------ */
/*  ROSE                                                               */
/* ------------------------------------------------------------------ */
interface RoseOpts {
  center: V3;
  axis: V3;
  R: number;
  open: number; // 0 bud .. 1 fully open
  tone: number; // 0 hot pink .. 1 deep magenta
  seed: number;
  spin: number;
}

const RINGS = [
  { n: 3, r0: 0.09, y0: 0.02, L: 0.5, b0: 0.03, b1: 0.2, s: 1.55 },
  { n: 4, r0: 0.15, y0: -0.04, L: 0.62, b0: 0.06, b1: 0.42, s: 1.3 },
  { n: 5, r0: 0.21, y0: -0.1, L: 0.78, b0: 0.1, b1: 0.78, s: 1.12 },
  { n: 6, r0: 0.27, y0: -0.18, L: 0.92, b0: 0.2, b1: 1.12, s: 1.0 },
  { n: 7, r0: 0.33, y0: -0.28, L: 1.05, b0: 0.35, b1: 1.5, s: 0.92 },
  { n: 6, r0: 0.4, y0: -0.38, L: 1.05, b0: 0.55, b1: 1.85, s: 0.82 },
];

function widthProfile(v: number) {
  let w = v < 0.55 ? 0.38 + 0.62 * sm(0, 1, v / 0.55) : 1;
  if (v > 0.7) {
    const e = (v - 0.7) / 0.3;
    w *= Math.sqrt(Math.max(0.0, 1 - 0.92 * e * e));
  }
  return w;
}

export function addRose(B: Builder, o: RoseOpts) {
  const rng = mulberry32(o.seed);
  const axis = new THREE.Vector3(...o.axis).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  const sc = o.open < 0.5 ? o.R / 0.7 : o.R / 1.38;
  const tv = new THREE.Vector3();
  const toW = (l: V3): V3 => {
    tv.set(l[0], l[1], l[2]).multiplyScalar(sc).applyQuaternion(q);
    return [tv.x + o.center[0], tv.y + o.center[1], tv.z + o.center[2]];
  };
  const dirW = (l: V3): V3 => {
    tv.set(l[0], l[1], l[2]).applyQuaternion(q);
    return [tv.x, tv.y, tv.z];
  };

  // palette
  const deep: V3 = mix3([0.78, 0.0, 0.28], [0.55, 0.0, 0.34], o.tone);
  const midc: V3 = mix3([1.0, 0.02, 0.42], [0.95, 0.0, 0.5], o.tone);
  const lite: V3 = mix3([1.0, 0.3, 0.66], [1.0, 0.22, 0.64], o.tone);
  const rim: V3 = [1.0, 0.55, 0.85];

  const pivot: V3 = o.center;
  const openF = o.open;
  const ringsUsed = RINGS.length;

  for (let ri = 0; ri < ringsUsed; ri++) {
    if (ri >= 4 && openF < 0.55) continue;
    if (ri === 5 && openF < 0.8) continue;
    const rg = RINGS[ri];
    const t = ri / (ringsUsed - 1);
    const bOpen = 0.35 + 0.65 * openF;
    for (let i = 0; i < rg.n; i++) {
      const a = o.spin + ri * 0.93 + (i * Math.PI * 2) / rg.n + (rng() - 0.5) * 0.28;
      const b0 = rg.b0 + (rng() - 0.5) * 0.05;
      const b1 = rg.b1 * (ri <= 1 ? 0.6 + 0.4 * openF : bOpen) + (rng() - 0.5) * 0.2;
      const L = rg.L * (0.93 + rng() * 0.14);
      const r0 = rg.r0 + (i % 2) * 0.014 + rng() * 0.01;
      const y0 = rg.y0 + (rng() - 0.5) * 0.04;
      const spiral = 0.05 + 0.02 * ri;
      const cup = mix(0.07, -0.16, t);
      const curl = 0.55 * t * (0.4 + 0.6 * openF);
      const ruffle = 0.012 + 0.035 * t * openF;
      const ph = rng() * 6.28;
      const s = rg.s;
      const ptone = 0.72 + rng() * 0.5;
      // profile table
      const N = 28;
      const rr: number[] = [];
      const yy: number[] = [];
      let r = r0,
        y = y0;
      for (let k = 0; k <= N; k++) {
        const v = k / N;
        rr.push(r);
        yy.push(y);
        const beta = b0 + (b1 - b0) * Math.pow(v, 1.35) + curl * sm(0.72, 1, v);
        r += Math.sin(beta) * (L / N);
        y += Math.cos(beta) * (L / N);
      }
      const look = (arr: number[], v: number) => {
        const f = clamp(v) * N;
        const k = Math.min(N - 1, Math.floor(f));
        return arr[k] + (arr[k + 1] - arr[k]) * (f - k);
      };
      const fn = (u: number, v: number): V3 => {
        const prof = widthProfile(v);
        const phi = a + u * s * prof;
        const rf = sm(0.55, 1, v);
        const rv =
          look(rr, v) +
          spiral * u * (0.4 + 0.6 * v) +
          ruffle * Math.sin(u * 3.4 + ph) * rf * (0.5 + 0.5 * Math.abs(u));
        const yv =
          look(yy, v) +
          cup * u * u * (0.25 + v) +
          ruffle * 0.8 * Math.cos(u * 4.1 + ph * 1.3) * rf * Math.abs(u);
        return toW([rv * Math.cos(phi), yv, rv * Math.sin(phi)]);
      };
      B.add({
        fn,
        nu: 12,
        nv: 14,
        density: DENSITY,
        rng,
        pivot,
        size: 0.095,
        dark: 0.14,
        offset: 0.015,
        color: (c) => {
          const v = c.v;
          const au = Math.abs(c.u);
          const rimB = Math.max(sm(0.8, 1, au), sm(0.86, 1, v));
          const lip = sm(0.55, 0.95, v);
          const ao = 0.04 + 0.96 * sm(0.12, 0.78, v);
          const body = mix3(deep, midc, sm(0.1, 0.85, v));
          const vein = 0.88 + 0.12 * Math.sin(c.u * 15 + v * 4 + ri);
          const k = (0.3 + c.shade * 0.7) * ao * (0.7 + 0.3 * t) * vein * ptone;
          const e = rimB * (0.65 + 0.5 * c.shade) * ptone * (0.3 + 0.7 * sm(0.08, 0.45, v));
          return [
            body[0] * k + rim[0] * e + lite[0] * lip * 0.18 * ao + c.spec * 0.2,
            body[1] * k + rim[1] * e * 0.75 + lite[1] * lip * 0.12 * ao + c.spec * 0.1,
            body[2] * k + rim[2] * e * 0.9 + lite[2] * lip * 0.16 * ao + c.spec * 0.2,
          ];
        },
      });
    }
  }

  // spiral swirl at the heart of the rose
  {
    const turns = 2.1;
    const T = turns * Math.PI * 2;
    const rc = 0.2;
    const ph0 = rng() * 6.28 + o.spin;
    for (let arm = 0; arm < 2; arm++) {
      const fn = (u: number, v: number): V3 => {
        const w = (u + 1) / 2;
        const th = ph0 + arm * Math.PI + v * T;
        const rad = 0.02 + rc * Math.pow(v, 0.9);
        const top = 0.62 - 0.55 * Math.pow(v, 1.4) + 0.16 * (1 - v);
        const r2 = rad + w * 0.045;
        const y = top - w * 0.2 + 0.0;
        return toW([r2 * Math.cos(th), y, r2 * Math.sin(th)]);
      };
      B.add({
        fn,
        nu: 4,
        nv: 40,
        density: DENSITY * 1.1,
        rng,
        pivot,
        size: 0.075,
        dark: 0.17,
        offset: 0.02,
        color: (c) => {
          const w = (c.u + 1) / 2;
          const top = 1 - w;
          const col = mix3(deep, lite, top * 0.9);
          const k = (0.4 + c.shade * 0.8) * (0.45 + 0.55 * c.v);
          return [
            col[0] * k + top * 0.35 * c.v,
            col[1] * k + top * 0.15 * c.v,
            col[2] * k + top * 0.3 * c.v,
          ];
        },
      });
    }
  }

  // receptacle bowl (closes the back of the flower)
  {
    const fn = (u: number, v: number): V3 => {
      const th = u * Math.PI;
      const r = 0.46 * Math.pow(Math.sin(v * Math.PI * 0.5), 0.8) + 0.02;
      const y = -0.8 + 0.5 * Math.pow(v, 0.9);
      return toW([r * Math.cos(th), y, r * Math.sin(th)]);
    };
    B.add({
      fn,
      nu: 14,
      nv: 6,
      density: DENSITY * 0.55,
      rng,
      pivot,
      size: 0.08,
      dark: 0.17,
      color: (c) => {
        const k = 0.35 + c.shade * 0.7;
        const m = sm(0.4, 1, c.v);
        return [mix(0.18, 0.85, m) * k, mix(0.6, 0.12, m) * k, mix(0.1, 0.45, m) * k];
      },
    });
  }

  // sepals hugging the base (very visible on buds)
  const sepals = o.open < 0.5 ? 5 : 5;
  for (let i = 0; i < sepals; i++) {
    const a = o.spin + (i * Math.PI * 2) / sepals + rng() * 0.3;
    const rad = 0.3;
    const baseL: V3 = [Math.cos(a) * rad, -0.62, Math.sin(a) * rad];
    const outward = o.open < 0.5 ? 0.35 : 1.8;
    const dirL: V3 = [Math.cos(a) * outward * 0.5, o.open < 0.5 ? 1 : -0.35, Math.sin(a) * outward * 0.5];
    const bw = toW(baseL);
    const dw = dirW(norm(dirL));
    addLeaf(B, {
      base: bw,
      dir: dw,
      L: (o.open < 0.5 ? 0.85 : 0.6) * sc * 0.75,
      W: 0.28 * sc * 0.75,
      bend: o.open < 0.5 ? 0.18 : 0.1,
      fold: 0.4,
      seed: o.seed * 7 + i,
      density: 520,
      tone: 0,
    });
  }

  // return stem base position (world)
  return toW([0, -0.78, 0]);
}

/* ------------------------------------------------------------------ */
/*  RIBBON                                                             */
/* ------------------------------------------------------------------ */
const silver = (c: { u: number; v: number; shade: number; spec: number }, hi = 1): V3 => {
  const base: V3 = [0.8, 0.78, 0.9];
  const pinkish: V3 = [0.95, 0.78, 0.9];
  const band = Math.pow(0.5 + 0.5 * Math.sin(c.u * 2.6 + c.v * 7.0), 3);
  const k = (0.42 + c.shade * 0.55) * hi;
  const edge = sm(0.82, 1, Math.abs(c.u));
  const col = mix3(base, pinkish, 0.35 + 0.35 * band);
  return [
    col[0] * k + edge * 0.22 + c.spec * 0.3 + band * 0.08,
    col[1] * k + edge * 0.2 + c.spec * 0.3 + band * 0.06,
    col[2] * k + edge * 0.25 + c.spec * 0.3 + band * 0.09,
  ];
};

function addWing(
  B: Builder,
  seed: number,
  knot: V3,
  tip: V3,
  hw: number,
  arch: number,
  zBulge: number,
  zOff: number,
  tilt: number,
) {
  const rng = mulberry32(seed);
  const fn = (u: number, v: number): V3 => {
    const vv = clamp(v);
    const cx = mix(knot[0], tip[0], vv);
    const cy = mix(knot[1], tip[1], vv) + Math.sin(Math.PI * vv) * arch;
    const w = hw * Math.pow(vv, 0.7) * (1 - 0.22 * Math.pow(vv, 4));
    const dir = Math.sign(tip[0] - knot[0]);
    const endCurve = 0.14 * u * u * Math.pow(vv, 6) * dir;
    const yy = cy + u * w + tilt * vv * u;
    const z =
      knot[2] +
      zOff +
      zBulge * Math.sin(Math.PI * vv) * (1 - 0.55 * u * u) +
      0.06 * Math.sin(u * 5 + vv * 4 + seed) * vv;
    return [cx + endCurve, yy, z];
  };
  B.add({
    fn,
    nu: 12,
    nv: 16,
    density: 480,
    rng,
    pivot: knot,
    flex: (_u, v) => 0.18 * v,
    size: 0.082,
    dark: 0.2,
    offset: 0.03,
    glow: 0.9,
    color: (c) => silver(c),
  });
}

function addTail(B: Builder, seed: number, pts: V3[], width: number[], twistA: number, flexAmp: number) {
  const rng = mulberry32(seed);
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const fn = (u: number, v: number): V3 => {
    const s = clamp(v);
    curve.getPointAt(s, P);
    curve.getTangentAt(s, T);
    const t: V3 = [T.x, T.y, T.z];
    let side = norm(cross(t, [0, 0, 1]));
    const zd = norm(cross(side, t));
    const tw = twistA * Math.sin(s * 5.2 + seed) * Math.sin(Math.PI * Math.min(1, s * 1.4 + 0.1));
    const sx = side[0] * Math.cos(tw) + zd[0] * Math.sin(tw);
    const sy = side[1] * Math.cos(tw) + zd[1] * Math.sin(tw);
    const sz = side[2] * Math.cos(tw) + zd[2] * Math.sin(tw);
    // width profile
    const wi = width.length - 1;
    const f = s * wi;
    const k = Math.min(wi - 1, Math.floor(f));
    const w = mix(width[k], width[k + 1], f - k) * 0.5;
    // angled cut at the end
    const cut = s > 0.9 ? (s - 0.9) * 10 * u * w * 0.55 : 0;
    side = [sx, sy, sz];
    return [
      P.x + sx * u * w + t[0] * cut,
      P.y + sy * u * w + t[1] * cut,
      P.z + sz * u * w + t[2] * cut + 0.1 * Math.sin(s * 9 + seed) * s,
    ];
  };
  B.add({
    fn,
    nu: 10,
    nv: 48,
    density: 470,
    rng,
    pivot: pts[0],
    flex: (_u, v) => flexAmp * (0.15 + 0.85 * v),
    size: 0.082,
    dark: 0.2,
    offset: 0.03,
    glow: 0.92,
    color: (c) => silver(c, 0.95),
  });
}

/* ------------------------------------------------------------------ */
/*  Whole bouquet                                                      */
/* ------------------------------------------------------------------ */
export interface BouquetResult {
  builder: Builder;
  knot: V3;
}

export function buildBouquet(): BouquetResult {
  const B = new Builder();
  const rngS = mulberry32(99);

  const KNOT = PX(497, 912, 0.55);
  const TIE = PX(497, 905, 0.0);

  // ---- roses (px centres from the reference composition) ----
  const roses: {
    c: V3;
    axis: V3;
    R: number;
    open: number;
    tone: number;
    spin: number;
    stemOut: V3;
  }[] = [
    { c: PX(495, 262, 0.2), axis: [0.0, 0.42, 1], R: 1.55, open: 1, tone: 0.0, spin: 0.4, stemOut: [0, 0, 0] },
    { c: PX(327, 440, 0.9), axis: [-0.12, 0.2, 1], R: 1.3, open: 1, tone: 0.1, spin: 1.9, stemOut: [0, 0, 0] },
    { c: PX(668, 548, 1.7), axis: [0.22, 0.28, 1], R: 1.65, open: 1, tone: 0.0, spin: 3.1, stemOut: [0, 0, 0] },
    { c: PX(830, 392, 0.4), axis: [0.55, 0.3, 1], R: 1.15, open: 1, tone: 0.15, spin: 0.9, stemOut: [0, 0, 0] },
    { c: PX(838, 682, 0.8), axis: [0.45, -0.05, 1], R: 1.17, open: 1, tone: 0.35, spin: 2.4, stemOut: [0, 0, 0] },
    { c: PX(142, 458, 0.3), axis: [-0.75, 0.15, 1], R: 1.0, open: 0.95, tone: 0.1, spin: 4.1, stemOut: [0, 0, 0] },
    { c: PX(188, 602, 0.6), axis: [-0.35, -0.2, 1], R: 0.78, open: 0.7, tone: 0.3, spin: 5.0, stemOut: [0, 0, 0] },
    { c: PX(226, 276, 0.3), axis: [-0.45, 0.75, 0.9], R: 0.7, open: 0.15, tone: 0.1, spin: 1.2, stemOut: [0, 0, 0] },
    { c: PX(722, 188, 0.1), axis: [0.3, 1, 0.35], R: 0.5, open: 0.05, tone: 0.0, spin: 0.2, stemOut: [0, 0, 0] },
    // extra blossoms filling the gaps of the composition
    { c: PX(487, 470, 1.2), axis: [0.05, 0.26, 1], R: 0.95, open: 1, tone: 0.22, spin: 2.55, stemOut: [0, 0, 0] },
    { c: PX(452, 652, 0.8), axis: [-0.1, -0.06, 1], R: 0.86, open: 0.9, tone: 0.45, spin: 0.75, stemOut: [0, 0, 0] },
    { c: PX(762, 512, 1.3), axis: [0.42, 0.16, 1], R: 1.06, open: 1, tone: 0.65, spin: 3.65, stemOut: [0, 0, 0] },
  ];

  const bases: V3[] = [];
  roses.forEach((r, i) => {
    bases.push(addRose(B, { center: r.c, axis: r.axis, R: r.R, open: r.open, tone: r.tone, seed: 100 + i * 31, spin: r.spin }));
  });

  // ---- stems ----
  const bottomX = [-1.25, -0.95, -0.72, -0.5, -0.3, -0.1, 0.1, 0.3, 0.5, 0.7, 0.92, 1.15, -0.2, 0.2, 0.0];
  const bottomY = [-4.3, -4.8, -5.2, -5.0, -5.4, -5.45, -5.5, -5.3, -5.0, -5.1, -4.7, -4.3, -5.2, -5.1, -5.5];
  let si = 0;
  const makeStem = (base: V3, jx: number, shortened = 0) => {
    const e: V3 = [bottomX[si % bottomX.length], bottomY[si % bottomY.length] + shortened, -0.15 + (si % 3) * 0.12];
    const t: V3 = [TIE[0] + (si % 5 - 2) * 0.055, TIE[1] + (si % 3) * 0.02, -0.05 + (si % 4) * 0.12];
    const mid = add3(scl(add3(base, t), 0.5), [jx, 0, 0]);
    const lowMid: V3 = [mix(t[0], e[0], 0.45), mix(t[1], e[1], 0.45), mix(t[2], e[2], 0.45)];
    // keep a straight run just above the ribbon
    const above: V3 = [mix(t[0], mid[0], 0.35), t[1] + 1.1, t[2] + 0.0];
    addStem(B, [base, mid, above, t, lowMid, e], 500 + si * 13, 0.05, TIE);
    si++;
  };
  bases.forEach((b, i) => makeStem(b, (i % 2 ? -1 : 1) * 0.25));
  // filler stems that vanish behind the roses
  const fillers: V3[] = [
    PX(430, 600, -0.6),
    PX(540, 640, -0.5),
    PX(380, 700, -0.3),
    PX(600, 700, -0.4),
    PX(470, 520, -0.8),
    PX(560, 560, -0.8),
  ];
  fillers.forEach((b, i) => makeStem(b, (i % 2 ? -1 : 1) * 0.15));

  // ---- leaves ----
  const leaf = (px: number, py: number, deg: number, Lpx: number, Wpx: number, z: number, bend = 0.12, tone = 0) => {
    const a = (deg * Math.PI) / 180;
    const dir: V3 = [Math.sin(a), Math.cos(a), 0.18 + (rngS() - 0.5) * 0.3];
    addLeaf(B, {
      base: PX(px, py, z),
      dir,
      L: Lpx / 105,
      W: Wpx / 105,
      bend: bend * (rngS() > 0.5 ? 1 : -1),
      fold: 0.35,
      seed: Math.floor(rngS() * 10000),
      density: 380,
      tone,
    });
  };
  leaf(300, 732, -78, 190, 78, 0.3);
  leaf(335, 722, -12, 120, 62, 0.2);
  leaf(402, 772, 28, 150, 66, 0.35);
  leaf(262, 748, -104, 125, 60, 0.15);
  leaf(555, 800, 62, 130, 56, 0.2);
  leaf(695, 782, 133, 240, 104, 0.5, 0.1);
  leaf(372, 592, -96, 95, 46, 0.1);
  leaf(702, 352, -78, 108, 56, 0.05);
  leaf(712, 292, 58, 78, 40, 0.0);
  leaf(228, 330, -125, 70, 34, 0.0);
  leaf(445, 765, -34, 108, 48, 0.1);
  leaf(525, 855, 64, 98, 44, 0.3);
  leaf(345, 745, -140, 85, 40, 0.4);
  leaf(640, 820, 100, 110, 46, 0.2);
  // leaves tucked under the extra blossoms
  leaf(548, 704, 84, 112, 46, 0.45);
  leaf(498, 548, -118, 92, 42, 0.6);
  leaf(792, 606, 122, 100, 44, 0.55, 0.1);

  // ---- ribbon: knot, wings, tails ----
  const kn = new Builder();
  void kn;
  {
    const rng = mulberry32(777);
    const fn = (u: number, v: number): V3 => {
      const th = u * Math.PI;
      const c = Math.cos(th),
        s = Math.sin(th);
      const x = 0.24 * Math.sign(c) * Math.pow(Math.abs(c), 0.55);
      const z = 0.2 * Math.sign(s) * Math.pow(Math.abs(s), 0.55);
      const y = (v - 0.5) * 0.5;
      return [KNOT[0] + x, KNOT[1] + y, KNOT[2] + z];
    };
    B.add({
      fn,
      nu: 16,
      nv: 6,
      density: 1300,
      rng,
      pivot: KNOT,
      size: 0.072,
      dark: 0.25,
      offset: 0.025,
      glow: 0.85,
      color: (c) => {
        const col = silver(c, 1.1);
        const band = 0.7 + 0.5 * Math.sin(c.v * 14 + c.u * 6);
        return [col[0] * band, col[1] * band, col[2] * band];
      },
    });
  }
  // wings (left, right, inner loops)
  addWing(B, 11, PX(482, 912, 0.55), PX(322, 905, 0.55), 0.72, 0.12, 0.38, 0.0, 0.0);
  addWing(B, 12, PX(514, 912, 0.55), PX(668, 898, 0.55), 0.72, 0.1, 0.38, 0.0, 0.0);
  addWing(B, 13, PX(482, 916, 0.55), PX(372, 940, 0.55), 0.3, -0.05, 0.3, 0.22, 0.05);
  addWing(B, 14, PX(514, 916, 0.55), PX(630, 935, 0.55), 0.3, -0.04, 0.3, 0.22, -0.05);
  // tails
  addTail(
    B,
    21,
    [PX(488, 945, 0.7), PX(458, 1012, 0.85), PX(385, 1085, 0.95), PX(300, 1105, 0.8), PX(215, 1140, 0.9), PX(150, 1175, 0.85)],
    [0.55, 0.72, 0.8, 0.72, 0.6, 0.45].map((x) => x * 0.95),
    0.9,
    1.0,
  );
  addTail(
    B,
    22,
    [PX(512, 945, 0.7), PX(565, 1022, 0.85), PX(650, 1112, 0.95), PX(745, 1185, 0.85), PX(790, 1245, 0.8), PX(832, 1290, 0.75)],
    [0.55, 0.78, 0.88, 0.8, 0.68, 0.5].map((x) => x * 0.95),
    -0.9,
    1.0,
  );

  return { builder: B, knot: KNOT };
}

/* ------------------------------------------------------------------ */
/*  Single rose (the hero blossom on its own, for the corner preview)  */
/* ------------------------------------------------------------------ */
export function buildRoseSolo(densityScale = 9): { builder: Builder; center: V3 } {
  const B = new Builder();
  B.densityScale = densityScale;
  // identical parameters to the big top rose of the bouquet, so it is
  // literally the same blossom the main visual is made of
  const center: V3 = [0, 0, 0];
  addRose(B, { center, axis: [0, 0.42, 1], R: 1.55, open: 1, tone: 0.0, seed: 100, spin: 0.4 });
  return { builder: B, center };
}

/* ------------------------------------------------------------------ */
/*  Falling petals (tumbling glyph petals)                             */
/* ------------------------------------------------------------------ */
export function buildPetalGeometry(count: number): THREE.BufferGeometry {
  const rng = mulberry32(4242);
  const local: number[] = [];
  const col: number[] = [];
  const glyph: number[] = [];
  const size: number[] = [];
  const seed: number[] = [];
  const base: number[] = [];
  const rate: number[] = [];
  const per = 110;
  for (let p = 0; p < count; p++) {
    const sc = 0.45 + rng() * 0.75;
    const bx = (rng() - 0.5) * 12.5;
    const by = (rng() - 0.5) * 17;
    const bz = (rng() - 0.5) * 6 - 0.5;
    const fall = 0.25 + rng() * 0.35;
    const rot = 0.5 + rng() * 1.2;
    const r3 = rng();
    const r4 = rng();
    const tone = rng();
    for (let k = 0; k < per; k++) {
      // petal shape: u across, v along
      const v = Math.pow(rng(), 0.9);
      const w = 0.42 * Math.pow(Math.sin(Math.PI * (0.08 + 0.88 * v)), 0.7) * (1 - 0.2 * v);
      const u = (rng() * 2 - 1) * w;
      const edge = sm(0.7, 1, Math.abs(u) / Math.max(w, 0.01)) ;
      const lx = u;
      const ly = (v - 0.45) * 0.95;
      const lz = 0.28 * u * u * 2 + 0.16 * Math.sin(v * 2.4) - 0.04;
      local.push(lx * sc, ly * sc, lz * sc);
      const e = Math.max(edge, sm(0.85, 1, v));
      const k0 = 0.8 + rng() * 0.3;
      col.push(
        1.5 * k0,
        (0.12 + 0.12 * tone + e * 0.5) * k0 * 1.4,
        (0.5 + 0.1 * tone + e * 0.4) * k0 * 1.4,
      );
      glyph.push(Math.floor(rng() * 64));
      size.push(0.1 * (0.9 + rng() * 0.3));
      seed.push(rng());
      base.push(bx, by, bz);
      rate.push(fall, rot, r3, r4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(new Array(local.length).fill(0), 3));
  g.setAttribute("aLocal", new THREE.Float32BufferAttribute(local, 3));
  g.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aGlyph", new THREE.Float32BufferAttribute(glyph, 1));
  g.setAttribute("aSize", new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 1));
  g.setAttribute("aBase", new THREE.Float32BufferAttribute(base, 3));
  g.setAttribute("aRate", new THREE.Float32BufferAttribute(rate, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);
  return g;
}

export function buildDustGeometry(count: number): THREE.BufferGeometry {
  const rng = mulberry32(31337);
  const data: number[] = [];
  const col: number[] = [];
  for (let i = 0; i < count; i++) {
    data.push((rng() - 0.5) * 14, (rng() - 0.5) * 16, (rng() - 0.5) * 7, rng());
    const r = rng();
    if (r < 0.62) col.push(1.0, 0.25, 0.6);
    else if (r < 0.88) col.push(1.0, 0.75, 0.9);
    else col.push(0.5, 1.0, 0.4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(new Array(count * 3).fill(0), 3));
  g.setAttribute("aData", new THREE.Float32BufferAttribute(data, 4));
  g.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);
  return g;
}

export function buildBurstGeometry(count: number): THREE.BufferGeometry {
  const rng = mulberry32(2024);
  const r1: number[] = [];
  const r2: number[] = [];
  for (let i = 0; i < count; i++) {
    const type = i % 7 < 3 ? 0 : i % 7 < 5 ? 1 : 2;
    r1.push(rng() * Math.PI * 2, rng(), rng(), rng());
    const sz = type === 0 ? 0.3 + rng() * 0.32 : type === 1 ? 0.2 + rng() * 0.3 : 0.28 + rng() * 0.3;
    r2.push(sz, type, (rng() - 0.5) * 2.4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(new Array(count * 3).fill(0), 3));
  g.setAttribute("aRand", new THREE.Float32BufferAttribute(r1, 4));
  g.setAttribute("aRand2", new THREE.Float32BufferAttribute(r2, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
  return g;
}

void sub;
