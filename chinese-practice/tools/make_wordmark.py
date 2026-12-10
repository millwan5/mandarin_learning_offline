"""Prints the top bar wordmark as an inline SVG, built from the letter outlines of Newscade Chonk,
the owner's own display font (repository Newscade, shared/fonts/newscade-chonk.woff2).

The outlines are copied into the SVG as paths, so the app ships no font file. Paste the output into
the .brand element of index.html. Colours come from the .wordmark rules in style.css.

  pip install fonttools brotli
  python3 tools/make_wordmark.py path/to/newscade-chonk.woff2 > wordmark.svg
"""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

WORDS = ["MANDA", "CAT"]   # first word takes the fill colour, second the brand orange
WORD_GAP = 190             # font units (1000 to the em)
LINE = 150                 # outline thickness; half of it shows outside the letters
SHADOW = (45, 70)          # block shadow, right and down

font = TTFont(sys.argv[1])
glyphs, cmap, hmtx = font.getGlyphSet(), font.getBestCmap(), font["hmtx"]
cap = font["OS/2"].sCapHeight


def word(text, x):
    out = []
    for ch in text:
        name = cmap[ord(ch)]
        pen = SVGPathPen(glyphs, ntos=lambda v: ("%.1f" % v).rstrip("0").rstrip("."))
        glyphs[name].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))   # flip to SVG's y, move along
        out.append(pen.getCommands())
        x += hmtx[name][0]
    return " ".join(out), x


a, x = word(WORDS[0], 0)
b, x = word(WORDS[1], x + WORD_GAP)
half, (dx, dy) = LINE / 2, SHADOW
box = "%g %g %g %g" % (-half - 5, -cap - half - 5, x + LINE + dx + 10, cap + LINE + dy + 10)
line = '<path class="wm-line" stroke-width="%d" stroke-linejoin="round"%s d="%s %s"/>'
print('<svg class="wordmark" viewBox="%s" role="img" aria-label="Manda Cat">' % box
      + line % (LINE, ' transform="translate(%d %d)"' % (dx, dy), a, b)
      + line % (LINE, "", a, b)
      + '<path class="wm-a" d="%s"/><path class="wm-b" d="%s"/></svg>' % (a, b))
