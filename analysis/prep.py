# /// script
# requires-python = ">=3.12"
# dependencies = ["psycopg[binary]>=3.2"]
# ///
"""Build analysis inputs from Postgres.

- data/analysis/timeline.jsonl  : every message in order, compact, names resolved, Dhaka local time
- data/analysis/chunks/chunk_NN.jsonl : the text messages split for LLM labelling (with reply context)
"""
import json
import os
from datetime import timedelta, timezone

import psycopg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = "postgresql://wrapped:wrapped@127.0.0.1:5544/wrapped"
DHAKA = timezone(timedelta(hours=6))
N_CHUNKS = 8

out = os.path.join(ROOT, "data", "analysis")
os.makedirs(os.path.join(out, "chunks"), exist_ok=True)

with psycopg.connect(DB) as con:
    names = {cid: (nick or name or cid) for cid, nick, name in con.execute("select contact_id, nickname, name from members")}
    rx = {}
    for mid, actor, r in con.execute("select message_id, actor_id, reaction from reactions"):
        rx.setdefault(mid, []).append(r)
    atts = {}
    for mid, kind, atype in con.execute("select message_id, kind, attachment_type from attachments"):
        atts.setdefault(mid, []).append(kind.replace("insert", "").replace("Attachment", "").lower() or "att")
    rows = con.execute(
        "select message_id, ts, sender_id, text, is_admin_message, is_unsent, reply_to_message_id, reply_to_user_id from messages order by ts_ms"
    ).fetchall()

by_id = {r[0]: r for r in rows}
timeline = []
for mid, ts, sender, text, admin, unsent, reply_to, reply_user in rows:
    rec = {
        "id": mid,
        "t": ts.astimezone(DHAKA).strftime("%Y-%m-%d %H:%M"),
        "who": names.get(sender, sender),
        "text": text,
    }
    if admin:
        rec["admin_event"] = True
    if unsent:
        rec["unsent"] = True
    if reply_to:
        tgt = by_id.get(reply_to)
        rec["reply_to_who"] = names.get(reply_user, reply_user)
        rec["reply_to_text"] = (tgt[3] or "")[:140] if tgt else None
        rec["reply_to_id"] = reply_to
    if mid in rx:
        rec["reacts"] = "".join(rx[mid])
    if mid in atts:
        rec["media"] = atts[mid]
    timeline.append(rec)

with open(os.path.join(out, "timeline.jsonl"), "w") as f:
    for r in timeline:
        f.write(json.dumps(r, ensure_ascii=False) + "\n")

# Labelling chunks: keep all non-admin messages with text (context of neighbours is in order).
lab = [r for r in timeline if r.get("text") and not r.get("admin_event") and not r.get("unsent")]
size = -(-len(lab) // N_CHUNKS)
for k in range(N_CHUNKS):
    part = lab[k * size:(k + 1) * size]
    with open(os.path.join(out, "chunks", f"chunk_{k + 1:02d}.jsonl"), "w") as f:
        for r in part:
            f.write(json.dumps({kk: r[kk] for kk in ("id", "t", "who", "text", "reply_to_who", "reply_to_text", "reacts", "media") if kk in r}, ensure_ascii=False) + "\n")
print(json.dumps({"timeline": len(timeline), "labelled_input": len(lab), "chunk_size": size}))
