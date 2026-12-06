# /// script
# requires-python = ">=3.12"
# dependencies = ["psycopg[binary]>=3.2", "pillow>=11"]
# ///
"""Build the data for the Wrapped site → site/public/data/site.json (+ copies the media it uses).

Reads Postgres, data/analysis/{stats,label_boards,people}.json, the Haiku labels, data/picks.json and
data/media. Output goes to site/public/{data,media}, which is committed so GitHub Pages can build the site.

Usage: uv run analysis/export_site.py
"""
import glob
import json
import math
import os
import re
import statistics
from collections import Counter, defaultdict
from datetime import timedelta, timezone

import psycopg
import subprocess
from PIL import Image, ImageOps
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, "data", "analysis")
OUT = os.path.join(ROOT, "site", "public")
DB = "postgresql://wrapped:wrapped@127.0.0.1:5544/wrapped"
DHAKA = timezone(timedelta(hours=6))
LAUGHS = {"😆", "😂", "🤣", "😹"}
BN = re.compile(r"[ঀ-৿]")
BUMP = re.compile(r" bumped .+message$")
SENSITIVE_KINDS = {"wholesome_support", "drama", "complaint"}
HEALTH = re.compile(r"অসুস্থ|হাসপাতাল|দোয়া|রক্ত|blood|hospital|sick|accident|ইন্না|মারা|fracture|surgery", re.I)


def emo(e):
    """Messenger drops U+FE0F on some reactions (bare ❤ renders as a black text heart)."""
    e = (e or "").replace("️", "")
    if re.fullmatch(r"[0-9#*]⃣", e):
        return e[0] + "️⃣"
    if len(e) == 1 and 0x2190 <= ord(e) <= 0x2BFF:
        return e + "️"
    return e


SECONDS = {emo(f"{d}⃣") for d in "2345"}

stats = json.load(open(os.path.join(A, "stats.json")))
lb = json.load(open(os.path.join(A, "label_boards.json")))
ppl = json.load(open(os.path.join(A, "people.json")))
people, acct2pid = ppl["people"], ppl["acct2pid"]
picks = json.load(open(os.path.join(ROOT, "data", "picks.json")))["picks"]
media_index = json.load(open(os.path.join(ROOT, "data", "media", "index.json")))
labels = {}
for f in sorted(glob.glob(os.path.join(A, "labels", "chunk_*.jsonl"))):
    for line in open(f):
        try:
            o = json.loads(line)
            labels[o["id"]] = o
        except Exception:
            pass
focus = {}
for f in sorted(glob.glob(os.path.join(A, "focus", "larp_*.jsonl"))):
    for line in open(f):
        try:
            o = json.loads(line)
        except Exception:
            continue
        if o.get("id"):
            focus[o["id"]] = o

with psycopg.connect(DB) as con:
    msgs = con.execute(
        "select message_id, ts, sender_id, coalesce(text,''), is_admin_message, is_unsent, reply_to_message_id, "
        "coalesce(edit_count,0), ts_ms from messages order by ts_ms").fetchall()
    rx = con.execute("select message_id, actor_id, reaction, ts_ms from reactions").fetchall()

P = lambda cid: acct2pid.get(cid, f"acct:{cid}")
name = lambda pid: people.get(pid, {}).get("display", pid)
by_id = {m[0]: m for m in msgs}
chat = [m for m in msgs if not m[4]]
loc = lambda ts: ts.astimezone(DHAKA)

videos = defaultdict(list)
for f in sorted(os.listdir(os.path.join(ROOT, "data", "media", "videos"))):
    videos[f.split("__")[0]].append(f)

# ---- media copying -------------------------------------------------------------------------------
os.makedirs(os.path.join(OUT, "data"), exist_ok=True)
os.makedirs(os.path.join(OUT, "media"), exist_ok=True)
used_media = set()


def dims(path, video=False):
    """Pixel size, so the site can reserve the space before the file loads (no jump when it arrives)."""
    try:
        if video:
            out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:stream_side_data=rotation",
                                  "-of", "json", path], capture_output=True, text=True, timeout=20).stdout
            st = json.loads(out)["streams"][0]
            w, h = st["width"], st["height"]
            if any(abs(int(d.get("rotation", 0))) == 90 for d in st.get("side_data_list", [])):
                w, h = h, w
            return w, h
        with Image.open(path) as im:
            return im.size
    except Exception:
        return None


# What ships is sized for the screen, not the original: pictures become WebP no larger than the site
# shows them (a full-screen photo on a 3x phone; avatars top out at 88 css px), and videos lose the
# audio track the site never plays and get their index up front so they can start before they finish.
PHOTO_MAX, AVATAR_MAX = 1280, 256


def fresh(src, dst):
    return os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src)


def ship_picture(src, dst, max_side, quality=80):
    """Write src to dst as WebP, scaled down to max_side; returns the shipped (w, h)."""
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)
        im.thumbnail((max_side, max_side), Image.LANCZOS)
        if not fresh(src, dst):
            alpha = "A" in im.getbands() or "transparency" in im.info
            im.convert("RGBA" if alpha else "RGB").save(dst, "WEBP", quality=quality, method=6)
        return im.size


def ship_video(src, dst):
    if not fresh(src, dst):
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "30",
                        "-vf", "scale='min(720,iw)':-2", "-pix_fmt", "yuv420p", "-movflags", "+faststart", dst],
                       check=True, timeout=600)
    return dims(dst, video=True)


def media_of(mid, kinds=("photo", "sticker")):
    out = []
    for x in media_index.get(mid, []):
        if x.get("kind") in kinds:
            name = os.path.splitext(x["file"])[0] + ".webp"
            w, h = ship_picture(os.path.join(ROOT, "data", "media", x["file"]), os.path.join(OUT, "media", name), PHOTO_MAX)
            out.append({"type": "sticker" if x["kind"] == "sticker" else "image", "src": "media/" + name, "w": w, "h": h})
            used_media.add(name)
    for f in videos.get(mid, []):
        o = {"type": "video", "src": "media/" + f}
        d = ship_video(os.path.join(ROOT, "data", "media", "videos", f), os.path.join(OUT, "media", f))
        if d:
            o["w"], o["h"] = d
        out.append(o)
        used_media.add(f)
    return out


rx_by_msg = defaultdict(list)
for mid, actor, r, tms in rx:
    rx_by_msg[mid].append((actor, emo(r), tms))


def react_summary(mid):
    c = Counter(r for _, r, _ in rx_by_msg.get(mid, []))
    return [[e, n] for e, n in c.most_common()]


def msg(mid, with_en=False):  # English glosses dropped from the site at the admin's request
    m = by_id.get(mid)
    if not m:
        return None
    out = {"id": mid, "who": name(P(m[2])), "pid": P(m[2]), "t": loc(m[1]).strftime("%d %b %Y, %H:%M"),
           "text": m[3], "reacts": react_summary(mid), "n": len(rx_by_msg.get(mid, [])), "media": media_of(mid)}
    if with_en and labels.get(mid, {}).get("en") and BN.search(m[3] or ""):
        out["en"] = labels[mid]["en"]
    if m[6] and m[6] in by_id:
        t = by_id[m[6]]
        out["reply"] = {"who": name(P(t[2])), "text": (t[3] or "")[:140]}
    return out


# ---- group story ---------------------------------------------------------------------------------
G = stats["group"]
tot = G["totals"]
group = {
    "totals": tot,
    "months": G["months"], "hours": G["hours"], "weekdays": G["weekdays"],
    "days_active": len({loc(m[1]).date() for m in chat}),
}
emoji_total = Counter(r for _, r, _ in sum(rx_by_msg.values(), []))
group["top_emoji"] = emoji_total.most_common(8)
# ownership: who gives the biggest share of each common reaction
given_by = defaultdict(Counter)
for mid, actor, r, tms in rx:
    given_by[emo(r)][P(actor)] += 1
owners = []
for e, total in emoji_total.most_common():
    if total < 20:
        continue
    pid, n = given_by[e].most_common(1)[0]
    owners.append({"emoji": e, "pid": pid, "name": name(pid), "share": round(n / total, 3), "count": n, "total": total})
owners.sort(key=lambda o: -o["share"])
OWNER_DROP = {"💙"}  # Mom's second row, removed at the admin's request
group["emoji_owners"] = [o for o in owners[:6] if o["emoji"] not in OWNER_DROP]

# busiest days
day_msgs = defaultdict(list)
for m in chat:
    day_msgs[loc(m[1]).strftime("%Y-%m-%d")].append(m)
busiest = sorted(day_msgs.items(), key=lambda kv: -len(kv[1]))[:3]
group["busiest_days"] = []
for d, ms in busiest:
    who = Counter(name(P(m[2])) for m in ms)
    # standalone messages only: a reply needs the thread above it to make sense
    top = sorted((m for m in ms if m[3] and not m[6] and not BUMP.search(m[3])), key=lambda m: -len(rx_by_msg.get(m[0], [])))[:2]
    group["busiest_days"].append({"day": d, "messages": len(ms), "people": len(who), "leaders": [w for w, _ in who.most_common(3)],
                                  "top": [msg(m[0]) for m in top]})

# 2️⃣ seconding (Gemini #13)
sec = Counter()
sec_msg = Counter()
for mid, actor, r, tms in rx:
    if emo(r) in SECONDS:
        m = by_id.get(mid)
        if m and P(m[2]) == P(actor):
            continue
        sec[P(actor)] += 1
        sec_msg[mid] += 1
best_sec = [mid for mid, _ in sec_msg.most_common(12) if by_id[mid][3] and not BUMP.search(by_id[mid][3])]
group["seconding"] = {"total": sum(sec.values()), "rows": [{"pid": p, "name": name(p), "value": v} for p, v in sec.most_common(5)],
                      "example": msg(best_sec[0]) if best_sec else None}

# top images & videos by reactions
MEDIA_DROP = {"mid.$gACEpeaNbyYOmgoqqxGgUUUuRMoog"}  # Raiyan's video, removed at the admin's request
media_msgs = [m for m in chat if (any(x.get("kind") == "photo" for x in media_index.get(m[0], [])) or m[0] in videos) and not m[5] and m[0] not in MEDIA_DROP]
media_msgs.sort(key=lambda m: -len(rx_by_msg.get(m[0], [])))
group["top_media"] = [msg(m[0]) for m in media_msgs[:8]]

# Photos the admin added that were never posted in the chat (data/media/extra/). The site mixes them
# into the gallery at random spots on each visit.
EXTRA_MEDIA = ["feast-feeding.jpg", "feast-plate.jpg", "feast-corridor.jpg"]
group["extra_media"] = []
for i, f in enumerate(EXTRA_MEDIA):
    name_ = "extra-" + os.path.splitext(f)[0] + ".webp"
    w, h = ship_picture(os.path.join(ROOT, "data", "media", "extra", f), os.path.join(OUT, "media", name_), PHOTO_MAX)
    used_media.add(name_)
    post = {"id": f"extra-{i}", "who": "SEC A", "pid": "", "t": "2026", "text": "", "reacts": [], "n": 0,
            "media": [{"type": "image", "src": "media/" + name_, "w": w, "h": h}]}
    group["extra_media"].append(post)

# images that started conversations (not the most-reacted ones): ranked by replies and by how many
# messages followed within 15 minutes, then hand-picked (no routines, exam papers or profiles)
# the funniest memes of the year, picked by eye from every photo the chat posted (top 6 excluded;
# Mr Bean dropped at the admin's request)
VITAL_MEDIA = ["mid.$gACEpeaNbyYOiDUpiK2b3AUUrHkK4", "mid.$gACEpeaNbyYOkEJEddmd30vFfwheb", "mid.$gACEpeaNbyYOiDVv9Emb3Bar85WRY", "mid.$gACEpeaNbyYOiDV1ormb3BgY2Y2lu", "mid.$gACEpeaNbyYOl37q2hGfrnVpFM2rN", "mid.$gACEpeaNbyYOnLmc_mGg_SHysFnQu", "mid.$gACEpeaNbyYOnPKxJhGhC2b6kA2uh", "mid.$gACEpeaNbyYOjrZYn-WdfFDcWrQE8", "mid.$gACEpeaNbyYOjIkia-mc8QNPpSyT9"]
reply_count = Counter(m[6] for m in chat if m[6])
group["vital_media"] = []
for mid in VITAL_MEDIA:
    m = by_id[mid]
    o = msg(mid)
    o["replies"] = reply_count[mid]
    o["after"] = sum(1 for x in chat if m[8] < x[8] <= m[8] + 15 * 60 * 1000)
    group["vital_media"].append(o)

# Student of the Year wave (Gemini #29): 21 Jul 17:41-18:02, the copy-paste wave, played as a chat
# stream that stops just before Maisum turns up. His reply gets its own slide (wave_end).
WAVE_STREAM = ["HraeHfhY", "HtzT-orz", "Hx81irQk", "HzLKODew", "Hz-Kr1Vv", "H1NMEjTo", "H315cCXJ",
               "H5umuIqB", "IMkFzaCz", "IPRoMntE", "I5-4Jozp"]
WAVE_END = "JAYyV8Ib"


# routine saga: the department kept changing the class routine and Aabir redrew it every time.
# The department site only keeps the latest PDF, so the versions are counted from Aabir's posts.
def by_suffix(suf):
    return next(m[0] for m in chat if m[0].endswith(suf))


ROUTINE_VERSIONS = ["2026-06-21", "2026-07-05", "2026-07-14", "2026-07-24", "2026-08-22",
                    "2026-08-28", "2026-09-05", "2026-09-18", "2026-11-19", "2026-11-27"]
# (text message, optional media message posted alongside it). No routine images: the meme and the video only.
ROUTINE_STREAM = [("e2XGJUbN5l", None), ("e24d8OR8Zq", None), ("e2-uwORfyr", None), ("e2-15WCfLJ", None),
                  ("fYJ0_yEmG5", None), ("fkyx1duUMI", None), ("fwLSGLKSEB", "fwLSPs25eH"),
                  ("gcimke-wPk", "gcikQBcHgm"), ("gcoAiLBXDq", None)]
# NEON's Jarvis reply and the last four (27 Nov to 5 Dec) removed at the admin's request
stream = []
NEON = "2303034"
for t, md in ROUTINE_STREAM:
    o = msg(by_suffix(t))
    o.pop("reply", None)
    if md:
        o["media"] = media_of(by_suffix(md))
    if t == "gcimke-wPk":
        # The admin wants the "AABIR, update the routine" meme to come from NEON: NEON posts it,
        # then Aabir answers with the rest of his message (minus "posting this before NEON does").
        neon = {**o, "id": o["id"] + "-neon", "who": name(NEON), "pid": NEON, "text": ""}
        o = {**o, "text": o["text"].split("NEON does. ", 1)[-1], "media": [], "reacts": [], "n": 0}
        stream.append(neon)
    stream.append(o)
# The ending: Aabir delivers the latest routine (27 Nov), captioned "here you go" at the admin's request.
o = msg(by_suffix("iG8_i8ovB3"))
o["text"] = "here you go"
o["media"] = o["media"][:1]
stream.append(o)
hero = [msg(by_suffix(x)) for x in ("gbL_Q-Zavi", "gRpcJy68em")]
for o in hero:
    o.pop("reply", None)
# The headline count is the admin's (21). The versions above are only the ones Aabir posted from
# 21 Jun, which is fewer, so the slide no longer prints "N versions since <date>".
ROUTINE_CHANGES = 21
group["routine"] = {"versions": ROUTINE_VERSIONS, "changes": ROUTINE_CHANGES,
                    "hero": "2303004", "hero_msgs": hero, "stream": stream}
wave = []
for t in WAVE_STREAM:
    o = msg(by_suffix(t))
    o.pop("reply", None)
    wave.append(o)
group["wave"] = wave
group["wave_end"] = msg(by_suffix(WAVE_END))

# larp hall of fame: the admin kept four of the earlier cards (Arafat's iftar date, his Eid salami,
# Siam's "khatay likha ache", NEON's royal plea) and asked for more like them: people posing, flexing
# and promising big, no genuine messages. The iftar one must be on top of the deck, so it goes
# first; the rest follow in date order.
LARP_TOP = "IO0QUR-x"
# cards 4, 5 and 7 (the weekly activities list, "amake je pabe", "next CG 4.00") cut at the admin's request
LARP_IDS = ["Rt_aiK7v", "tDL02_bu", "TNDwOrlH", "8TulwIHZ", "ySX9cBNb", "_R5d58zO", "6P6Xcrf2"]
# Arafat wrote most of them, so date order bunched his cards at the top: after the iftar card, alternate
# someone else's card with one of the top card's author's (each side in date order).
_rest = sorted((by_suffix(x) for x in LARP_IDS), key=lambda i: by_id[i][8])
_top = by_suffix(LARP_TOP)
_same = [i for i in _rest if by_id[i][2] == by_id[_top][2]]
_other = [i for i in _rest if by_id[i][2] != by_id[_top][2]]
larp_ids = [_top]
while _same or _other:
    larp_ids += _other[:1] + _same[:1]
    _same, _other = _same[1:], _other[1:]
group["larp"] = []
for mid in larp_ids:
    o = msg(mid)
    if mid in focus:
        o["why"] = focus[mid].get("why")
    group["larp"].append(o)

# quotes for "Who said this?"
QUOTES = ["verilog ki sheta janina", "১০৫০০ টা মেসেজ", "সিটি ২০ তুলে"]
top_posters = [p for p, _ in Counter(P(m[2]) for m in chat).most_common(12)]
group["quiz"] = []
for i, q in enumerate(QUOTES):
    m = next(m for m in chat if q in (m[3] or ""))
    right = P(m[2])
    others = [p for p in top_posters if p != right]
    wrong = [others[(i * 3 + k * 2) % len(others)] for k in range(3)]
    opts = [right] + wrong
    k = (i * 2 + 1) % 4
    opts = wrong[:k] + [right] + wrong[k:]
    group["quiz"].append({"quote": msg(m[0]), "options": [{"pid": p, "name": name(p)} for p in opts], "answer": right})

# ---- awards ----------------------------------------------------------------------------------------
EXCLUDE_HELPER = {"2303026", "2303057"}  # Brinto, Raja (CRs) left out at the admin's request
AWARDS = [  # (source, key, title, line, unit)
    ("stat", "yapper", "Chief Yapper", "Sent the most messages in the chat all year.", "messages"),
    ("stat", "reply_guy", "Reply Guy", "Hit the reply button more than anyone else.", "replies"),
    ("stat", "laugh_factory", "Class Clown", "Collected the most 😆 reactions all year.", "laughs"),
    ("label", "larper", "Top Larper", "Made the boldest claims with the least evidence.", "larp points"),
    ("label", "helper", "Top Helper", "Answered the most questions and shared the useful stuff.", "help points"),
    ("label", "help_seeker", "Bhai Ektu Jodi", "Asked the chat for help more than anyone else.", "asks"),
    # @everyone Abuser, Exam Panic Button, Edit-er Raja, Night Owl, Professional Reactor and Lightning Reactor removed at the admin's request
    ("stat", "silent_supporter", "Silent Supporter", "Barely typed a word, still reacted to everything.", "reactions per message"),
    ("label", "complainer", "Professional Complainer", "Filed the most complaints and rants all year.", "complaints"),
    ("stat", "unsend_king", "Unsend Speedrunner", "Unsent the most messages in the group.", "unsends"),
    ("stat", "ghost", "The Ghost", "In the group all year, zero messages sent.", "messages"),
]
awards = []
for src, key, title, line, unit in AWARDS:
    b = (stats["boards"] if src == "stat" else lb["boards"])[key]
    rows = [r for r in b["rows"] if not (key == "helper" and r["pid"] in EXCLUDE_HELPER)][:3]
    out_rows = []
    for r in rows:
        v = r["value"]
        if isinstance(v, float):
            v = round(v, 1)
        out_rows.append({"pid": r["pid"], "name": r["name"], "value": v})
    ev = None
    for i in (rows[0].get("evidence") or []):
        if by_id.get(i) and by_id[i][3]:
            ev = msg(i)
            break
    awards.append({"key": key, "title": title, "line": line, "unit": unit, "rows": out_rows, "example": ev})
# 2️⃣ Bolte Ostad removed at the admin's request

# ---- personal cards --------------------------------------------------------------------------------
pm = defaultdict(list)
for m in chat:
    pm[P(m[2])].append(m)
recv = defaultdict(Counter)       # pid → emoji counts received
given = defaultdict(Counter)      # pid → emoji counts given
fans = defaultdict(Counter)       # author → reactor counts
delays = defaultdict(list)
for mid, actor, r, tms in rx:
    a = P(actor)
    given[a][emo(r)] += 1
    m = by_id.get(mid)
    if not m:
        continue
    au = P(m[2])
    recv[au][emo(r)] += 1
    if au != a:
        fans[au][a] += 1
        if tms:
            d = (tms - m[8]) / 1000
            if 0 <= d < 86400:
                delays[a].append(d)
replies = Counter()
for m in chat:
    if m[6] and m[6] in by_id:
        a, b = P(m[2]), P(by_id[m[6]][2])
        if a != b:
            replies[(a, b)] += 1

all_awards = {}
for src, key, title, *_ in AWARDS:
    pass
for a in awards:
    for i, r in enumerate(a["rows"]):
        all_awards.setdefault(r["pid"], []).append({"title": a["title"], "place": i + 1})

rolls = sorted(p for p in people if p.startswith("2303"))
rank_msgs = {p: i + 1 for i, p in enumerate(sorted(rolls, key=lambda p: -len(pm.get(p, []))))}
cards = {}
feat = {}
for pid in rolls:
    ms = pm.get(pid, [])
    texts = [m for m in ms if m[3] and not m[5] and not BUMP.search(m[3])]
    n = len(ms)
    lab = [labels[m[0]] for m in texts if m[0] in labels]
    hours = Counter(loc(m[1]).hour for m in ms)
    months = Counter(loc(m[1]).month for m in ms)
    days = {loc(m[1]).date() for m in ms}
    rsum = sum(recv[pid].values())
    gsum = sum(given[pid].values())
    # Bangers skip support/drama messages (illness, condolences, fights) so cards stay light.
    light = [m for m in texts if labels.get(m[0], {}).get("kind") not in SENSITIVE_KINDS and not HEALTH.search(m[3])]
    banger = max(light, key=lambda m: len(rx_by_msg.get(m[0], [])), default=None)
    top3 = sorted(light, key=lambda m: -len(rx_by_msg.get(m[0], [])))[:3]
    fan = fans[pid].most_common(1)
    mutual = sorted(((min(replies[(pid, q)], replies[(q, pid)]), replies[(pid, q)] + replies[(q, pid)], q) for q in rolls if q != pid), reverse=True)
    bestie = mutual[0] if mutual and mutual[0][0] > 0 else None
    sig = given[pid].most_common(1)
    bn = sum(1 for m in texts if BN.search(m[3]))
    rate = lambda k: round(sum(1 for l in lab if l.get(k)) / len(lab), 3) if lab else 0
    c = {
        "pid": pid, "roll": pid, "name": name(pid), "cr": people[pid].get("cr", False),
        "messages": n, "rank": rank_msgs[pid], "of": len(rolls), "active_days": len(days),
        "peak_hour": hours.most_common(1)[0][0] if hours else None,
        "best_month": months.most_common(1)[0][0] if months else None,
        "months": [months.get(i, 0) for i in range(1, 13)],
        "reactions_received": rsum, "reactions_given": gsum,
        "top_received": recv[pid].most_common(3),
        "signature": {"emoji": sig[0][0], "share": round(sig[0][1] / gsum, 3)} if sig else None,
        "banger": msg(banger[0]) if banger and rx_by_msg.get(banger[0]) else None,
        "top_messages": [msg(m[0]) for m in top3 if rx_by_msg.get(m[0])],
        "fan": {"name": name(fan[0][0]), "count": fan[0][1]} if fan else None,
        "bestie": {"name": name(bestie[2]), "to": replies[(pid, bestie[2])], "from": replies[(bestie[2], pid)]} if bestie else None,
        "reaction_speed": round(statistics.median(delays[pid]), 1) if len(delays[pid]) >= 10 else None,
        "bangla_share": round(bn / len(texts), 3) if texts else None,
        "stealth": {"unsent": sum(1 for m in ms if m[5]), "edited": sum(1 for m in ms if m[7]),
                    "bumps": sum(1 for m in ms if BUMP.search(m[3] or "")),
                    "everyone": sum(1 for m in texts if "@everyone" in m[3])},
        "vibe": {"funny": rate("funny"), "helpful": rate("helpful"), "savage": rate("savage"), "wholesome": rate("wholesome")},
        "larp": sum(1 for m in texts if (focus.get(m[0]) or {}).get("larp")),
        "awards": all_awards.get(pid, []),
        "seconds": sec.get(pid, 0),
        "night_share": round(sum(v for h, v in hours.items() if h < 5) / n, 3) if n else 0,
        "laughs": sum(v for e, v in recv[pid].items() if e in LAUGHS),
    }
    cards[pid] = c
    if n >= 30:
        hv = [hours.get(h, 0) / n for h in range(24)]
        ev = [given[pid].get(e, 0) / max(gsum, 1) for e, _ in emoji_total.most_common(10)]
        feat[pid] = hv + ev + [c["bangla_share"] or 0, c["vibe"]["funny"], c["vibe"]["helpful"]]

# chat twin / opposite (Gemini #47): cosine similarity of hour rhythm, emoji palette and style
def cos(a, b):
    na, nb = math.sqrt(sum(x * x for x in a)), math.sqrt(sum(x * x for x in b))
    return sum(x * y for x, y in zip(a, b)) / (na * nb) if na and nb else 0
for pid, f in feat.items():
    sims = sorted(((cos(f, g), q) for q, g in feat.items() if q != pid), reverse=True)
    cards[pid]["twin"] = {"name": name(sims[0][1]), "match": round(sims[0][0] * 100)}
    cards[pid]["opposite"] = {"name": name(sims[-1][1]), "match": round(sims[-1][0] * 100)}

# ---- archetypes (Gemini #51) -------------------------------------------------------------------------
ARCH = {
    "comedian": ("The Hall-Room Comedian", "Hasi-r factory", "The chat laughs when you type."),
    "hype": ("The Shadow Hype Squad", "Chup-chap supporter", "Few words, many reactions, very fast thumbs."),
    "cr": ("The Unofficial CR", "Badge chara CR", "Announcements, @everyone and answers. The section runs on you."),
    "seconder": ("The Motion Seconder", "\"2️⃣\" bolte ostad", "Never the first to complain, always the first to agree."),
    "night": ("The Midnight Scholar", "Raat jaga pakhi", "Your best work happens after midnight."),
    "destroyer": ("The Evidence Destroyer", "Proman lop", "Edit, unsend, repeat. No receipts survive."),
    "avro": ("The Avro Purist", "Bangla-r rokkhok", "Proper Bangla script, every single time."),
    "talker": ("The Main Character", "Group-er nayok", "The chat moves when you move."),
    "zen": ("The Zen Observer", "Nirob dorshok", "Quiet all year, but you saw everything."),
}
scores = defaultdict(dict)
for pid, c in cards.items():
    n = c["messages"]
    if n < 15:
        continue
    s = scores[pid]
    s["comedian"] = c["laughs"] / n
    s["hype"] = c["reactions_given"] / n
    s["cr"] = (c["stealth"]["everyone"] + 3 * c["vibe"]["helpful"] * n) / n
    s["seconder"] = (c["seconds"] + c["stealth"]["bumps"]) / max(n, 1)
    s["night"] = c["night_share"]
    s["destroyer"] = (c["stealth"]["unsent"] + c["stealth"]["edited"]) / n
    s["avro"] = c["bangla_share"] or 0
    s["talker"] = n
for k in ARCH:
    if k == "zen":
        continue
    vals = [s[k] for s in scores.values()]
    mu, sd = statistics.mean(vals), statistics.pstdev(vals) or 1
    for s in scores.values():
        s[k] = (s[k] - mu) / sd
for pid, c in cards.items():
    k = max(scores[pid], key=scores[pid].get) if pid in scores else "zen"
    t, bn_name, line = ARCH[k]
    if k == "cr" and c["cr"]:
        t, bn_name, line = "The Real CR", "Asol CR", "Announcements, @everyone and answers. The section runs on you."
    c["archetype"] = {"key": k, "title": t, "bangla": bn_name, "line": line}

# Hand-picked taglines and lines (analysis/member-taglines.md, written by the user). The tagline is the one name on
# the sticker (it replaces the computed title and its small Bangla line); an empty one keeps the computed
# title. An empty Line hides it on the site.
TITLES_MD = os.path.join(ROOT, "analysis", "member-taglines.md")
if os.path.exists(TITLES_MD):
    cols = None
    for row in open(TITLES_MD, encoding="utf-8"):
        if not row.startswith("|"):
            continue
        cells = [x.strip() for x in row.strip().strip("|").split("|")]
        if cols is None:
            cols = [x.lower() for x in cells]
            continue
        r = dict(zip(cols, cells))
        a = cards.get(r.get("roll", ""), {}).get("archetype")
        if a is None:
            continue
        if r.get("tagline"):
            a["title"], a["bangla"] = r["tagline"], ""
        if "line" in r:
            a["line"] = r["line"]

# The Ghost: fewest messages, then fewest reactions given, from the same counts the cards use
for a in awards:
    if a["key"] == "ghost":
        q = sorted(cards.values(), key=lambda c: (c["messages"], c["reactions_given"], c["name"]))[:3]
        a["rows"] = [{"pid": c["pid"], "name": c["name"], "value": c["messages"]} for c in q]
        a["line"] = "In the group all year. Said nothing."
        for c in cards.values():
            c["awards"] = [x for x in c["awards"] if x["title"] != "The Ghost"]
        for i, c in enumerate(q):
            c["awards"].append({"title": "The Ghost", "place": i + 1})
group["daily"] = {d: len(ms) for d, ms in sorted(day_msgs.items()) if d >= "2026-01-01"}

# profile photos (extractor/download_avatars.py), keyed by pid; a missing key means no photo
avatars = {}
os.makedirs(os.path.join(OUT, "media", "avatars"), exist_ok=True)
for f in glob.glob(os.path.join(ROOT, "data", "media", "avatars", "*")):
    cid = os.path.splitext(os.path.basename(f))[0]
    pid = P(cid)
    if pid.startswith("acct:"):
        continue
    ship_picture(f, os.path.join(OUT, "media", "avatars", pid + ".webp"), AVATAR_MAX, quality=82)
    avatars[pid] = f"media/avatars/{pid}.webp"

site = {"title": "SEC A Wrapped 2026", "group_name": "RUET CSE 23 (SEC A)", "group": group, "awards": awards, "people": cards,
        "avatars": avatars, "range": "1 Jan to 5 Dec 2026"}

# ---- write ---------------------------------------------------------------------------------------
# site/public/media is committed for GitHub Pages: drop anything the site no longer points at
# (some media is trimmed after media_of() runs, so read the paths off the final site object)
keep = set(re.findall(r'"(media/[^"]+)"', json.dumps(site, ensure_ascii=False)))
for d in ("media", "media/avatars"):
    for f in os.listdir(os.path.join(OUT, d)):
        if os.path.isfile(os.path.join(OUT, d, f)) and f"{d}/{f}" not in keep:
            os.remove(os.path.join(OUT, d, f))
json.dump(site, open(os.path.join(OUT, "data", "site.json"), "w"), ensure_ascii=False)
print(json.dumps({"people": len(cards), "media": len(used_media), "awards": len(awards),
                  "archetypes": Counter(c["archetype"]["key"] for c in cards.values()),
                  "kb": os.path.getsize(os.path.join(OUT, "data", "site.json")) // 1024}, ensure_ascii=False))
