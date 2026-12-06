import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Arrow } from "./ui";

/*
 * A joke for one classmate ("The AI Hater"): opening his See more page, he is told everything on it
 * is AI-generated. He can't leave for 9 seconds, then has to slide it away twice (the second time the
 * other way), then slide to confirm he loves AI, which earns him a formal certificate saying so.
 * Once per browser session; reloading before it's dismissed shows it again.
 */

const KEY = "secaw.ainotice";
const WAIT = 9;

// 0: slide right, 1: "nice try", slide left, 2: "do you love AI?", slide right, 3: the certificate
const STEPS: { dir: 1 | -1; label: string; note?: string }[] = [
  { dir: 1, label: "Slide to acknowledge the AI" },
  { dir: -1, label: "Slide back with sincerity", note: "Nice try. Now in reverse, for verification." },
  { dir: 1, label: "Slide to confirm: I love AI", note: "Final question for the record: do you love AI?" },
];

export function AiNotice({ name }: { name: string }) {
  const [open, setOpen] = useState(() => { try { return !sessionStorage.getItem(KEY); } catch { return true; } });
  const [left, setLeft] = useState(WAIT);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    // No scrolling the page underneath while it is up.
    const html = document.documentElement, was = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { clearInterval(t); html.style.overflow = was; };
  }, [open]);

  if (!open) return null;
  const close = () => {
    try { sessionStorage.setItem(KEY, "1"); } catch { /* storage blocked */ }
    setOpen(false);
  };
  const s = STEPS[step];

  return createPortal(
    <div className="ainote" role="alertdialog" aria-modal="true" aria-labelledby={step === 3 ? "cert-h" : "ainote-h"}>
      {step === 3 ? <Certificate name={name} onClose={close} /> : (
        <div className="ainote-card">
          <div className="label ainote-k">⚠ Official disclosure</div>
          <h2 id="ainote-h" className="display">Everything on this page is AI-generated.</h2>
          <p>
            Every stat, chart, and word about you, {name}, was produced by AI. Prepared with care for SEC A's
            most dedicated AI hater. No humans were involved. 🤖✨
          </p>
          {left > 0 ? (
            <div className="ainote-wait" aria-live="polite">
              <b className="display">{left}</b>
              <span className="label">Mandatory reflection period. Please hold.</span>
              <i style={{ animationDuration: `${WAIT}s` }} />
            </div>
          ) : (
            <>
              {s.note && <div className="label ainote-nope" aria-live="polite">{s.note}</div>}
              <Slider key={step} dir={s.dir} label={s.label} onDone={() => setStep(step + 1)} />
            </>
          )}
        </div>
      )}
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
  const way = dir > 0 ? "right" : "left";
  return (
    <div ref={track} className={`ainote-slide${dir < 0 ? " back" : ""}`}>
      <span className="ainote-hint label" style={{ opacity: 1 - x }}>
        {label}
      </span>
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
          if (e.key !== (dir > 0 ? "ArrowRight" : "ArrowLeft")) return;
          e.preventDefault();
          const n = Math.min(1, x + 0.1);
          if (n >= 1) onDone(); else setX(n);
        }}
      ><Arrow dir={way} size={24} /></button>
    </div>
  );
}

/** A formal certificate, deliberately not in the site's style: cream paper, gold double border,
 *  serif type, a wax-style seal and signature lines. Its fonts load only when it is shown. */
function Certificate({ name, onClose }: { name: string; onClose: () => void }) {
  useEffect(() => {
    const id = "cert-fonts";
    if (document.getElementById(id)) return;
    const l = document.createElement("link");
    l.id = id; l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=Great+Vibes&display=swap";
    document.head.appendChild(l);
  }, []);
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <div className="cert-wrap">
      <div className="cert">
        <div className="cert-in">
          <div className="cert-no">Ref. No. SEC-A/AI/2303004</div>
          <div className="cert-org">RUET · CSE 23 · Office of Section A</div>
          <h2 id="cert-h" className="cert-title">Certificate</h2>
          <div className="cert-sub">of Undying Devotion to Artificial Intelligence</div>
          <div className="cert-rule" aria-hidden><i /><b>❦</b><i /></div>
          <p className="cert-body">
            I, <span className="cert-name">{name}</span>, hereby declare, of sound mind and before all of SEC A,
            that I formally retract every anti-AI rant I have ever sent in the group chat, and solemnly affirm that <em>I am in love with AI.</em>
          </p>
          <p className="cert-fine">Executed by triple slide without coercion (mostly). Irrevocable, binding through 2026, and admissible as evidence.</p>
          <div className="cert-foot">
            <div className="cert-sign">
              <span className="cert-script">{name}</span>
              <span className="cert-line">Former AI Hater<br />SEC A, Roll 04</span>
            </div>
            <div className="cert-seal" aria-hidden>
              <svg viewBox="0 0 100 100">
                <defs><path id="cert-ring" d="M50 50 m-34 0 a34 34 0 1 1 68 0 a34 34 0 1 1 -68 0" /></defs>
                <text><textPath href="#cert-ring" startOffset="0">SEC A · OFFICIAL · 2026 · SEC A · OFFICIAL · 2026 ·</textPath></text>
                <text x="50" y="58" textAnchor="middle" className="cert-seal-ai">AI</text>
              </svg>
            </div>
            <div className="cert-sign">
              <span className="cert-script">SEC A Wrapped</span>
              <span className="cert-line">Official Witness<br />{date}</span>
            </div>
          </div>
        </div>
      </div>
      <button className="cert-close" onClick={onClose}>I humbly accept my certificate</button>
    </div>
  );
}
