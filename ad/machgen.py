"""Machgen over plain HTTPS: submit a task, wait for it, fetch what it made.

The key is read from MACHGEN_API_KEY or from .env.local beside the project.
Nothing here decides what to make; see render.py.
"""
import json, os, ssl, subprocess, time, urllib.error, urllib.request

BASE = "https://api.machgen.ai/api/v0"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# The python.org build on macOS ships without root certificates; the system file has them.
TLS = ssl.create_default_context(cafile="/etc/ssl/cert.pem") if os.path.exists("/etc/ssl/cert.pem") else ssl.create_default_context()


def key():
    k = os.environ.get("MACHGEN_API_KEY")
    if k:
        return k
    for line in open(os.path.join(ROOT, ".env.local")):
        if line.startswith("MACHGEN_API_KEY="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("No MACHGEN_API_KEY in the environment or .env.local")


def call(method, path, body=None, tries=5):
    url = path if path.startswith("http") else BASE + path
    data = json.dumps(body).encode() if body is not None else None
    for n in range(tries):
        req = urllib.request.Request(url, data=data, method=method, headers={
            "Authorization": f"Bearer {key()}", "Content-Type": "application/json", "User-Agent": "inkfork-video"})
        try:
            with urllib.request.urlopen(req, timeout=120, context=TLS) as r:
                raw = r.read()
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            text = e.read().decode("utf8", "replace")
            if e.code in (429, 500, 502, 503, 504) and n < tries - 1:
                time.sleep(8 * (n + 1))
                continue
            raise RuntimeError(f"{method} {path} -> {e.code}: {text[:600]}")
        except (urllib.error.URLError, TimeoutError) as e:
            if n < tries - 1:
                time.sleep(5 * (n + 1))
                continue
            raise RuntimeError(f"{method} {path}: {e}")


def submit(body):
    return call("POST", "/generate", body)["task_id"]


def status(task_id):
    return call("GET", f"/tasks/{task_id}")


def wait(task_id, every=6, limit=1800, say=None):
    start = time.time()
    while True:
        s = status(task_id)
        if s["status"] in ("COMPLETED", "FAILED"):
            return s
        if time.time() - start > limit:
            raise RuntimeError(f"task {task_id} still {s['status']} after {limit}s")
        if say:
            say(s["status"])
        time.sleep(every)


def fetch(url_or_task, path):
    """Download a task's asset (the URL needs the same key)."""
    url = url_or_task if url_or_task.startswith("http") else f"{BASE}/assets/{url_or_task}"
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    for n in range(4):
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {key()}", "User-Agent": "inkfork-video"})
        try:
            with urllib.request.urlopen(req, timeout=300, context=TLS) as r, open(path + ".part", "wb") as f:
                while chunk := r.read(1 << 16):
                    f.write(chunk)
            os.replace(path + ".part", path)
            return path
        except Exception:
            if n == 3:
                raise
            time.sleep(5)


def upload(path, model="MiniMax-H3"):
    """Send a local picture or sound; returns the `@input/...` name to use in a request."""
    out = subprocess.run(["curl", "-sS", "--fail-with-body", f"{BASE}/upload", "-H", f"Authorization: Bearer {key()}",
                          "-H", f"X-MachGen-Upload-Model: {model}", "-F", f"file=@{path}"], capture_output=True, text=True)
    if out.returncode != 0:
        raise RuntimeError(f"upload {path}: {out.stdout[:400]} {out.stderr[:200]}")
    got = json.loads(out.stdout)
    return "@input/" + got["artifact_path"]


def cost(task_id):
    """Dollars charged for a finished task, or None when not known yet."""
    try:
        b = call("GET", f"/tasks/{task_id}/billing", tries=1)
        return b.get("net_cost_micros", 0) / 1e6
    except RuntimeError:
        return None


def balance():
    return call("GET", "/billing/account")["balance_micros"] / 1e6
