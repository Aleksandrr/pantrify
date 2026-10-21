#!/usr/bin/env python3
"""Pixel-level ground truth of the user's screenshot bottom nav (1080x2376)."""
import sys
from PIL import Image

def log(*a):
    print(*a, file=sys.stderr, flush=True)

img = Image.open('/home/z/my-project/upload/Screenshot_2026-10-20-22-20-21-21_40deb401b9ffe8e1df2f1cc5ba480b12.jpg').convert('RGB')
w, h = img.size
log(f'image: {w}x{h}')

# --- 1. Locate the nav bar: find the horizontal border line (border-t) near the bottom.
# Scan rows from bottom up, look for a row where many pixels are dark-ish (line) across full width.
def row_stats(y):
    dark = light = 0
    for x in range(0, w, 8):
        r, g, b = img.getpixel((x, y))
        if r + g + b < 240:
            dark += 1
        else:
            light += 1
    return dark

border_y = None
for y in range(h - 1, int(h * 0.75), -1):
    if row_stats(y) > (w // 8) * 0.85:  # mostly dark across width
        border_y = y
        break
log(f'nav border-t row: y={border_y}')

# --- 2. Inside nav strip (border_y..h), find per-column-band content.
nav_top = border_y if border_y else int(h * 0.9)
nav_h = h - nav_top
log(f'nav strip height: {nav_h}px physical')

# Split nav into 5 equal bands (5 items). In each band find:
#  - the icon circle: dark (near-black) blob
#  - the caption text: mid-gray pixels below
def band_analysis(x0, x1):
    # find dark pixels (near black) - circle candidates
    dark_pts = []
    text_pts = []
    for y in range(nav_top, h):
        for x in range(x0, x1, 4):
            r, g, b = img.getpixel((x, y))
            if r + g + b < 200:  # near black
                dark_pts.append((x, y))
            elif 300 < r + g + b < 660:  # mid gray = text
                text_pts.append((x, y))
    return dark_pts, text_pts

# --- 3. Focus: FIRST slot = left 1/5 of the nav strip
x0, x1 = 0, w // 5
dark_pts, text_pts = band_analysis(x0, x1)
if dark_pts:
    xs = [p[0] for p in dark_pts]; ys = [p[1] for p in dark_pts]
    log(f'FIRST SLOT dark blob bbox: x {min(xs)}-{max(xs)} (w={max(xs)-min(xs)}), y {min(ys)}-{max(ys)} (hgt={max(ys)-min(ys)}); count={len(dark_pts)}')
    cx = (min(xs) + max(xs)) / 2
    log(f'  blob center x={cx:.0f}; band center x={(x0+x1)/2:.0f}')
    # circle vertical extent vs screen bottom
    log(f'  blob bottom y={max(ys)} vs image bottom {h-1}: {h-1-max(ys)}px to edge')
if text_pts:
    xs = [p[0] for p in text_pts]; ys = [p[1] for p in text_pts]
    log(f'FIRST SLOT caption(text) bbox: x {min(xs)}-{max(xs)}, y {min(ys)}-{max(ys)}; count={len(text_pts)}')
    log(f'  caption bottom y={max(ys)} vs image bottom {h-1}: {h-1-max(ys)}px below; cut off screen: {"YES" if max(ys) >= h-3 else "no"}')

# --- 4. Compare caption vertical position across ALL 5 slots (same y?)
log('')
log('caption text rows per slot band:')
for i in range(5):
    bx0, bx1 = i * w // 5, (i + 1) * w // 5
    _, tp = band_analysis(bx0, bx1)
    if tp:
        ys = sorted(p[1] for p in tp)
        # median band of text
        log(f'  slot{i+1}: text y-range {ys[0]}-{ys[-1]} (n={len(tp)})')
    else:
        log(f'  slot{i+1}: no text pixels found')

# --- 5. Save tight crops for VLM: first slot icon only, caption row only
icon_y1 = max(nav_top + 8, min(h - 1, nav_top + max(nav_h // 2, 8)))
icon = img.crop((0, nav_top, w // 5, icon_y1))
icon = icon.resize((icon.width * 3, icon.height * 3), Image.LANCZOS)
icon.save('/home/z/my-project/scripts/user-slot1-icon.png')
cap_y0 = min(h - 2, nav_top + max(nav_h // 2, 8))
cap = img.crop((0, cap_y0, w // 5, h))
cap = cap.resize((cap.width * 3, cap.height * 3), Image.LANCZOS)
cap.save('/home/z/my-project/scripts/user-slot1-caption.png')
log('saved icon/caption crops of slot 1')
