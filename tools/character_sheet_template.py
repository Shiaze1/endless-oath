#!/usr/bin/env python3
"""Generates the standard character board template (guide only, not game art).

Opaque dark guide: draw the character on a separate transparent layer and
export only that layer (the delivered board must have a transparent background).

Layout must match STANDARD_SHEET in src/characters/sheets/sheetLayout.ts:
192x192 art px frames, 8 columns, 11 rows (one per animation), feet pivot at
(96, 184), standing body 144 px (35-40% option: 126 px guide).

Usage: python3 tools/character_sheet_template.py docs/templates/prancha_personagem_192.png
Requires Pillow.
"""
import sys
from PIL import Image, ImageDraw

FW, FH, COLS = 192, 192, 8
ANIMS = ["idle", "walk", "run", "attack", "shoot", "cast", "skill", "block", "dodge", "hurt", "death"]
PIVOT = (96, 184)
BODY, BODY_MIN = 144, 126
PLAN = {"idle": 6, "walk": 8, "run": 8, "attack": 6, "shoot": 7, "cast": 8, "skill": 8, "block": 4, "dodge": 5, "hurt": 3, "death": 7}


def main(out: str) -> None:
    img = Image.new("RGBA", (FW * COLS, FH * len(ANIMS)), (16, 14, 18, 255))
    d = ImageDraw.Draw(img)
    for r, anim in enumerate(ANIMS):
        for c in range(COLS):
            x0, y0 = c * FW, r * FH
            used = c < PLAN[anim]
            if used:
                d.rectangle([x0, y0, x0 + FW - 1, y0 + FH - 1], fill=(36, 29, 40, 255))
            d.rectangle([x0, y0, x0 + FW - 1, y0 + FH - 1], outline=(122, 89, 57, 255))
            gy = y0 + PIVOT[1]
            d.line([x0 + 8, gy, x0 + FW - 9, gy], fill=(88, 196, 109, 255))
            top = gy - BODY
            d.line([x0 + 60, top, x0 + 132, top], fill=(232, 199, 137, 255))
            d.line([x0 + 70, gy - BODY_MIN, x0 + 122, gy - BODY_MIN], fill=(232, 199, 137, 110))
            px = x0 + PIVOT[0]
            d.line([px - 6, gy, px + 6, gy], fill=(230, 75, 86, 255), width=1)
            d.line([px, gy - 6, px, gy + 6], fill=(230, 75, 86, 255), width=1)
            d.text((x0 + 5, y0 + 4), f"{anim} {c + 1}" if used else f"({anim} {c + 1})", fill=(238, 229, 216, 255 if used else 110))
        d.text((x0 + 5, y0 + FH - 14), f"linha {r}", fill=(181, 167, 155, 200))
    img.save(out)
    print(f"{out}: {img.width}x{img.height}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "docs/templates/prancha_personagem_192.png")
