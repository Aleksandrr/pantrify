#!/usr/bin/env python3
"""Crop the due-chart widget region from before/after screenshots for a
focused VLM comparison (iteration #19). The widget sits mid-page; we crop a
horizontal band around the chart identified by fixed offsets from the saved
screenshots (both taken at 360x740 with the chart scrolled to center)."""
from PIL import Image

BANDS = {
    "docs/project/vision-qa-19/01-duechart-360-before.png": "docs/project/vision-qa-19/01-crop-before.png",
    "docs/project/vision-qa-19/03-duechart-360-after.png": "docs/project/vision-qa-19/03-crop-after.png",
}

for src, dst in BANDS.items():
    im = Image.open(src)
    w, h = im.size
    # chart is centered vertically in the 740px viewport: take the middle band
    top = int(h * 0.28)
    bottom = int(h * 0.72)
    im.crop((0, top, w, bottom)).save(dst)
    print(f"{src} -> {dst} crop {(top, bottom)}")
