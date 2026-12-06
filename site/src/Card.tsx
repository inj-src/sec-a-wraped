import { forwardRef, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Person } from "./data";
import { MONTHS_LONG, fmt, hourLabel } from "./data";
import { Arrow, FitText } from "./ui";
import { Swiper, SwiperSlide } from "swiper/react";
import { EffectCreative, Mousewheel, Virtual } from "swiper/modules";
import type { Swiper as SwiperT } from "swiper";
import "swiper/css";
import "swiper/css/virtual";
import "swiper/css/effect-creative";

/* Share card studio. Like git-wrapped's share sheet: several card styles, a colour theme per style,
   and two export sizes. Cards are laid out at 360 px wide and exported at 3x (1080 px). */

export type Format = { id: "story" | "square"; label: string; w: number; h: number };
export const FORMATS: Format[] = [
  { id: "story", label: "Story", w: 360, h: 640 },
  { id: "square", label: "Square", w: 360, h: 360 },
];

type Theme = { name: string; bg: string; fg: string; accent: string; tiles: string[] };
const INK = "#0B0B0B", PAPER = "#F6F4EE", LIME = "#D4FF3F", PINK = "#FF4FB0", COBALT = "#2E3BFF",
  TANG = "#FF6A1F", GREEN = "#39D353", LILAC = "#C9B3FF";

type CardProps = { p: Person; f: Format; t: Theme };
type Style = { id: string; label: string; themes: Theme[]; Card: (x: CardProps) => ReactNode };

/** Rank in the class; nobody is "#54" with zero messages, they are all tied last. */
export const rankLine = (p: Person) => (p.messages === 0 ? "tied last" : `#${p.rank} of ${p.of}`);
const s1 = (n: number, one: string, many: string) => (n === 1 ? one : many);

const topAward = (p: Person) => [...p.awards].sort((a, b) => a.place - b.place)[0];
const placeText = (n: number) => ["1st", "2nd", "3rd"][n - 1] ?? `${n}th`;

function Poster({ p, f, t }: CardProps) {
  const sq = f.id === "square";
  const aw = p.awards.filter((a) => a.place === 1).slice(0, 2);
  return (
    <div className={`cv poster ${f.id}`} style={{ background: t.bg, color: t.fg }}>
      <i className="deco" style={{ background: t.tiles[0], right: -34, top: sq ? 130 : 210, rotate: "-10deg" }} />
      <i className="deco" style={{ background: t.tiles[1], right: 40, top: sq ? 196 : 300, width: 54, height: 54, rotate: "12deg" }} />
      <div className="row label"><span>SEC A Wrapped · 2026</span><span>#{p.roll.slice(-2)}</span></div>
      <FitText className="display nm" size={sq ? "70px" : "88px"} style={{ marginTop: sq ? 18 : 34 }}>{p.name}</FitText>
      <div className="stk label" style={{ background: INK, color: t.accent }}>{p.archetype.title}</div>
      {!sq && <div className="sub">{p.archetype.line}</div>}
      <div className="grow" />
      <div className="big3">
        <div><b>{fmt(p.messages)}</b><span>{s1(p.messages, "message", "messages")} · {rankLine(p)}</span></div>
        <div><b>{p.active_days}</b><span>{s1(p.active_days, "day active", "days active")}</span></div>
        {!sq && <div><b>{fmt(p.reactions_received)}</b><span>{s1(p.reactions_received, "reaction received", "reactions received")}</span></div>}
      </div>
      {!sq && aw.length > 0 && (
        <div className="aws">{aw.map((a) => <span key={a.title} style={{ background: INK, color: t.accent }}>#1 {a.title}</span>)}</div>
      )}
      <div className="row label foot"><span>RUET CSE 23 · Section A</span><span className="sig">{p.signature?.emoji}</span></div>
    </div>
  );
}

function Bento({ p, f, t }: CardProps) {
  const sq = f.id === "square";
  const a = topAward(p);
  const tile = (i: number): CSSProperties => ({ background: t.tiles[i % t.tiles.length], color: [INK, COBALT, "#006D32", "#0E4429"].includes(t.tiles[i % t.tiles.length]) ? PAPER : INK });
  return (
    <div className={`cv bento ${f.id}`} style={{ background: t.bg, color: t.fg }}>
      <div className="row label" style={{ padding: "0 4px" }}><span>SEC A Wrapped · 2026</span><span>Roll {p.roll}</span></div>
      <div className="bg">
        <div className="tl span2" style={tile(0)}>
          <FitText className="display nm" size="58px" lines={1}>{p.name}</FitText>
          <div className="label" style={{ marginTop: 8, opacity: 0.85 }}>{p.archetype.title}</div>
        </div>
        <div className="tl" style={tile(1)}><span className="label">Messages</span><b>{fmt(p.messages)}</b><small>{rankLine(p)}</small></div>
        <div className="tl emo" style={tile(2)}><span className="label">Signature</span><b>{p.signature?.emoji ?? "·"}</b></div>
        <div className="tl" style={tile(3)}><span className="label">Active days</span><b>{p.active_days}</b><small>{p.peak_hour === null ? "quiet year" : `peak ${hourLabel(p.peak_hour)}`}</small></div>
        <div className="tl" style={tile(4)}><span className="label">Reactions</span><b>{fmt(p.reactions_received)}</b><small>received</small></div>
        {!sq && (
          <>
            <div className="tl span2 duo" style={tile(5)}>
              <div><span className="label">#1 fan</span><b>{p.fan?.name ?? "·"}</b></div>
              <div><span className="label">Chat bestie</span><b>{p.bestie?.name ?? "·"}</b></div>
            </div>
            <div className="tl span2" style={tile(0)}>
              <span className="label">{a ? `${placeText(a.place)} place` : "Best month"}</span>
              <b style={{ fontSize: 26 }}>{a ? a.title : p.best_month ? MONTHS_LONG[p.best_month - 1] : "·"}</b>
            </div>
          </>
        )}
      </div>
      <div className="row label" style={{ padding: "0 4px", opacity: 0.7 }}><span>RUET CSE 23 · Section A</span></div>
    </div>
  );
}

export const STYLES: Style[] = [
  {
    id: "poster", label: "Poster", Card: Poster, themes: [
      { name: "Lime", bg: LIME, fg: INK, accent: LIME, tiles: [PINK, COBALT] },
      { name: "Hot pink", bg: PINK, fg: INK, accent: PINK, tiles: [LIME, COBALT] },
      { name: "Cobalt", bg: COBALT, fg: PAPER, accent: LIME, tiles: [LIME, PINK] },
    ],
  },
  {
    id: "bento", label: "Bento", Card: Bento, themes: [
      { name: "Festival on ink", bg: INK, fg: PAPER, accent: LIME, tiles: [LIME, PINK, PAPER, TANG, LILAC, COBALT] },
      { name: "Festival on paper", bg: PAPER, fg: INK, accent: INK, tiles: [COBALT, LIME, PINK, GREEN, TANG, LILAC] },
      { name: "Chat greens", bg: "#0E1A12", fg: PAPER, accent: GREEN, tiles: [GREEN, "#9BE9A8", PAPER, "#26A641", "#40C463", "#006D32"] },
    ],
  },
];

export const ShareCard = forwardRef<HTMLDivElement, { p: Person; style: number; theme: number; format: Format }>(function ShareCard({ p, style, theme, format }, ref) {
  const st = STYLES[style];
  const Card = st.Card;
  return (
    <div ref={ref} className="cv-root" style={{ width: format.w, height: format.h }}>
      <Card p={p} f={format} t={st.themes[theme % st.themes.length]} />
    </div>
  );
});

async function renderPng(el: HTMLElement) {
  const { toBlob } = await import("html-to-image");
  const blob = await toBlob(el, { pixelRatio: 1080 / 360, cacheBust: true });
  if (!blob) throw new Error("Could not draw the card.");
  return blob;
}

/** Scales a fixed-size card to fit its box (transform, so the export is not affected). */
function Fit({ w, h, children, max = 1 }: { w: number; h: number; children: ReactNode; max?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [s, setS] = useState(0.5);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // Layout size, not getBoundingClientRect: that includes transforms, and a card measured while
    // shrunk in the carousel's "next" position would keep the small size once it is on top.
    const ro = new ResizeObserver(() => {
      setS(Math.max(0.2, Math.min(max, el.clientWidth / w, el.clientHeight / h)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, h, max]);
  return (
    <div ref={box} className="fit">
      <div style={{ width: w * s, height: h * s, position: "relative", borderRadius: 14 * s, overflow: "hidden", boxShadow: "0 0 0 1px rgba(255,255,255,.16), 0 18px 50px rgba(0,0,0,.35)" }}>
        <div style={{ width: w, height: h, transform: `scale(${s})`, transformOrigin: "0 0", position: "absolute", left: 0, top: 0 }}>{children}</div>
      </div>
    </div>
  );
}

/*
 * The story's card slide scrolls through the class: your card in the middle of a long virtual
 * strip, a random classmate at every other position. The pick is seeded by the position, so
 * swiping back shows the same card again; Swiper's Virtual module keeps only a few in the DOM.
 */
// 1000 swipes either way: endless in practice, and small enough for the browser to lay out
// (offsets in the tens of millions of px break).
const SPAN = 2000, HOME = SPAN / 2;
const hash = (n: number) => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
};

/** Card picker + export. `compact` is the last story slide; the full one is the See more page. */
export function CardStudio({ p, compact, extra, people }: {
  p: Person; compact?: boolean; extra?: ReactNode | ((cur: Person) => ReactNode);
  /** Story only: the class, for the swipe-through carousel. */
  people?: Person[];
}) {
  const [style, setStyle] = useState(0);
  const [theme, setTheme] = useState(0);
  const [busy, setBusy] = useState<"" | "share" | "save">("");
  const [msg, setMsg] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const format = FORMATS[0]; // Story only: the square size was removed at the admin's request
  const st = STYLES[style];
  const others = people?.filter((x) => x.roll !== p.roll) ?? [];
  const carousel = !!compact && others.length > 0;
  const at = (i: number) => (i === HOME ? p : others[hash(i) % others.length]);
  const [pos, setPos] = useState(HOME);
  const cur = carousel ? at(pos) : p;
  const fileName = `sec-a-wrapped-${cur.roll}-${st.id}.png`;
  // The card on screen: in the carousel that is the active slide's card, not the first one rendered.
  const card = () => (carousel ? strip.current?.querySelector<HTMLElement>(".swiper-slide-active .cv-root") : ref.current) ?? null;
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    try {
      const f = new File([new Blob([], { type: "image/png" })], "x.png", { type: "image/png" });
      setCanShare(typeof navigator.share === "function" && !!navigator.canShare?.({ files: [f] }));
    } catch { setCanShare(false); }
  }, []);
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(""), 2600); return () => clearTimeout(t); } }, [msg]);

  const save = async () => {
    const el = card();
    if (!el || busy) return;
    setBusy("save");
    try {
      const blob = await renderPng(el);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setMsg("Saved. Post it before someone else does.");
    } catch { setMsg("Could not save the card. Try again."); }
    finally { setBusy(""); }
  };
  const share = async () => {
    const el = card();
    if (!el || busy) return;
    setBusy("share");
    try {
      const blob = await renderPng(el);
      await navigator.share({ files: [new File([blob], fileName, { type: "image/png" })], text: "My SEC A Wrapped 2026" });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setMsg("Sharing did not work. Use Save instead.");
    } finally { setBusy(""); }
  };

  return (
    <div className={`studio${compact ? " compact" : ""}`} data-no-nav>
      {carousel ? (
        <div className="cstrip" ref={strip}>
          {/* The next two cards peek out below, smaller, so there is clearly more to swipe; the one
              swiped away flies off the top with a tilt. */}
          <Swiper modules={[Virtual, Mousewheel, EffectCreative]} direction="vertical" virtual={{ addSlidesBefore: 1, addSlidesAfter: 3 }} initialSlide={HOME}
            mousewheel={{ forceToAxis: true, thresholdDelta: 12 }} grabCursor effect="creative"
            creativeEffect={{ limitProgress: 2, prev: { translate: [0, "-120%", 0], rotate: [0, 0, -9], scale: 0.92 }, next: { translate: [0, "7%", 0], scale: 0.94 } }}
            onSlideChange={(sw: SwiperT) => setPos(sw.activeIndex)} className="cswiper">
            {Array.from({ length: SPAN }, (_, i) => (
              <SwiperSlide key={i} virtualIndex={i}>
                <Fit w={format.w} h={format.h}><ShareCard p={at(i)} style={style} theme={theme} format={format} /></Fit>
              </SwiperSlide>
            ))}
          </Swiper>
        </div>
      ) : (
        <Fit w={format.w} h={format.h}>
          <ShareCard ref={ref} p={p} style={style} theme={theme} format={format} />
        </Fit>
      )}
      <div className="ctl">
        <div className="seg" role="tablist" aria-label="Card style">
          {STYLES.map((s, i) => (
            <button key={s.id} role="tab" aria-selected={i === style} className={i === style ? "on" : ""} onClick={() => { setStyle(i); setTheme(0); }}>{s.label}</button>
          ))}
        </div>
        <div className="swatches" role="radiogroup" aria-label="Card colours">
          {st.themes.map((t, i) => (
            <button key={t.name} role="radio" aria-checked={i === theme} aria-label={t.name} title={t.name} className={i === theme ? "on" : ""}
              onClick={() => setTheme(i)} style={{ background: `linear-gradient(135deg, ${t.bg} 50%, ${t.tiles[0] ?? t.accent} 50%)` }} />
          ))}
          {!compact && <span className="label tname">{st.themes[theme].name}</span>}
        </div>
      </div>
      <div className="acts">
        {canShare && <button className="btn lime" onClick={share} disabled={!!busy}>{busy === "share" ? "Preparing…" : "Share card"}</button>}
        <button className={`btn ${canShare ? "ghost" : "lime"}`} onClick={save} disabled={!!busy}>{busy === "save" ? "Saving…" : <>Save image <Arrow dir="down" /></>}</button>
        {typeof extra === "function" ? extra(cur) : extra}
      </div>
      {carousel && <div className="label chint">{cur.roll === p.roll ? "Swipe up for a random classmate's card" : `${cur.name} · swipe for another`}</div>}
      <div className="smsg" role="status">{msg}</div>
    </div>
  );
}
