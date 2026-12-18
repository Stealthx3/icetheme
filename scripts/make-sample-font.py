#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Draws the sample pack's test font, "IceTheme Sample Sans" (CC0-1.0): blocky outlines for
# .notdef, space and the letters of "Ice", enough for the compiler's font conversion tests.
# Needs fontTools. Writes spec/samples/full/assets/fonts/sample-sans.ttf.
import os, sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
out = os.path.join(root, 'spec/samples/full/assets/fonts/sample-sans.ttf')

def rects(*boxes):
    pen = TTGlyphPen(None)
    for x0, y0, x1, y1 in boxes:
        pen.moveTo((x0, y0)); pen.lineTo((x0, y1)); pen.lineTo((x1, y1)); pen.lineTo((x1, y0)); pen.closePath()
    return pen.glyph()

glyphs = {
    '.notdef': rects((50, 0, 450, 700)),
    'space': rects(),
    'I': rects((200, 0, 300, 700)),
    'c': rects((80, 0, 180, 500), (80, 0, 420, 100), (80, 400, 420, 500)),
    'e': rects((80, 0, 180, 500), (80, 0, 420, 100), (80, 200, 420, 300), (80, 400, 420, 500), (320, 200, 420, 500)),
}
order = list(glyphs)
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(order)
fb.setupCharacterMap({0x20: 'space', 0x49: 'I', 0x63: 'c', 0x65: 'e'})
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({g: (500, 0) for g in order})
fb.setupHorizontalHeader(ascent=800, descent=-200)
fb.setupNameTable({'familyName': 'IceTheme Sample Sans', 'styleName': 'Regular', 'copyright': 'CC0-1.0, IceTheme sample', 'uniqueFontIdentifier': 'IceThemeSampleSans-Regular', 'fullName': 'IceTheme Sample Sans', 'psName': 'IceThemeSampleSans-Regular', 'version': 'Version 1.000'})
fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200)
fb.setupPost()
fb.setupHead(unitsPerEm=1000, created=0, modified=0)  # fixed timestamps keep the file reproducible
os.makedirs(os.path.dirname(out), exist_ok=True)
fb.save(out)
print(out[len(root) + 1:], os.path.getsize(out), 'bytes')
