# /// script
# requires-python = ">=3.12"
# dependencies = ["psycopg[binary]>=3.2"]
# ///
# Download image attachments to data/media/<message_id>__<attachment_fbid>.<ext> and write data/media/index.json.
# Re-runnable: skips files that already exist. Usage: uv run extractor/download_media.py .
# fbcdn URLs are signed and expire; run right after decode.py. Skips videos (attachment_type 4).
import json, os, subprocess, sys, time
import psycopg

root = sys.argv[1]
out = os.path.join(root, "data", "media")
os.makedirs(out, exist_ok=True)
EXT = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}

with psycopg.connect("postgresql://wrapped:wrapped@127.0.0.1:5544/wrapped") as con:
    rows = con.execute("""
      select message_id, attachment_fbid, kind, attachment_type, mime, preview_url
      from attachments
      where preview_url is not null and mime like 'image/%%'
        and not (kind = 'insertBlobAttachment' and attachment_type = 4)   -- video thumbnails
      order by (kind <> 'insertBlobAttachment'), kind desc, message_id""").fetchall()

index, seen, stats = {}, set(), {"ok": 0, "skipped_existing": 0, "dup_url": 0, "failed": []}
for mid, fbid, kind, atype, mime, url in rows:
    if (mid, url) in seen:
        stats["dup_url"] += 1
        continue
    seen.add((mid, url))
    name = f"{mid}__{fbid}{'_item' if kind == 'insertAttachmentItem' else ''}.{EXT.get(mime, 'img')}"
    path = os.path.join(out, name)
    entry = {"file": name, "fbid": fbid,
             "kind": {"insertBlobAttachment": "photo", "insertStickerAttachment": "sticker"}.get(kind, "link_preview"),
             "attachment_type": atype, "mime": mime}
    avif = path.rsplit(".", 1)[0] + ".avif"
    if os.path.exists(avif):
        path, entry["file"], entry["mime_actual"] = avif, os.path.basename(avif), "image/avif"
    if os.path.exists(path) and os.path.getsize(path) > 0:
        stats["skipped_existing"] += 1
        index.setdefault(mid, []).append(entry)
        continue
    r = subprocess.run(["curl", "-sS", "-L", "--max-time", "60", "-o", path, "-w", "%{http_code} %{content_type}", url],
                       capture_output=True, text=True)
    code, _, ctype = r.stdout.partition(" ")
    if r.returncode == 0 and code == "200" and ctype.startswith("image/") and os.path.getsize(path) > 0:
        stats["ok"] += 1
        if open(path, "rb").read(12)[4:12] == b"ftypavif":  # CDN sometimes serves AVIF for image/jpeg
            nf = path.rsplit(".", 1)[0] + ".avif"
            os.rename(path, nf)
            entry["file"], entry["mime_actual"] = os.path.basename(nf), "image/avif"
        index.setdefault(mid, []).append(entry)
    else:
        if os.path.exists(path):
            os.remove(path)
        stats["failed"].append({"message_id": mid, "fbid": fbid, "kind": kind, "http": r.stdout, "err": r.stderr[:200]})
    time.sleep(0.3)

json.dump(index, open(os.path.join(out, "index.json"), "w"), indent=1)
print(json.dumps({**stats, "failed_n": len(stats["failed"]), "failed": stats["failed"][:10], "messages": len(index),
                  "files": sum(len(v) for v in index.values())}, indent=1))
