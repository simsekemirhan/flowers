import { useEffect, useRef, useState } from "react";
import { drawBurgundyRose } from "./lib/roseArt";

const FULL = 1024;

export default function RosePeek() {
  const masterRef = useRef<HTMLCanvasElement | null>(null);
  const thumbRef = useRef<HTMLCanvasElement>(null);
  const fullRef = useRef<HTMLCanvasElement>(null);
  const drawnFull = useRef(false);
  const [open, setOpen] = useState(false);

  // the big canvas is only filled the first time it is opened
  const paintFull = () => {
    const src = masterRef.current;
    const cv = fullRef.current;
    if (!src || !cv || drawnFull.current) return;
    const g = cv.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(src, 0, 0, cv.width, cv.height);
    drawnFull.current = true;
  };

  // paint the rose once (after the 3D intro has settled), then stamp it into the thumbnail
  useEffect(() => {
    const id = window.setTimeout(() => {
      const master = drawBurgundyRose(FULL);
      masterRef.current = master;
      const cv = thumbRef.current;
      const g = cv?.getContext("2d");
      if (cv && g) {
        g.clearRect(0, 0, cv.width, cv.height);
        g.drawImage(master, 0, 0, cv.width, cv.height);
      }
      paintFull();
    }, 420);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (open) paintFull();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  return (
    <>
      {/* small burgundy rose, tucked in the bottom-left corner */}
      <button
        type="button"
        aria-label="Bordo gülü büyüt"
        title="Bordo gül"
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

      {/* fullscreen rose viewer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Bordo gül"
        aria-hidden={!open}
        inert={!open}
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-[70] flex items-center justify-center transition-opacity duration-300 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        style={{
          background: "radial-gradient(circle at 50% 44%, #300815 0%, #190510 52%, #060105 100%)",
        }}
      >
        <div className="rose-glow pointer-events-none absolute" aria-hidden />
        <div
          className={`relative aspect-square w-[min(88vmin,820px)] max-w-[92vw] transition-transform duration-500 ${
            open ? "scale-100" : "scale-90"
          }`}
        >
          <canvas
            ref={fullRef}
            width={FULL}
            height={FULL}
            className="rose-sway block h-full w-full"
            style={{ filter: "drop-shadow(0 0 46px rgba(190,40,90,0.45))" }}
          />
        </div>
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
          className="pointer-events-none absolute select-none text-center text-rose-100/55"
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
