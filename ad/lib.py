"""Shared by the ad's maker and its server: keys, folders, Machgen and ElevenLabs calls."""
import json, os, subprocess, sys, threading, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def env(name):
    if os.environ.get(name):
        return os.environ[name]
    for line in open(os.path.join(ROOT, ".env.local")):
        if line.startswith(name + "="):
            return line.split("=", 1)[1].strip()
    raise SystemExit(f"No {name} in the environment or .env.local")


# The ad has its own Machgen key; film/machgen.py reads MACHGEN_API_KEY.
os.environ["MACHGEN_API_KEY"] = env("MACHGEN_API_KEY_AD")
sys.path.insert(0, os.path.join(ROOT, "film"))
import machgen as m  # noqa: E402
import brief as b  # noqa: E402

OUT = os.path.join(ROOT, "data", "ads", b.AD)
LOG = os.path.join(OUT, "log.json")
_lock = threading.Lock()


def path(*parts):
    p = os.path.join(OUT, *parts)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    return p


def log(key=None, value=None):
    with _lock:
        d = json.load(open(LOG)) if os.path.exists(LOG) else {}
        if key:
            d[key] = value
            os.makedirs(OUT, exist_ok=True)
            json.dump(d, open(LOG, "w"), ensure_ascii=False, indent=1)
        return d


def uploaded(file):
    """The `@input/...` name of a local file, sent once per version of the file."""
    k = "upload:" + os.path.relpath(file, OUT)
    stamp = int(os.path.getmtime(file))
    got = log().get(k)
    if not got or got["at"] != stamp:
        got = dict(at=stamp, ref=m.upload(file))
        log(k, got)
    return got["ref"]


def draw(key, prompt, out, refs=(), size=(768, 1360), model="MiniMax-H3-Image", seed=None):
    body = dict(**({"seed": seed} if seed else {}), model=model, task_type="I2I" if refs else "T2I", prompt=prompt, image_config=dict(width=size[0], height=size[1]))
    if refs:
        body["src_image_urls"] = [uploaded(r) for r in refs]
    task = m.submit(body)
    s = m.wait(task, every=3)
    if s["status"] != "COMPLETED":
        print(f"  FAILED {key}: {s.get('error_msg')}", flush=True)
        return False
    url = (s.get("output_images") or [{}])[0].get("url") or list(s["task_output"].values())[0]
    m.fetch(url, out)
    log("draw:" + key, dict(task=task, prompt=prompt, cost=m.cost(task)))
    print(f"  drew {key}", flush=True)
    return True


def speak(text, out, voice=None):
    """One line in the ad's voice, from ElevenLabs. Returns the file."""
    voice = voice or log().get("voice", {}).get("id")
    body = json.dumps(dict(text=text, model_id="eleven_turbo_v2_5", voice_settings=dict(stability=0.45, similarity_boost=0.8, style=0.3))).encode()
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128", data=body,
                                 headers={"xi-api-key": env("ELEVENLABS_API_KEY"), "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60, context=m.TLS) as r, open(out, "wb") as f:
        f.write(r.read())
    return out


def seconds(file):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], capture_output=True, text=True).stdout.strip())


def ff(*args):
    r = subprocess.run(["ffmpeg", "-y", "-v", "error", *args], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-600:])


ENDING_SECS = 6
STS_URL = "https://api.elevenlabs.io/v1/speech-to-speech/{voice}?output_format=mp3_44100_128"
MARK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mark.png")
MARK_ON = False  # the "AI-generated" tag burnt into each clip. Off for the rough cut by Sachin's call; the brief asks for it on what goes out.


def ending_prompt(line):
    return (f'{b.LOOK} One continuous shot, the camera stays where it is. {b.ENDING_ACTION} She says, in English, in a {b.VOICE_STYLE} voice: "{line}" '
            "Then she stops speaking and holds the smile. No other voice. No music.")


def revoice(sound, out):
    """Change whoever speaks in `sound` into the ad's voice (ElevenLabs speech to speech)."""
    r = subprocess.run(["curl", "-sS", "--fail-with-body", "-o", out, STS_URL.format(voice=log()["voice"]["id"]), "-H", "xi-api-key: " + env("ELEVENLABS_API_KEY"),
                        "-F", "model_id=eleven_multilingual_sts_v2", "-F", "remove_background_noise=true", "-F", f"audio=@{sound}"], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError("voice change failed: " + open(out, errors="replace").read()[:300])
    return out


def finish(raw, out, line_file=None, crop_top=0.0):
    """A filmed clip becomes a clip the page plays: the ad's voice, the AI mark, a web encoding.

    `crop_top` cuts that share off the top (and keeps the shape), for a clip where something strays into the top edge.
    With `line_file` the clip has no face speaking: its own sound (the model sometimes adds music) is dropped and the line is laid over it.
    Without it the clip's own speech is changed into the ad's voice.
    """
    tmp = out + ".voice.mp3"
    if line_file:
        sound = ["-i", line_file]
        mix = "[2:a]adelay=700|700,volume=1.4,apad[a]"
        hold = seconds(line_file) + 1.0 - seconds(raw)      # a line longer than the clip: hold the last frame until she has finished

    else:
        ff("-i", raw, "-vn", "-q:a", "3", tmp + ".src.mp3")
        revoice(tmp + ".src.mp3", tmp)
        sound = ["-i", tmp]
        mix = "[2:a]anull[a]"
        hold = 0
    ff("-i", raw, "-i", MARK, *sound, "-filter_complex", f"[0:v]crop=iw*{1 - crop_top}:ih*{1 - crop_top}:iw*{crop_top / 2}:ih*{crop_top},scale=768:1344{f",tpad=stop_mode=clone:stop_duration={hold:.2f}" if hold > 0 else ""}[c];{'[c][1:v]overlay=W-w-18:H-h-18[v]' if MARK_ON else '[c]null[v]'};{mix}", "-map", "[v]", "-map", "[a]",
       "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-shortest", out)
    for f in (tmp, tmp + ".src.mp3"):
        if os.path.exists(f):
            os.remove(f)
    return out
