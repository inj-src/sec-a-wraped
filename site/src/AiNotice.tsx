import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/*
 * A joke for one classmate ("The AI Hater"): opening his See more page, he is told everything on it
 * is AI-generated. He can't leave for 9 seconds, then has to slide it away, twice, the second time
 * the other way. Once per browser session; reloading before it's dismissed shows it again.
 */

const KEY = "secaw.ainotice";
const WAIT = 9;

export function AiNotice({ name }: { name: string }) {
  const [open, setOpen] = useState(() => { try { return !sessionStorage.getItem(KEY); } catch { return true; } });
  const [left, setLeft] = useState(WAIT);
  const [step, setStep] = useState(0); // 0: slide right, 1: "nice try", slide left

  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    // No scrolling the page underneath while it is up.
    const html = document.documentElement, was = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { clearInterval(t); html.style.overflow = was; };
  }, [open]);

  if (!open) return null;
  const done = () => {
    if (step === 0) return setStep(1);
    try { sessionStorage.setItem(KEY, "1"); } catch { /* storage blocked */ }
    setOpen(false);
  };

  return createPortal(
    <div className="ainote" role="alertdialog" aria-modal="true" aria-labelledby="ainote-h" aria-describedby="ainote-b">
      <div className="ainote-card">
        <div className="label ainote-k">⚠ Official notice</div>
        <h2 id="ainote-h" className="display">Everything you're about to see is AI-generated.</h2>
        <p id="ainote-b">
          Every number. Every chart. Every word about you, {name}. Written by an AI, lovingly, for SEC A's
          proudest AI hater. Enjoy. 🤖✨
        </p>
        {left > 0 ? (
          <div className="ainote-wait" aria-live="polite">
            <b className="display">{left}</b>
            <span className="label">Please hold while you process this.</span>
            <i style={{ animationDuration: `${WAIT}s` }} />
          </div>
        ) : (
          <>
            {step === 1 && <div className="label ainote-nope">Nice try. Now the other way, so we know you mean it.</div>}
            <Slider key={step} dir={step === 0 ? 1 : -1} label={step === 0 ? "Slide to accept the AI" : "Slide back to really accept it"} onDone={done} />
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

const KNOB = 52;

/** Slide-to-confirm. The knob trails the finger (so it takes a long drag), and anything short of the
 *  very end springs back to the start. */
function Slider({ dir, label, onDone }: { dir: 1 | -1; label: string; onDone: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const [x, setX] = useState(0); // 0 to 1
  const [drag, setDrag] = useState(false);
  const room = () => (track.current ? track.current.clientWidth - KNOB - 8 : 1);
  const release = () => {
    if (from.current === null) return;
    from.current = null;
    setDrag(false);
    if (x > 0.97) onDone();
    else setX(0);
  };
  return (
    <div ref={track} className={`ainote-slide${dir < 0 ? " back" : ""}`}>
      <span className="ainote-hint label" style={{ opacity: 1 - x }}>{dir > 0 ? `${label} →` : `← ${label}`}</span>
      <button
        className={`ainote-knob${drag ? "" : " spring"}`}
        style={{ transform: `translateX(${dir * x * room()}px)` }}
        aria-label={label}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = e.clientX; setDrag(true); }}
        onPointerMove={(e) => { if (from.current !== null) setX(Math.min(1, Math.max(0, ((e.clientX - from.current) * dir * 0.7) / room()))); }}
        onPointerUp={release}
        onPointerCancel={() => { from.current = null; setDrag(false); setX(0); }}
        // Keyboard: an arrow key nudges it a tenth of the way, and it springs back if you stop short too.
        onKeyDown={(e) => {
          const k = dir > 0 ? "ArrowRight" : "ArrowLeft";
          if (e.key !== k) return;
          e.preventDefault();
          const n = Math.min(1, x + 0.1);
          if (n >= 1) onDone(); else setX(n);
        }}
      >{dir > 0 ? "→" : "←"}</button>
    </div>
  );
}
