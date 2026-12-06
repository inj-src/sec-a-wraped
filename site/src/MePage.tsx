import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MotionConfig, motion, useInView, type Variants } from "motion/react";
import type { Site } from "./data";
import { MONTHS, MONTHS_LONG, fmt, hourLabel, speedLabel } from "./data";
import { CardStudio } from "./Card";
import { Logo } from "./Landing";
import { Arrow, Avatar, Bubble, CountUp, FitText } from "./ui";
import "./me.css";

/*
 * "See more": the story, laid flat. Every chapter is one full-bleed poster band in the story's
 * colours (one idea, one huge number, ruled rows instead of boxes), and the sticky bar on top
 * mirrors the story's progress dashes: one dash per chapter, filling as you scroll.
 */

const EASE = [0.16, 1, 0.3, 1] as const;
const rise = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.7, ease: EASE },
};
/** Bars grow from their base, one after another, once the chart scrolls into view. */
const growY: Variants = { off: { scaleY: 0 }, on: (i: number) => ({ scaleY: 1, transition: { delay: 0.15 + i * 0.035, duration: 0.6, ease: EASE } }) };
const growX: Variants = { off: { scaleX: 0 }, on: (i: number) => ({ scaleX: 1, transition: { delay: 0.1 + i * 0.08, duration: 0.8, ease: EASE } }) };
const fadeN: Variants = { off: { opacity: 0 }, on: (i: number) => ({ opacity: 1, transition: { delay: 0.45 + i * 0.035, duration: 0.3 } }) };
const chart = { initial: "off", whileInView: "on", viewport: { once: true, amount: 0.4 } } as const;

/** A number that counts up the first time it is on screen (CountUp already respects reduced motion). */
function Num({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  return <span ref={ref} className="me-num"><CountUp to={to} start={seen} ms={1100} /></span>;
}

const Row = ({ k, v, s, stack }: { k: string; v: ReactNode; s?: ReactNode; stack?: boolean }) => (
  <motion.div className={`me-row${stack ? " stack" : ""}`} {...rise}>
    <div className="label k">{k}</div>
    <div className="v">{v}</div>
    {s && <div className="s">{s}</div>}
  </motion.div>
);

/** A very long message is folded to a few lines with a fade, and a button opens the rest. */
function Long({ long, children }: { long: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!long) return <div className="me-long">{children}</div>;
  return (
    <div className={`me-long folded${open ? " open" : ""}`}>
      {children}
      {!open && <button className="label me-more" onClick={() => setOpen(true)}>Read all <Arrow dir="down" size={12} /></button>}
    </div>
  );
}

type Chapter = { id: string; name: string };

/** One poster band: chapter number + headline on the left (sticky on desktop), content on the right. */
function Band({ ch, n, total, tone, kicker, title, children, refCb }: {
  ch: Chapter; n: number; total: number; tone: string; kicker: string; title: ReactNode; children: ReactNode;
  refCb: (el: HTMLElement | null) => void;
}) {
  return (
    <section ref={refCb} className={`me-band t-${tone}`} aria-labelledby={`me-h-${ch.id}`}>
      <div className="me-in">
        <motion.header className="me-head" {...rise}>
          <div className="label">{String(n).padStart(2, "0")} / {String(total).padStart(2, "0")} · {kicker}</div>
          <h2 id={`me-h-${ch.id}`} className="display">{title}</h2>
        </motion.header>
        <div className="me-body">{children}</div>
      </div>
    </section>
  );
}

/** Fills each progress dash with how far you are through its chapter. Writes CSS vars, no re-renders. */
function useChapterProgress(sections: React.RefObject<(HTMLElement | null)[]>, dashes: React.RefObject<(HTMLElement | null)[]>, roll: string) {
  useEffect(() => {
    dashes.current.forEach((d) => d?.style.setProperty("--p", "0"));
    let raf = 0;
    const update = () => {
      raf = 0;
      const mid = window.innerHeight * 0.35;
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      sections.current.forEach((el, i) => {
        const d = dashes.current[i];
        if (!el || !d) return;
        const r = el.getBoundingClientRect();
        const p = atEnd ? 1 : Math.min(1, Math.max(0, (mid - r.top) / r.height));
        d.style.setProperty("--p", String(p));
      });
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, [sections, dashes, roll]);
}

const PLACE = ["1st", "2nd", "3rd"];

export function MePage({ site, roll }: { site: Site; roll: string }) {
  const p = site.people[roll];
  useEffect(() => { window.scrollTo(0, 0); }, [roll]);
  const sections = useRef<(HTMLElement | null)[]>([]);
  const dashes = useRef<(HTMLElement | null)[]>([]);
  useChapterProgress(sections, dashes, roll);

  // Name → person, so the people chapter can show real profile photos and link to their pages.
  const byName = useMemo(() => {
    const m = new Map<string, { pid: string; roll: string }>();
    for (const x of Object.values(site.people)) if (!m.has(x.name)) m.set(x.name, { pid: x.pid, roll: x.roll });
    return m;
  }, [site]);
  // Everyone's message count, loudest first: the skyline you stand in.
  const skyline = useMemo(() => Object.values(site.people).map((x) => x.messages).sort((a, b) => b - a), [site]);

  if (!p) {
    return (
      <div className="page"><div className="wrap nav"><Logo /></div>
        <main className="wrap" style={{ padding: "60px 24px" }}><h1 className="display" style={{ fontSize: 48 }}>No card for roll {roll}.</h1><a className="btn" href="#/">Back to home</a></main>
      </div>
    );
  }

  const chapters: Chapter[] = [
    { id: "you", name: "You" },
    { id: "numbers", name: "The year in numbers" },
    { id: "when", name: "When you talked" },
    { id: "vibe", name: "What your messages were" },
    { id: "hid", name: "The stuff you hid" },
    { id: "people", name: "Who was around" },
    ...(p.top_messages.length ? [{ id: "bangers", name: "Your most-reacted messages" }] : []),
    { id: "card", name: "Your card" },
  ];
  const total = chapters.length;
  const reg = (i: number) => (el: HTMLElement | null) => { sections.current[i] = el; };
  const jump = (i: number) => sections.current[i]?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

  const cardAt = total - 1;
  const silent = p.messages === 0;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const maxM = Math.max(1, ...p.months);
  const topM = p.months.indexOf(Math.max(...p.months));
  const bn = p.bangla_share;
  const bnPct = bn === null ? 0 : Math.round(bn * 100);
  const vibes: [string, number][] = [["Funny", p.vibe.funny], ["Helpful", p.vibe.helpful], ["Savage", p.vibe.savage], ["Wholesome", p.vibe.wholesome]];
  const vmax = Math.max(0.05, ...vibes.map((v) => v[1]));
  const topVibe = vibes.reduce((a, b) => (b[1] > a[1] ? b : a));
  const awards = [...p.awards].sort((a, b) => a.place - b.place).map((a) => {
    const full = site.awards.find((x) => x.title === a.title);
    const row = full?.rows.find((r) => r.pid === p.pid);
    return { ...a, line: full?.line, stat: row && full ? `${fmt(row.value)} ${full.unit}` : null };
  });
  const st = p.stealth;
  const skyMax = Math.max(1, skyline[0] ?? 1);

  const titles = {
    numbers: silent ? "Not one message. Legend." : <>#{p.rank} loudest of {p.of}.</>,
    when: silent ? "Silent all year." : p.best_month ? <>{MONTHS_LONG[p.best_month - 1]} was your month.</> : "Quiet, all year round.",
    vibe: silent ? "No messages, no vibe." : topVibe[1] > 0 ? <>Mostly {topVibe[0].toLowerCase()}.</> : "Hard to read.",
    hid: st.unsent > 0 ? <>{st.unsent} unsent. We noticed.</> : st.edited > 0 ? <>{st.edited} edited. Second thoughts.</> : "Nothing to hide.",
    people: p.twin ? <>Your chat twin is {p.twin.name}.</> : p.fan ? <>{p.fan.name} was your #1 fan.</> : "Who was around.",
  };

  /** A classmate: photo + name, linking to their own See more page when we can find them. */
  const Mate = ({ name, size = 40, fit }: { name: string; size?: number; fit?: string }) => {
    const x = byName.get(name);
    const label = fit ? <FitText size={fit} lines={2} className="display nm">{name}</FitText> : <span className="nm">{name}</span>;
    const link = !!x && x.roll !== p.roll;
    const inner = <>{x && <Avatar pid={x.pid} name={name} size={size} />}<span className="nmrow">{label}{link && <Arrow size={14} />}</span></>;
    return link
      ? <a className="who mate" href={`#/me/${x.roll}`} aria-label={`${name}: open their page`}>{inner}</a>
      : <span className="who">{inner}</span>;
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="page me-page">
        {/* Sticky chrome, like the story's: back, title, replay, and one dash per chapter. */}
        <div className="me-top">
          <div className="me-bar">
            <a href="#/" className="label me-link"><Arrow dir="left" size={14} /> Home</a>
            <span className="label me-title">SEC A Wrapped · #{p.roll.slice(-2)}</span>
            <a href={`#/story/${roll}`} className="label me-link">Replay<span className="me-wide">&nbsp;story</span> <Arrow size={14} /></a>
          </div>
          <nav className="me-dashes" aria-label="Chapters">
            {chapters.map((c, i) => (
              <button key={c.id} onClick={() => jump(i)} aria-label={`Jump to ${c.name}`} title={c.name}>
                <i ref={(el) => { dashes.current[i] = el; }} />
              </button>
            ))}
          </nav>
        </div>

        <main>
          {/* 01 · You: who you are on the left; your awards (or your signature emoji) on the right. */}
          <section ref={reg(0)} className="me-band me-intro t-ink" aria-label={p.name}>
            <div className="me-tile a" aria-hidden />
            <div className="me-tile b" aria-hidden />
            <div className="me-in me-hero-in">
              <div className="me-hero-text">
                <motion.div className="me-pills" {...rise}>
                  <span className="label me-pill">01 / {pad2(total)}</span>
                  <span className="label me-pill">Roll {p.roll}</span>
                  <span className="label me-pill lime">#{p.rank} of {p.of}</span>
                  {p.cr && <span className="label me-pill pink">CR</span>}
                </motion.div>
                <motion.h1 className="display me-name" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE }}>
                  <span className="me-face"><Avatar pid={p.pid} name={p.name} size={88} /></span>
                  <FitText size="clamp(56px, 15vw, 132px)" lines={2}>{p.name}</FitText>
                </motion.h1>
                <motion.div className="me-sticker" initial={{ opacity: 0, rotate: 4, scale: 0.92 }} animate={{ opacity: 1, rotate: -3, scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.25 }}>
                  <div className="display">{p.archetype.title}</div>
                  <div className="label">{p.archetype.bangla}</div>
                </motion.div>
                <motion.p className="me-line" {...rise}>{p.archetype.line}</motion.p>
                <motion.div className="me-cta" {...rise}>
                  <button className="btn lime" onClick={() => jump(cardAt)}>Get your share card <Arrow dir="down" /></button>
                  <a className="btn ghost" href={`#/story/${roll}`}>Replay story <Arrow /></a>
                </motion.div>
              </div>
              <div className="me-hero-side">
                {awards.length > 0 ? (
                  <div className="me-awards">
                    <motion.div className="label me-sub" {...rise}>{awards.length === 1 ? "Your award" : `Your ${awards.length} awards`}</motion.div>
                    {awards.map((a) => (
                      <motion.div key={a.title} className="me-award" {...rise}>
                        <span className={`me-medal p${a.place}`}>{PLACE[a.place - 1]}</span>
                        <div className="me-award-t">
                          <div className="display">{a.title}</div>
                          {a.line && <div className="me-award-l">{a.line}</div>}
                        </div>
                        {a.stat && <div className="label me-award-s">{a.stat}</div>}
                      </motion.div>
                    ))}
                  </div>
                ) : p.signature ? (
                  <motion.div className="me-sig" initial={{ opacity: 0, rotate: 0, scale: 0.9 }} animate={{ opacity: 1, rotate: -6, scale: 1 }}
                    transition={{ type: "spring", stiffness: 200, damping: 16, delay: 0.35 }}>
                    <div className="label">Your signature</div>
                    <div className="emo">{p.signature.emoji}</div>
                    <div className="label">{Math.round(p.signature.share * 100)}% of the reactions you gave</div>
                  </motion.div>
                ) : null}
              </div>
            </div>
          </section>

          {/* 02 · Numbers: the message count, where it puts you among everyone, then the rest as ruled rows. */}
          <Band ch={chapters[1]} n={2} total={total} tone="lime" kicker="The year in numbers" title={titles.numbers} refCb={reg(1)}>
            <motion.div className="me-hero-num" {...rise}>
              <div className="display me-big"><Num to={p.messages} /></div>
              <div className="label">messages sent · #{p.rank} of {p.of}</div>
            </motion.div>
            <motion.div className="me-sky" role="img" aria-label={`Everyone's message count, loudest first. You are #${p.rank} of ${p.of}.`} {...chart}>
              {skyline.slice(0, p.of).map((v, i) => (
                <motion.i key={i} custom={i * 0.25} variants={growY} className={i === p.rank - 1 ? "me" : ""}
                  style={{ height: `${Math.max(2, Math.sqrt(v / skyMax) * 100)}%` }} />
              ))}
              <span className="me-pin label" style={{ left: `clamp(22px, ${((p.rank - 0.5) / p.of) * 100}%, calc(100% - 22px))` }}>You</span>
            </motion.div>
            <div className="me-rows two">
              <Row k="Reactions in" v={<Num to={p.reactions_received} />} s={p.top_received.length ? p.top_received.map(([e, n]) => <span key={e} className="me-emo">{e} {n}</span>) : "on your messages"} />
              <Row k="Reactions out" v={<Num to={p.reactions_given} />} s={p.signature ? <>mostly <span className="me-emo">{p.signature.emoji}</span></> : "given to others"} />
              <Row k="Reaction speed" v={speedLabel(p.reaction_speed)} s="typical time to react" />
              <Row k="Larp moments" v={<Num to={p.larp} />} s="big claims spotted" />
            </div>
            <motion.div className="me-also" {...rise}>
              <span className="label">Also logged</span>
              <span><b className="display"><Num to={p.laughs} /></b>😆 laughs on your messages</span>
              <span><b className="display"><Num to={p.seconds} /></b>times you seconded someone</span>
            </motion.div>
          </Band>

          {/* 03 · When: the month chart, plus the time-shaped stats. */}
          <Band ch={chapters[2]} n={3} total={total} tone="cobalt" kicker="When you talked" title={titles.when} refCb={reg(2)}>
            {silent ? (
              <motion.p className="me-empty" {...rise}>Twelve months, zero messages. The chart had nothing to draw.</motion.p>
            ) : (
              <motion.div className="me-months" role="img" aria-label={`Messages per month: ${p.months.map((v, i) => `${MONTHS[i]} ${v}`).join(", ")}`} {...chart}>
                {p.months.map((v, i) => (
                  <div className="col" key={i}>
                    <div className="track">
                      <motion.i custom={i} variants={growY} className={i === topM && v > 0 ? "top" : ""} style={{ height: `${(v / maxM) * 100}%` }} />
                      {v > 0 && <motion.span className="n" custom={i} variants={fadeN} style={{ bottom: `${(v / maxM) * 100}%` }}>{v}</motion.span>}
                    </div>
                    <span className="m label">{MONTHS[i][0]}</span>
                  </div>
                ))}
              </motion.div>
            )}
            <div className="me-rows">
              <Row k="Best month" v={p.best_month ? MONTHS_LONG[p.best_month - 1] : "-"} s={p.best_month ? `${p.months[p.best_month - 1]} messages` : "no messages yet"} />
              <Row k="Active days" v={<Num to={p.active_days} />} s="days you said something" />
              <Row k="Peak hour" v={hourLabel(p.peak_hour)} s="your busiest hour" />
            </div>
          </Band>

          {/* 04 · Vibe: four bars, the winner called out; then Bangla vs Banglish as one split bar. */}
          <Band ch={chapters[3]} n={4} total={total} tone="pink" kicker="What your messages were" title={titles.vibe} refCb={reg(3)}>
            <motion.div className="me-vibes" {...chart}>
              {vibes.map(([k, v], i) => (
                <div className={`me-vibe${!silent && k === topVibe[0] && v > 0 ? " top" : ""}`} key={k}>
                  <div className="display k">{k}</div>
                  <div className="display pct">{Math.round(v * 100)}%</div>
                  <div className="track"><motion.i custom={i} variants={growX} style={{ width: `${(v / vmax) * 100}%` }} /></div>
                </div>
              ))}
            </motion.div>
            <motion.div className="me-lang" {...rise}>
              <div className="label me-sub">Bangla vs Banglish</div>
              {bn === null ? (
                <p className="me-note">Not enough text to tell.</p>
              ) : (
                <>
                  <div className="split">
                    <i className="bn-part" style={{ flexGrow: Math.max(bnPct, 0.5) }} />
                    <i className="en-part" style={{ flexGrow: Math.max(100 - bnPct, 0.5) }} />
                  </div>
                  <div className="ends">
                    <span><b className="bn">বাংলা</b> {bnPct}%</span>
                    <span><b>Banglish</b> {100 - bnPct}%</span>
                  </div>
                </>
              )}
            </motion.div>
          </Band>

          {/* 05 · Hid: four counts as a ruled 2×2 grid; "unsent" wears a strike-through. */}
          <Band ch={chapters[4]} n={5} total={total} tone="tangerine" kicker="The stuff you hid" title={titles.hid} refCb={reg(4)}>
            <div className="me-hid">
              {([
                ["Unsent", st.unsent, "messages you took back", st.unsent > 0 ? "strike" : ""],
                ["Edited", st.edited, "second drafts", ""],
                ["Bumps", st.bumps, "old messages you dragged back up", ""],
                ["@everyone", st.everyone, `times you pinged all ${p.of}`, ""],
              ] as const).map(([k, v, s, cls]) => (
                <motion.div className="cell" key={k} {...rise}>
                  <div className="label">{k}</div>
                  <div className={`display v ${cls}`}><Num to={v} /></div>
                  <div className="s">{s}</div>
                </motion.div>
              ))}
            </div>
          </Band>

          {/* 06 · People: twin versus opposite, then fan and bestie. */}
          <Band ch={chapters[5]} n={6} total={total} tone="paper" kicker="Who was around" title={titles.people} refCb={reg(5)}>
            <motion.div className="me-vs" {...rise}>
              <div className="side twin">
                <div className="label">Chat twin</div>
                {p.twin ? (
                  <>
                    <Mate name={p.twin.name} fit="28px" />
                    <div className="display pct">{p.twin.match}%</div>
                    <div className="s">same rhythm and emojis</div>
                  </>
                ) : <div className="s">needs 30+ messages</div>}
              </div>
              <div className="side opp">
                <div className="label">Total opposite</div>
                {p.opposite ? (
                  <>
                    <Mate name={p.opposite.name} fit="28px" />
                    <div className="display pct">{p.opposite.match}%</div>
                    <div className="s">only this alike</div>
                  </>
                ) : <div className="s">needs 30+ messages</div>}
              </div>
            </motion.div>
            <div className="me-rows">
              <Row stack k="#1 fan" v={p.fan ? <Mate name={p.fan.name} size={36} /> : "-"} s={p.fan ? `${p.fan.count} reactions on your messages` : "nobody yet"} />
              <Row stack k="Chat bestie" v={p.bestie ? <Mate name={p.bestie.name} size={36} /> : "-"} s={p.bestie ? `${p.bestie.to} replies from you, ${p.bestie.from} back` : "nobody yet"} />
            </div>
          </Band>

          {/* 07 · Bangers: the messages themselves, as chat, ranked. */}
          {p.top_messages.length > 0 && (
            <Band ch={chapters[6]} n={7} total={total} tone="lilac" kicker="Your most-reacted messages" title="The ones that landed." refCb={reg(6)}>
              <ol className="me-bangers">
                {p.top_messages.map((m, i) => (
                  <motion.li key={m.id} {...rise}>
                    <span className="display rank">{i + 1}</span>
                    <Long long={m.text.length > 420}><Bubble m={m} /></Long>
                  </motion.li>
                ))}
              </ol>
            </Band>
          )}

          {/* Last: your card. The share studio lives here at every size; the hero's button jumps down to it. */}
          <section ref={reg(cardAt)} className="me-band me-outro t-ink" aria-labelledby="me-h-card">
            <div className="me-in me-outro-in">
              <motion.div className="me-outro-head" {...rise}>
                <div className="label">{pad2(total)} / {pad2(total)} · Your card</div>
                <h2 id="me-h-card" className="display">That was your 2026,<FitText size="clamp(44px, 8vw, 88px)" lines={2}>{p.name}.</FitText></h2>
                <p className="me-line">Pick a style and a colour, then save it and post it.</p>
              </motion.div>
              <motion.div className="me-card" {...rise}>
                <CardStudio p={p} />
              </motion.div>
              <motion.div className="me-outro-end" {...rise}>
                <div className="acts">
                  <a className="btn lime" href={`#/story/${roll}`}>Replay story <Arrow /></a>
                  <a className="btn ghost" href="#/">Back to home</a>
                </div>
                <p className="me-foot">Private page for RUET CSE 23, Section A.</p>
              </motion.div>
            </div>
          </section>
        </main>
      </div>
    </MotionConfig>
  );
}

