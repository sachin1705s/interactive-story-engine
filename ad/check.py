#!/usr/bin/env python3
"""Hear and lay out every finished clip, to check it against its script.

    python3 ad/check.py [clip ...]

Prints what ElevenLabs hears in each clip beside the scripted line, and writes
data/ads/ten-minutes/check/<clip>.jpg (six frames across) to look at.
"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import lib as L, brief as b

names = sys.argv[1:] or sorted(f[:-4] for f in os.listdir(L.path("clips", "x")[:-2]) if f.endswith(".mp4"))


def one(k):
    clip = L.path("clips", k + ".mp4")
    L.ff("-i", clip, "-vf", "fps=6/%f,scale=216:-1,tile=6x1" % L.seconds(clip), "-frames:v", "1", "-update", "1", L.path("check", k + ".jpg"))
    L.ff("-i", clip, "-vn", "-q:a", "4", L.path("check", k + ".mp3"))
    r = subprocess.run(["curl", "-sS", "https://api.elevenlabs.io/v1/speech-to-text", "-H", "xi-api-key: " + L.env("ELEVENLABS_API_KEY"), "-F", "model_id=scribe_v1",
                        "-F", "file=@" + L.path("check", k + ".mp3")], capture_output=True, text=True)
    d = json.loads(r.stdout)
    w = [x for x in d.get("words", []) if x.get("type") == "word"]
    want = b.CLIPS[k]["line"] if k in b.CLIPS else b.BACKUP if k.startswith("backup") else ""
    return f"{k:20} {L.seconds(clip):5.1f}s  speech {w[0]['start'] if w else 0:.1f}-{w[-1]['end'] if w else 0:.1f}\n    script: {want}\n    heard:  {d.get('text')}"


with ThreadPoolExecutor(6) as p:
    for line in p.map(one, names):
        print(line)
