import { mulberry32 } from "./builder";

/* ------------------------------------------------------------------ */
/*  Burgundy (bordo) rose illustration, painted on a 2D canvas         */
/* ------------------------------------------------------------------ */

type RGB = [number, number, number];

const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const css = (c: RGB, a = 1) =>
  `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

// burgundy palette
const DEEP: RGB = [26, 3, 10];
const DARK: RGB = [58, 6, 22];
const MID: RGB = [92, 11, 34];
const RICH: RGB = [128, 18, 48];
const LIT: RGB = [166, 34, 74];
const RIM: RGB = [216, 86, 122];
const GLOW: RGB = [140, 16, 52];

// petal rings from the outside in
const RINGS = [
  { n: 7, r: 1.0 },
  { n: 7, r: 0.885 },
  { n: 6, r: 0.775 },
  { n: 6, r: 0.665 },
  { n: 6, r: 0.56 },
  { n: 5, r: 0.46 },
  { n: 5, r: 0.37 },
  { n: 4, r: 0.285 },
  { n: 4, r: 0.205 },
  { n: 3, r: 0.135 },
];

// same alphabet as the gift card, so the texture feels like one family
const GLYPHS = "01ABCDEFGHKMNRSTUVXYZabdehkmnqrstuwy@#$%&*+=<>?/|{}[]";

function makeCanvas(size: number) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  return c;
}

function drawRoseLayer(size: number) {
  const c = makeCanvas(size);
  const g = c.getContext("2d")!;
  const R = size * 0.4;
  const rng = mulberry32(20240214);

  g.save();
  g.translate(size / 2, size / 2);

  // petals, outside in, so the inner ones sit on top
  RINGS.forEach((ring, ri) => {
    const t = ri / (RINGS.length - 1);
    const ro = ring.r;
    const phase = ri * 2.39996 + 0.55;
    const baseC = mix(DEEP, DARK, 0.35 + 0.4 * t);
    const bodyC = mix(DARK, MID, 0.35 + 0.65 * t);
    const tipC = mix(RICH, LIT, 0.08 + 0.55 * t);

    for (let k = 0; k < ring.n; k++) {
      const a0 = phase + (k * Math.PI * 2) / ring.n + (rng() - 0.5) * 0.16;
      const rOut = R * ro * (0.97 + rng() * 0.06);
      const rBase = R * ro * 0.4;
      // outer petals overlap their neighbours so the silhouette stays round
      const overlap = 1.42 + 0.24 * (1 - t);
      const halfW = R * ro * (Math.PI / ring.n) * overlap * (0.95 + rng() * 0.12);
      const tone = 0.86 + rng() * 0.28;
      // tip of the petal rolls to one side (that curl is what makes it read as a rose)
      const skew = halfW * ((rng() - 0.5) * 0.45 + 0.12 * (1 - t));
      const span = rOut - rBase;
      const top = rOut;

      g.save();
      g.rotate(a0);
      // local space: +x is "outwards", y is tangential

      const grad = g.createLinearGradient(rBase, 0, top, skew);
      grad.addColorStop(0, css(mix(DEEP, baseC, tone)));
      grad.addColorStop(0.38, css(mix(baseC, bodyC, tone)));
      grad.addColorStop(0.78, css(mix(bodyC, tipC, 0.8 * tone)));
      grad.addColorStop(1, css(tipC));

      const petal = new Path2D();
      petal.moveTo(rBase, -halfW * 0.14);
      petal.bezierCurveTo(rBase + span * 0.34, -halfW * 1.0, rBase + span * 0.8, -halfW * 0.98, top - span * 0.05, skew - halfW * 0.34);
      petal.quadraticCurveTo(top + span * 0.03, skew, top - span * 0.05, skew + halfW * 0.34);
      petal.bezierCurveTo(rBase + span * 0.8, halfW * 0.98, rBase + span * 0.34, halfW * 1.0, rBase, halfW * 0.14);
      petal.closePath();

      g.fillStyle = grad;
      g.fill(petal);

      // dark seam between overlapping petals
      g.strokeStyle = css(DEEP, 0.5);
      g.lineWidth = R * 0.01;
      g.stroke(petal);

      // light catching the rounded rim of the petal
      const rim = new Path2D();
      rim.moveTo(rBase + span * 0.44, -halfW * 0.94);
      rim.bezierCurveTo(rBase + span * 0.8, -halfW * 0.92, top - span * 0.09, skew - halfW * 0.36, top - span * 0.02, skew);
      rim.bezierCurveTo(top - span * 0.09, skew + halfW * 0.34, rBase + span * 0.8, halfW * 0.9, rBase + span * 0.44, halfW * 0.92);
      g.strokeStyle = css(RIM, (0.09 + 0.3 * t) * (0.6 + rng() * 0.4));
      g.lineWidth = R * 0.006;
      g.lineCap = "round";
      g.stroke(rim);

      g.restore();
    }
  });

  // tight spiral at the heart of the bloom
  for (let arm = 0; arm < 2; arm++) {
    const ph = 0.7 + arm * Math.PI;
    const turns = 2.3;
    const steps = 96;
    const path = new Path2D();
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const ang = ph + u * turns * Math.PI * 2;
      const rad = R * (0.014 + 0.112 * Math.pow(u, 0.88));
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad * 0.96;
      if (s === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    g.strokeStyle = css(mix(RICH, LIT, 0.55), 0.92);
    g.lineWidth = R * 0.024;
    g.lineCap = "round";
    g.shadowColor = css(RIM, 0.75);
    g.shadowBlur = R * 0.09;
    g.stroke(path);
    g.shadowBlur = 0;
  }

  /* keep everything below strictly inside the bloom */
  g.globalCompositeOperation = "source-atop";

  // key light from the upper left
  let lg = g.createRadialGradient(-R * 0.35, -R * 0.42, R * 0.05, -R * 0.35, -R * 0.42, R * 1.1);
  lg.addColorStop(0, css([255, 178, 198], 0.15));
  lg.addColorStop(0.5, css([255, 140, 172], 0.05));
  lg.addColorStop(1, css([255, 140, 172], 0));
  g.fillStyle = lg;
  g.fillRect(-size, -size, size * 2, size * 2);

  // core shadow bottom right
  lg = g.createRadialGradient(R * 0.45, R * 0.5, R * 0.1, R * 0.45, R * 0.5, R * 1.2);
  lg.addColorStop(0, css(DEEP, 0.55));
  lg.addColorStop(0.55, css(DEEP, 0.2));
  lg.addColorStop(1, css(DEEP, 0));
  g.fillStyle = lg;
  g.fillRect(-size, -size, size * 2, size * 2);

  // gentle vignette
  lg = g.createRadialGradient(0, 0, R * 0.55, 0, 0, R * 1.08);
  lg.addColorStop(0, css(DEEP, 0));
  lg.addColorStop(0.75, css(DEEP, 0.2));
  lg.addColorStop(1, css(DEEP, 0.62));
  g.fillStyle = lg;
  g.fillRect(-size, -size, size * 2, size * 2);

  // glyph texture, like the card
  g.font = `700 ${Math.round(size * 0.023)}px "Courier New", monospace`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const step = size * 0.03;
  const r2 = mulberry32(77);
  for (let y = -size / 2; y < size / 2; y += step) {
    for (let x = -size / 2; x < size / 2; x += step) {
      if (Math.hypot(x, y) / R > 1.0) continue;
      if (r2() > 0.62) continue;
      const ch = GLYPHS[Math.floor(r2() * GLYPHS.length)];
      g.fillStyle = r2() > 0.6 ? css([255, 208, 222], 0.06) : css([20, 2, 8], 0.17);
      g.fillText(ch, x, y);
    }
  }

  // a few dew sparkles
  for (let i = 0; i < 18; i++) {
    const a = r2() * Math.PI * 2;
    const rad = R * (0.15 + r2() * 0.8);
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    const s = R * (0.006 + r2() * 0.01);
    g.fillStyle = css([255, 226, 236], 0.55 + r2() * 0.35);
    g.shadowColor = css(RIM, 0.9);
    g.shadowBlur = R * 0.05;
    g.beginPath();
    g.arc(x, y, s, 0, Math.PI * 2);
    g.fill();
  }
  g.shadowBlur = 0;

  g.globalCompositeOperation = "source-over";
  g.restore();
  return c;
}

/** Paints the burgundy rose (plus a soft halo) and returns the finished canvas. */
export function drawBurgundyRose(size = 1024): HTMLCanvasElement {
  const out = makeCanvas(size);
  const g = out.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.4;

  const bg = g.createRadialGradient(cx, cy, R * 0.15, cx, cy, R * 1.35);
  bg.addColorStop(0, css(GLOW, 0.5));
  bg.addColorStop(0.55, css(GLOW, 0.2));
  bg.addColorStop(1, css(GLOW, 0));
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);

  g.drawImage(drawRoseLayer(size), 0, 0);
  return out;
}
