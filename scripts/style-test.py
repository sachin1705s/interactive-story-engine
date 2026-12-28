"""Style test for The Three Apples pictures: the same few pages painted by several Machgen image models.
Each request sends the four style pictures (exports/three-apples/style-test/refs) and the page's stick-figure layout
(style-test/blocking/<scene>.png), with the page's own subject from the picture brief.
Run: python3 scripts/style-test.py            lists what it would do
     python3 scripts/style-test.py --go       spends (a few cents a picture)
The key is MACHGEN_API_KEY in .env.local. The Machgen client is the one in ~/inkfork-video/film."""
import csv, json, os, sys, glob, concurrent.futures as cf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for line in open(os.path.join(ROOT, ".env.local")):
    if line.startswith("MACHGEN_API_KEY="):
        os.environ["MACHGEN_API_KEY"] = line.split("=", 1)[1].strip()
sys.path.insert(0, os.path.expanduser("~/inkfork-video"))
from film import machgen as m

T = os.path.join(ROOT, "exports/three-apples/style-test")
STYLE = (
    "Paint this picture in exactly the style of the first four reference images: a modern painterly illustration that reads as gouache and oil paint, "
    "with broad visible brushwork and soft edges, big simple shapes of light and shadow, warm sunlit ochre, apricot and sand walls set against teal and blue-violet shadow, "
    "glowing bounced light and shafts of light, gently stylised people with simple friendly faces as in an animated film, rich patterned tile and cloth kept simple. "
    "No outlines, no photograph, no old printed-plate look. Take only the painting style from those four images, never their people, buildings or layout. "
    "The last reference image is a rough white-line layout on a blue ground: put the room, the objects and the people where it puts them, but paint everything fully; "
    "none of its white lines or flat blue ground may show. Wide picture, 16:9."
)
MODELS = {
    "Nano-Banana-3": dict(image_config=dict(height=1024, aspect_ratio="16:9"), image_output=dict(output_format="jpeg", output_compression=92)),
    "GPT-Image-2.6-Sunburst": dict(image_config=dict(width=1536, height=864), image_output=dict(output_format="jpeg", output_compression=92)),
    "Seedream-5.5": dict(image_config=dict(width=1920, height=1088), image_output=dict(output_format="jpeg", watermark=False)),
}
PAGES = [("decree-1", "decree"), ("stairs-1", "stairs"), ("tale-2", "tale")]
rows = {r["file name"][:-4]: r for r in csv.DictReader(open(os.path.join(ROOT, "exports/three-apples/picture-brief/pictures.csv")))}


def prompt(page):
    p = rows[page]["prompt"]
    return STYLE + " " + p[p.index("Subject:"):]


def one(model, page, scene):
    out = os.path.join(T, "out", f"{page}__{model}.jpg")
    if os.path.exists(out):
        return model, page, "kept", None
    refs = [m.upload(f, model) for f in sorted(glob.glob(os.path.join(T, "refs/style-*.jpg")))] + [m.upload(os.path.join(T, "blocking", scene + ".png"), model)]
    body = dict(model=model, task_type="I2I", prompt=prompt(page), src_image_urls=refs, **MODELS[model])
    try:
        task = m.submit(body)
        s = m.wait(task, every=5, limit=900)
    except RuntimeError as e:
        return model, page, f"error: {e}", None
    if s["status"] != "COMPLETED":
        return model, page, f"failed: {s.get('error_msg')}", None
    m.fetch(task, out)
    return model, page, "made", m.cost(task)


jobs = [(mo, p, sc) for mo in MODELS for p, sc in PAGES]
if "--go" not in sys.argv:
    print(prompt(PAGES[0][0]), "\n")
    print(len(jobs), "pictures:", ", ".join(f"{p} on {mo}" for mo, p, _ in jobs))
    sys.exit()
before = m.balance()
log = []
with cf.ThreadPoolExecutor(4) as ex:
    for r in ex.map(lambda j: one(*j), jobs):
        print(*r, flush=True)
        log.append(r)
json.dump(dict(prompts={p: prompt(p) for p, _ in PAGES}, results=log), open(os.path.join(T, "out", "log.json"), "w"), indent=1)
print("spent", round(before - m.balance(), 3))
