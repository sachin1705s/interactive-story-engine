#!/usr/bin/env python3
"""Checks a story's pictures and captions after they are made.

    python3 scripts/review.py <storyId> [sceneId ...] [--limit N] [--redraw]

For every page that has a picture on disk, the picture goes to Claude (the
`claude` CLI) with the words it sits under and the prompt it was drawn from.
It answers two things: does the picture show what the page says, in the
story's period and with the right people; and is the caption written in the
story's language, in plain sentences, with nothing left over from the model
that wrote it (notes, markdown, another language).

Writes data/reviews/<id>/review.json: per picture `fits` (1 to 5), the
problems seen, a one-sentence hint for the next drawing, and a verdict:
  ok      keep it
  text    the picture is right, the caption needs an editor
  redraw  the picture is wrong
Pictures already reviewed are skipped until their file changes.

--redraw deletes the pictures marked redraw, so that
`node scripts/expand.mjs <id> <base> --draw` draws them again (that starts
the GPU; nothing is drawn here).
"""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

flags = {"--redraw"}
args, limit, skip = [], None, False
for i, a in enumerate(sys.argv[1:]):
    if skip: skip = False; continue
    if a == "--limit": limit = int(sys.argv[i + 2]); skip = True
    elif a not in flags: args.append(a)
sid, only = args[0], set(args[1:])
story = json.load(open(f"data/stories/{sid}.json"))
bible = story.get("bible") or {}
IMG, DIR = f"data/images/{sid}", f"data/reviews/{sid}"
OUT = f"{DIR}/review.json"
os.makedirs(DIR, exist_ok=True)
review = json.load(open(OUT)) if os.path.exists(OUT) else {}

ASK = """You are checking one page of an illustrated story. Read the image at {file}: it is the picture printed with this page.

Story: {title}. {period}
The page's words: “{text}”
What the picture was asked to show: {prompt}
People in the story: {cast}

Picture: does it show what the page says? Check the people (how many, their age, build and dress against the descriptions), the place, the action, and the period: clothes, weapons, buildings and vehicles must belong to the time of the story. Note anyone drawn twice, broken anatomy, modern objects, and lettering in the picture that is not real words.
Words: are they in {language}, in complete plain sentences, with no notes to an editor, no markdown and no stray words of another language?

Answer with one JSON object and nothing else:
{{"fits": 1 to 5 (5 = the page as written, 3 = right subject with a clear flaw, 1 = a different picture), "problems": ["short plain statements about the picture"], "words": ["problems with the words, none if there are none"], "hint": "one sentence to add to the picture prompt if it were drawn again, or empty"}}"""

def pages(node):
    ps = node.get("pages") or [{"text": node["text"], "imagePrompt": node.get("imagePrompt", "")}]
    for i, p in enumerate(ps):
        yield (node["id"] if i == len(ps) - 1 else f"{node['id']}-p{i}"), p

def look(key, page, file):
    cast = "; ".join(f"{p['name']}: {p.get('visual', '')}" for p in bible.get("players", [])[:8]) or "not listed"
    prompt = ASK.format(file=os.path.abspath(file), title=story["title"], period=bible.get("period") or bible.get("setting") or "",
                        text=page["text"], prompt=page.get("imagePrompt", ""), cast=cast, language=story.get("language", "English"))
    for _ in range(2):
        r = subprocess.run(["claude", "-p", prompt, "--model", os.environ.get("INKFORK_REVIEW_MODEL", "sonnet"), "--allowedTools", "Read", "--no-session-persistence", "--disable-slash-commands"],
                           capture_output=True, text=True, timeout=300)
        m = re.search(r"\{.*\}", r.stdout, re.S)
        if m:
            try:
                got = json.loads(m.group(0))
                return dict(fits=int(got["fits"]), problems=list(map(str, got.get("problems", []))), words=list(map(str, got.get("words", []))), hint=str(got.get("hint", "")))
            except Exception: pass
    return None

todo = []
for node in story["nodes"].values():
    if only and node["id"] not in only: continue
    for key, page in pages(node):
        file = next((f"{IMG}/{key}.{e}" for e in ("png", "jpg", "webp") if os.path.exists(f"{IMG}/{key}.{e}")), None)
        if not file: continue
        at = int(os.path.getmtime(file))
        if review.get(key, {}).get("at") != at: todo.append((key, page, file, at))
todo = todo[:limit]
print(f"{len(todo)} picture(s) to review")

def one(item):
    key, page, file, at = item
    got = look(key, page, file)
    if got:
        got["at"] = at
        got["verdict"] = "redraw" if got["fits"] <= 2 else "text" if got["words"] else "ok"
        review[key] = got
with ThreadPoolExecutor(6) as pool: list(pool.map(one, todo))
json.dump(review, open(OUT, "w"), ensure_ascii=False, indent=1)

if "--redraw" in sys.argv:
    for key, r in list(review.items()):
        if r.get("verdict") != "redraw": continue
        for e in ("png", "jpg", "webp"):
            f = f"{IMG}/{key}.{e}"
            if os.path.exists(f): os.remove(f); print("to draw again:", key, "|", r["hint"])
        del review[key]
    json.dump(review, open(OUT, "w"), ensure_ascii=False, indent=1)

order = ("redraw", "text", "ok")
for key in sorted(review, key=lambda k: order.index(review[k]["verdict"])):
    r = review[key]
    if r["verdict"] != "ok": print(f"{r['verdict']:6} {key:22} {r['fits']}/5  {'; '.join(r['problems'] + r['words'])[:200]}")
print(", ".join(f"{sum(1 for r in review.values() if r['verdict'] == v)} {v}" for v in order))
