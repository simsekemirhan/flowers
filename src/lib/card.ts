import * as THREE from "three";

export const CARD_W = 1.5;
export const CARD_H = 1.03;
const TW = 1024;
const TH = Math.round((TW * CARD_H) / CARD_W);

function canvas() {
  const c = document.createElement("canvas");
  c.width = TW;
  c.height = TH;
  return c;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function heartPath(g: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  g.beginPath();
  g.moveTo(cx, cy + 0.38 * s);
  g.bezierCurveTo(cx - 0.6 * s, cy - 0.02 * s, cx - 0.4 * s, cy - 0.48 * s, cx - 0.16 * s, cy - 0.4 * s);
  g.bezierCurveTo(cx - 0.06 * s, cy - 0.38 * s, cx, cy - 0.28 * s, cx, cy - 0.22 * s);
  g.bezierCurveTo(cx, cy - 0.28 * s, cx + 0.06 * s, cy - 0.38 * s, cx + 0.16 * s, cy - 0.4 * s);
  g.bezierCurveTo(cx + 0.4 * s, cy - 0.48 * s, cx + 0.6 * s, cy - 0.02 * s, cx, cy + 0.38 * s);
  g.closePath();
}

const GLYPHS = "01ABCDEFGHKMNRSTUVXYZabdehkmnqrstuwy@#$%&*+=<>?/|{}[]";

function glyphBorder(g: CanvasRenderingContext2D, color: string, alpha: number) {
  g.save();
  g.font = '700 20px "Courier New", monospace';
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.globalAlpha = alpha;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const m = 34;
  for (let x = m; x < TW - m; x += 22) {
    g.fillText(GLYPHS[Math.floor(rnd() * GLYPHS.length)], x, m);
    g.fillText(GLYPHS[Math.floor(rnd() * GLYPHS.length)], x, TH - m);
  }
  for (let y = m + 22; y < TH - m - 10; y += 22) {
    g.fillText(GLYPHS[Math.floor(rnd() * GLYPHS.length)], m, y);
    g.fillText(GLYPHS[Math.floor(rnd() * GLYPHS.length)], TW - m, y);
  }
  g.restore();
}

function bgGlow(g: CanvasRenderingContext2D, cx: number, cy: number, strength: number) {
  const grad = g.createRadialGradient(cx, cy, 10, cx, cy, TW * 0.55);
  grad.addColorStop(0, `rgba(255,70,150,${0.42 * strength})`);
  grad.addColorStop(0.5, `rgba(150,20,80,${0.2 * strength})`);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, TW, TH);
}

function drawFront(c: HTMLCanvasElement) {
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, TW, TH);
  roundRect(g, 6, 6, TW - 12, TH - 12, 44);
  g.fillStyle = "#050205";
  g.fill();
  const grad = g.createRadialGradient(TW * 0.55, TH * 0.5, 10, TW * 0.55, TH * 0.5, TW * 0.6);
  grad.addColorStop(0, "rgba(255,60,140,0.22)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fill();
  g.save();
  g.shadowColor = "rgba(255,255,255,0.95)";
  g.shadowBlur = 16;
  g.strokeStyle = "#ffffff";
  g.lineWidth = 7;
  roundRect(g, 6, 6, TW - 12, TH - 12, 44);
  g.stroke();
  g.lineWidth = 3;
  g.globalAlpha = 0.8;
  roundRect(g, 28, 28, TW - 56, TH - 56, 30);
  g.stroke();
  g.restore();
  // eyelet (top-left)
  g.save();
  g.shadowColor = "#fff";
  g.shadowBlur = 14;
  g.strokeStyle = "#fff";
  g.lineWidth = 7;
  g.beginPath();
  g.arc(92, 92, 26, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  // text
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#ffffff";
  g.shadowColor = "rgba(255,255,255,0.9)";
  g.shadowBlur = 20;
  g.font = 'italic 600 250px "Cormorant Garamond", "Playfair Display", Georgia, serif';
  g.fillText("For You", TW / 2 + 20, TH / 2 + 14);
  g.restore();
}

function drawInnerLeft(c: HTMLCanvasElement) {
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, TW, TH);
  roundRect(g, 4, 4, TW - 8, TH - 8, 40);
  g.fillStyle = "#06020a";
  g.fill();
  g.save();
  g.clip();
  bgGlow(g, TW * 0.5, TH * 0.5, 1);
  g.restore();
  glyphBorder(g, "#ff4fa0", 0.55);
  g.save();
  g.shadowColor = "#ff3d95";
  g.shadowBlur = 24;
  g.strokeStyle = "#ff8cc4";
  g.lineWidth = 4;
  roundRect(g, 4, 4, TW - 8, TH - 8, 40);
  g.stroke();
  // large glowing heart
  const grad = g.createLinearGradient(0, TH * 0.2, 0, TH * 0.8);
  grad.addColorStop(0, "#ffd0e6");
  grad.addColorStop(1, "#ff2f87");
  g.fillStyle = grad;
  g.shadowBlur = 50;
  g.globalAlpha = 0.95;
  heartPath(g, TW / 2, TH / 2, 340);
  g.fill();
  g.restore();
  // glyph texture inside the heart
  g.save();
  heartPath(g, TW / 2, TH / 2, 340);
  g.clip();
  g.font = '700 22px "Courier New", monospace';
  g.fillStyle = "rgba(120,0,50,0.55)";
  g.textAlign = "center";
  g.textBaseline = "middle";
  let seed = 31;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 60; y < TH - 40; y += 24)
    for (let x = 160; x < TW - 140; x += 24) g.fillText(GLYPHS[Math.floor(rnd() * GLYPHS.length)], x, y);
  g.restore();
}

function drawInnerRight(c: HTMLCanvasElement) {
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, TW, TH);
  roundRect(g, 4, 4, TW - 8, TH - 8, 40);
  g.fillStyle = "#07030b";
  g.fill();
  g.save();
  g.clip();
  bgGlow(g, TW * 0.5, TH * 0.48, 1.3);
  g.restore();
  glyphBorder(g, "#ff4fa0", 0.35);
  g.save();
  g.shadowColor = "#ff3d95";
  g.shadowBlur = 24;
  g.strokeStyle = "#ff8cc4";
  g.lineWidth = 4;
  roundRect(g, 4, 4, TW - 8, TH - 8, 40);
  g.stroke();
  g.restore();

  g.save();
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const grad = g.createLinearGradient(0, TH * 0.25, 0, TH * 0.8);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(1, "#ffb6d8");
  g.fillStyle = grad;
  g.shadowColor = "rgba(255,60,150,0.95)";
  g.shadowBlur = 28;
  g.font = '150px "Great Vibes", "Snell Roundhand", cursive';
  g.fillText("Bu sizin için,", TW / 2, TH * 0.4);
  g.font = '150px "Great Vibes", "Snell Roundhand", cursive';
  const word = "sevgilerle";
  const wW = g.measureText(word).width;
  const hs = 110;
  const total = wW + 30 + hs * 0.9;
  const x0 = TW / 2 - total / 2;
  g.textAlign = "left";
  g.fillText(word, x0, TH * 0.66);
  g.restore();
  // heart (the "❤️")
  g.save();
  g.shadowColor = "#ff2f87";
  g.shadowBlur = 36;
  const hg = g.createLinearGradient(0, TH * 0.5, 0, TH * 0.75);
  hg.addColorStop(0, "#ff9cc9");
  hg.addColorStop(1, "#ff1f78");
  g.fillStyle = hg;
  heartPath(g, TW / 2 + total / 2 - hs * 0.45, TH * 0.6, hs);
  g.fill();
  g.restore();
}

function drawBack(c: HTMLCanvasElement) {
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, TW, TH);
  roundRect(g, 6, 6, TW - 12, TH - 12, 44);
  g.fillStyle = "#050205";
  g.fill();
  glyphBorder(g, "#ffffff", 0.5);
  g.save();
  g.shadowColor = "#fff";
  g.shadowBlur = 14;
  g.strokeStyle = "#fff";
  g.lineWidth = 6;
  roundRect(g, 6, 6, TW - 12, TH - 12, 44);
  g.stroke();
  g.restore();
}

export interface CardObj {
  root: THREE.Group;
  cover: THREE.Group;
  hit: THREE.Mesh;
  rightMat: THREE.MeshBasicMaterial;
  /** every textured material of the card (used to fade it in) */
  materials: THREE.MeshBasicMaterial[];
  halo: THREE.Mesh;
  eyelet: THREE.Object3D;
  dispose: () => void;
}

export function createCard(haloMat: THREE.ShaderMaterial): CardObj {
  const cFront = canvas();
  const cIL = canvas();
  const cIR = canvas();
  const cBack = canvas();
  const draw = () => {
    drawFront(cFront);
    drawInnerLeft(cIL);
    drawInnerRight(cIR);
    drawBack(cBack);
  };
  draw();

  const mk = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 8;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    return t;
  };
  const tFront = mk(cFront);
  const tIL = mk(cIL);
  const tIR = mk(cIR);
  const tBack = mk(cBack);

  const mat = (t: THREE.Texture) =>
    new THREE.MeshBasicMaterial({
      map: t,
      transparent: true,
      alphaTest: 0.5,
      toneMapped: false,
      side: THREE.FrontSide,
    });

  const plane = new THREE.PlaneGeometry(CARD_W, CARD_H);
  const root = new THREE.Group();

  const rightMat = mat(tIR);
  const frontMat = mat(tFront);
  const innerMat = mat(tIL);
  const backMat = mat(tBack);
  const materials = [frontMat, innerMat, rightMat, backMat];
  const basePage = new THREE.Mesh(plane, rightMat);
  basePage.position.set(CARD_W / 2, 0, 0);
  root.add(basePage);

  const back = new THREE.Mesh(plane, backMat);
  back.position.set(CARD_W / 2, 0, -0.008);
  back.rotation.y = Math.PI;
  root.add(back);

  const cover = new THREE.Group();
  const front = new THREE.Mesh(plane, frontMat);
  front.position.set(CARD_W / 2, 0, 0.008);
  cover.add(front);
  const inner = new THREE.Mesh(plane, innerMat);
  inner.position.set(CARD_W / 2, 0, 0.004);
  inner.rotation.y = Math.PI;
  cover.add(inner);
  root.add(cover);

  const hit = new THREE.Mesh(
    new THREE.PlaneGeometry(CARD_W * 1.5, CARD_H * 1.9),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.set(CARD_W / 2, 0, 0.02);
  root.add(hit);

  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), haloMat);
  halo.position.set(CARD_W / 2, 0, -0.05);
  halo.renderOrder = 5;
  root.add(halo);

  const eyelet = new THREE.Object3D();
  eyelet.position.set(CARD_W * (92 / TW), CARD_H / 2 - CARD_H * (92 / TH), 0.01);
  cover.add(eyelet);

  // redraw once the web-fonts are available
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (fonts) {
    Promise.all([
      fonts.load('italic 600 100px "Cormorant Garamond"'),
      fonts.load('100px "Great Vibes"'),
      fonts.load('100px "Great Vibes"', "ıİşŞğĞüÜöÖçÇ"),
    ])
      .then(() => {
        draw();
        [tFront, tIL, tIR, tBack].forEach((t) => (t.needsUpdate = true));
      })
      .catch(() => {});
  }

  return {
    root,
    cover,
    hit,
    rightMat,
    materials,
    halo,
    eyelet,
    dispose: () => {
      plane.dispose();
      [tFront, tIL, tIR, tBack].forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
