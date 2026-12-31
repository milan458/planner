"""Turns words into real letter outlines from the app's own font, with its kerning, for the 3D letters. Run: python3 glyphs.py"""
import io, json
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
font = instantiateVariableFont(TTFont("assets/inter-tight.woff2"), {"wght": 600}); font.flavor = None
raw = io.BytesIO(); font.save(raw)
face = hb.Font(hb.Face(raw.getvalue())); glyphs = font.getGlyphSet(); order = font.getGlyphOrder()
out = {}
for word in ["Good", "to go", "Dayline"]:
    buf = hb.Buffer(); buf.add_str(word); buf.guess_segment_properties(); hb.shape(face, buf)
    x, letters = 0, []
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        pen = SVGPathPen(glyphs); glyphs[order[info.codepoint]].draw(pen)
        if pen.getCommands(): letters.append({"x": x + pos.x_offset, "d": pen.getCommands()})
        x += pos.x_advance
    out[word] = {"width": x, "letters": letters}
out["em"] = font["head"].unitsPerEm
json.dump(out, open("assets/letters.json", "w"))
