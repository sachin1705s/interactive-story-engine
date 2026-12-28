"""Cuts the pointing hand (exports/cursors/hand-source.jpg) off its white ground and writes the pointers the inquiry screen uses:
public/cursors/hand.png      the pointer, finger straight up (128 px; the screen draws it small and grows it near a button)
public/cursors/hand-on.png   the same hand in gold, over anything that can be touched
Prints where the fingertip is, for .ms-pointer in inquiry.css. Run: python3 scripts/make-cursor.py"""
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import numpy as np

src = Image.open("exports/cursors/hand-source.jpg").convert("RGB").crop((0, 0, 1300, 1090))  # the cast shadow under it is left out
ground = src.copy()
for corner in ((0, 0), (1299, 0), (0, 1089), (1299, 1089)):
    ImageDraw.floodfill(ground, corner, (255, 0, 255), thresh=40)
g = np.asarray(ground)
alpha = Image.fromarray((~((g[:, :, 0] == 255) & (g[:, :, 1] == 0) & (g[:, :, 2] == 255)) * 255).astype("uint8"))
alpha = alpha.filter(ImageFilter.MinFilter(5))  # bite off the pale fringe the JPEG leaves
box = alpha.getbbox()
hand = src.crop(box)
hand.putalpha(alpha.crop(box))
# The hand is drawn leaning; turned here so the finger points straight up.
hand = hand.rotate(-29.5, resample=Image.BICUBIC, expand=True)
hand = hand.crop(hand.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox())
w, h = hand.size
side = max(w, h)
sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
sq.paste(hand, ((side - w) // 2, 0))
a = np.asarray(sq)[:, :, 3]
tip_x = float(np.mean(np.nonzero(a[30] > 40)[0]))
gold = ImageChops.multiply(sq.convert("RGB"), Image.new("RGB", sq.size, (255, 206, 120)))
gold.putalpha(sq.getchannel("A"))
for name, im in (("hand", sq), ("hand-on", gold)):
    im.resize((128, 128), Image.LANCZOS).save(f"public/cursors/{name}.png")
print("fingertip at %.1f%% across, 3%% down" % (100 * tip_x / side))
