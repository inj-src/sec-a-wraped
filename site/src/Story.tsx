import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Site } from "./data";
import { seenRoll } from "./data";
import { buildSlides, type Ctx } from "./slides";
import { Arrow, CloseIcon, SlideIntercept } from "./ui";

const NEXT_AFTER = 3500;

const fgFor = (hex: string) => {
  const n = hex.replace("#", "");
  const l = 0.299 * parseInt(n.slice(0, 2), 16) + 0.587 * parseInt(n.slice(2, 4), 16) + 0.114 * parseInt(n.slice(4, 6), 16);
  return l < 140 ? "#F6F4EE" : "#0B0B0B";
};

export function Story({ site, initialRoll, initialSlide }: { site: Site; initialRoll: string | null; initialSlide: string | null }) {
  const [roll, setRollState] = useState<string | null>(initialRoll && site.people[initialRoll] ? initialRoll : null);
  const person = roll ? site.people[roll] : null;
  const slides = useMemo(() => buildSlides(site, person), [site, person]);
  // Reopen the slide named in the URL (a reload or a shared link), else start at the top.
  const [idx, setIdx] = useState(() => Math.max(0, slides.findIndex((x) => x.id === initialSlide)));
  const [prev, setPrev] = useState<number | null>(null);
  const [userPaused, setUserPaused] = useState(false);
  const [slideHold, setSlideHold] = useState(false);
  const [pressHold, setPressHold] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [gen, setGen] = useState(0); // remount key for restart
  const elapsed = useRef(0);
  const fill = useRef<HTMLElement | null>(null);
  const idxRef = useRef(idx);
  idxRef.current = idx;
  const lenRef = useRef(slides.length);
  lenRef.current = slides.length;

  // A slide can take the next tap for itself (the award podium opens on the first tap).
  const intercept = useRef<(() => boolean) | null>(null);
  const go = useCallback((to: number) => {
    const n = Math.max(0, Math.min(lenRef.current - 1, to));
    if (n === idxRef.current) return;
    setPrev(idxRef.current);
    setIdx(n);
    setSlideHold(false);
    intercept.current = null;
    elapsed.current = 0;
  }, []);
  const next = useCallback(() => go(idxRef.current + 1), [go]);
  const advance = useCallback(() => { if (!intercept.current?.()) next(); }, [next]);
  const back = useCallback(() => go(idxRef.current - 1), [go]);

  useEffect(() => {
    if (prev === null) return;
    const t = setTimeout(() => setPrev(null), 600);
    return () => clearTimeout(t);
  }, [prev, idx]);

  const ctx: Ctx = useMemo(() => ({
    next,
    hold: (p: boolean) => setSlideHold(p),
    intercept: (fn: (() => boolean) | null) => { intercept.current = fn; },
    setRoll: (r: string) => {
      setRollState(r);
      setSlideHold(false);
      elapsed.current = 0;
    },
    // "Not me": forget the roll. The roll-entry slide sits where the personal intro was, so the
    // viewer lands straight back on it.
    clearRoll: () => {
      seenRoll.clear();
      setRollState(null);
      setSlideHold(false);
      elapsed.current = 0;
    },
    restart: () => { setPrev(null); setIdx(0); elapsed.current = 0; setGen((g) => g + 1); },
  }), [next]);

  const slide = slides[idx];

  // A slide that waits on the viewer (reading a stream, a quiz, the podium) stops the timer. If it
  // stays stopped for a while, a Next button slides up so nobody is stuck guessing how to move on.
  const [showNext, setShowNext] = useState(false);
  useEffect(() => {
    setShowNext(false);
    if (!slideHold || idx >= slides.length - 1) return;
    const t = setTimeout(() => setShowNext(true), NEXT_AFTER);
    return () => clearTimeout(t);
  }, [slideHold, idx, slides.length]);

  // Keep the URL on the current slide. replaceState, so Back leaves the story instead of
  // stepping through every slide, and no hashchange fires to remount the player.
  useEffect(() => {
    const id = slides[idx]?.id;
    if (id) history.replaceState(null, "", `#/story${roll ? `/${roll}` : ""}/${id}`);
  }, [idx, roll, slides]);
  // Reaching their personal slides marks the roll as seen; the home page then offers to skip to its card.
  useEffect(() => {
    if (roll && slides[idx]?.id.startsWith("p-")) seenRoll.set(roll);
  }, [idx, roll, slides]);
  const paused = userPaused || slideHold || pressHold || hidden;

  // progress loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = t - last;
      last = t;
      if (!paused && isFinite(slide.duration)) {
        elapsed.current += dt;
        if (elapsed.current >= slide.duration) {
          if (idxRef.current < lenRef.current - 1) next();
          else elapsed.current = slide.duration;
        }
      }
      if (fill.current) fill.current.style.width = isFinite(slide.duration) ? `${Math.min(100, (elapsed.current / slide.duration) * 100)}%` : "100%";
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, slide, next]);

  useEffect(() => {
    const v = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", v);
    return () => document.removeEventListener("visibilitychange", v);
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowRight") advance();
      else if (e.key === "ArrowLeft") back();
      else if (e.key === " " && tag !== "BUTTON" && tag !== "A") { e.preventDefault(); setUserPaused((p) => !p); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [advance, back]);

  // tap left/right, press and hold to pause
  const down = useRef<{ t: number; x: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest("[data-no-nav], button, a, input, video, label") || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
    down.current = { t: performance.now(), x: e.clientX };
    setPressHold(true);
  };
  const onUp = (e: React.PointerEvent) => {
    const d = down.current;
    down.current = null;
    setPressHold(false);
    if (!d || performance.now() - d.t > 260) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (d.x - r.left < r.width * 0.3) back();
    else advance();
  };

  const fg = fgFor(slide.bg);
  const prevSlide = prev !== null ? slides[prev] : null;

  return (
    <div className="stage">
      <button className="navbtn" style={{ left: "calc(50% - 195px - 84px)" }} onClick={back} disabled={idx === 0} aria-label="Previous slide"><Arrow dir="left" size={22} /></button>
      <div className="frame" style={{ background: slide.bg, color: fg }} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { down.current = null; setPressHold(false); }}
        onContextMenu={(e) => { if (!(e.target as Element).closest?.(".lightbox")) e.preventDefault(); }}
        role="region" aria-roledescription="story" aria-label={`Slide ${idx + 1} of ${slides.length}`}>
        {prevSlide && (
          <div className="slide leave" style={{ background: prevSlide.bg }} aria-hidden />

        )}
        <div key={`${gen}-${slide.id}`} className={`slide${prev !== null ? ` enter${idx % 2 ? " alt" : ""}` : ""}`} style={{ background: slide.bg, color: fg }}>
          <SlideIntercept.Provider value={ctx.intercept}>{slide.render(ctx)}</SlideIntercept.Provider>
        </div>
        {showNext && (
          <button key={slide.id} className="nextkick" style={{ background: fg, color: slide.bg }} onClick={next} data-no-nav>
            Next <Arrow />
          </button>
        )}
        <div className="bars" style={{ color: fg }} aria-hidden>
          {slides.map((s, i) => (
            <div key={s.id} className={`bar${i < idx ? " done" : ""}`}>
              {i === idx && <i ref={(el) => { fill.current = el; }} />}
            </div>
          ))}
        </div>
        <div className="topbar" style={{ color: fg }}>
          <a href="#/" className="brand label" style={{ color: fg, textDecoration: "none" }} data-no-nav>SEC A Wrapped</a>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {isFinite(slide.duration) ? (
              <button className="pill label" onClick={() => setUserPaused((p) => !p)} aria-pressed={userPaused} data-no-nav>
                {userPaused ? "▶ Play" : "❚❚ Pause"}
              </button>
            ) : (
              <span className="pill label" style={{ opacity: 0.8 }}>{idx + 1}/{slides.length}</span>
            )}
            <a href="#/" className="pill round" aria-label="Close the story and go home" title="Home" data-no-nav style={{ color: fg }}><CloseIcon /></a>
          </div>
        </div>
      </div>
      <button className="navbtn" style={{ left: "calc(50% + 195px + 32px)" }} onClick={advance} disabled={idx >= slides.length - 1} aria-label="Next slide"><Arrow size={22} /></button>
    </div>
  );
}
