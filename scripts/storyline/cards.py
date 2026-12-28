"""Stand-in pictures for a story whose pictures have not been drawn, so that opening it in Inkfork draws nothing on the paid image model.

    python3 scripts/storyline/cards.py <story-id>          # needs Pillow: pip install pillow

Writes one PNG per frame into data/images/<story-id>/ (where Inkfork looks before it draws). Delete that folder to have real pictures drawn.
"""
import json, os, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

INKFORK = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SERIF = "/System/Library/Fonts/Supplemental/Georgia.ttf"
ITALIC = "/System/Library/Fonts/Supplemental/Georgia Italic.ttf"
W, H = 896, 504
# Grounds taken from the story's own places: the lane wall in sun, the study at dusk, indigo for an ending.
ROAD, TURN, END = (176, 122, 62), (74, 58, 50), (38, 44, 78)
INK = (246, 236, 214)


def card(path, ground, title, line, foot):
    im = Image.new("RGB", (W, H), ground)
    d = ImageDraw.Draw(im)
    try: big, small, tiny = ImageFont.truetype(SERIF, 44), ImageFont.truetype(ITALIC, 22), ImageFont.truetype(SERIF, 16)
    except OSError: big, small, tiny = (ImageFont.load_default(size=n) for n in (44, 22, 16))  # no Georgia on this machine
    y = 150
    for row in textwrap.wrap(title, 30):
        d.text((64, y), row, font=big, fill=INK); y += 54
    y += 14
    for row in textwrap.wrap(line, 70)[:4]:
        d.text((64, y), row, font=small, fill=INK); y += 30
    d.text((64, H - 52), foot, font=tiny, fill=INK)
    im.save(path)


if __name__ == "__main__":
    sid = sys.argv[1]
    story = json.load(open(os.path.join(INKFORK, "data", "stories", sid + ".json")))
    out = os.path.join(INKFORK, "data", "images", sid)
    os.makedirs(out, exist_ok=True)
    n = 0
    for node in story["nodes"].values():
        ground = END if node["ending"] else ROAD if node["beat"] is not None else TURN
        pages = node.get("pages") or [{"imagePrompt": node["imagePrompt"]}]
        for i, p in enumerate(pages):
            key = node["id"] if i == len(pages) - 1 else f"{node['id']}-p{i}"
            card(os.path.join(out, key + ".png"), ground, node.get("title") or "", p["imagePrompt"], f"Picture not drawn yet · frame {i+1} of {len(pages)}")
            n += 1
    print(n, "cards ->", out)
