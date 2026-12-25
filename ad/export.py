#!/usr/bin/env python3
"""Copy the finished ad into a folder any web server can serve as plain files.

    python3 ad/export.py <folder>

The folder gets the player page, the clips, the pictures and ad.json. There is no server behind it,
so the page plays the ready-made ending for the chosen top instead of the live one that says the name.
"""
import os, shutil, sys
import lib as L

out = os.path.abspath(sys.argv[1])
here = os.path.dirname(os.path.abspath(__file__))
for d in ("items", "outfits", "posters"):
    shutil.copytree(L.path("site", d), os.path.join(out, d), dirs_exist_ok=True)
shutil.copytree(L.path("clips", "x")[:-2], os.path.join(out, "clips"), dirs_exist_ok=True)
shutil.copy(L.path("site", "ad.json"), os.path.join(out, "ad.json"))
page = open(os.path.join(here, "player", "index.html")).read()
assert page.count("/media/") >= 8
page = page.replace("/media/", "")          # the pictures and clips sit beside the page
open(os.path.join(out, "index.html"), "w").write(page)
print("exported to", out, "-", sum(len(f) for _, _, f in os.walk(out)), "files")
