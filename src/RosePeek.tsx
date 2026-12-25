import { useEffect, useRef, useState } from "react";
import { createRoseStage, renderRoseSnapshot, type RoseStage } from "./lib/roseScene";

export default function RosePeek() {
  const thumbRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<RoseStage | null>(null);
  const [open, setOpen] = useState(false);

  // the corner preview: one snapshot of the very same 3D rose
  useEffect(() => {
    const id = window.setTimeout(() => {
      const cv = thumbRef.current;
      if (!cv) return;
      const snap = renderRoseSnapshot(512, 0.24, 0.05);
      if (!snap) return;
      const g = cv.getContext("2d");
      if (!g) return;
      g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(snap, 0, 0, cv.width, cv.height);
    }, 500);
    return () => window.clearTimeout(id);
  }, []);

  // the live rose only exists while the overlay is open
  useEffect(() => {
    if (!open) return;
    const host = hostRef.current;
    if (!host) return;

    let stage = stageRef.current;
    if (!stage) {
      try {
        stage = createRoseStage();
      } catch {
        return;
      }
      stageRef.current = stage;
      host.appendChild(stage.canvas);
    }
    const st = stage;
    st.canvas.style.width = "100%";
    st.canvas.style.height = "100%";

    const fit = () => st.resize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(host);

    const pointer = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove);

    let raf = 0;
    const t0 = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = (performance.now() - t0) / 1000;
      // slow sway so the bloom can be admired from both sides, plus mouse tilt
      const yaw = Math.sin(t * 0.42) * 0.34 + pointer.x * 0.16;
      const pitch = Math.sin(t * 0.31) * 0.08 - pointer.y * 0.08 + 0.02;
      st.render(t, yaw, pitch);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
    };
  }, [open]);

  // ESC closes the fullscreen view
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // release the WebGL context on unmount
  useEffect(() => {
    return () => {
      const st = stageRef.current;
      if (!st) return;
      st.dispose();
      st.canvas.remove();
      stageRef.current = null;
    };
  }, []);

  return (
    <>
      {/* small rose, tucked in the bottom-left corner */}
      <button
        type="button"
        aria-label="Gülü büyüt"
        title="Gül"
        onClick={() => setOpen(true)}
        className="rose-thumb fixed z-50 select-none"
        style={{
          left: "max(16px, env(safe-area-inset-left))",
          bottom: "max(14px, env(safe-area-inset-bottom))",
        }}
      >
        <span className="rose-thumb-glow" aria-hidden />
        <canvas ref={thumbRef} width={360} height={360} className="rose-thumb-img" />
        <span className="rose-thumb-badge" aria-hidden>
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 4H4v5" />
            <path d="M15 20h5v-5" />
            <path d="M4 4l6 6" />
            <path d="M20 20l-6-6" />
          </svg>
        </span>
      </button>

      {/* fullscreen rose */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Gül"
        aria-hidden={!open}
        inert={!open}
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-[70] overflow-hidden bg-black transition-opacity duration-300 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div ref={hostRef} className="absolute inset-0" />
        <div className="rose-screen-glow pointer-events-none absolute inset-0" aria-hidden />
        <div className="rose-screen-vignette pointer-events-none absolute inset-0" aria-hidden />
        <button
          type="button"
          aria-label="Kapat"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
          className="absolute flex h-11 w-11 items-center justify-center rounded-full text-xl leading-none text-rose-100/90 transition hover:scale-110 hover:text-white"
          style={{
            right: "max(16px, env(safe-area-inset-right))",
            top: "max(16px, env(safe-area-inset-top))",
            background: "rgba(70,8,30,0.55)",
            border: "1px solid rgba(255,150,185,0.55)",
            boxShadow: "0 0 18px rgba(200,40,95,0.45)",
            fontFamily: '"Cormorant Garamond", "Times New Roman", serif',
          }}
        >
          ✕
        </button>
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 select-none whitespace-nowrap text-center text-rose-100/55"
          style={{
            bottom: "max(14px, env(safe-area-inset-bottom))",
            fontFamily: '"Cormorant Garamond", "Times New Roman", serif',
            fontSize: "clamp(12px, 1.4vw, 16px)",
            letterSpacing: "0.08em",
            textShadow: "0 0 10px rgba(255,120,170,0.4)",
          }}
        >
          kapatmak için herhangi bir yere tıkla · ESC
        </div>
      </div>
    </>
  );
}

