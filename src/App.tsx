import Scene from "./Scene";
import RosePeek from "./RosePeek";

export default function App() {
  return (
    <main className="fixed inset-0 overflow-hidden bg-black">
      <Scene />
      <RosePeek />
      <div
        className="pointer-events-none fixed z-50 select-none text-white"
        style={{
          right: "max(10px, env(safe-area-inset-right))",
          bottom: "max(6px, env(safe-area-inset-bottom))",
          fontFamily: '"Cormorant Garamond", "Times New Roman", serif',
          fontSize: "clamp(13px, 1.5vw, 18px)",
          letterSpacing: "0.02em",
          lineHeight: 1,
          textShadow: "0 0 6px rgba(255,255,255,0.25)",
        }}
      >
        Warawase Ezaki
      </div>
    </main>
  );
}
