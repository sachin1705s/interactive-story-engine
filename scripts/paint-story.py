"""Paints every page of The Three Apples with Seedream 5.5 on Machgen, in the style of the four reference pictures
(exports/three-apples/style-test/refs), using each page's layout (exports/three-apples/layouts/<picture number>.png,
from scripts/capture-layouts.mjs) and its prompt from the picture brief (pictures.csv).
Pages go to public/panels/three-apples/frames/<scene>-<page>.webp, where build-straight.mjs picks them up.
The two touch pictures (chest, yard) go to public/panels/three-apples/painted/ and are wired by hand.
Run: python3 scripts/paint-story.py            what it would do
     python3 scripts/paint-story.py --go       paint what is missing (about 5 cents a picture)
     python3 scripts/paint-story.py --go tale-2 hid-3     paint these again"""
import csv, json, os, sys, glob, io, concurrent.futures as cf
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for line in open(os.path.join(ROOT, ".env.local")):
    if line.startswith("MACHGEN_API_KEY="):
        os.environ["MACHGEN_API_KEY"] = line.split("=", 1)[1].strip()
sys.path.insert(0, os.path.expanduser("~/inkfork-video"))
from film import machgen as m

MODEL = "Seedream-5.5"
T = os.path.join(ROOT, "exports/three-apples")
FRAMES = os.path.join(ROOT, "public/panels/three-apples/frames")
TOUCH = os.path.join(ROOT, "public/panels/three-apples/painted")
LOG = os.path.join(T, "painted-log.json")
STYLE = (
    "Paint this picture in exactly the style of the first four reference images: a modern painterly illustration that reads as gouache and oil paint, "
    "with broad visible brushwork and soft edges, big simple shapes of light and shadow, warm sunlit ochre, apricot and sand walls set against teal and blue-violet shadow, "
    "glowing bounced light and shafts of light, gently stylised people with simple friendly faces as in an animated film, rich patterned tile and cloth kept simple. "
    "No outlines, no photograph, no old printed-plate look, no lettering. Take only the painting style from those four images, never their people, buildings or layout. "
)
LAYOUT = (
    "The last reference image is only a layout guide for the place (a rough line sketch, or an older picture in another style): take from it where the walls, arches, "
    "furniture and objects sit, and ignore its drawing style, its colours and its people. None of its lines or flat ground may show. "
    "Draw the people the subject asks for, large and clear in the frame. Wide picture, 16:9. "
)
KEEP = (
    "The last reference image is a line drawing of the layout, seen from straight above: an open wooden chest holding a round basket on the left, a folded carpet in the middle "
    "and a folded white mantle on the right. Keep every object exactly where it is drawn, the same size and shape, with nothing added and nothing removed, "
    "and paint it fully in the new style with warm light; none of the drawing's lines or flat blue ground may show. Wide picture, 16:9. "
)
# A word for one page, added after its prompt when the first picture came out wrong.
FIX = {
    "chest": "The round basket is closed with a flat woven lid, sewn shut with red thread all round its rim. No leaves, nothing green, nothing inside showing.",
    "night-4": "The two men watching are the Caliph, in a plain black robe and black turban, and the vizier, in a green robe and white turban.",
    "tale-11": "The mark on each apple is a small dark ink stain too small to read: no readable letters anywhere. His face is grave and tired; he is not smiling.",
    "rayhan-2": "The servant sits on the ground, fully clothed in his white tunic, looking at the paving. A calm, quiet picture.",
    "rayhan-3": "Everyone is fully clothed. A calm, quiet picture in daylight.",
}
rows = list(csv.DictReader(open(os.path.join(T, "picture-brief/pictures.csv"))))
log = json.load(open(LOG)) if os.path.exists(LOG) else {}


def prompt(r):
    p = r["prompt"]
    fix = FIX.get(r["file name"][:-4])
    return STYLE + (KEEP if r["file name"] == "chest.png" else LAYOUT) + "No watermark, logo, signature or sparkle mark in any corner. " + p[p.index("Subject:"):] + (" " + fix if fix else "")


def path(r):
    name = r["file name"][:-4]
    return os.path.join(TOUCH if r["kind"] == "touch" else FRAMES, name + ".webp")


def one(r):
    name = r["file name"][:-4]
    refs = [m.upload(f, MODEL) for f in sorted(glob.glob(os.path.join(T, "style-test/refs/style-*.jpg")))]
    refs.append(m.upload(os.path.join(T, "layouts", r["picture number"] + ".png"), MODEL))
    body = dict(model=MODEL, task_type="I2I", prompt=prompt(r), src_image_urls=refs, image_config=dict(width=1920, height=1088), image_output=dict(output_format="jpeg", watermark=False))
    for attempt in (1, 2):
        try:
            task = m.submit(body)
            s = m.wait(task, every=5, limit=900)
        except RuntimeError as e:
            s = dict(status="ERROR", error_msg=str(e))
        if s["status"] == "COMPLETED":
            tmp = path(r) + ".jpg"
            m.fetch(task, tmp)
            Image.open(tmp).convert("RGB").save(path(r), "WEBP", quality=86)
            os.remove(tmp)
            return name, "made", dict(task=task, cost=m.cost(task))
    return name, f"failed: {s.get('error_msg')}", None


again = set(a for a in sys.argv[1:] if not a.startswith("--"))
todo = [r for r in rows if r["file name"][:-4] in again or (not again and not os.path.exists(path(r)))]
if "--go" not in sys.argv:
    print(len(todo), "to paint:", " ".join(r["file name"][:-4] for r in todo))
    sys.exit()
os.makedirs(FRAMES, exist_ok=True)
os.makedirs(TOUCH, exist_ok=True)
before = m.balance()
with cf.ThreadPoolExecutor(6) as ex:
    for name, what, info in ex.map(one, todo):
        print(name, what, flush=True)
        if info:
            log[name] = info
            json.dump(log, open(LOG, "w"), indent=1)
print("spent", round(before - m.balance(), 3), "balance", round(m.balance(), 2))
