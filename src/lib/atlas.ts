import * as THREE from "three";

export const GLYPH_COUNT = 64;

const CHARS =
  "0123456789ABCDEFGHJKLMNPRSTUVXYZabdefghkmnqrstuwyz@#$%&*+=<>?/|{}[]~^§¶Ωπ∑";

/** 8x8 atlas of bold glyphs (letters, numbers, special characters). */
export function makeGlyphAtlas(): THREE.CanvasTexture {
  const cell = 64;
  const c = document.createElement("canvas");
  c.width = c.height = cell * 8;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const list = Array.from(CHARS);
  for (let i = 0; i < GLYPH_COUNT; i++) {
    const ch = list[i % list.length];
    g.font = `700 ${i % 3 === 0 ? 50 : 46}px "Courier New", ui-monospace, monospace`;
    const x = (i % 8) * cell + cell / 2;
    const y = Math.floor(i / 8) * cell + cell / 2 + 2;
    g.fillText(ch, x, y);
    g.fillText(ch, x + 0.6, y);
  }
  // red channel is alpha for the shader
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** 2x2 sprite atlas: heart, sparkle, petal, soft dot */
export function makeSpriteAtlas(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement("canvas");
  c.width = c.height = s * 2;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, c.width, c.height);

  // heart (0,0)
  {
    const cx = s / 2,
      cy = s / 2 + 4;
    g.save();
    g.translate(cx, cy);
    const grad = g.createRadialGradient(0, -8, 4, 0, 0, 56);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.5, "#ffd0e6");
    grad.addColorStop(1, "#ff5fa8");
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 38);
    g.bezierCurveTo(-60, -2, -40, -48, -16, -40);
    g.bezierCurveTo(-6, -38, 0, -28, 0, -22);
    g.bezierCurveTo(0, -28, 6, -38, 16, -40);
    g.bezierCurveTo(40, -48, 60, -2, 0, 38);
    g.fill();
    g.restore();
  }
  // sparkle (1,0)
  {
    const cx = s + s / 2,
      cy = s / 2;
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 60);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.15, "rgba(255,230,245,0.9)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(cx, cy - 60);
    g.quadraticCurveTo(cx + 5, cy - 5, cx + 60, cy);
    g.quadraticCurveTo(cx + 5, cy + 5, cx, cy + 60);
    g.quadraticCurveTo(cx - 5, cy + 5, cx - 60, cy);
    g.quadraticCurveTo(cx - 5, cy - 5, cx, cy - 60);
    g.fill();
  }
  // petal (0,1)
  {
    const cx = s / 2,
      cy = s + s / 2;
    const grad = g.createLinearGradient(cx - 30, cy + 50, cx + 30, cy - 50);
    grad.addColorStop(0, "#ff4f9a");
    grad.addColorStop(1, "#ffd6ea");
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(cx, cy + 56);
    g.bezierCurveTo(cx - 66, cy + 10, cx - 34, cy - 56, cx + 4, cy - 52);
    g.bezierCurveTo(cx + 48, cy - 44, cx + 56, cy + 14, cx, cy + 56);
    g.fill();
  }
  // soft dot (1,1)
  {
    const cx = s + s / 2,
      cy = s + s / 2;
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 60);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.3, "rgba(255,255,255,0.5)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(s, s, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}
