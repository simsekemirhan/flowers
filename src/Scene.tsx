import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import "@fontsource/great-vibes/400.css";
import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/600-italic.css";

import { makeGlyphAtlas, makeSpriteAtlas } from "./lib/atlas";
import {
  buildBouquet,
  buildBurstGeometry,
  buildDustGeometry,
  buildPetalGeometry,
  PX,
} from "./lib/bouquet";
import {
  burstFrag,
  burstVert,
  dustFrag,
  dustVert,
  glowFrag,
  glowVert,
  meshFrag,
  meshVert,
  petalVert,
  pointsFrag,
  pointsVert,
} from "./lib/shaders";
import { CARD_H, CARD_W, createCard } from "./lib/card";

THREE.ColorManagement.enabled = false;

const BLOOM = Number(new URLSearchParams(window.location.search).get('bloom') ?? 0.5);
const FOV = 32;
const TAN = Math.tan((FOV / 2) * (Math.PI / 180));
const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export default function Scene() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch {
      return;
    }
    const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 720;
    const pr = Math.min(window.devicePixelRatio || 1, coarse ? 1.75 : 2);
    renderer.setPixelRatio(pr);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 1);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 100);

    /* ---------------- shared uniforms ---------------- */
    const atlas = makeGlyphAtlas();
    const sprites = makeSpriteAtlas();
    const U = {
      uTime: { value: 0 },
      uScale: { value: 1000 },
      uDim: { value: 0 },
      uBias: { value: 0.001 },
      uAtlas: { value: atlas },
    };

    /* ---------------- bouquet ---------------- */
    const { builder, knot } = buildBouquet();
    void knot;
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
    const bouquetMesh = new THREE.Mesh(builder.meshGeometry(), meshMat);
    bouquetMesh.frustumCulled = false;
    const bouquetPoints = new THREE.Points(builder.pointsGeometry(), pointsMat);
    bouquetPoints.frustumCulled = false;
    scene.add(bouquetMesh, bouquetPoints);

    /* ---------------- falling petals ---------------- */
    const petalMat = new THREE.ShaderMaterial({
      vertexShader: petalVert,
      fragmentShader: pointsFrag,
      uniforms: U,
    });
    const petals = new THREE.Points(buildPetalGeometry(coarse ? 26 : 40), petalMat);
    petals.frustumCulled = false;
    scene.add(petals);

    /* ---------------- dust ---------------- */
    const dustMat = new THREE.ShaderMaterial({
      vertexShader: dustVert,
      fragmentShader: dustFrag,
      uniforms: { uTime: U.uTime, uScale: U.uScale, uDim: U.uDim },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    const dust = new THREE.Points(buildDustGeometry(coarse ? 450 : 800), dustMat);
    dust.frustumCulled = false;
    dust.renderOrder = 2;
    scene.add(dust);

    /* ---------------- gift card ---------------- */
    const haloUniforms = { uOpen: { value: 0.12 }, uTime: U.uTime };
    const haloMat = new THREE.ShaderMaterial({
      vertexShader: glowVert,
      fragmentShader: glowFrag,
      uniforms: haloUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const card = createCard(haloMat);
    scene.add(card.root);

    const restCenter = new THREE.Vector3(...PX(730, 1048, 1.25));
    const restQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, -0.16, -0.46));
    const restPos = restCenter
      .clone()
      .sub(new THREE.Vector3(CARD_W / 2, 0, 0).applyQuaternion(restQ));
    card.root.position.copy(restPos);
    card.root.quaternion.copy(restQ);

    // string between ribbon and eyelet
    const STR = 18;
    const strGeo = new THREE.BufferGeometry();
    strGeo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(STR * 3), 3));
    const strMat = new THREE.LineBasicMaterial({ color: 0xffd9ee, transparent: true, opacity: 0.85 });
    const string = new THREE.Line(strGeo, strMat);
    string.frustumCulled = false;
    scene.add(string);
    const anchor = new THREE.Vector3(...PX(610, 962, 1.0));

    // burst
    const burstUniforms = {
      uTime: U.uTime,
      uOpen: { value: 0 },
      uScale: U.uScale,
      uOrigin: { value: new THREE.Vector3() },
      uHalf: { value: new THREE.Vector2(1, 1) },
      uK: { value: 1 },
      uSprites: { value: sprites },
    };
    const burstMat = new THREE.ShaderMaterial({
      vertexShader: burstVert,
      fragmentShader: burstFrag,
      uniforms: burstUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    const burst = new THREE.Points(buildBurstGeometry(coarse ? 260 : 420), burstMat);
    burst.frustumCulled = false;
    burst.renderOrder = 20;
    scene.add(burst);

    /* ---------------- post-processing ---------------- */
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: coarse ? 2 : 4 });
    const composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(pr);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.9, 0.5, 0.32);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    /* ---------------- sizing ---------------- */
    const target = new THREE.Vector3(0, 0.45, 0.3);
    let dist = 24;
    let aspect = 1;
    const resize = () => {
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || window.innerHeight;
      aspect = w / h;
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      bloom.resolution.set(w, h);
      camera.aspect = aspect;
      const fitH = 6.75 / TAN;
      const fitW = 4.8 / (TAN * aspect);
      dist = Math.max(fitH, fitW);
      camera.near = dist * 0.35;
      camera.far = dist * 3;
      camera.updateProjectionMatrix();
      U.uScale.value = (h * pr) / (2 * TAN);
      const n = camera.near,
        f = camera.far;
      U.uBias.value = (0.022 * (2 * f * n)) / ((f - n) * dist * dist);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    window.addEventListener("resize", resize);

    /* ---------------- interaction ---------------- */
    const pointer = new THREE.Vector2(0, 0);
    const smoothPtr = new THREE.Vector2(0, 0);
    const ray = new THREE.Raycaster();
    let open = false;
    let down: { x: number; y: number } | null = null;
    const toNDC = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    const overCard = (ndc: THREE.Vector2) => {
      ray.setFromCamera(ndc, camera);
      return ray.intersectObject(card.hit, false).length > 0;
    };
    const onMove = (e: PointerEvent) => {
      const ndc = toNDC(e);
      pointer.copy(ndc);
      if (e.pointerType === "mouse") {
        renderer.domElement.style.cursor = open || overCard(ndc) ? "pointer" : "default";
      }
    };
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 10) return;
      const ndc = toNDC(e);
      if (open) {
        open = false;
      } else if (overCard(ndc)) {
        open = true;
      }
    };
    const cv = renderer.domElement;
    cv.addEventListener("pointermove", onMove);
    cv.addEventListener("pointerdown", onDown);
    cv.addEventListener("pointerup", onUp);

    /* ---------------- animation ---------------- */
    const clock = new THREE.Clock();
    let p = 0,
      pv = 0; // pose spring
    let c = 0,
      cvel = 0; // cover spring
    const tmpV = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    const qOpen = new THREE.Quaternion();
    const qSwing = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const posOpen = new THREE.Vector3();
    const eyeW = new THREE.Vector3();
    const posAttr = strGeo.getAttribute("position") as THREE.BufferAttribute;
    let raf = 0;
    let elapsed = 0;

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;
      const t = elapsed;
      U.uTime.value = t;

      // springs
      const target1 = open ? 1 : 0;
      pv += ((target1 - p) * 38 - pv * 9.5) * dt;
      p += pv * dt;
      const ct = open && p > 0.45 ? 1 : 0;
      cvel += ((ct - c) * 30 - cvel * 5.2) * dt;
      c += cvel * dt;
      const pe = ease(clamp01(p));
      const ce = ease(clamp01(c));

      // intro
      const intro = ease(clamp01(t / 1.4));
      const introZoom = ease(clamp01(t / 3.2));
      U.uDim.value = intro * (1 - 0.88 * pe);
      bloom.strength = BLOOM * ((0.85 + 0.35 * (1 - introZoom)) + 0.05 * ce);

      // camera
      smoothPtr.lerp(pointer, 1 - Math.exp(-dt * 2.5));
      const calm = 1 - 0.65 * pe;
      const az = (Math.sin(t * 0.21) * 0.15 + smoothPtr.x * 0.07) * calm;
      const el = (Math.sin(t * 0.16) * 0.045 + smoothPtr.y * 0.035) * calm;
      const d = dist * (1 + 0.028 * Math.sin(t * 0.27) + 0.09 * (1 - introZoom));
      camera.position.set(
        target.x + d * Math.sin(az) * Math.cos(el),
        target.y + d * Math.sin(el),
        target.z + d * Math.cos(az) * Math.cos(el),
      );
      camera.lookAt(target);
      camera.updateMatrixWorld();

      // card pose
      const D0 = d * 0.5;
      const hV = 2 * D0 * TAN;
      const wV = hV * aspect;
      const s = Math.min((0.9 * wV) / (2 * CARD_W), (0.42 * hV) / CARD_H);
      camera.getWorldDirection(fwd);
      posOpen.copy(camera.position).addScaledVector(fwd, D0);
      qOpen.copy(camera.quaternion);

      const root = card.root;
      const idle = 1 - pe;
      euler.set(
        Math.sin(t * 1.1 + 1) * 0.05 * idle,
        Math.sin(t * 0.8) * 0.12 * idle,
        Math.sin(t * 1.3) * 0.05 * idle,
      );
      qSwing.setFromEuler(euler);
      const swing = Math.sin(Math.PI * clamp01(p));
      const swingQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, swing * 0.55, -swing * 0.25));
      root.quaternion.copy(restQ).multiply(qSwing).slerp(qOpen.clone().multiply(swingQ), pe);
      // keep hinge-origin consistent with the rest pose while swaying
      tmpV.copy(restCenter).sub(new THREE.Vector3(CARD_W / 2, 0, 0).applyQuaternion(restQ));
      tmpV.y += Math.sin(t * 1.5) * 0.04 * idle;
      root.position.lerpVectors(tmpV, posOpen, pe);
      root.position.y += Math.sin(Math.PI * clamp01(p)) * 0.5 * s * 0.3;
      root.scale.setScalar(1 + (s - 1) * pe);
      card.cover.rotation.y = -3.07 * c;
      const rc = 0.1 + 0.9 * ce;
      card.rightMat.color.setScalar(rc);

      // halo (hint at rest, pink light when open)
      const haloS = 3.0 + 2.2 * ce;
      card.halo.scale.set(haloS * (1 + 0.5 * ce), haloS * (1 - 0.1 * ce), 1);
      card.halo.position.x = CARD_W / 2 - CARD_W * 0.5 * ce;
      haloUniforms.uOpen.value = 0.1 + 0.07 * Math.sin(t * 2.2) + 0.3 * ce;

      // burst
      burstUniforms.uOpen.value = ce;
      burstUniforms.uOrigin.value.copy(root.position);
      burstUniforms.uHalf.value.set(CARD_W * root.scale.x, CARD_H * root.scale.x * 0.5);
      burstUniforms.uK.value = root.scale.x;

      // string
      card.eyelet.getWorldPosition(eyeW);
      strMat.opacity = 0.85 * (1 - pe);
      string.visible = pe < 0.98;
      for (let i = 0; i < STR; i++) {
        const k = i / (STR - 1);
        posAttr.setXYZ(
          i,
          anchor.x + (eyeW.x - anchor.x) * k,
          anchor.y + (eyeW.y - anchor.y) * k - Math.sin(Math.PI * k) * 0.12,
          anchor.z + (eyeW.z - anchor.z) * k,
        );
      }
      posAttr.needsUpdate = true;

      composer.render();
    };
    frame();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", resize);
      cv.removeEventListener("pointermove", onMove);
      cv.removeEventListener("pointerdown", onDown);
      cv.removeEventListener("pointerup", onUp);
      card.dispose();
      composer.dispose();
      rt.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      [pointsMat, meshMat, petalMat, dustMat, burstMat, haloMat].forEach((m) => m.dispose());
      atlas.dispose();
      sprites.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="fixed inset-0 bg-black" style={{ touchAction: "manipulation" }} />;
}
