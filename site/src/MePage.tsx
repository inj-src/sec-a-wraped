import { useEffect, useRef, useState } from "react";
import type { Site } from "./data";
import { MONTHS, MONTHS_LONG, fmt, hourLabel, speedLabel } from "./data";
import { PersonCard, saveCard } from "./Card";
import { Logo } from "./Landing";
import { Bubble } from "./ui";

/** "See more": the full personal stats (Gemini #46 long form + #47 twin and opposite). */
export function MePage({ site, roll }: { site: Site; roll: string }) {
  const p = site.people[roll];
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, [roll]);
  if (!p) {
    return (
      <div className="page"><div className="wrap nav"><Logo /></div>
        <main className="wrap" style={{ padding: "60px 24px" }}><h1 className="display" style={{ fontSize: 48 }}>No card for roll {roll}.</h1><a className="btn" href="#/">Try another roll</a></main>
      </div>
    );
  }
  const maxM = Math.max(1, ...p.months);
  const topM = p.months.indexOf(Math.max(...p.months));
  const bn = p.bangla_share ?? 0;
  const vibes: [string, number, string][] = [
    ["Funny", p.vibe.funny, "var(--pink)"], ["Helpful", p.vibe.helpful, "var(--green)"],
    ["Savage", p.vibe.savage, "var(--tangerine)"], ["Wholesome", p.vibe.wholesome, "var(--cobalt)"],
  ];
  const vmax = Math.max(0.05, ...vibes.map((v) => v[1]));
  return (
    <div className="page">
      <div className="wrap nav"><Logo /><a href={`#/story/${roll}`} className="label" style={{ color: "var(--ink)" }}>Replay story →</a></div>
      <main className="wrap">
        <section className="me-hero">
          <div>
            <div className="label">Roll {p.roll}{p.cr ? " · CR" : ""}</div>
            <h1 className="display">{p.name}</h1>
            <div className="badge" style={{ display: "inline-block", background: "var(--ink)", color: "var(--lime)", borderColor: "var(--ink)", rotate: "-2deg" }}>{p.archetype.title} · {p.archetype.bangla}</div>
            <p style={{ fontSize: 19, lineHeight: 1.5, maxWidth: 34 + "em", marginTop: 18 }}>{p.archetype.line}</p>
            {p.awards.length > 0 && (
              <div className="badges" style={{ marginTop: 18 }}>
                {p.awards.map((a) => <span key={a.title} className={`badge p${a.place}`}>{a.place === 1 ? "🏆" : a.place === 2 ? "🥈" : "🥉"} {a.title}</span>)}
              </div>
            )}
          </div>
          <div>
            <PersonCard p={p} ref={ref} />
            <button className="btn" style={{ marginTop: 18, width: "100%" }} disabled={busy}
              onClick={async () => { setBusy(true); try { if (ref.current) await saveCard(ref.current, p); } finally { setBusy(false); } }}>
              {busy ? "Saving…" : "Save card as image"}
            </button>
          </div>
        </section>

        <div className="sections">
          <section className="box wide">
            <div className="label">Your numbers</div>
            <h2 className="display">The year in numbers</h2>
            <div className="stats">
              <div className="stat"><div className="label">Messages</div><div className="v">{fmt(p.messages)}</div><div className="s">#{p.rank} of {p.of}</div></div>
              <div className="stat"><div className="label">Active days</div><div className="v">{p.active_days}</div><div className="s">days you said something</div></div>
              <div className="stat"><div className="label">Peak hour</div><div className="v">{hourLabel(p.peak_hour)}</div><div className="s">your busiest hour</div></div>
              <div className="stat"><div className="label">Best month</div><div className="v">{p.best_month ? MONTHS_LONG[p.best_month - 1] : "-"}</div><div className="s">{p.best_month ? `${p.months[p.best_month - 1]} messages` : ""}</div></div>
              <div className="stat"><div className="label">Reactions in</div><div className="v">{fmt(p.reactions_received)}</div><div className="s">{p.top_received.map(([e, n]) => `${e} ${n}`).join("  ")}</div></div>
              <div className="stat"><div className="label">Reactions out</div><div className="v">{fmt(p.reactions_given)}</div><div className="s">{p.signature ? `mostly ${p.signature.emoji}` : ""}</div></div>
              <div className="stat"><div className="label">Reaction speed</div><div className="v">{speedLabel(p.reaction_speed)}</div><div className="s">typical time to react</div></div>
              <div className="stat"><div className="label">Larp moments</div><div className="v">{p.larp}</div><div className="s">big claims spotted</div></div>
            </div>
          </section>

          <section className="box">
            <div className="label">Your months</div>
            <h2 className="display">When you talked</h2>
            <div className="pmonths">
              {p.months.map((v, i) => (
                <div className="col" key={i}>
                  <div className={`b${i === topM && v > 0 ? " top" : ""}`} style={{ height: `${(v / maxM) * 100}%` }} title={`${MONTHS[i]}: ${v}`} />
                  <span>{MONTHS[i][0]}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="box">
            <div className="label">Your vibe</div>
            <h2 className="display">What your messages were</h2>
            {vibes.map(([k, v, col]) => (
              <div className="vrow" key={k}>
                <span>{k}</span>
                <div className="track"><i style={{ width: `${(v / vmax) * 100}%`, background: col }} /></div>
                <span style={{ textAlign: "right" }}>{Math.round(v * 100)}%</span>
              </div>
            ))}
            <div className="label" style={{ marginTop: 20 }}>Bangla vs Banglish</div>
            <div className="meter" style={{ marginTop: 8 }}>
              <i style={{ width: `${bn * 100}%`, background: "var(--green)" }} />
              <i style={{ width: `${(1 - bn) * 100}%`, background: "var(--lilac)" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, marginTop: 6 }}>
              <span>বাংলা {Math.round(bn * 100)}%</span><span>Banglish {Math.round((1 - bn) * 100)}%</span>
            </div>
          </section>

          <section className="box">
            <div className="label">Stealth meter</div>
            <h2 className="display">The stuff you hid</h2>
            <div className="stats">
              <div className="stat"><div className="label">Unsent</div><div className="v">{p.stealth.unsent}</div></div>
              <div className="stat"><div className="label">Edited</div><div className="v">{p.stealth.edited}</div></div>
              <div className="stat"><div className="label">Bumps</div><div className="v">{p.stealth.bumps}</div></div>
              <div className="stat"><div className="label">@everyone</div><div className="v">{p.stealth.everyone}</div></div>
            </div>
          </section>

          <section className="box">
            <div className="label">Your people</div>
            <h2 className="display">Who was around</h2>
            <div className="stats">
              <div className="stat"><div className="label">#1 fan</div><div className="v" style={{ fontSize: 22 }}>{p.fan?.name ?? "-"}</div><div className="s">{p.fan ? `${p.fan.count} reactions on your messages` : ""}</div></div>
              <div className="stat"><div className="label">Chat bestie</div><div className="v" style={{ fontSize: 22 }}>{p.bestie?.name ?? "-"}</div><div className="s">{p.bestie ? `${p.bestie.to} replies from you, ${p.bestie.from} back` : ""}</div></div>
              <div className="stat"><div className="label">Chat twin</div><div className="v" style={{ fontSize: 22 }}>{p.twin?.name ?? "-"}</div><div className="s">{p.twin ? `${p.twin.match}% same rhythm and emojis` : "needs 30+ messages"}</div></div>
              <div className="stat"><div className="label">Total opposite</div><div className="v" style={{ fontSize: 22 }}>{p.opposite?.name ?? "-"}</div><div className="s">{p.opposite ? `only ${p.opposite.match}% alike` : "needs 30+ messages"}</div></div>
            </div>
          </section>

          {p.top_messages.length > 0 && (
            <section className="box wide">
              <div className="label">Your bangers</div>
              <h2 className="display">Your most-reacted messages</h2>
              <div className="msgs" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
                {p.top_messages.map((m) => <Bubble key={m.id} m={m} />)}
              </div>
            </section>
          )}
        </div>
      </main>
      <footer className="wrap footer">Private page for RUET CSE 23, Section A. <a href="#/">Look up another roll</a></footer>
    </div>
  );
}
