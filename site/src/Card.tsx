import { forwardRef, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Person } from "./data";
import { MONTHS_LONG, fmt, hourLabel } from "./data";
import { Arrow } from "./ui";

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

const nameSize = (name: string, width: number, max: number) => Math.min(max, Math.floor(width / (Math.max(name.length, 3) * 0.74)));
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
      <div className="display nm" style={{ fontSize: nameSize(p.name, 304, sq ? 70 : 88), marginTop: sq ? 18 : 34 }}>{p.name}</div>
      <div className="stk label" style={{ background: INK, color: t.accent }}>{p.archetype.title}</div>
      {!sq && <div className="sub">{p.archetype.line}</div>}
      <div className="grow" />
      <div className="big3">
        <div><b>{fmt(p.messages)}</b><span>messages · #{p.rank} of {p.of}</span></div>
        <div><b>{p.active_days}</b><span>days active</span></div>
        {!sq && <div><b>{fmt(p.reactions_received)}</b><span>reactions received</span></div>}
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
          <div className="display nm" style={{ fontSize: nameSize(p.name, 290, 58) }}>{p.name}</div>
          <div className="label" style={{ marginTop: 8, opacity: 0.85 }}>{p.archetype.title}</div>
        </div>
        <div className="tl" style={tile(1)}><span className="label">Messages</span><b>{fmt(p.messages)}</b><small>#{p.rank} of {p.of}</small></div>
        <div className="tl emo" style={tile(2)}><span className="label">Signature</span><b>{p.signature?.emoji ?? "·"}</b></div>
        <div className="tl" style={tile(3)}><span className="label">Active days</span><b>{p.active_days}</b><small>peak {hourLabel(p.peak_hour)}</small></div>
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

function Headline({ p, f, t }: CardProps) {
  const sq = f.id === "square";
  const a = topAward(p);
  const q = p.banger?.text && !/^https?:\/\//.test(p.banger.text) ? p.banger.text : null;
  return (
    <div className={`cv headline ${f.id}`} style={{ background: t.bg, color: t.fg }}>
      <div className="mast">
        <div className="display">The SEC A Times</div>
        <div className="row label"><span>2026 edition</span><span>Roll {p.roll}</span></div>
      </div>
      <div className="label kick" style={{ color: t.accent }}>{a ? `${placeText(a.place)} · ${a.title}` : p.archetype.title}</div>
      <div className="display nm" style={{ fontSize: nameSize(p.name, 312, sq ? 64 : 84) }}>{p.name}</div>
      <div className="deck">{p.archetype.line}</div>
      {!sq && q && <div className="pq" style={{ borderColor: t.accent }}>“{q.length > 110 ? q.slice(0, 110).replace(/\s+\S*$/, "") + "…" : q}”</div>}
      {!sq && (
        <div className="inside">
          <div className="label ih">Inside this issue</div>
          <div><span className="label">#1 fan</span><b>{p.fan?.name ?? "·"}</b></div>
          <div><span className="label">Chat bestie</span><b>{p.bestie?.name ?? "·"}</b></div>
          <div><span className="label">Peak hour</span><b>{hourLabel(p.peak_hour)}</b></div>
          <div><span className="label">Signature</span><b>{p.signature?.emoji ?? "·"}</b></div>
        </div>
      )}
      <div className="grow" />
      <div className="cols">
        <div><b>{fmt(p.messages)}</b><span>messages</span></div>
        <div><b>{p.active_days}</b><span>days</span></div>
        <div><b>{fmt(p.reactions_received)}</b><span>reactions</span></div>
      </div>
      <div className="row label foot"><span>{p.archetype.bangla}</span><span>RUET CSE 23</span></div>
    </div>
  );
}

export const STYLES: Style[] = [
  {
    id: "poster", label: "Poster", Card: Poster, themes: [
      { name: "Lime", bg: LIME, fg: INK, accent: LIME, tiles: [PINK, COBALT] },
      { name: "Hot pink", bg: PINK, fg: INK, accent: PINK, tiles: [LIME, COBALT] },
      { name: "Cobalt", bg: COBALT, fg: PAPER, accent: LIME, tiles: [LIME, PINK] },
      { name: "Tangerine", bg: TANG, fg: INK, accent: TANG, tiles: [LILAC, INK] },
      { name: "Lilac", bg: LILAC, fg: INK, accent: LILAC, tiles: [TANG, LIME] },
    ],
  },
  {
    id: "bento", label: "Bento", Card: Bento, themes: [
      { name: "Festival on ink", bg: INK, fg: PAPER, accent: LIME, tiles: [LIME, PINK, PAPER, TANG, LILAC, COBALT] },
      { name: "Festival on paper", bg: PAPER, fg: INK, accent: INK, tiles: [COBALT, LIME, PINK, GREEN, TANG, LILAC] },
      { name: "Chat greens", bg: "#0E1A12", fg: PAPER, accent: GREEN, tiles: [GREEN, "#9BE9A8", PAPER, "#26A641", "#40C463", "#006D32"] },
    ],
  },
  {
    id: "headline", label: "Headline", Card: Headline, themes: [
      { name: "Ink × lime", bg: INK, fg: PAPER, accent: LIME, tiles: [] },
      { name: "Ink × pink", bg: INK, fg: PAPER, accent: PINK, tiles: [] },
      { name: "Paper × cobalt", bg: PAPER, fg: INK, accent: COBALT, tiles: [] },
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
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setS(Math.max(0.2, Math.min(max, r.width / w, r.height / h)));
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

/** Card picker + export. `compact` is the last story slide; the full one is the See more page. */
export function CardStudio({ p, compact, extra }: { p: Person; compact?: boolean; extra?: ReactNode }) {
  const [style, setStyle] = useState(0);
  const [theme, setTheme] = useState(0);
  const [fmtIdx, setFmt] = useState(0);
  const [busy, setBusy] = useState<"" | "share" | "save">("");
  const [msg, setMsg] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const format = FORMATS[fmtIdx];
  const st = STYLES[style];
  const fileName = `sec-a-wrapped-${p.roll}-${st.id}-${format.id}.png`;
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    try {
      const f = new File([new Blob([], { type: "image/png" })], "x.png", { type: "image/png" });
      setCanShare(typeof navigator.share === "function" && !!navigator.canShare?.({ files: [f] }));
    } catch { setCanShare(false); }
  }, []);
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(""), 2600); return () => clearTimeout(t); } }, [msg]);

  const save = async () => {
    if (!ref.current || busy) return;
    setBusy("save");
    try {
      const blob = await renderPng(ref.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setMsg("Saved. Post it before someone else does.");
    } catch { setMsg("Could not save the card. Try again."); }
    finally { setBusy(""); }
  };
  const share = async () => {
    if (!ref.current || busy) return;
    setBusy("share");
    try {
      const blob = await renderPng(ref.current);
      await navigator.share({ files: [new File([blob], fileName, { type: "image/png" })], text: "My SEC A Wrapped 2026" });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setMsg("Sharing did not work. Use Save instead.");
    } finally { setBusy(""); }
  };

  return (
    <div className={`studio${compact ? " compact" : ""}`} data-no-nav>
      <Fit w={format.w} h={format.h} max={compact ? 1 : 1}>
        <ShareCard ref={ref} p={p} style={style} theme={theme} format={format} />
      </Fit>
      <div className="ctl">
        <div className="seg" role="tablist" aria-label="Card style">
          {STYLES.map((s, i) => (
            <button key={s.id} role="tab" aria-selected={i === style} className={i === style ? "on" : ""} onClick={() => { setStyle(i); setTheme(0); }}>{s.label}</button>
          ))}
        </div>
        <div className="seg" role="tablist" aria-label="Card size">
          {FORMATS.map((f, i) => (
            <button key={f.id} role="tab" aria-selected={i === fmtIdx} className={i === fmtIdx ? "on" : ""} onClick={() => setFmt(i)}>{f.label}</button>
          ))}
        </div>
      </div>
      <div className="swatches" role="radiogroup" aria-label="Card colours">
        {st.themes.map((t, i) => (
          <button key={t.name} role="radio" aria-checked={i === theme} aria-label={t.name} title={t.name} className={i === theme ? "on" : ""}
            onClick={() => setTheme(i)} style={{ background: `linear-gradient(135deg, ${t.bg} 50%, ${t.tiles[0] ?? t.accent} 50%)` }} />
        ))}
        <span className="label tname">{st.themes[theme].name}</span>
      </div>
      <div className="acts">
        {canShare && <button className="btn lime" onClick={share} disabled={!!busy}>{busy === "share" ? "Preparing…" : "Share card"}</button>}
        <button className={`btn ${canShare ? "ghost" : "lime"}`} onClick={save} disabled={!!busy}>{busy === "save" ? "Saving…" : <>Save image <Arrow dir="down" /></>}</button>
        {extra}
      </div>
      <div className="smsg" role="status">{msg}</div>
    </div>
  );
}
