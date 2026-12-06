import { useMemo, useState } from "react";
import type { Site } from "./data";
import { fmt, parseRoll } from "./data";

export function Logo() {
  return (
    <a href="#/" className="logo"><i>A</i>SEC A Wrapped <small>2026</small></a>
  );
}

function Heat({ daily }: { daily: Record<string, number> }) {
  const cells = useMemo(() => {
    const start = new Date("2026-01-01T00:00:00");
    const pad = start.getDay();
    const out: number[] = Array(pad).fill(-1);
    for (let d = new Date(start); d.getFullYear() === 2026; d.setDate(d.getDate() + 1)) {
      const k = d.toISOString().slice(0, 10);
      out.push(daily[k] ?? 0);
    }
    return out;
  }, [daily]);
  const lvl = (v: number) => (v < 0 ? "" : v === 0 ? "" : v < 10 ? "l1" : v < 30 ? "l2" : v < 80 ? "l3" : "l4");
  return (
    <div className="heatbox" style={{ position: "relative", paddingTop: 30 }}>
      <div className="heat" aria-label="Messages per day in 2026" role="img">
        {cells.map((v, i) => <i key={i} className={lvl(v)} style={v < 0 ? { visibility: "hidden" } : undefined} title={v >= 0 ? `${v} messages` : undefined} />)}
      </div>
      <div className="sticker display" aria-hidden>2026</div>
    </div>
  );
}

export function Landing({ site }: { site: Site }) {
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const names = useMemo(() => Object.values(site.people).filter((p) => p.messages > 0).map((p) => p.name).sort(), [site]);
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const r = parseRoll(v);
    if (!r) return setErr("Type your roll, like 2303043 or just 43.");
    if (!site.people[r]) return setErr(`No one in SEC A has roll ${r}.`);
    location.hash = `#/story/${r}`;
  };
  return (
    <div className="page">
      <div className="wrap nav"><Logo /><a href="#/story" className="label" style={{ color: "var(--ink)", whiteSpace: "nowrap" }}>Class story →</a></div>
      <main className="wrap hero">
        <div>
          <h1 className="display">Our year in the chat.</h1>
          <p className="lead">
            {site.group_name}: {fmt(site.group.totals.messages)} messages from {site.range}, replayed as a story. Type your roll and you get your own card at the end.
          </p>
          <form onSubmit={go}>
            <label className="roll-input" style={{ maxWidth: 520 }}>
              <span className="label" style={{ color: "#777" }}>roll</span>
              <input inputMode="numeric" autoComplete="off" placeholder="2303043 or 43" value={v} onChange={(e) => { setV(e.target.value); setErr(""); }} aria-label="Your roll number" />
              <button className="btn" type="submit">Unwrap 2026 →</button>
            </label>
            <div className="err" role="alert">{err}</div>
          </form>
          <div className="links label">
            <a href="#/story">Watch the class story →</a>
          </div>
        </div>
        <Heat daily={site.group.daily} />
      </main>
      <section className="band">
        <div className="wrap">
          <div className="label" style={{ color: "var(--lime)" }}>So far</div>
          <div className="display num">{fmt(site.group.totals.messages)}</div>
          <p className="sub">messages, {fmt(site.group.totals.reactions)} reactions, {names.length} people</p>
        </div>
        <div className="names" aria-hidden>{[...names, ...names].map((n, i) => <span key={i}>{n}</span>)}</div>
      </section>
      <footer className="wrap footer">Private page for RUET CSE 23, Section A. Data from the group chat, {site.range}.</footer>
    </div>
  );
}
