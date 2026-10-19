#!/usr/bin/env python3
"""Generate flat-design demo pictures for the Grocy seed (0.8.0):
a milk carton for the product and a plate of syrniki for the recipe."""
from PIL import Image, ImageDraw

def milk(path: str) -> None:
    img = Image.new("RGB", (480, 480), (226, 238, 248))
    d = ImageDraw.Draw(img)
    # carton body
    d.polygon([(150, 150), (330, 150), (330, 400), (150, 400)], fill=(248, 250, 252))
    # roof
    d.polygon([(150, 150), (240, 90), (330, 150)], fill=(214, 226, 240))
    # side shadow
    d.polygon([(300, 150), (330, 150), (330, 400), (300, 400)], fill=(232, 240, 248))
    # label stripe
    d.rectangle([150, 250, 330, 330], fill=(91, 151, 200))
    # label wave
    d.ellipse([120, 300, 220, 380], fill=(248, 250, 252))
    # drop accent
    d.ellipse([255, 285, 285, 315], fill=(248, 250, 252))
    # spout cap
    d.rectangle([225, 60, 255, 95], fill=(120, 160, 196))
    # ground shadow
    d.ellipse([130, 390, 350, 425], fill=(198, 214, 232))
    img.save(path, "PNG")

def syrniki(path: str) -> None:
    img = Image.new("RGB", (480, 480), (246, 236, 222))
    d = ImageDraw.Draw(img)
    # plate
    d.ellipse([60, 250, 420, 430], fill=(250, 246, 240))
    d.ellipse([95, 275, 385, 405], fill=(240, 232, 220))
    # bottom pancake
    d.ellipse([130, 260, 350, 350], fill=(222, 176, 92))
    d.ellipse([150, 272, 330, 332], fill=(233, 195, 120))
    # top pancake
    d.ellipse([160, 205, 320, 295], fill=(222, 176, 92))
    d.ellipse([178, 217, 302, 277], fill=(233, 195, 120))
    # sour cream dollop
    d.ellipse([205, 175, 275, 235], fill=(252, 250, 246))
    d.ellipse([220, 190, 260, 222], fill=(246, 242, 236))
    # berries
    d.ellipse([268, 160, 300, 192], fill=(160, 62, 100))
    d.ellipse([240, 150, 266, 176], fill=(186, 84, 120))
    d.ellipse([300, 175, 326, 201], fill=(160, 62, 100))
    # fork hint
    d.line([380, 210, 420, 170], fill=(200, 196, 190), width=10)
    img.save(path, "PNG")

milk("/tmp/kladovaya-milk.png")
syrniki("/tmp/kladovaya-syrniki.png")
print("generated: /tmp/kladovaya-milk.png /tmp/kladovaya-syrniki.png")
