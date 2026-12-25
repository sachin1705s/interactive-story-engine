#!/usr/bin/env python3
"""The ad's player and its live ending, on one small server.

    python3 ad/server.py            http://localhost:4470
    AD_LIVE=off python3 ad/server.py    never generates; the backup ending always plays

The keys stay here; the page never sees them. The page posts the viewer's name and
top as soon as the top is picked (the ending is framed waist up, so nothing else
matters), and the ending is made while the rest of the ad plays. If it is not ready
when the reveal ends, or the name is refused, the page plays the backup ending.
"""
import hashlib, json, os, re, threading, time, unicodedata
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import lib as L, brief as b

PORT = int(os.environ.get("PORT", 4470))
LIVE_ON = os.environ.get("AD_LIVE", "on") != "off"
MAX_PER_DAY = int(os.environ.get("AD_LIVE_MAX_PER_DAY", 150))  # a spend guard: about $0.24 each
HERE = os.path.dirname(os.path.abspath(__file__))
TOPS = {k for k, *_ in b.TOPS}
jobs, lock = {}, threading.Lock()
USAGE = L.path("live", "usage.jsonl")
LEET = str.maketrans("013457@$!", "oieastasi")


def clean_name(raw):
    """The name as the actor will say it, or None when she should not say it."""
    name = " ".join(unicodedata.normalize("NFC", str(raw)).split())[:24]
    # Latin letters only (accents allowed): the line is spoken in English by a model that reads Latin script.
    if not name or len(name) < 2 or not re.fullmatch(r"[A-Za-zÀ-ÖØ-öø-ÿĀ-ž' \-]+", name):
        return None
    flat = re.sub(r"[^a-z]", "", unicodedata.normalize("NFKD", name.lower()).encode("ascii", "ignore").decode().translate(LEET))
    words = set(re.split(r"[ '\-]+", name.lower()))
    for bad in b.BLOCKED:
        if bad in words or (len(bad) >= 5 and bad in flat):
            return None
    return name[:1].upper() + name[1:]


def usage(row):
    with lock, open(USAGE, "a") as f:
        f.write(json.dumps(dict(at=time.strftime("%Y-%m-%d %H:%M:%S"), **row), ensure_ascii=False) + "\n")


def made_today():
    if not os.path.exists(USAGE):
        return 0
    day = time.strftime("%Y-%m-%d")
    return sum(1 for line in open(USAGE) if day in line and '"made"' in line)


def reserve_with_impersonas(job):
    """NOT CONNECTED. The licensed version reserves the actor's usage here before generating."""


def report_to_impersonas(job):
    """NOT CONNECTED. The licensed version reports seconds generated here. usage.jsonl holds the same numbers."""


def make_ending(job):
    t0 = time.time()
    out = L.path("live", job["id"] + ".mp4")
    try:
        reserve_with_impersonas(job)
        frame = L.path("frames", "end-" + job["top"] + ".png")
        body = dict(model="MiniMax-H3", task_type="I2V", prompt=L.ending_prompt(b.ENDING.format(name=job["name"])), src_image_urls=[L.uploaded(frame)],
                    enhance_prompt=False, video_config=dict(duration_secs=L.ENDING_SECS, height=768, aspect_ratio="9:16"))
        task = L.m.call("POST", "/generate", body, tries=1)["task_id"]
        while True:
            s = L.m.status(task)
            if s["status"] in ("COMPLETED", "FAILED"):
                break
            if time.time() - t0 > 90:
                raise RuntimeError("took over 90 seconds")
            time.sleep(0.6)
        if s["status"] != "COMPLETED":
            raise RuntimeError(s.get("error_msg") or "failed")
        t1 = time.time()
        raw = L.path("live", job["id"] + ".raw.mp4")
        L.m.fetch(task, raw)
        t2 = time.time()
        L.finish(raw, out + ".tmp.mp4")
        os.replace(out + ".tmp.mp4", out)
        os.remove(raw)
        job.update(status="ready", secs=round(time.time() - t0, 1))
        usage(dict(event="made", id=job["id"], name=job["name"], top=job["top"], task=task, generate=round(t1 - t0, 1), download=round(t2 - t1, 1),
                   voice_and_encode=round(time.time() - t2, 1), total=job["secs"], video_secs=round(L.seconds(out), 2), cost=L.m.cost(task)))
        report_to_impersonas(job)
    except Exception as e:
        job.update(status="failed", error=str(e)[:300])
        usage(dict(event="failed", id=job["id"], name=job["name"], top=job["top"], error=job["error"], after=round(time.time() - t0, 1)))


def start(name, top):
    if top not in TOPS:
        return dict(status="backup", why="unknown top")
    name = clean_name(name)
    if not name:
        return dict(status="backup", why="name not said")
    jid = hashlib.sha1(f"{name.lower()}|{top}|{b.ENDING}".encode()).hexdigest()[:16]
    with lock:
        job = jobs.get(jid)
        if job and job["status"] != "failed":
            return dict(id=jid, status=job["status"], name=name)
        if os.path.exists(L.path("live", jid + ".mp4")):  # the same name and top were made before
            jobs[jid] = dict(id=jid, name=name, top=top, status="ready")
            return dict(id=jid, status="ready", name=name)
        if not LIVE_ON:
            return dict(status="backup", why="live is off", name=name)
        if made_today() >= MAX_PER_DAY:
            return dict(status="backup", why="daily limit", name=name)
        job = jobs[jid] = dict(id=jid, name=name, top=top, status="pending")
    threading.Thread(target=make_ending, args=(job,), daemon=True).start()
    return dict(id=jid, status="pending", name=name)


TYPES = {".html": "text/html; charset=utf-8", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png", ".mp4": "video/mp4", ".mp3": "audio/mpeg"}


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def send_json(self, obj, code=200):
        raw = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def send_file(self, path, cache=True):
        if not os.path.isfile(path):
            return self.send_json(dict(error="not found"), 404)
        size = os.path.getsize(path)
        lo, hi = 0, size - 1
        m = re.match(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))  # phones ask for video in ranges
        if m and (m.group(1) or m.group(2)):
            if m.group(1):
                lo, hi = int(m.group(1)), min(int(m.group(2)) if m.group(2) else size - 1, size - 1)
            else:
                lo = max(0, size - int(m.group(2)))
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {lo}-{hi}/{size}")
        else:
            self.send_response(200)
        self.send_header("Content-Type", TYPES.get(os.path.splitext(path)[1], "application/octet-stream"))
        self.send_header("Content-Length", str(hi - lo + 1))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "public, max-age=3600" if cache else "no-store")
        self.end_headers()
        with open(path, "rb") as f:
            f.seek(lo)
            left = hi - lo + 1
            try:
                while left > 0:
                    chunk = f.read(min(1 << 16, left))
                    self.wfile.write(chunk)
                    left -= len(chunk)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def do_GET(self):
        p = self.path.split("?")[0]
        if p == "/":
            return self.send_file(os.path.join(HERE, "player", "index.html"), cache=False)
        if p.startswith("/api/ending/"):
            job = jobs.get(p.rsplit("/", 1)[1])
            return self.send_json(dict(status=job["status"]) if job else dict(status="failed"))
        m = re.fullmatch(r"/media/(clips|live)/([\w+\-]+\.mp4)", p) or re.fullmatch(r"/media/(items|outfits|posters)/([\w+\-]+\.jpg)", p)
        if m:
            base = L.path(m.group(1), "x")[:-2] if m.group(1) in ("clips", "live") else L.path("site", m.group(1), "x")[:-2]
            return self.send_file(os.path.join(base, m.group(2)))
        if p == "/media/ad.json":
            return self.send_file(L.path("site", "ad.json"), cache=False)
        self.send_json(dict(error="not found"), 404)

    def do_POST(self):
        try:
            body = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 2000)) or b"{}")
        except ValueError:
            return self.send_json(dict(error="bad request"), 400)
        if self.path == "/api/name":  # the page asks before the ad starts, so a refused name is never shown either
            n = clean_name(body.get("name", ""))
            return self.send_json(dict(ok=bool(n), name=n))
        if self.path == "/api/start":
            return self.send_json(start(body.get("name", ""), body.get("top", "")))
        self.send_json(dict(error="not found"), 404)


if __name__ == "__main__":
    print(f"Ten Minutes on http://localhost:{PORT}  (live ending {'on' if LIVE_ON else 'off'}, at most {MAX_PER_DAY} a day)")
    ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever()
