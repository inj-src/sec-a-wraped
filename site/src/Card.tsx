import { forwardRef } from "react";
import type { Person } from "./data";
import { fmt, hourLabel } from "./data";

/** The shareable card (Gemini #46, compact front). Also exported to PNG. */
export const PersonCard = forwardRef<HTMLDivElement, { p: Person }>(function PersonCard({ p }, ref) {
  const quote = p.banger?.text;
  return (
    <div className="pcard" ref={ref}>
      <div className="top">
        <span className="label">SEC A Wrapped 2026</span>
        <span className="label">#{p.roll.slice(-2)}</span>
      </div>
      <div>
        <div className="display nm">{p.name}</div>
        <div className="label" style={{ opacity: 0.6, marginTop: 6 }}>Roll {p.roll}{p.cr ? " · CR" : ""}</div>
      </div>
      <div className="arch">
        <span className="label">{p.archetype.title}</span>
      </div>
      <div className="grid">
        <div className="cell">
          <div className="label">Messages</div>
          <div className="v">{fmt(p.messages)}</div>
          <div className="s">#{p.rank} of {p.of} in SEC A</div>
        </div>
        <div className="cell">
          <div className="label">Active days</div>
          <div className="v">{p.active_days}</div>
          <div className="s">peak at {hourLabel(p.peak_hour)}</div>
        </div>
        <div className="cell">
          <div className="label">Signature</div>
          <div className="v">{p.signature?.emoji ?? "-"}</div>
          <div className="s">{p.signature ? `${Math.round(p.signature.share * 100)}% of your reactions` : "no reactions yet"}</div>
        </div>
        <div className="cell">
          <div className="label">Reactions</div>
          <div className="v">{fmt(p.reactions_received)}</div>
          <div className="s">received · {fmt(p.reactions_given)} given</div>
        </div>
        <div className="cell">
          <div className="label">#1 fan</div>
          <div className="v" style={{ fontSize: 18 }}>{p.fan?.name ?? "-"}</div>
          <div className="s">{p.fan ? `reacted ${p.fan.count} times` : "waiting for one"}</div>
        </div>
        <div className="cell">
          <div className="label">Chat bestie</div>
          <div className="v" style={{ fontSize: 18 }}>{p.bestie?.name ?? "-"}</div>
          <div className="s">{p.bestie ? `${p.bestie.to + p.bestie.from} replies between you` : "no reply duo yet"}</div>
        </div>
      </div>
      {quote ? (
        <div className="quote">
          <div className="label" style={{ fontSize: 10.5, marginBottom: 4 }}>Your banger · {p.banger!.n} reactions</div>
          {quote.length > 120 ? quote.slice(0, 120).replace(/\s+\S*$/, "") + "…" : quote}
        </div>
      ) : (
        <div className="quote">{p.archetype.line}</div>
      )}
      <div className="label" style={{ opacity: 0.55, fontSize: 10.5 }}>RUET CSE 23 · Section A</div>
    </div>
  );
});

export async function saveCard(el: HTMLElement, p: Person) {
  const { toPng } = await import("html-to-image");
  const url = await toPng(el, { pixelRatio: 3, cacheBust: true });
  const a = document.createElement("a");
  a.href = url;
  a.download = `sec-a-wrapped-${p.roll}.png`;
  a.click();
}
