"""Voices every page of The Three Apples with ElevenLabs: one narrator for the telling, one voice for each speaker.

Each page becomes one sound file, public/panels/three-apples/voice/<scene>-<page>.mp3 (a touch scene: <scene>.mp3).
The words in quotes go to the speaker named in SPEAKERS; everything else goes to the narrator.
The key is read from .env.local (ELEVENLABS_API_KEY).

  python3 scripts/voice-story.py            list the pages and who speaks, make nothing
  python3 scripts/voice-story.py --go       voice every page that has no file yet
  python3 scripts/voice-story.py --go tale-1 decree-2    voice these pages again
"""
import json
import os
import re
import ssl
import sys
import urllib.error
import urllib.request

import certifi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public/panels/three-apples/voice")
LOG = os.path.join(ROOT, "exports/three-apples/voice-log.json")
API = "https://api.elevenlabs.io/v1"
MODEL = "eleven_v3"

# Who speaks with which voice. (voice id, the owner's id in the shared library or "" for a stock voice, what it is)
CAST = {
    "narrator": ("JBFqnCBsd6RMkjVDRZzb", "", "George, British storyteller"),
    "caliph": ("30BSyZ9kSGxecNne9QsQ", "lib", "Adil, deep calm Emirati"),
    "jafar": ("EzoxNTKsg4JNN7wxAgut", "lib", "Hakim, Gulf narrator"),
    "fisherman": ("tlz2I4zMDRDFMFFHKQv6", "lib", "Mohammed, Yemeni"),
    "oldman": ("8zix1abYKaEzO8roizqz", "lib", "Mo, calm, older"),
    "merchant": ("0pU6CHCsYfSw5Jdz8OMQ", "lib", "Saleh, young Saudi storyteller"),
    "rayhan": ("7UsSKSrq1KQIERpStCBd", "lib", "Rayan, young Saudi"),
    "keeper": ("JUSQMx5M1jCmDyepTElG", "lib", "Ali, Levantine"),
    "thread": ("uEs4hyGRdNLLJMFsxCkz", "lib", "Mekawy, Egyptian"),
    "fruit": ("Os2frcqCuUz8b9F93RuI", "lib", "Mahmoud, warm"),
    "boy": ("e69QIFnbVVXTRO1LrTN8", "lib", "Laloosh, bright young voice for the child"),
}

# Who says each quoted line on a page, in order.
SPEAKERS = {
    "night-4": ["caliph"],
    "decree-1": ["caliph"], "decree-2": ["caliph"], "decree-3": ["caliph"],
    "stairs-2": ["fisherman"], "stairs-3": ["fisherman"],
    "named-3": ["merchant"], "named-4": ["oldman"],
    "bridge-2": ["keeper"],
    "cloth-1": ["thread"], "cloth-2": ["thread"], "cloth-3": ["thread"],
    "lane-2": ["boy"], "lane-3": ["oldman"],
    "threshold-2": ["oldman"],
    "seized-2": ["merchant"], "seized-3": ["oldman"],
    "oldstand-3": ["merchant", "oldman"],
    "test-2": ["caliph"],
    "proved-1": ["jafar", "oldman", "oldman"], "proved-2": ["merchant"],
    **{f"tale-{i}": ["merchant"] for i in range(1, 12)},
    "order-1": ["caliph"], "order-2": ["caliph"],
    "clue1-2": ["boy", "boy"],
    "clue2-1": ["fruit"],
    "clue3-1": ["thread", "thread"],
    "rayhan-2": ["rayhan"],
    "hid-4": ["rayhan"], "hid-5": ["caliph"],
    "bring-2": ["caliph"],
    "judge-2": ["caliph"],
    "endhand-1": ["jafar", "caliph", "caliph"], "endhand-2": ["oldman", "oldman"],
    "endtongue-1": ["jafar", "caliph"], "endtongue-2": ["jafar"], "endtongue-3": ["caliph"],
    "endhaste-1": ["jafar", "jafar"], "endhaste-2": ["caliph", "caliph"],
}

# How a line is meant, for the lines where the plain reading would miss it. Put in front of the speaker's first quote.
MOOD = {
    "decree-1": "[angry]", "decree-2": "[cold, threatening]",
    "stairs-3": "[pleading]",
    "named-3": "[shouting]", "named-4": "[out of breath]",
    "lane-2": "[small voice]",
    "seized-2": "[flat, tired]",
    "oldstand-3": "[shouting]",
    "tale-7": "[shaken]", "tale-8": "[very quietly]", "tale-11": "[broken]",
    "rayhan-2": "[ashamed]",
    "hid-5": "[exasperated]",
    "bring-2": "[bitter]",
    "endhaste-2": "[slowly]",
}


def key():
    for line in open(os.path.join(ROOT, ".env.local")):
        if line.startswith("ELEVENLABS_API_KEY="):
            return line.split("=", 1)[1].strip()
    sys.exit("No ELEVENLABS_API_KEY in .env.local")


def call(path, body=None, method=None):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=method)
    req.add_header("xi-api-key", key())
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=300, context=ssl.create_default_context(cafile=certifi.where())) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{e.code}: {e.read().decode()[:400]}")


def plain(t):
    """*word* is stress on the page: capitals for the voice."""
    return re.sub(r"\*([^*]+)\*", lambda m: m.group(1).upper() if len(m.group(1)) < 12 else m.group(1), t).strip()


def split(text):
    """The page's words as (quoted?, words) pieces. A quote mark between two letters is an apostrophe."""
    parts, buf, inside = [], "", False
    for i, ch in enumerate(text):
        apostrophe = ch == "'" and 0 < i < len(text) - 1 and text[i - 1].isalpha() and text[i + 1].isalpha()
        if ch == "'" and not apostrophe:
            if buf.strip():
                parts.append((inside, buf.strip()))
            buf, inside = "", not inside
        else:
            buf += ch
    if buf.strip():
        parts.append((inside, buf.strip()))
    return parts


def pages():
    q = json.load(open(os.path.join(ROOT, "published/stories/three-apples.json")))
    q = q.get("inquiry", q)
    for sid, sc in q["scenes"].items():
        if sc.get("frames"):
            for i, f in enumerate(sc["frames"]):
                yield f"{sid}-{i + 1}", f["text"]
        elif sc.get("text"):
            yield sid, sc["text"]


def lines(name, text):
    who = list(SPEAKERS.get(name, []))
    quotes = [p for p in split(text) if p[0]]
    if len(quotes) != len(who):
        sys.exit(f"{name}: {len(quotes)} quoted lines but {len(who)} speakers named: {text}")
    out, first = [], True
    for quoted, words in split(text):
        speaker = who.pop(0) if quoted else "narrator"
        words = plain(words)
        if quoted and first and name in MOOD:
            words = f"{MOOD[name]} {words}"
        first = first and not quoted
        if out and out[-1][0] == speaker:
            out[-1] = (speaker, out[-1][1] + " " + words)
        else:
            out.append((speaker, words))
    return out


def own_voices():
    """Shared-library voices have to be in the account before they can speak."""
    have = {v["voice_id"] for v in json.loads(call("/voices"))["voices"]}
    need = {vid: who for who, (vid, lib, _) in CAST.items() if lib and vid not in have}
    if not need:
        return
    found = {}
    for gender in ("male", "female"):
        r = json.loads(call(f"/shared-voices?page_size=100&language=en&accent=arabic&gender={gender}"))
        found.update({v["voice_id"]: v for v in r["voices"]})
    for vid, who in need.items():
        v = found[vid]
        call(f"/voices/add/{v['public_owner_id']}/{vid}", {"new_name": f"Three Apples: {who}"})
        print("added voice for", who)


def main():
    go = "--go" in sys.argv
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    todo = [(n, lines(n, t)) for n, t in pages()]
    if not go:
        for n, ls in todo:
            print(n)
            for who, words in ls:
                print(f"    {who:10} {words}")
        print(len(todo), "pages,", sum(len(w) for _, ls in todo for _, w in ls), "characters")
        return
    os.makedirs(OUT, exist_ok=True)
    own_voices()
    log = json.load(open(LOG)) if os.path.exists(LOG) else {}
    for n, ls in todo:
        dest = os.path.join(OUT, n + ".mp3")
        if only and n not in only:
            continue
        if not only and os.path.exists(dest):
            continue
        body = {"model_id": MODEL, "inputs": [{"text": w, "voice_id": CAST[who][0]} for who, w in ls]}
        try:
            audio = call("/text-to-dialogue?output_format=mp3_44100_128", body)
        except RuntimeError as e:
            print("FAILED", n, e)
            log[n] = {"error": str(e)}
            continue
        open(dest, "wb").write(audio)
        log[n] = {"lines": ls, "bytes": len(audio)}
        json.dump(log, open(LOG, "w"), indent=1)
        print("ok", n, len(audio) // 1024, "KB")


if __name__ == "__main__":
    main()
