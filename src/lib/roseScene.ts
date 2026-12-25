import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import { makeGlyphAtlas } from "./atlas";
import { buildRoseSolo } from "./bouquet";
import { meshFrag, meshVert, pointsFrag, pointsVert } from "./shaders";

/* The single rose is rendered with exactly the same pipeline as the bouquet
   in Scene.tsx: glyph point cloud + dark occluder mesh + bloom. Only the
   camera framing and the sway animation differ. */

THREE.ColorManagement.enabled = false;

const FOV = 30;
const TAN = Math.tan((FOV / 2) * (Math.PI / 180));
/* The solo rose is framed much closer than in the bouquet, so the glyphs are
   scaled down (GLYPH_K) and the point density raised (DENSITY_SCALE) to keep
   exactly the same fine grain the main visual has. */
const GLYPH_K = 0.34;
const DENSITY_SCALE = 9;
/** how much of the shorter screen side the bloom is allowed to fill */
const FILL = 0.9;
/** camera direction in the rose's local space — slightly below, like the
 *  way the bouquet in Scene.tsx looks up at its blossoms */
const VIEW = new THREE.Vector3(0, -0.17, 1).normalize();
const BLOOM = 0.34;

export interface RoseStage {
  canvas: HTMLCanvasElement;
  resize: (w: number, h: number) => void;
  render: (t: number, yaw: number, pitch: number) => void;
  dispose: () => void;
}

interface SoloGeo {
  points: THREE.BufferGeometry;
  mesh: THREE.BufferGeometry;
  center: THREE.Vector3;
  radius: number;
}

let cached: SoloGeo | null = null;

/** Geometry of the single rose, built once and shared by the preview and the overlay. */
function soloRoseGeometry(): SoloGeo {
  if (cached) return cached;
  const { builder } = buildRoseSolo(DENSITY_SCALE);
  const p = builder.pPos;

  // bounding sphere from the glyph point positions
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    if (p[i] < minX) minX = p[i];
    if (p[i] > maxX) maxX = p[i];
    if (p[i + 1] < minY) minY = p[i + 1];
    if (p[i + 1] > maxY) maxY = p[i + 1];
    if (p[i + 2] < minZ) minZ = p[i + 2];
    if (p[i + 2] > maxZ) maxZ = p[i + 2];
  }
  const center = new THREE.Vector3((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
  let radius = 0;
  for (let i = 0; i < p.length; i += 3) {
    const d = Math.hypot(p[i] - center.x, p[i + 1] - center.y, p[i + 2] - center.z);
    if (d > radius) radius = d;
  }

  cached = { points: builder.pointsGeometry(), mesh: builder.meshGeometry(), center, radius };
  return cached;
}

export function createRoseStage(opts: { preserve?: boolean; pixelRatio?: number } = {}): RoseStage {
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: "high-performance",
    alpha: false,
    preserveDrawingBuffer: opts.preserve === true,
  });
  const devicePixelRatio = opts.pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(devicePixelRatio);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 1);
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 100);

  /* ---------------- shared uniforms (same as the bouquet) ---------------- */
  const atlas = makeGlyphAtlas();
  const U = {
    uTime: { value: 0 },
    uScale: { value: 1000 },
    uDim: { value: 1 },
    uBias: { value: 0.001 },
    uAtlas: { value: atlas },
  };

  /* ---------------- the rose ---------------- */
  const geo = soloRoseGeometry();
  const pointsMat = new THREE.ShaderMaterial({
    vertexShader: pointsVert,
    fragmentShader: pointsFrag,
    uniforms: U,
  });
  const meshMat = new THREE.ShaderMaterial({
    vertexShader: meshVert,
    fragmentShader: meshFrag,
    uniforms: { uTime: U.uTime, uDim: U.uDim },
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  // spin around the bloom's own centre
  const spin = new THREE.Group();
  spin.position.copy(geo.center);
  const holder = new THREE.Group();
  holder.position.copy(geo.center).negate();
  spin.add(holder);
  const roseMesh = new THREE.Mesh(geo.mesh, meshMat);
  roseMesh.frustumCulled = false;
  const rosePoints = new THREE.Points(geo.points, pointsMat);
  rosePoints.frustumCulled = false;
  holder.add(roseMesh, rosePoints);
  scene.add(spin);

  /* ---------------- post-processing (same look as the main scene) ---------------- */
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(devicePixelRatio);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), BLOOM, 0.5, 0.32);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const resize = (w: number, h: number) => {
    const width = Math.max(1, w);
    const height = Math.max(1, h);
    const aspect = width / height;
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    bloom.resolution.set(width, height);
    camera.aspect = aspect;

    // frame the bounding sphere: on wide screens the vertical fov limits,
    // on tall screens the horizontal one does
    const dist = geo.radius / (TAN * Math.min(1, aspect) * FILL);
    camera.near = dist * 0.35;
    camera.far = dist * 3;
    camera.position.copy(geo.center).addScaledVector(VIEW, dist);
    camera.lookAt(geo.center);
    camera.updateProjectionMatrix();
    U.uScale.value = ((height * devicePixelRatio) / (2 * TAN)) * GLYPH_K;
    const n = camera.near;
    const f = camera.far;
    U.uBias.value = (0.022 * (2 * f * n)) / ((f - n) * dist * dist);
  };

  const render = (t: number, yaw: number, pitch: number) => {
    U.uTime.value = t;
    spin.rotation.set(pitch, yaw, 0);
    composer.render();
  };

  const dispose = () => {
    pointsMat.dispose();
    meshMat.dispose();
    bloom.dispose?.();
    composer.dispose();
    rt.dispose();
    atlas.dispose();
    renderer.dispose();
  };

  return { canvas: renderer.domElement, resize, render, dispose };
}

/** Renders the rose once into a plain 2D canvas — used for the corner preview. */
export function renderRoseSnapshot(px: number, yaw = 0.22, pitch = 0.04): HTMLCanvasElement | null {
  const out = document.createElement("canvas");
  out.width = px;
  out.height = px;
  const g = out.getContext("2d");
  if (!g) return null;
  let stage: RoseStage | null = null;
  try {
    stage = createRoseStage({ preserve: true, pixelRatio: 1 });
  } catch {
    return null;
  }
  try {
    stage.canvas.style.width = px + "px";
    stage.canvas.style.height = px + "px";
    stage.resize(px, px);
    // a couple of warm-up frames so the glyph shimmer settles
    stage.render(0, yaw, pitch);
    stage.render(1.6, yaw, pitch);
    g.clearRect(0, 0, px, px);
    g.drawImage(stage.canvas, 0, 0, px, px);
  } catch {
    stage.dispose();
    return null;
  }
  stage.dispose();
  return out;
}
