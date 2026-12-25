import * as THREE from "three";

export type V3 = [number, number, number];

export function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const sm = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scl = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

const LIGHT = norm([-0.5, 0.7, 0.8]);
const HALF = norm([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);

export interface Ctx {
  u: number;
  v: number;
  n: V3;
  p: V3;
  r: number;
  shade: number;
  spec: number;
}

export interface SurfOpts {
  fn: (u: number, v: number) => V3;
  nu: number;
  nv: number;
  density: number;
  color: (c: Ctx) => V3;
  pivot?: V3;
  flex?: (u: number, v: number) => number;
  size?: number;
  offset?: number;
  dark?: number;
  noMesh?: boolean;
  uMin?: number;
  uMax?: number;
  rng: () => number;
  glow?: number;
}

export class Builder {
  pPos: number[] = [];
  pCol: number[] = [];
  pGlyph: number[] = [];
  pSize: number[] = [];
  pSeed: number[] = [];
  pPiv: number[] = [];
  pFlex: number[] = [];
  mPos: number[] = [];
  mCol: number[] = [];
  mPiv: number[] = [];
  mFlex: number[] = [];
  mIdx: number[] = [];
  vertCount = 0;
  /** global multiplier for the glyph point density (used when a surface is
   *  framed much closer than in the bouquet, so the grain stays fine) */
  densityScale = 1;

  add(o: SurfOpts) {
    const { fn, nu, nv, rng } = o;
    const u0 = o.uMin ?? -1;
    const u1 = o.uMax ?? 1;
    const du = (u1 - u0) / nu;
    const dv = 1 / nv;
    const W = nu + 1;
    const grid: V3[] = new Array(W * (nv + 1));
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) grid[j * W + i] = fn(u0 + i * du, j * dv);

    const pivot: V3 = o.pivot ?? [0, 0, 0];
    const flexF = o.flex ?? (() => 0);

    // cell areas
    const cum = new Float32Array(nu * nv);
    let total = 0;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = grid[j * W + i];
        const b = grid[j * W + i + 1];
        const c = grid[(j + 1) * W + i];
        const d = grid[(j + 1) * W + i + 1];
        const a1 = len(cross(sub(b, a), sub(c, a))) * 0.5;
        const a2 = len(cross(sub(b, d), sub(c, d))) * 0.5;
        total += a1 + a2;
        cum[j * nu + i] = total;
      }
    }

    const orient = (n: V3): V3 => (n[2] < 0 ? [-n[0], -n[1], -n[2]] : n);
    const lighting = (n: V3) => {
      const d = Math.max(0, dot(n, LIGHT));
      const s = Math.pow(Math.max(0, dot(n, HALF)), 18);
      return { shade: 0.32 + 0.85 * d + 0.12 * Math.abs(n[2]), spec: s };
    };
    const normalAt = (u: number, v: number): V3 => {
      const e = 0.01;
      const ua = Math.max(u0, u - e * (u1 - u0));
      const ub = Math.min(u1, u + e * (u1 - u0));
      const va = Math.max(0, v - e);
      const vb = Math.min(1, v + e);
      const dU = sub(fn(ub, v), fn(ua, v));
      const dV = sub(fn(u, vb), fn(u, va));
      return orient(norm(cross(dU, dV)));
    };

    // ---- glyph points ----
    const count = Math.max(4, Math.round(total * o.density * this.densityScale));
    const off = o.offset ?? 0.02;
    const size = o.size ?? 0.085;
    for (let k = 0; k < count; k++) {
      const target = rng() * total;
      let lo = 0,
        hi = cum.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] < target) lo = mid + 1;
        else hi = mid;
      }
      const ci = lo % nu;
      const cj = Math.floor(lo / nu);
      const u = u0 + (ci + rng()) * du;
      const v = (cj + rng()) * dv;
      const p = fn(u, v);
      const n = normalAt(u, v);
      const { shade, spec } = lighting(n);
      const col = o.color({ u, v, n, p, r: rng(), shade, spec });
      const g = o.glow ?? 1;
      const jit = 0.82 + rng() * 0.36;
      this.pPos.push(p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off);
      this.pCol.push(col[0] * jit * g, col[1] * jit * g, col[2] * jit * g);
      this.pGlyph.push(Math.floor(rng() * 64));
      this.pSize.push(size * (0.85 + rng() * 0.3));
      this.pSeed.push(rng());
      this.pPiv.push(pivot[0], pivot[1], pivot[2]);
      this.pFlex.push(flexF(u, v));
    }

    // ---- dark occluder mesh ----
    if (!o.noMesh) {
      const dark = o.dark ?? 0.2;
      const base = this.vertCount;
      for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) {
          const u = u0 + i * du;
          const v = j * dv;
          const p = grid[j * W + i];
          const ia = Math.max(0, i - 1),
            ib = Math.min(nu, i + 1),
            ja = Math.max(0, j - 1),
            jb = Math.min(nv, j + 1);
          const dU = sub(grid[j * W + ib], grid[j * W + ia]);
          const dV = sub(grid[jb * W + i], grid[ja * W + i]);
          const n = orient(norm(cross(dU, dV)));
          const { shade, spec } = lighting(n);
          const col = o.color({ u, v, n, p, r: 0.5, shade, spec });
          this.mPos.push(p[0], p[1], p[2]);
          this.mCol.push(col[0] * dark, col[1] * dark, col[2] * dark);
          this.mPiv.push(pivot[0], pivot[1], pivot[2]);
          this.mFlex.push(flexF(u, v));
        }
      }
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
          const a = base + j * W + i;
          const b = a + 1;
          const c = a + W;
          const d = c + 1;
          this.mIdx.push(a, b, c, b, d, c);
        }
      }
      this.vertCount += W * (nv + 1);
    }
  }

  pointsGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pPos, 3));
    g.setAttribute("aColor", new THREE.Float32BufferAttribute(this.pCol, 3));
    g.setAttribute("aGlyph", new THREE.Float32BufferAttribute(this.pGlyph, 1));
    g.setAttribute("aSize", new THREE.Float32BufferAttribute(this.pSize, 1));
    g.setAttribute("aSeed", new THREE.Float32BufferAttribute(this.pSeed, 1));
    g.setAttribute("aPivot", new THREE.Float32BufferAttribute(this.pPiv, 3));
    g.setAttribute("aFlex", new THREE.Float32BufferAttribute(this.pFlex, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 40);
    return g;
  }

  meshGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.mPos, 3));
    g.setAttribute("aColor", new THREE.Float32BufferAttribute(this.mCol, 3));
    g.setAttribute("aPivot", new THREE.Float32BufferAttribute(this.mPiv, 3));
    g.setAttribute("aFlex", new THREE.Float32BufferAttribute(this.mFlex, 1));
    g.setIndex(this.mIdx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 40);
    return g;
  }
}

/* ------------------------------------------------------------------ */
/*  Leaf (also used for sepals)                                        */
/* ------------------------------------------------------------------ */
export interface LeafOpts {
  base: V3;
  dir: V3;
  L: number;
  W: number;
  bend: number;
  fold: number;
  seed: number;
  density?: number;
  tone?: number;
  glow?: number;
}

export function addLeaf(B: Builder, o: LeafOpts) {
  const rng = mulberry32(o.seed);
  const dir = norm(o.dir);
  let side = cross(dir, [0, 0, 1]);
  if (len(side) < 0.05) side = cross(dir, [0, 1, 0]);
  side = norm(side);
  const nrm = norm(cross(side, dir));
  const ph = rng() * 6;
  const fn = (u: number, v: number): V3 => {
    const w =
      o.W *
      0.5 *
      Math.pow(Math.sin(Math.PI * Math.pow(clamp(v), 0.72)), 0.85) *
      (1 - 0.12 * v) *
      (1 + 0.035 * Math.sin(v * 64 + ph));
    const along = v * o.L;
    const f = o.fold * Math.abs(u) * w + o.bend * o.L * v * v;
    return [
      o.base[0] + dir[0] * along + side[0] * u * w + nrm[0] * f,
      o.base[1] + dir[1] * along + side[1] * u * w + nrm[1] * f,
      o.base[2] + dir[2] * along + side[2] * u * w + nrm[2] * f,
    ];
  };
  const tone = o.tone ?? 0;
  B.add({
    fn,
    nu: 8,
    nv: 14,
    density: o.density ?? 380,
    rng,
    pivot: o.base,
    size: 0.078,
    glow: o.glow ?? 1,
    dark: 0.2,
    color: (c) => {
      const mid = Math.exp(-Math.pow(c.u / 0.08, 2)) * 0.55;
      const vein = Math.pow(Math.abs(Math.sin((c.v * 7 - Math.abs(c.u) * 2.6) * Math.PI)), 6) * 0.35;
      const edge = sm(0.78, 1, Math.abs(c.u)) * 0.6;
      const deep: V3 = [0.05, 0.32 - tone * 0.05, 0.05];
      const lite: V3 = [0.42, 0.95, 0.18];
      const k = clamp(0.25 + c.shade * 0.65 + mid + vein + edge, 0, 1.4);
      const base = mix3(deep, lite, clamp(k * 0.9));
      const s = 0.55 + 0.6 * c.shade;
      return [
        base[0] * s + edge * 0.18 + mid * 0.12,
        base[1] * (0.75 + 0.5 * c.shade) + mid * 0.2,
        base[2] * s,
      ];
    },
  });
}

/* ------------------------------------------------------------------ */
/*  Stem tube                                                          */
/* ------------------------------------------------------------------ */
export function addStem(
  B: Builder,
  pts: V3[],
  seed: number,
  radius = 0.05,
  pivot: V3 = [0, -1, 0],
  density = 520,
) {
  const rng = mulberry32(seed);
  const curve = new THREE.CatmullRomCurve3(
    pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    false,
    "centripetal",
  );
  const tmpP = new THREE.Vector3();
  const tmpT = new THREE.Vector3();
  const fn = (u: number, v: number): V3 => {
    const t = clamp(v);
    curve.getPointAt(t, tmpP);
    curve.getTangentAt(t, tmpT);
    const T: V3 = [tmpT.x, tmpT.y, tmpT.z];
    let a = cross(T, [0, 0, 1]);
    if (len(a) < 0.05) a = cross(T, [1, 0, 0]);
    a = norm(a);
    const b = norm(cross(T, a));
    const ang = u * Math.PI;
    const r = radius * (1.15 - 0.2 * t);
    const c = Math.cos(ang) * r;
    const s = Math.sin(ang) * r;
    return [tmpP.x + a[0] * c + b[0] * s, tmpP.y + a[1] * c + b[1] * s, tmpP.z + a[2] * c + b[2] * s];
  };
  B.add({
    fn,
    nu: 6,
    nv: 60,
    density,
    rng,
    pivot,
    size: 0.075,
    dark: 0.22,
    color: (c) => {
      const k = 0.4 + c.shade * 0.7;
      const hl = 0.7 + 0.5 * Math.sin(c.v * 90 + c.u * 3);
      return [0.22 * k * hl, 0.85 * k * (0.8 + 0.2 * hl), 0.12 * k];
    },
  });
}
