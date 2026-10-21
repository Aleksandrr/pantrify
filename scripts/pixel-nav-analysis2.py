#!/usr/bin/env python3
"""Robust pixel ground truth of the user's bottom nav (1080x2376, light theme)."""
import sys
from PIL import Image

def log(*a):
    print(*a, file=sys.stderr, flush=True)

img = Image.open('/home/z/my-project/upload/Screenshot_2026-10-20-22-20-21-21_40deb401b9ffe8e1df2f1cc5ba480b12.jpg').convert('RGB')
w, h = img.size
log(f'image: {w}x{h}')

region_top = h - 420  # search zone: bottom ~420 physical px

# 1) per-row mean brightness to find the nav's top border (divider line)
rows = []
for y in range(region_top, h):
    s = 0
    n = 0
    for x in range(0, w, 12):
        r, g, b = img.getpixel((x, y))
        s += (r + g + b) / 3
        n += 1
    rows.append((y, s / n))

# divider: local dip in brightness sustained across width
divider = None
for i in range(2, len(rows) - 2):
    y, m = rows[i]
    if m < rows[i - 2][1] - 6 and m < rows[i + 2][1] - 6 and m < 235:
        divider = y
        break
log(f'divider candidate row: {divider}')

# 2) per-slot-band text rows (gray text) and near-black blob, below divider (or in bottom 200px if none)
nav_top = divider if divider else h - 200

def band_stats(x0, x1):
    black = []
    gray = []
    blue = []
    for y in range(nav_top, h):
        for x in range(x0, x1, 3):
            r, g, b = img.getpixel((x, y))
            if r + g + b < 240:
                black.append((x, y))
            elif 250 <= r + g + b < 700:
                gray.append((x, y))
            # blue-ish (primary color active state): b notably > r
            if b - r > 40 and b > 120:
                blue.append((x, y))
    return black, gray, blue

for i in range(5):
    x0, x1 = i * w // 5 + 6, (i + 1) * w // 5 - 6
    black, gray, blue = band_stats(x0, x1)
    def rng(pts):
        if not pts:
            return None
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        return (min(xs), max(xs), min(ys), max(ys), len(pts))
    br = rng(black); gr = rng(gray); bl = rng(blue)
    log(f'slot{i+1} [x {x0}-{x1}]:')
    log(f'  near-black: {br}')
    log(f'  gray-text:  {gr}')
    log(f'  blue:       {bl}')

# 3) how close is the lowest text to the screen bottom edge?
lowest_text = 0
for i in range(5):
    x0, x1 = i * w // 5 + 6, (i + 1) * w // 5 - 6
    _, gray, _ = band_stats(x0, x1)
    if gray:
        lowest_text = max(lowest_text, max(p[1] for p in gray))
log(f'lowest gray text pixel y={lowest_text}; screen bottom={h-1}; distance={h-1-lowest_text}px')

# 4) crops for VLM: full nav strip and slot1 detail
nav = img.crop((0, max(0, nav_top - 10), w, h))
nav.save('/home/z/my-project/scripts/user-nav-strip.png')
log(f'nav strip saved: y {max(0, nav_top-10)}..{h} (h={h - max(0, nav_top-10)})')
