import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Media, Msg } from "./data";
import { fmt } from "./data";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Two-phase slides: a teaser line first, then the reveal (git-wrapped waits ~1.6 s). */
export function useReveal(delay = 1600) {
  const [on, setOn] = useState(reduced());
  useEffect(() => {
    if (on) return;
    const t = setTimeout(() => setOn(true), delay);
    return () => clearTimeout(t);
  }, [delay, on]);
  return on;
}

export function CountUp({ to, start = true, ms = 1200, decimals = 0 }: { to: number; start?: boolean; ms?: number; decimals?: number }) {
  const [v, setV] = useState(reduced() ? to : 0);
  useEffect(() => {
    if (!start || reduced()) {
      if (reduced()) setV(to);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(to * (1 - Math.pow(1 - p, 4)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, start, ms]);
  return <>{decimals ? v.toFixed(decimals) : fmt(Math.round(v))}</>;
}

export const R = ({ i = 0, children, className = "", style }: { i?: number; children: ReactNode; className?: string; style?: CSSProperties }) => (
  <div className={`r ${className}`} style={{ ...style, ["--i" as string]: i }}>{children}</div>
);

export function Chips({ reacts, max = 6 }: { reacts: [string, number][]; max?: number }) {
  if (!reacts?.length) return null;
  return (
    <div className="chips">
      {reacts.slice(0, max).map(([e, n]) => (
        <span className="chip" key={e}>{e}{n > 1 ? ` ${n}` : ""}</span>
      ))}
    </div>
  );
}

export function MediaView({ m, onOpen }: { m: Media; onOpen?: () => void }) {
  if (m.type === "video") return <video src={m.src} muted playsInline preload="metadata" onClick={onOpen} />;
  return <img src={m.src} alt="" className={m.type === "sticker" ? "sticker" : ""} loading="lazy" onClick={onOpen} />;
}

export function Bubble({ m, clamp, showMedia = true, hideWho, style }: { m: Msg; clamp?: number; showMedia?: boolean; hideWho?: boolean; style?: CSSProperties }) {
  const text = clamp && m.text.length > clamp ? m.text.slice(0, clamp).replace(/\s+\S*$/, "") + "…" : m.text;
  return (
    <div className="bubble" style={style}>
      {!hideWho && (
        <div className="who">
          <span>{m.who}</span>
          <span>{m.t.replace(/, \d\d:\d\d$/, "")}</span>
        </div>
      )}
      {m.reply && <div className="rp">↩ {m.reply.who}: {m.reply.text.slice(0, 90)}</div>}
      {text && <div className="txt">{text}</div>}
      {m.en && <div className="en">“{m.en}”</div>}
      {showMedia && m.media.slice(0, 1).map((x) => <MediaView key={x.src} m={x} />)}
      <Chips reacts={m.reacts} />
    </div>
  );
}

export function Lightbox({ m, onClose }: { m: Msg; onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const x = m.media[0];
  return (
    <div className="lightbox" data-no-nav role="dialog" aria-label={`Post by ${m.who}`}>
      <button ref={ref} className="pill close label" onClick={onClose}>Close ✕</button>
      <div className="label">{m.who} · {m.t}</div>
      <div className="media">
        {x?.type === "video" ? <video src={x.src} controls autoPlay playsInline /> : x ? <img src={x.src} alt="" /> : null}
      </div>
      {m.text && <div style={{ fontWeight: 600 }}>{m.text}</div>}
      <Chips reacts={m.reacts} max={10} />
    </div>
  );
}

export function Tile({ color, style, drift }: { color: string; style?: CSSProperties; drift?: boolean }) {
  return <div className={`tile${drift ? " drift" : ""}`} style={{ background: color, ...style }} aria-hidden />;
}
