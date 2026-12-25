// Shared GLSL: wind / breathing deformation applied identically to the glyph
// points and to the dark occluder mesh, so both stay glued together.
const DEFORM = /* glsl */ `
uniform float uTime;
vec3 deform(vec3 p, vec3 pivot, float flex) {
  float t = uTime;
  float h = clamp((p.y + 1.0) / 8.0, 0.0, 1.0);
  vec3 q = p - pivot;
  float ph = pivot.x * 1.7 + pivot.y * 0.9;
  float a = 0.030 * sin(t * 0.9 + ph) * h;
  float b = 0.028 * sin(t * 0.7 + ph * 1.3) * h;
  float ca = cos(a), sa = sin(a);
  q.xy = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y);
  float cb = cos(b), sb = sin(b);
  q.yz = vec2(cb * q.y - sb * q.z, sb * q.y + cb * q.z);
  q *= 1.0 + 0.012 * h * sin(t * 1.3 + ph * 2.0);
  p = pivot + q;
  p.x += sin(t * 0.6 + p.y * 0.35) * 0.10 * h * h;
  p.z += cos(t * 0.5 + p.x * 0.3) * 0.10 * h;
  p.y += sin(t * 1.1 + ph) * 0.035 * h;
  // ribbon / tails flowing
  p.z += flex * sin(t * 1.7 + p.x * 1.2 + p.y * 0.9) * 0.22;
  p.y += flex * sin(t * 1.3 + p.x * 1.0) * 0.07;
  p.x += flex * cos(t * 1.1 + p.y * 1.4) * 0.05;
  return p;
}
`;

export const pointsVert = /* glsl */ `
${DEFORM}
attribute vec3 aColor;
attribute float aGlyph;
attribute float aSize;
attribute float aSeed;
attribute vec3 aPivot;
attribute float aFlex;
uniform float uScale;
uniform float uDim;
uniform float uColor;
uniform float uBias;
varying vec3 vColor;
varying float vGlyph;
void main() {
  vec3 p = deform(position, aPivot, aFlex);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z -= uBias * gl_Position.w;
  gl_PointSize = max(2.2, aSize * uScale / -mv.z);

  // shimmer
  float tw = 0.78 + 0.32 * sin(uTime * (1.4 + aSeed * 3.0) + aSeed * 60.0);
  float sweep = pow(0.5 + 0.5 * sin(p.x * 0.7 + p.y * 0.55 - uTime * 1.25), 10.0);
  float sweep2 = pow(0.5 + 0.5 * sin(p.x * -0.5 + p.y * 0.8 - uTime * 0.8 + 2.0), 14.0);
  vec3 col = aColor * tw;
  col += (sweep + sweep2 * 0.8) * (0.25 + 0.45 * aColor);
  // intro: starts as a pale silvery shimmer and slowly warms into full colour
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 pale = vec3(lum) * vec3(0.86, 0.92, 1.0);
  vColor = mix(pale, col, uColor) * uDim;
  // glyph flicker: some letters keep swapping
  float rate = step(0.62, fract(aSeed * 7.31)) * (0.4 + fract(aSeed * 3.7) * 1.4);
  vGlyph = mod(aGlyph + floor(uTime * rate + aSeed * 10.0) * 7.0, 64.0);
}
`;

export const pointsFrag = /* glsl */ `
precision highp float;
uniform sampler2D uAtlas;
varying vec3 vColor;
varying float vGlyph;
void main() {
  float g = floor(vGlyph + 0.5);
  float col = mod(g, 8.0);
  float row = floor(g / 8.0);
  vec2 uv = vec2((col + gl_PointCoord.x) / 8.0, 1.0 - (row + gl_PointCoord.y) / 8.0);
  float a = texture2D(uAtlas, uv).r;
  if (a < 0.32) discard;
  gl_FragColor = vec4(vColor * (0.55 + 0.4 * a), 1.0);
}
`;

export const meshVert = /* glsl */ `
${DEFORM}
attribute vec3 aColor;
attribute vec3 aPivot;
attribute float aFlex;
uniform float uDim;
uniform float uColor;
varying vec3 vColor;
void main() {
  vec3 p = deform(position, aPivot, aFlex);
  float lum = dot(aColor, vec3(0.299, 0.587, 0.114));
  vec3 pale = vec3(lum) * vec3(0.86, 0.92, 1.0);
  vColor = mix(pale, aColor, uColor) * uDim;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

export const meshFrag = /* glsl */ `
precision highp float;
varying vec3 vColor;
void main() { gl_FragColor = vec4(vColor, 1.0); }
`;

// ---- falling petals: rigid tumbling clusters of glyph points ----
export const petalVert = /* glsl */ `
attribute vec3 aLocal;
attribute vec3 aColor;
attribute float aGlyph;
attribute float aSize;
attribute float aSeed;
attribute vec3 aBase;
attribute vec4 aRate;
uniform float uTime;
uniform float uScale;
uniform float uDim;
uniform float uBias;
varying vec3 vColor;
varying float vGlyph;
mat3 rotY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 rotX(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 rotZ(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
void main() {
  float range = 17.0;
  float y = 8.5 - mod(8.5 - aBase.y + uTime * aRate.x, range);
  vec3 c = vec3(aBase.x + sin(uTime * 0.45 + aRate.w * 6.28) * 0.9 + sin(y * 0.4 + aRate.z * 6.0) * 0.5,
                y,
                aBase.z + cos(uTime * 0.35 + aRate.w * 6.28) * 0.8);
  mat3 R = rotZ(uTime * aRate.y * 0.5 + aRate.z * 6.28) * rotY(uTime * aRate.y + aRate.w * 6.28) * rotX(uTime * aRate.y * 0.7 + aRate.z * 3.0);
  vec3 p = c + R * aLocal;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z -= uBias * 0.3 * gl_Position.w;
  gl_PointSize = max(2.0, aSize * uScale / -mv.z);
  float tw = 0.8 + 0.3 * sin(uTime * (1.5 + aSeed * 3.0) + aSeed * 50.0);
  float edgeFade = smoothstep(-8.5, -6.5, y) * (1.0 - smoothstep(7.0, 8.5, y));
  vColor = aColor * tw * uDim * (0.35 + 0.65 * edgeFade);
  vGlyph = mod(aGlyph + floor(uTime * 0.8 * step(0.7, fract(aSeed * 5.1)) + aSeed * 9.0) * 5.0, 64.0);
}
`;

// ---- magical dust ----
export const dustVert = /* glsl */ `
attribute vec4 aData; // x,y,z base, w seed
attribute vec3 aColor;
uniform float uTime;
uniform float uScale;
uniform float uDim;
varying vec3 vColor;
varying float vA;
void main() {
  float s = aData.w;
  vec3 p = aData.xyz;
  p.y = 8.0 - mod(8.0 - p.y + uTime * (0.12 + s * 0.25), 16.0);
  p.x += sin(uTime * (0.3 + s * 0.4) + s * 20.0) * 0.5;
  p.z += cos(uTime * (0.25 + s * 0.3) + s * 11.0) * 0.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.0 + s * 3.0) + s * 90.0), 2.0);
  gl_PointSize = max(1.5, (0.07 + 0.13 * fract(s * 13.0)) * uScale / -mv.z * (0.7 + tw * 0.6));
  vColor = aColor * tw;
  vA = tw * (0.35 + 0.65 * uDim);
}
`;

export const dustFrag = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  float a = pow(max(0.0, 1.0 - r), 2.2);
  gl_FragColor = vec4(vColor * a * vA * 1.6, 1.0);
}
`;

// ---- card reveal burst: hearts, sparkles and petals ----
export const burstVert = /* glsl */ `
attribute vec4 aRand;   // dir angle, speed, life, phase
attribute vec3 aRand2;  // size, type(0 heart,1 sparkle,2 petal), spin
uniform float uTime;
uniform float uOpen;
uniform float uScale;
uniform vec3 uOrigin;
uniform vec2 uHalf;
uniform float uK;
varying float vType;
varying float vA;
varying float vSpin;
varying vec3 vTint;
void main() {
  float life = 3.0 + aRand.z * 4.0;
  float t = mod(uTime * (0.8 + aRand.y * 0.2) + aRand.w * life, life);
  float k = t / life;
  float ease = uOpen * uOpen * (3.0 - 2.0 * uOpen);
  vec2 dir = vec2(cos(aRand.x), sin(aRand.x));
  float sp = 0.25 + aRand.y * 1.1;
  vec3 start = vec3(dir.x * uHalf.x * 0.95, dir.y * uHalf.y * 1.5, 0.0);
  vec3 p = uOrigin + start * ease;
  p.xy += dir * sp * t * (1.0 - 0.35 * k) * ease * uK * 0.5;
  p.y += (0.25 + aRand.y * 0.4) * t * ease * uK * 0.5;
  p.x += sin(t * 1.7 + aRand.w * 20.0) * 0.18 * ease * uK * 0.5;
  p.z += (aRand.y - 0.5) * 0.3 * t * ease;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float env = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.55, 1.0, k));
  float tw = aRand2.y > 0.5 && aRand2.y < 1.5 ? 0.6 + 0.4 * sin(uTime * 8.0 + aRand.w * 50.0) : 1.0;
  gl_PointSize = max(1.0, aRand2.x * uK * 0.5 * uScale / -mv.z * (0.4 + 0.8 * env) * ease);
  vA = env * ease * tw;
  vType = aRand2.y;
  vSpin = aRand2.z * (t * 1.4 + aRand.w * 6.0);
  vTint = vType < 0.5 ? vec3(1.0, 0.35, 0.62)
        : (vType < 1.5 ? vec3(1.0, 0.9, 0.97) : vec3(1.0, 0.42, 0.72));
}
`;

export const burstFrag = /* glsl */ `
precision highp float;
uniform sampler2D uSprites;
varying float vType;
varying float vA;
varying float vSpin;
varying vec3 vTint;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float ang = vType < 0.5 ? sin(vSpin) * 0.35 : vSpin;
  float s = sin(ang), co = cos(ang);
  c = vec2(co * c.x - s * c.y, s * c.x + co * c.y) + 0.5;
  if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0) discard;
  vec2 cell = vType < 0.5 ? vec2(0.0, 0.0) : (vType < 1.5 ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  vec2 uv = vec2((cell.x + c.x) * 0.5, 1.0 - (cell.y + c.y) * 0.5);
  vec4 tx = texture2D(uSprites, uv);
  gl_FragColor = vec4(tx.rgb * vTint * tx.a * vA * 0.8, 1.0);
}
`;

// ---- soft light behind the card ----
export const glowVert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
`;
export const glowFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uOpen;
uniform float uTime;
void main(){
  vec2 d = (vUv - 0.5) * 2.0;
  float r = length(d);
  float a = pow(max(0.0, 1.0 - r), 1.8);
  float pulse = 0.85 + 0.15 * sin(uTime * 1.6);
  vec3 col = mix(vec3(1.0, 0.25, 0.58), vec3(1.0, 0.7, 0.88), a * a);
  gl_FragColor = vec4(col * a * uOpen * 0.9 * pulse, 1.0);
}
`;
