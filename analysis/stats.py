# /// script
# requires-python = ">=3.12"
# dependencies = ["psycopg[binary]>=3.2"]
# ///
"""Deterministic leaderboards and group stats → data/analysis/stats.json (+ people.json).

People are merged across duplicate accounts by roll number (2303xxx) parsed from the group nickname.
Every leaderboard entry carries evidence message ids where that makes sense, so the site can link back.
"""
import json
import os
import re
import statistics
from collections import Counter, defaultdict
from datetime import timedelta, timezone

import psycopg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = "postgresql://wrapped:wrapped@127.0.0.1:5544/wrapped"
DHAKA = timezone(timedelta(hours=6))
OUT = os.path.join(ROOT, "data", "analysis")

# Accounts whose roll can't be parsed from the nickname: (contact_id → roll)
ROLL_OVERRIDES = {
    "100052215262619": "2303057",  # [CR] Raja ~ 57
    "100013091859671": "2303013",  # Palash-13
    "100049806798727": "2303043",  # Injamul ~ 43
    "61591171582771": "2303039",   # Shoishob Islam Sojib (alt)
    "100028894643366": "2303039",  # Shoishob Islam SoJib (alt)
    "100067972421244": "2303014",  # Moshiur Rahman Hridoy (alt, 0 msgs)
}

con = psycopg.connect(DB)
members = con.execute("select contact_id, nickname, name, is_admin from members").fetchall()


def clean(nick, name):
    s = nick or name or "?"
    s = re.sub(r"\[CR\]\s*", "", s)
    s = re.sub(r"[\[\(\{<]?\s*2303\d{3}\s*[\]\)\}>]?", "", s)
    s = re.sub(r"[~\-|_*]+\s*\d{1,2}\s*$", "", s)
    s = re.sub(r"[\s\-~|_*]+$", "", s)
    s = re.sub(r"\s{2,}", " ", s).strip(" -~|_*")
    return s or (name or "?")


people = {}   # pid → {pid, roll, display, accounts, cr}
acct2pid = {}
for cid, nick, name, is_admin in members:
    roll = ROLL_OVERRIDES.get(cid)
    if not roll and nick:
        m = re.search(r"2303\d{3}", nick)
        roll = m.group(0) if m else None
    pid = roll or f"acct:{cid}"
    acct2pid[cid] = pid
    p = people.setdefault(pid, {"pid": pid, "roll": roll, "display": None, "accounts": [], "cr": False, "names": []})
    p["accounts"].append(cid)
    p["names"].append(nick or name)
    if nick and "[CR]" in nick:
        p["cr"] = True

msgs = con.execute(
    "select message_id, ts, sender_id, coalesce(text,''), is_admin_message, is_unsent, reply_to_message_id, reply_to_user_id, mention_ids, edit_count, ts_ms from messages order by ts_ms"
).fetchall()
count_by_acct = Counter(m[2] for m in msgs)
for p in people.values():
    best = max(p["accounts"], key=lambda c: count_by_acct.get(c, 0))
    nick, name = next((n, nm) for c, n, nm, _ in members if c == best)
    p["display"] = clean(nick, name)
    p["messages"] = sum(count_by_acct.get(c, 0) for c in p["accounts"])

rx = con.execute("select message_id, actor_id, reaction, ts_ms from reactions").fetchall()
atts = con.execute("select message_id, kind, attachment_type, coalesce(mime,''), coalesce(title,'') from attachments").fetchall()
edits = con.execute("select original_message_pk from edits").fetchall()
con.close()

P = lambda cid: acct2pid.get(cid, f"acct:{cid}")
name = lambda pid: people.get(pid, {}).get("display", pid)
by_id = {m[0]: m for m in msgs}
chat = [m for m in msgs if not m[4]]                       # non-admin messages
texts = [m for m in chat if m[3] and not m[5]]


def local(ts):
    return ts.astimezone(DHAKA)


def board(counter, n=10, extra=None, min_msgs=0):
    rows = []
    for pid, v in counter.most_common():
        if min_msgs and people.get(pid, {}).get("messages", 0) < min_msgs:
            continue
        row = {"pid": pid, "name": name(pid), "value": round(v, 3) if isinstance(v, float) else v}
        if extra:
            row.update(extra(pid))
        rows.append(row)
        if len(rows) >= n:
            break
    return rows


S = {"boards": {}, "group": {}, "moments": {}, "pairs": {}}
B = S["boards"]

def add(key, title, desc, rows, unit=""):
    B[key] = {"title": title, "desc": desc, "unit": unit, "rows": rows}

# --- volume ---------------------------------------------------------------
c = Counter(P(m[2]) for m in chat)
add("yapper", "Chief Yapper", "Most messages sent all year", board(c), "messages")

# --- reactions received / given ------------------------------------------
recv, recv_laugh, recv_heart = Counter(), Counter(), Counter()
given, delays = Counter(), defaultdict(list)
per_msg_rx = defaultdict(list)
emoji_total = Counter()
sig = defaultdict(Counter)
fan = Counter()
for mid, actor, r, tms in rx:
    m = by_id.get(mid)
    per_msg_rx[mid].append(r)
    emoji_total[r] += 1
    given[P(actor)] += 1
    sig[P(actor)][r] += 1
    if not m:
        continue
    author = P(m[2])
    recv[author] += 1
    if r in ("😆", "😂", "🤣", "😹"):
        recv_laugh[author] += 1
    if r in ("❤", "❤️", "💚", "💙", "💜", "🖤", "🤍", "🥰", "😍", "💗"):
        recv_heart[author] += 1
    if tms and author != P(actor):
        fan[(P(actor), author)] += 1
        d = (tms - m[10]) / 1000
        if 0 <= d < 86400:
            delays[P(actor)].append(d)

add("reaction_magnet", "Reaction Magnet", "Most reactions received", board(recv), "reactions")
avg = Counter({pid: recv[pid] / max(1, people[pid]["messages"]) for pid in recv if pid in people and people[pid]["messages"] >= 30})
add("hit_rate", "Hit Rate", "Average reactions per message (30+ messages)", board(avg), "reacts/msg")
add("laugh_factory", "Laugh Factory", "Most 😆/😂/😹 reactions received", board(recv_laugh), "laughs")
add("heartthrob", "Heartthrob", "Most heart reactions received", board(recv_heart), "hearts")
add("reaction_giver", "Professional Reactor", "Most reactions given", board(given), "reactions given")
med = Counter({pid: statistics.median(v) for pid, v in delays.items() if len(v) >= 40})
fastest = sorted(med.items(), key=lambda kv: kv[1])[:10]
add("lightning", "Lightning Reactor", "Fastest median time to react (40+ reactions)",
    [{"pid": p, "name": name(p), "value": round(v, 1)} for p, v in fastest], "seconds")
lurk = Counter({pid: given[pid] / max(1, people.get(pid, {}).get("messages", 0) or 1) for pid in given if given[pid] >= 30})
add("silent_supporter", "Silent Supporter", "Reacts a lot, talks little (reactions given per message sent, 30+ reactions)", board(lurk), "ratio")
S["group"]["reaction_emoji"] = emoji_total.most_common(15)
S["group"]["signature_emoji"] = {
    name(pid): {"emoji": cnt.most_common(1)[0][0], "share": round(cnt.most_common(1)[0][1] / sum(cnt.values()), 2), "n": sum(cnt.values())}
    for pid, cnt in sig.items() if sum(cnt.values()) >= 15
}
# emoji ownership: who owns most of an emoji (emoji with ≥ 20 uses)
own = []
for e, tot in emoji_total.items():
    if tot < 20:
        continue
    top_pid, top_n = max(((pid, cnt[e]) for pid, cnt in sig.items()), key=lambda x: x[1])
    own.append({"emoji": e, "owner": name(top_pid), "pid": top_pid, "share": round(top_n / tot, 3), "n": top_n, "total": tot})
S["group"]["emoji_owners"] = sorted(own, key=lambda x: -x["share"])

# --- time of day ---------------------------------------------------------------
night, early, hour_hist, dow_hist, day_counts, month_counts = Counter(), Counter(), Counter(), Counter(), Counter(), Counter()
night_ev = defaultdict(list)
for m in chat:
    lt = local(m[1])
    hour_hist[lt.hour] += 1
    dow_hist[lt.strftime("%a")] += 1
    day_counts[lt.strftime("%Y-%m-%d")] += 1
    month_counts[lt.strftime("%Y-%m")] += 1
    if 0 <= lt.hour < 5:
        night[P(m[2])] += 1
        night_ev[P(m[2])].append(m[0])
    if 5 <= lt.hour < 8:
        early[P(m[2])] += 1
add("night_owl", "Night Owl", "Most messages between 12am and 5am", board(night, extra=lambda p: {"evidence": night_ev[p][-2:]}), "late-night msgs")
add("early_bird", "Early Bird", "Most messages between 5am and 8am", board(early), "early msgs")
S["group"]["hours"] = [hour_hist.get(h, 0) for h in range(24)]
S["group"]["weekdays"] = {d: dow_hist.get(d, 0) for d in ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]}
S["group"]["months"] = dict(sorted(month_counts.items()))
S["group"]["busiest_days"] = day_counts.most_common(10)

# --- replies --------------------------------------------------------------------
replier, replied_to, pairs = Counter(), Counter(), Counter()
thread_size = Counter()
for m in chat:
    if m[6]:
        replier[P(m[2])] += 1
        tgt = by_id.get(m[6])
        if tgt:
            thread_size[m[6]] += 1
            replied_to[P(tgt[2])] += 1
            if P(tgt[2]) != P(m[2]):
                pairs[(P(m[2]), P(tgt[2]))] += 1
add("reply_guy", "Reply Guy", "Most replies sent", board(replier), "replies")
add("most_replied", "Main Character", "Most replied-to person", board(replied_to), "replies received")
und = Counter()
for (a, b), n in pairs.items():
    und[tuple(sorted((a, b)))] += n
S["pairs"]["reply_duos"] = [{"a": name(a), "b": name(b), "pids": [a, b], "replies": n, "a_to_b": pairs[(a, b)], "b_to_a": pairs[(b, a)]} for (a, b), n in und.most_common(12)]
S["pairs"]["one_sided"] = [{"from": name(a), "to": name(b), "n": n, "back": pairs[(b, a)]} for (a, b), n in pairs.most_common(60) if pairs[(b, a)] * 3 < n][:8]
S["pairs"]["fan_clubs"] = [{"fan": name(a), "of": name(b), "reactions": n} for (a, b), n in fan.most_common(15)]

# --- message styles ------------------------------------------------------------
everyone, unsent, edited, qs, links, media, longmsg, oneword, bangla = Counter(), Counter(), Counter(), Counter(), Counter(), Counter(), Counter(), Counter(), Counter()
lens = defaultdict(list)
ev_everyone = defaultdict(list)
for m in chat:
    pid = P(m[2])
    t = m[3]
    if m[5]:
        unsent[pid] += 1
        continue
    if "@everyone" in t.lower():
        everyone[pid] += 1
        ev_everyone[pid].append(m[0])
    if "?" in t:
        qs[pid] += 1
    if re.search(r"https?://", t):
        links[pid] += 1
    if t:
        lens[pid].append(len(t))
        if re.search(r"[ঀ-৿]", t):
            bangla[pid] += 1
        if len(t.split()) == 1 and len(t) <= 6:
            oneword[pid] += 1
mid2author = {m[0]: P(m[2]) for m in msgs}
for (pk,) in edits:
    a = mid2author.get(pk)
    if a:
        edited[a] += 1
for mid, kind, atype, mime, title in atts:
    a = mid2author.get(mid)
    if a and kind == "insertBlobAttachment":
        media[a] += 1
add("everyone_pinger", "@everyone Abuser", "Most @everyone pings", board(everyone, extra=lambda p: {"evidence": ev_everyone[p][-2:]}), "pings")
add("unsend_king", "Unsend Speedrunner", "Most unsent messages", board(unsent), "unsent")
add("editor", "Ctrl+Z Champion", "Most edited messages", board(edited), "edits")
add("question_mark", "Curious Cat", "Most messages with a question mark", board(qs), "questions")
add("link_dropper", "Link Dropper", "Most links shared", board(links), "links")
add("media_mogul", "Media Mogul", "Most photos/videos/files shared", board(media), "files")
avglen = Counter({pid: statistics.mean(v) for pid, v in lens.items() if len(v) >= 30})
add("essay_writer", "Essay Writer", "Longest average message (30+ messages)", board(avglen), "chars/msg")
add("one_worder", "One-Word Wonder", "Most one-word replies (ok, hmm, ha…)", board(oneword), "one-worders")
bshare = Counter({pid: bangla[pid] / len(lens[pid]) for pid in lens if len(lens[pid]) >= 30})
add("bangla_purist", "Bangla Purist", "Highest share of messages in Bangla script (30+ messages)", board(bshare), "share")

# --- streaks, starters, killers --------------------------------------------------
streak_best = {}
cur_pid, cur_len, cur_start = None, 0, None
for m in chat:
    pid = P(m[2])
    if pid == cur_pid:
        cur_len += 1
    else:
        if cur_pid and cur_len > streak_best.get(cur_pid, (0,))[0]:
            streak_best[cur_pid] = (cur_len, cur_start)
        cur_pid, cur_len, cur_start = pid, 1, m[0]
if cur_pid and cur_len > streak_best.get(cur_pid, (0,))[0]:
    streak_best[cur_pid] = (cur_len, cur_start)
mono = Counter({p: v[0] for p, v in streak_best.items()})
add("monologue", "Monologue Master", "Longest run of back-to-back messages with nobody else talking", board(mono, extra=lambda p: {"evidence": [streak_best[p][1]]}), "msgs in a row")

starter, killer = Counter(), Counter()
for prev, cur in zip(chat, chat[1:]):
    gap = (cur[10] - prev[10]) / 3600000
    if gap >= 3:
        starter[P(cur[2])] += 1
        killer[P(prev[2])] += 1
add("ice_breaker", "Ice Breaker", "Most times reviving the chat after 3+ hours of silence", board(starter), "revivals")
add("chat_killer", "Chat Killer", "Most times sending the last message before 3+ hours of silence", board(killer), "kills")

# --- people who barely talk -------------------------------------------------------------
ghosts = sorted([p for p in people.values() if p["roll"]], key=lambda p: (p["messages"], -given.get(p["pid"], 0)))[:10]
add("ghost", "The Ghost", "Fewest messages all year (rolls only)", [{"pid": p["pid"], "name": p["display"], "value": p["messages"], "reactions_given": given.get(p["pid"], 0)} for p in ghosts], "messages")

# --- moments ------------------------------------------------------------------------
def card(mid):
    m = by_id[mid]
    return {"id": mid, "t": local(m[1]).strftime("%Y-%m-%d %H:%M"), "who": name(P(m[2])), "text": m[3][:400],
            "reactions": "".join(per_msg_rx.get(mid, [])), "n_reactions": len(per_msg_rx.get(mid, [])),
            "media": [a[1] for a in atts if a[0] == mid]}
top_rx = sorted(per_msg_rx, key=lambda k: -len(per_msg_rx[k]))[:25]
S["moments"]["most_reacted"] = [card(k) for k in top_rx if k in by_id]
laughs = sorted(per_msg_rx, key=lambda k: -sum(r in ("😆", "😂", "🤣", "😹") for r in per_msg_rx[k]))[:20]
S["moments"]["most_laughed"] = [card(k) for k in laughs if k in by_id]
S["moments"]["biggest_threads"] = [dict(card(k), replies=n) for k, n in thread_size.most_common(15) if k in by_id]
days = []
for d, n in day_counts.most_common(8):
    ds = [m for m in chat if local(m[1]).strftime("%Y-%m-%d") == d]
    who = Counter(P(m[2]) for m in ds)
    days.append({"day": d, "messages": n, "people": len(who), "top": [name(p) for p, _ in who.most_common(3)],
                 "sample": [card(m[0]) for m in sorted(ds, key=lambda m: -len(per_msg_rx.get(m[0], [])))[:5]]})
S["moments"]["explosive_days"] = days
S["group"]["admin_events"] = [card(m[0]) for m in msgs if m[4]]

S["group"]["totals"] = {"messages": len(msgs), "chat_messages": len(chat), "text_messages": len(texts), "reactions": len(rx),
                         "people_active": sum(1 for p in people.values() if p["messages"] > 0), "people": len(people)}

with open(os.path.join(OUT, "stats.json"), "w") as f:
    json.dump(S, f, ensure_ascii=False, indent=1)
with open(os.path.join(OUT, "people.json"), "w") as f:
    json.dump({"people": people, "acct2pid": acct2pid}, f, ensure_ascii=False, indent=1)
print(json.dumps({k: [r["name"] + f" ({r['value']})" for r in v["rows"][:3]] for k, v in B.items()}, ensure_ascii=False, indent=0))
