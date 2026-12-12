#!/usr/bin/env python3
"""
Builds the two small symbol fonts at the top of tizen/css/app.css (base64 inside the CSS, so the silent CSS update
carries them too). The 2017 TVs (Tizen 3.0) have no glyph for symbols like ⌫ ⏰ ⟳ or the emoji: they showed as empty
boxes. The fonts are first in the body's font-family, limited by unicode-range to exactly these characters, so every
text, toast and Android string that uses one renders it; all other text keeps the TV fonts.

  FASym   = DejaVu Sans subset (Bitstream Vera licence / public domain changes), npm: dejavu-fonts-ttf
  FAEmoji = Noto Emoji subset (SIL Open Font License 1.1, monochrome), npm: @fontsource/noto-emoji

Run: pip install fonttools; npm pack dejavu-fonts-ttf @fontsource/noto-emoji (unpacked into DIR), then
     python3 tizen/tools/symbol-font.py DIR   → prints the CSS to paste over the block between the FONTS markers.
A new symbol in the TV texts: add it below, run again (tizen/test/run.js fails while a symbol is not covered).
"""
import base64, io, sys
from fontTools import subset
from fontTools.ttLib import TTFont

SYM = "←↑→↓⋯⌫▢▲▶▼◀○●☀☁★☐☑⚠✓✗❄⟲⟳⬇✎✕✔↻"
EMOJI = "⏰⛈🌙🌡🌤🌦🌧🌫📱🔒🔓📺🎬"

def build(src, chars):
    font = TTFont(src)
    cmap = font.getBestCmap()
    chars = [c for c in chars if ord(c) in cmap]
    opts = subset.Options(); opts.flavor = "woff"; opts.hinting = False; opts.desubroutinize = True; opts.drop_tables += ["FFTM"]
    s = subset.Subsetter(opts); s.populate(unicodes=[ord(c) for c in chars] + [0xFE0F]); s.subset(font)
    buf = io.BytesIO(); font.flavor = "woff"; font.save(buf)
    rng = ",".join("U+%X" % ord(c) for c in chars)
    return base64.b64encode(buf.getvalue()).decode(), rng

d = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fonts"
a, ra = build(d + "/dejavu-fonts-ttf-2.37.3/package/ttf/DejaVuSans.ttf", SYM)
b, rb = build(d + "/fontsource-noto-emoji-5.3.3/package/files/noto-emoji-emoji-400-normal.woff", EMOJI)
print("/* FONTS: symbols the TV fonts lack (tools/symbol-font.py; DejaVu Sans subset, Bitstream Vera licence; Noto Emoji subset, SIL OFL 1.1) */")
print("@font-face { font-family: 'FASym'; src: url(data:application/font-woff;base64,%s) format('woff'); unicode-range: %s; }" % (a, ra))
print("@font-face { font-family: 'FAEmoji'; src: url(data:application/font-woff;base64,%s) format('woff'); unicode-range: %s,U+FE0F; }" % (b, rb))
print("/* /FONTS */")
