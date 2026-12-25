#!/usr/bin/env python3
"""Make everything the ad plays that is ready before a viewer arrives.

    python3 ad/make.py stills      actor, 9 product pictures, 13 start frames, 27 outfits
    python3 ad/make.py voice       the ten lines and the backup line, in the ad's voice
    python3 ad/make.py clips       10 clips and 3 backup endings
    python3 ad/make.py site        web-sized copies and the player's list of what exists
    add --go to spend; without it each stage only lists what is missing.

A file that exists is kept. Delete it to have it made again.
Talking clips: the video model speaks the line itself (lip sync is its own), then
ElevenLabs changes that voice into the ad's voice. Clips with no face on screen are
filmed without speech and the line is laid over them.
"""
import itertools, json, os, sys
from concurrent.futures import ThreadPoolExecutor
import lib as L, brief as b

go = "--go" in sys.argv
what = [a for a in sys.argv[1:] if not a.startswith("--")]
only = set(what[1:])
A = L.path("cast", "actor.png")
item = lambda k: L.path("items", k + ".png")
MODEL, HEIGHT = "Kling-v3", 720
MARK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mark.png")


def run(jobs, fn, each, n=8):
    jobs = [j for j in jobs if not os.path.exists(j[-1]) and (not only or j[0] in only)]
    print(f"{len(jobs)} to make, about ${each * len(jobs):.2f}")
    if not go:
        for j in jobs:
            print("  ", j[0])
        return
    with ThreadPoolExecutor(n) as p:
        list(p.map(fn, jobs))
    print(f"balance ${L.m.balance():.2f}")


def stills():
    first = [("actor", f"{b.LOOK} Portrait from the waist up of {b.ACTOR}. She wears a plain white towelling bathrobe. She stands alone in front of a plain pale green wall, "
              "soft warm lamp light from the left, facing the camera, mouth closed, calm friendly look. One person only.", (), (768, 1360), A)]
    for kind, _, items in b.STEPS:
        for k, _, desc, _ in items:
            lay = "laid flat" if kind != "shoes" else "one pair, seen from the side and slightly above"
            first.append((k, f"Product photograph for a fashion shop: {desc}, {lay}, alone on a plain warm off-white paper backdrop, soft even light, a faint shadow under it. "
                          "No person, no mannequin, no text, no label.", (), (1024, 1024), item(k)))
    draw = lambda j: L.draw(j[0], j[1], j[4], refs=j[2], size=j[3])
    run(first, draw, 0.015)
    if not os.path.exists(A):
        return
    rest = [("frame:opening", b.frame_prompt("opening"), [A], (768, 1360), L.path("frames", "opening.png"))]
    for k, *_ in b.TOPS:
        rest.append(("frame:" + k, b.frame_prompt(k), [A, item(k)], (768, 1360), L.path("frames", k + ".png")))
        rest.append(("end:" + k, b.ending_frame_prompt(k), [A, item(k)], (768, 1360), L.path("frames", "end-" + k + ".png")))
    for k, *_ in b.BOTTOMS + b.SHOES:
        rest.append(("frame:" + k, b.frame_prompt(k), [item(k)], (768, 1360), L.path("frames", k + ".png")))
    for t, bo, s in itertools.product(b.TOPS, b.BOTTOMS, b.SHOES):
        name = f"{t[0]}+{bo[0]}+{s[0]}"
        rest.append(("outfit:" + name, b.outfit_prompt(t[0], bo[0], s[0]), [A, item(t[0]), item(bo[0]), item(s[0])], (768, 1360), L.path("outfits", name + ".png")))
    run(rest, draw, 0.015)


def voice():
    lines = [(k, c["line"], L.path("voice", k + ".mp3")) for k, c in b.CLIPS.items()] + [("backup", b.BACKUP, L.path("voice", "backup.mp3"))]
    run(lines, lambda j: L.speak(j[1], j[2]), 0.0, n=3)


def film(job):
    key, frame, prompt, secs, line_file, out = job
    crop = b.CLIPS.get(key, {}).get("crop_top", 0.0)
    raw = L.path("raw", key + ".mp4")
    try:
        if not os.path.exists(raw):
            # Kling v3 for what is filmed ahead: it acts better and keeps clothes whole. The live ending stays on MiniMax-H3, which is quick enough.
            body = dict(model=MODEL, task_type="I2V", prompt=prompt, src_image_urls=[L.uploaded(frame)],
                        video_config=dict(duration_secs=secs, height=HEIGHT, audio=line_file is None))
            task = L.m.submit(body)
            r = L.m.wait(task, every=5, limit=2400)
            if r["status"] != "COMPLETED":
                print(f"  FAILED {key}: {r.get('error_msg')}", flush=True)
                return
            L.m.fetch(task, raw)
            L.log("clip:" + key, dict(task=task, prompt=prompt, cost=L.m.cost(task)))
        L.finish(raw, out, line_file, crop)
        print(f"  filmed {key}", flush=True)
    except Exception as e:
        print(f"  FAILED {key}: {str(e)[:300]}", flush=True)


def clips():
    jobs = []
    for k, c in b.CLIPS.items():
        over = None if c["on_camera"] else L.path("voice", k + ".mp3")
        jobs.append((k, L.path("frames", k + ".png"), b.clip_prompt(k), c["secs"], over, L.path("clips", k + ".mp4")))
    for k, *_ in b.TOPS:
        jobs.append(("backup-" + k, L.path("frames", "end-" + k + ".png"), L.ending_prompt(b.BACKUP), 8, None, L.path("clips", "backup-" + k + ".mp4")))
    run(jobs, film, 0.119 * 7, n=13)


def site():
    """Web-sized pictures beside the clips, and a list the player reads."""
    S = lambda *p: L.path("site", *p)
    for kind, _, items in b.STEPS:
        for k, *_ in items:
            if not os.path.exists(S("items", k + ".jpg")):
                L.ff("-i", item(k), "-vf", "scale=640:640", "-q:v", "4", S("items", k + ".jpg"))
    for f in os.listdir(L.path("outfits", "x")[:-2]):
        if f.endswith(".png") and not os.path.exists(S("outfits", f[:-4] + ".jpg")):
            L.ff("-i", L.path("outfits", f), "-q:v", "3", S("outfits", f[:-4] + ".jpg"))
    for f in ["opening"] + [k for _, _, items in b.STEPS for k, *_ in items]:
        if os.path.exists(L.path("frames", f + ".png")):
            L.ff("-i", L.path("frames", f + ".png"), "-q:v", "4", S("posters", f + ".jpg"))
    have = sorted(f[:-4] for f in os.listdir(L.path("clips", "x")[:-2]) if f.endswith(".mp4"))
    data = dict(v=int(os.path.getmtime(L.path('clips', 'opening.mp4'))), label=b.LABEL, sample=b.SAMPLE_NAME, clips=have,
                steps=[dict(kind=kind, ask=ask, items=[dict(key=k, name=n, price=p, line=b.CLIPS[k]["line"]) for k, n, _, p in items]) for kind, ask, items in b.STEPS],
                opening=b.CLIPS["opening"]["line"], ending=b.ENDING, backup=b.BACKUP)
    json.dump(data, open(S("ad.json"), "w"), ensure_ascii=False, indent=1)
    print(f"site: {len(have)} clips listed")


for stage in (what[:1] or ["stills", "voice", "clips", "site"]):
    {"stills": stills, "voice": voice, "clips": clips, "site": site}[stage]()
