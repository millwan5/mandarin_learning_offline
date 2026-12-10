"""Prints the top bar wordmark as an inline SVG: "MandaCat" set in a friendly rounded font
(Fredoka SemiBold, SIL Open Font License 1.1), with the letter outlines copied into the SVG as paths,
so the app ships no font file and needs no network.

Paste the output into the .brand element of index.html. Colours come from the .wordmark rules
in style.css (first word in the text colour, second in brand orange).

  pip install fonttools brotli uharfbuzz
  python3 tools/make_wordmark.py path/to/fredoka-latin-600-normal.woff2 > wordmark.svg

The font file is in the npm package @fontsource/fredoka (files/fredoka-latin-600-normal.woff2).
"""
import io
import sys
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

WORDS = ["Manda", "Cat"]   # first word takes the text colour, second the brand orange

font = TTFont(sys.argv[1])
raw = io.BytesIO()
font.flavor = None           # HarfBuzz reads plain TrueType, not WOFF2
font.save(raw)
shaper = hb.Font(hb.Face(raw.getvalue()))
glyphs, order = font.getGlyphSet(), font.getGlyphOrder()

buf = hb.Buffer()
buf.add_str("".join(WORDS))
buf.guess_segment_properties()
hb.shape(shaper, buf, {"kern": True})

paths, x, top, bottom = [[] for _ in WORDS], 0, 0, 0
for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
    name = order[info.codepoint]
    which = 0 if info.cluster < len(WORDS[0]) else 1
    pen = SVGPathPen(glyphs, ntos=lambda v: ("%.1f" % v).rstrip("0").rstrip("."))
    glyphs[name].draw(TransformPen(pen, (1, 0, 0, -1, x + pos.x_offset, 0)))   # flip to SVG's y
    paths[which].append(pen.getCommands())
    bounds = BoundsPen(glyphs)
    glyphs[name].draw(bounds)
    if bounds.bounds:
        bottom, top = min(bottom, bounds.bounds[1]), max(top, bounds.bounds[3])
    x += pos.x_advance

print('<svg class="wordmark" viewBox="0 %g %g %g" role="img" aria-label="Manda Cat">' % (-top, x, top - bottom)
      + '<path class="wm-a" d="%s"/><path class="wm-b" d="%s"/></svg>' % (" ".join(paths[0]), " ".join(paths[1])))
