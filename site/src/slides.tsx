import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Award, Msg, Person, Site } from "./data";
import { MONTHS, MONTHS_LONG, fmt, hourLabel, hourSeries, monthSeries, parseRoll } from "./data";
import { Bubble, Chips, CountUp, Lightbox, MediaView, R, Tile, useReveal } from "./ui";
import { PersonCard, saveCard } from "./Card";

export type Ctx = {
  next: () => void;
  hold: (paused: boolean) => void;
  setRoll: (roll: string) => void;
  restart: () => void;
};
export type Slide = { id: string; bg: string; duration: number; render: (c: Ctx) => ReactNode };

const C = {
  ink: "#0B0B0B", paper: "#F6F4EE", green: "#39D353", lime: "#D4FF3F",
  pink: "#FF4FB0", cobalt: "#2E3BFF", tangerine: "#FF6A1F", lilac: "#C9B3FF",
};
const NORMAL = 12000;

/* ---------------------------------------------------------------- group ---- */

function Intro({ s }: { s: Site }) {
  return (
    <>
      <div className="avatar display t" style={{ background: C.ink, color: C.green }}>SA</div>
      <div style={{ marginTop: 44 }}>
        <div className="display h t" style={{ fontSize: "17cqw", animationDelay: "120ms" }}>Hey,<br />SEC A.</div>
        <div className="body t" style={{ fontSize: "6.4cqw", marginTop: 16, animationDelay: "260ms" }}>
          You sent {fmt(s.group.totals.messages)} messages this year. Let's rewind it.
        </div>
      </div>
      <div className="grow" />
      <div className="label">{s.group_name}<br />2026 edition</div>
      <Tile color={C.cobalt} style={{ right: -30, bottom: -20, width: 150, height: 190 }} drift />
    </>
  );
}

function Messages({ s }: { s: Site }) {
  const on = useReveal();
  const t = s.group.totals;
  return (
    <>
      <div className="marquee display" aria-hidden>
        <div>@everyone @everyone @everyone @everyone</div>
        <div>ki obostha ki obostha ki obostha</div>
        <div>CT hobe? CT hobe? CT hobe? CT hobe?</div>
      </div>
      <div className="grow" />
      <div className={on ? "on" : ""}>
        <R className="label">Total messages</R>
        <R i={1} className="display big" style={{ marginTop: 8 }}><CountUp to={t.messages} start={on} /></R>
      </div>
      <div className="body h2" style={{ marginTop: 10 }}>
        {on ? `Typing, sending, unsending. That's ${Math.round(t.messages / s.group.days_active)} a day for ${s.group.days_active} days.` : "Typing, sending, unsending."}
      </div>
      <div className={`foot ${on ? "on" : ""}`} style={{ marginTop: 22, justifyContent: "flex-end" }}>
        <R i={3} className="label" style={{ textAlign: "right" }}>{fmt(t.reactions)} reactions<br />{t.people_active} people talking</R>
      </div>
      <Tile color={C.tangerine} style={{ left: -40, bottom: -64, width: 120, height: 120 }} />
    </>
  );
}

function Month({ s }: { s: Site }) {
  const on = useReveal();
  const ms = monthSeries(s.group.months);
  const max = Math.max(...ms.map((m) => m.value));
  const top = ms.findIndex((m) => m.value === max);
  return (
    <>
      <div className="label">Most active month</div>
      <div className="body h" style={{ marginTop: 10 }}>{on ? <>The loudest month was</> : "Every section has a moment…"}</div>
      <div className={on ? "on" : ""}>
        <R i={1} className="display" style={{ fontSize: "19cqw", marginTop: 6 }}>{MONTHS_LONG[top]}.</R>
        <R i={2} className="body h2" style={{ marginTop: 10 }}><CountUp to={max} start={on} /> messages. Routine changes, CT dates and everything in between.</R>
      </div>
      <div className="grow" />
      <div className="months">
        {ms.map((m, i) => (
          <div className="col" key={m.label}>
            <div className={`b${i === top ? " top" : ""}`} style={{ height: on ? `${Math.max(8, (m.value / max) * 100)}%` : 22, transitionDelay: `${i * 40}ms` }} />
            <span className="label" style={{ fontSize: 11 }}>{m.label[0]}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function Hours({ s }: { s: Site }) {
  const on = useReveal();
  const hs = hourSeries(s.group.hours);
  const max = Math.max(...hs);
  const top = hs.indexOf(max);
  const late = hs.slice(0, 5).reduce((a, b) => a + b, 0);
  return (
    <>
      <div className="label" style={{ color: C.lime }}>Peak hour</div>
      <div className="body h" style={{ marginTop: 10 }}>{on ? "SEC A comes alive at" : "The chat never really sleeps…"}</div>
      <div className={on ? "on" : ""}>
        <R i={1} className="display" style={{ color: C.lime, marginTop: 4, fontSize: "28cqw" }}>{hourLabel(top).replace(" ", "")}</R>
        <R i={2} className="body h2" style={{ marginTop: 10 }}>{fmt(max)} messages in that one hour. And {fmt(late)} more between midnight and 5 AM.</R>
      </div>
      <div className="grow" />
      <div className="hours" aria-hidden>
        {hs.map((v, i) => (
          <div key={i} className={`b${i === top ? " top" : ""}`} style={{ height: on ? `${Math.max(3, (v / max) * 100)}%` : 4, transitionDelay: `${i * 25}ms` }} />
        ))}
      </div>
      <div className="foot label" style={{ marginTop: 8, opacity: 0.7 }}><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></div>
    </>
  );
}

function Exploded({ s }: { s: Site }) {
  const on = useReveal();
  const d = s.group.busiest_days[0];
  const date = new Date(d.day + "T00:00:00");
  return (
    <>
      <div className="label">The day it exploded</div>
      <div className="body h" style={{ marginTop: 10 }}>{on ? `${date.getDate()} ${MONTHS_LONG[date.getMonth()]}. One CT, ${d.people} people, zero chill.` : `And then came ${date.getDate()} ${MONTHS_LONG[date.getMonth()]}…`}</div>
      <div className={on ? "on" : ""}>
        <R i={1} className="display big"><CountUp to={d.messages} start={on} /></R>
        <R i={2} className="body h2">messages in a single day. Led by {d.leaders.join(", ")}.</R>
        <div style={{ marginTop: 22 }}>
          {d.top[0] && <R i={4}><Bubble m={d.top[0]} clamp={130} showMedia={false} /></R>}
        </div>
      </div>
      <div className="grow" />
      <Tile color={C.pink} style={{ right: -20, bottom: -24 }} />
    </>
  );
}

function Owners({ s }: { s: Site }) {
  const on = useReveal();
  return (
    <>
      <div className="label">Emoji ownership</div>
      <div className="body h" style={{ marginTop: 10 }}>{on ? "These emojis belong to someone." : "Some emojis have owners…"}</div>
      <div className={on ? "on" : ""} style={{ marginTop: 18, display: "grid", gap: 10 }}>
        {s.group.emoji_owners.slice(0, 6).map((o, i) => (
          <R i={i + 1} key={o.emoji} style={{ display: "flex", alignItems: "center", gap: 14, borderBottom: "2px solid rgba(11,11,11,.18)", paddingBottom: 8 }}>
            <span style={{ fontSize: "10cqw", lineHeight: 1 }}>{o.emoji}</span>
            <span className="display" style={{ fontSize: "7.4cqw", flex: 1 }}>{o.name}</span>
            <span className="body" style={{ fontSize: "5.4cqw", textAlign: "right" }}>{Math.round(o.share * 100)}%<br /><span className="label" style={{ fontSize: 10.5 }}>of all {o.total}</span></span>
          </R>
        ))}
      </div>
    </>
  );
}

function Seconding({ s }: { s: Site }) {
  const on = useReveal();
  const g = s.group.seconding;
  return (
    <>
      <div className="label" style={{ color: C.lime }}>“2️⃣” Bolte Ostad</div>
      <div className="body h" style={{ marginTop: 10 }}>{on ? "In SEC A you don't agree. You press 2️⃣." : "Motion proposed. Anyone seconding?"}</div>
      <div className={on ? "on" : ""}>
        <R i={1} className="display big" style={{ color: C.lime }}><CountUp to={g.total} start={on} /></R>
        <R i={2} className="body h2">taps on 2️⃣ 3️⃣ 4️⃣ 5️⃣ to back someone's complaint.</R>
        <div style={{ marginTop: 24, display: "grid", gap: 8 }}>
          {g.rows.slice(0, 3).map((r, i) => (
            <R i={i + 3} key={r.pid} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: "2px solid rgba(246,244,238,.25)", paddingBottom: 6 }}>
              <span className="display" style={{ fontSize: i === 0 ? "9cqw" : "6.4cqw" }}>{i + 1}. {r.name}</span>
              <span className="body" style={{ fontSize: "5.6cqw" }}>{r.value}</span>
            </R>
          ))}
        </div>
      </div>
      <div className="grow" />
      <Tile color={C.pink} style={{ right: -20, bottom: -20, width: 110, height: 110 }} drift />
    </>
  );
}

function TopMedia({ s, c }: { s: Site; c: Ctx }) {
  const on = useReveal(1200);
  const [open, setOpen] = useState<Msg | null>(null);
  const list = s.group.top_media.slice(0, 6);
  useEffect(() => c.hold(!!open), [open, c]);
  return (
    <>
      <div className="label" style={{ color: C.lime }}>Top images & videos</div>
      <div className="body h2" style={{ marginTop: 10 }}>{on ? "The posts that got the most reactions. Tap one." : "Some posts said it without words…"}</div>
      <div className={`mgrid ${on ? "on" : ""}`} style={{ marginTop: 18 }} data-no-nav>
        {list.map((m, i) => {
          const x = m.media[0];
          return (
            <R i={i} key={m.id}>
              <button className="mcell" onClick={() => setOpen(m)} aria-label={`Open post by ${m.who}, ${m.n} reactions`} style={{ width: "100%" }}>
                <MediaView m={x} />
                {x.type === "video" && <span className="play" aria-hidden>▶</span>}
                <span className="by">{m.who}</span>
                <span className="cnt">♥ {m.n}</span>
              </button>
            </R>
          );
        })}
      </div>
      {open && <Lightbox m={open} onClose={() => setOpen(null)} />}
    </>
  );
}

const minutesBetween = (a: string, b: string) => {
  const m = (t: string) => { const [h, mm] = t.slice(-5).split(":").map(Number); return h * 60 + mm; };
  return Math.max(1, m(b) - m(a));
};

function Wave({ s }: { s: Site }) {
  const on = useReveal(1400);
  const w = s.group.wave;
  const first = w[0];
  const copies = w.filter((m) => m !== first && /student of the year|congratulations/i.test(m.text));
  const bumps = w.filter((m) => / bumped .+message$/.test(m.text));
  return (
    <>
      <div className="label">The copy-paste wave · {first.t.replace(/ 2026.*/, "")}</div>
      <div className="display" style={{ fontSize: "11cqw", marginTop: 12 }}>Student of the Year.</div>
      <div className={`wavebox ${on ? "on" : ""}`} style={{ marginTop: 18 }}>
        <R><Bubble m={first} showMedia={false} /></R>
        <div className="chain" style={{ marginTop: 16 }}>
          {copies.map((m, i) => (
            <R i={i + 1} key={m.id} className="row"><b>{m.who}</b><span>{m.text.replace(/@Maisum\(2303007\)\s*/, "@Maisum ")}</span></R>
          ))}
          {bumps.map((m, i) => (
            <R i={copies.length + i + 1} key={m.id} className="row sys"><b>{m.who}</b><span>bumped it again</span></R>
          ))}
        </div>
      </div>
      <div className="label" style={{ textAlign: "right", marginTop: 10 }}>{copies.length} congratulations in {minutesBetween(first.t, copies[copies.length - 1]?.t ?? first.t)} minutes</div>
    </>
  );
}

function WaveEnd({ s, c }: { s: Site; c: Ctx }) {
  const on = useReveal(1200);
  const w = s.group.wave;
  const found = w.filter((m) => /ye kya hua|Khabar kokhn/.test(m.text));
  const photo = w.find((m) => m.media.length);
  const [open, setOpen] = useState(false);
  useEffect(() => c.hold(open), [open, c]);
  return (
    <>
      <div className="label">Meanwhile, Maisum</div>
      <div className="body h" style={{ marginTop: 10 }}>{on ? "found out with everyone else." : "The winner had no idea…"}</div>
      <div className={on ? "on" : ""} style={{ marginTop: 18, display: "grid", gap: 14 }}>
        {found.map((m, i) => <R i={i} key={m.id}><Bubble m={m} showMedia={false} /></R>)}
        {photo && (
          <R i={3}>
            <button className="mcell" data-no-nav onClick={() => setOpen(true)} style={{ width: "100%", aspectRatio: "4/3" }} aria-label="Open the photo">
              <MediaView m={photo.media[0]} />
              <span className="by">{photo.who}</span>
              <span className="cnt">♥ {photo.n}</span>
            </button>
          </R>
        )}
      </div>
      {open && photo && <Lightbox m={photo} onClose={() => setOpen(false)} />}
    </>
  );
}

// Two moments per slide: three long Bangla bubbles do not fit on a short phone.
export const LARP_PER_SLIDE = 2;
function Larp({ s, part }: { s: Site; part: number }) {
  const on = useReveal(part === 0 ? 1600 : 400);
  const all = s.group.larp;
  const list = all.slice(part * LARP_PER_SLIDE, (part + 1) * LARP_PER_SLIDE);
  const last = (part + 1) * LARP_PER_SLIDE >= all.length;
  const arafat = all.filter((m) => m.who.startsWith("Arafat")).length;
  return (
    <>
      <div className="label">Larp hall of fame {part ? `· part ${part + 1}` : ""}</div>
      <div className="body h" style={{ marginTop: 10 }}>
        {part === 0 ? (on ? "Confidence: 100%. Accuracy: debatable." : "Some of you were very sure…") : last ? `${arafat} of ${all.length} entries: Arafat. Of course.` : "The confidence did not drop."}
      </div>
      <div className={on ? "on" : ""} style={{ marginTop: 18, display: "grid", gap: 14 }}>
        {list.map((m, i) => <R i={i + 1} key={m.id}><Bubble m={m} clamp={150} showMedia={false} /></R>)}
      </div>
      <div className="grow" />
    </>
  );
}

function Quiz({ s, n, c }: { s: Site; n: number; c: Ctx }) {
  const q = s.group.quiz[n];
  const [pick, setPick] = useState<string | null>(null);
  const timer = useRef<number>(0);
  useEffect(() => {
    c.hold(!pick);
    if (pick) timer.current = window.setTimeout(c.next, 3800);
    return () => clearTimeout(timer.current);
  }, [pick, c]);
  return (
    <>
      <div className="label">Who said this? · {n + 1} of {s.group.quiz.length}</div>
      <div className="bubble t" style={{ marginTop: 16 }}>
        <div className="txt" style={{ fontSize: 19 }}>“{q.quote.text}”</div>
        {q.quote.en && <div className="en">“{q.quote.en}”</div>}
        {pick && <><div className="who" style={{ marginTop: 8 }}><span>{q.quote.who}</span><span>{q.quote.t}</span></div><Chips reacts={q.quote.reacts} /></>}
      </div>
      <div style={{ display: "grid", gap: 10, marginTop: 22 }} data-no-nav>
        {q.options.map((o) => (
          <button key={o.pid} className={`opt${pick && o.pid === q.answer ? " right" : ""}${pick === o.pid && o.pid !== q.answer ? " wrong" : ""}`}
            disabled={!!pick} onClick={() => setPick(o.pid)}>
            {o.name}
          </button>
        ))}
      </div>
      <div className="grow" />
      <div className="body" style={{ fontSize: 17, minHeight: 24 }}>{pick ? (pick === q.answer ? "Correct. You know your section." : `Nope. It was ${q.quote.who}.`) : ""}</div>
    </>
  );
}

function AwardsIntro({ s }: { s: Site }) {
  return (
    <>
      <div className="grow" />
      <div className="label t" style={{ color: C.lime }}>The awards</div>
      <div className="display t" style={{ fontSize: "17cqw", marginTop: 12, animationDelay: "120ms" }}>{s.awards.length} awards.</div>
      <div className="body h2 t" style={{ marginTop: 14, animationDelay: "240ms" }}>Nobody voted. The data decided.</div>
      <div className="grow" />
      <Tile color={C.lime} style={{ right: 30, top: 120, width: 110, height: 110 }} drift />
      <Tile color={C.pink} style={{ left: -30, bottom: 40, width: 90, height: 90 }} />
    </>
  );
}

const unitText = (a: Award, v: number) => {
  if (a.key === "lightning") return `${v} sec typical reaction`;
  if (a.key === "silent_supporter") return `${v} reactions per message`;
  return `${fmt(v)} ${a.unit}`;
};

function AwardBlock({ a, i, accent }: { a: Award; i: number; accent: string }) {
  const w = a.rows[0];
  return (
    <div className="award">
      <R i={i} className="label" style={{ color: accent }}>{a.title}</R>
      <R i={i + 1} className="display win">{w?.name}</R>
      <R i={i + 2} className="body val">{w ? unitText(a, w.value) : ""} · {a.line}</R>
      <R i={i + 3} className="rest">{a.rows.slice(1).map((r, k) => <span key={r.pid}>{k + 2}. {r.name} ({a.key === "lightning" ? `${r.value}s` : fmt(r.value)})</span>)}</R>
    </div>
  );
}

const ICON: Record<string, string> = {
  yapper: "🗣️", reply_guy: "↩️", everyone_pinger: "📢", night_owl: "🦉", laugh_factory: "🤡", larper: "🎭",
  helper: "🛟", help_seeker: "🙏", reaction_giver: "👏", lightning: "⚡", silent_supporter: "🤫", ghost: "👻",
  complainer: "😤", exam_panic: "😱", unsend_king: "🫥", editor: "✏️",
};

function AwardPair({ s, keys, accent, bg }: { s: Site; keys: [string, string]; accent: string; bg: string }) {
  const on = useReveal(500);
  const aw = keys.map((k) => s.awards.find((a) => a.key === k)!).filter(Boolean);
  const tileBg = bg === C.ink ? C.lime : bg === C.paper ? C.pink : C.paper;
  return (
    <div className={on ? "on" : ""} style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ display: "flex", gap: 18, marginBottom: 30, marginTop: 6 }} aria-hidden>
        {aw.map((a, i) => (
          <div key={a.key} className="t" style={{ width: 92, height: 92, borderRadius: 22, background: tileBg, display: "grid", placeItems: "center", fontSize: 46, rotate: i ? "6deg" : "-8deg", boxShadow: `6px 6px 0 ${C.ink}`, animationDelay: `${i * 120}ms` }}>{ICON[a.key] ?? "🏆"}</div>
        ))}
      </div>
      <div className="grow" style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
        {aw.map((a, i) => <AwardBlock key={a.key} a={a} i={i * 4} accent={accent} />)}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- personal ---- */

function YourTurn({ c, s }: { c: Ctx; s: Site }) {
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => c.hold(true), [c]);
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const r = parseRoll(v);
    if (!r) return setErr("Type your roll, like 2303043 or just 43.");
    if (!s.people[r]) return setErr(`No one in SEC A has roll ${r}.`);
    c.setRoll(r);
  };
  return (
    <>
      <div className="grow" />
      <div className="label">That was the section</div>
      <div className="display" style={{ fontSize: "16cqw", marginTop: 12 }}>Now, your turn.</div>
      <div className="body h2" style={{ marginTop: 14 }}>Type your roll to get your own card.</div>
      <form onSubmit={go} style={{ marginTop: 24 }} data-no-nav>
        <label className="roll-input">
          <span className="label" style={{ color: "#777" }}>roll</span>
          <input inputMode="numeric" autoComplete="off" placeholder="2303043 or 43" value={v} onChange={(e) => { setV(e.target.value); setErr(""); }} aria-label="Your roll number" />
          <button className="btn" type="submit">Unwrap →</button>
        </label>
        <div className="err" role="alert">{err}</div>
      </form>
      <div className="grow" />
    </>
  );
}

function PIntro({ p }: { p: Person }) {
  const on = useReveal(1200);
  return (
    <>
      <div className="avatar display t" style={{ background: C.ink, color: C.lime, fontSize: 48 }}>{p.roll.slice(-2)}</div>
      <div className="display t" style={{ fontSize: "15cqw", marginTop: 40, animationDelay: "120ms" }}>Hey,<br />{p.name}.</div>
      <div className={on ? "on" : ""}>
        <R className="body h2" style={{ marginTop: 16 }}>
          {p.messages ? `You sent ${fmt(p.messages)} messages on ${p.active_days} different days. That's #${p.rank} of ${p.of} in SEC A.` : "You didn't send a single message. But you were there all year."}
        </R>
      </div>
      <div className="grow" />
      <div className="label">Roll {p.roll}</div>
      <Tile color={C.pink} style={{ right: -24, bottom: -20, width: 140, height: 170 }} drift />
    </>
  );
}

function PArchetype({ p }: { p: Person }) {
  const on = useReveal();
  return (
    <>
      <div className="label">Your Sec A archetype</div>
      <div className="body h" style={{ marginTop: 10 }}>{on ? "You are…" : "Tumi kon type-er SEC A student?"}</div>
      <div className={on ? "on" : ""} style={{ marginTop: 26 }}>
        <R i={1}>
          <div style={{ background: C.ink, color: C.lime, borderRadius: 24, padding: "26px 22px", rotate: "-4deg", boxShadow: `8px 8px 0 ${C.paper}` }}>
            <div className="display" style={{ fontSize: "10.5cqw" }}>{p.archetype.title}</div>
            <div className="label" style={{ marginTop: 14, color: C.paper }}>{p.archetype.bangla}</div>
          </div>
        </R>
        <R i={3} className="body h2" style={{ marginTop: 34 }}>{p.archetype.line}</R>
      </div>
      <div className="grow" />
    </>
  );
}

function PPeople({ p }: { p: Person }) {
  const on = useReveal(1000);
  const rows: [string, string, string][] = [];
  if (p.signature) rows.push(["Your signature", p.signature.emoji, `${Math.round(p.signature.share * 100)}% of your ${fmt(p.reactions_given)} reactions`]);
  if (p.fan) rows.push(["Your #1 fan", p.fan.name, `reacted to you ${p.fan.count} times`]);
  if (p.bestie) rows.push(["Your chat bestie", p.bestie.name, `you replied ${p.bestie.to} times, they replied ${p.bestie.from}`]);
  if (p.twin) rows.push(["Your chat twin", p.twin.name, `${p.twin.match}% same rhythm and emojis`]);
  return (
    <>
      <div className="label">Your people</div>
      <div className="body h" style={{ marginTop: 10 }}>{on ? "Who was with you all year." : "You weren't alone in there…"}</div>
      <div className={on ? "on" : ""} style={{ marginTop: 20, display: "grid", gap: 14 }}>
        {rows.map(([k, v, sub], i) => (
          <R i={i + 1} key={k} style={{ borderBottom: "2px solid rgba(11,11,11,.2)", paddingBottom: 10 }}>
            <div className="label">{k}</div>
            <div className="display" style={{ fontSize: "9cqw", marginTop: 4 }}>{v}</div>
            <div className="body" style={{ fontSize: 15, marginTop: 4 }}>{sub}</div>
          </R>
        ))}
        {!rows.length && <R className="body h2">Quiet year. Next year, say hi.</R>}
      </div>
      <div className="grow" />
    </>
  );
}

function PCard({ p, c }: { p: Person; c: Ctx }) {
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => c.hold(true), [c]);
  return (
    <>
      <div style={{ marginTop: -28 }} className="t pcard-wrap"><PersonCard p={p} ref={ref} /></div>
      <div className="grow" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: 8, marginTop: 14 }} data-no-nav>
        <a className="btn lime" href={`#/me/${p.roll}`}>See more →</a>
        <button className="btn ghost" disabled={busy} onClick={async () => { setBusy(true); try { if (ref.current) await saveCard(ref.current, p); } finally { setBusy(false); } }}>{busy ? "Saving…" : "Save card"}</button>
        <button className="btn ghost" onClick={c.restart} aria-label="Watch again" style={{ padding: "0 16px" }}>↺</button>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- build ---- */

const PAIRS: [string, string][] = [
  ["yapper", "reply_guy"], ["everyone_pinger", "night_owl"], ["laugh_factory", "larper"], ["helper", "help_seeker"],
  ["reaction_giver", "lightning"], ["silent_supporter", "ghost"], ["complainer", "exam_panic"], ["unsend_king", "editor"],
];
const PAIR_BG = [C.cobalt, C.lime, C.pink, C.green, C.tangerine, C.lilac, C.ink, C.paper];

export function buildSlides(s: Site, person: Person | null): Slide[] {
  const out: Slide[] = [
    { id: "intro", bg: C.green, duration: 5400, render: () => <Intro s={s} /> },
    { id: "messages", bg: C.pink, duration: NORMAL, render: () => <Messages s={s} /> },
    { id: "month", bg: C.tangerine, duration: NORMAL, render: () => <Month s={s} /> },
    { id: "hours", bg: C.ink, duration: NORMAL, render: () => <Hours s={s} /> },
    { id: "exploded", bg: C.lilac, duration: NORMAL, render: () => <Exploded s={s} /> },
    { id: "owners", bg: C.lime, duration: NORMAL, render: () => <Owners s={s} /> },
    { id: "seconding", bg: C.cobalt, duration: NORMAL, render: () => <Seconding s={s} /> },
    { id: "media", bg: C.ink, duration: 15000, render: (c) => <TopMedia s={s} c={c} /> },
    { id: "wave", bg: C.pink, duration: NORMAL, render: () => <Wave s={s} /> },
    { id: "wave-end", bg: C.tangerine, duration: 10000, render: (c) => <WaveEnd s={s} c={c} /> },
    ...Array.from({ length: Math.ceil(s.group.larp.length / LARP_PER_SLIDE) }, (_, k): Slide => (
      { id: `larp-${k + 1}`, bg: C.green, duration: k === 0 ? 12000 : 10000, render: () => <Larp s={s} part={k} /> })),
    ...s.group.quiz.map((_, n): Slide => ({ id: `quiz-${n}`, bg: [C.tangerine, C.cobalt, C.pink][n % 3], duration: Infinity, render: (c) => <Quiz s={s} n={n} c={c} /> })),
    { id: "awards", bg: C.ink, duration: 4000, render: () => <AwardsIntro s={s} /> },
    ...PAIRS.map((keys, i): Slide => ({
      id: `award-${keys[0]}`, bg: PAIR_BG[i], duration: 10000,
      render: () => <AwardPair s={s} keys={keys} bg={PAIR_BG[i]} accent={[C.lime, C.cobalt, C.ink, C.ink, C.ink, C.ink, C.lime, C.pink][i]} />,
    })),
  ];
  if (!person) {
    out.push({ id: "your-turn", bg: C.lime, duration: Infinity, render: (c) => <YourTurn c={c} s={s} /> });
  } else {
    out.push(
      { id: "p-intro", bg: C.lime, duration: 6000, render: () => <PIntro p={person} /> },
      { id: "p-archetype", bg: C.pink, duration: 9000, render: () => <PArchetype p={person} /> },
      { id: "p-people", bg: C.green, duration: 10000, render: () => <PPeople p={person} /> },
      { id: "p-card", bg: C.ink, duration: Infinity, render: (c) => <PCard p={person} c={c} /> },
    );
  }
  return out;
}

export { MONTHS };
