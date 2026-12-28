"""Cuts the painted tapestry (exports/borders/arabesque-source.png) into the two pictures the inquiry screen uses:
public/borders/arabesque-side.webp   the band down each side of the window (one repeat, 162 x 378)
public/borders/arabesque-doors.webp  the whole cloth, for the two doors that open the story
Run: python3 scripts/make-border.py"""
from PIL import Image

src = Image.open("exports/borders/arabesque-source.png").convert("RGB")
P = 378  # the cloth repeats every 378 px down its length

# The maker's mark in the lower right corner: painted over with the same stretch one repeat higher.
x0, y0, x1, y1 = 1180, 595, 1250, 665
src.paste(src.crop((x0, y0 - P, x1, y1 - P)), (x0, y0))
src.save("public/borders/arabesque-doors.webp", quality=86, method=6)

# The lapis run of flowers alone, without its braids: one repeat, laid down each side of the window.
src.crop((52, 0, 214, P)).save("public/borders/arabesque-side.webp", quality=88, method=6)

# The painted title card of The Three Apples, cut out of its own picture; it lies across the two doors.
Image.open("exports/borders/three-apples-title-source.png").convert("RGB").crop((364, 148, 1056, 574)).save(
    "public/borders/three-apples-title.webp", quality=92, method=6
)
