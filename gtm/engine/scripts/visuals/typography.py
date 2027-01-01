import io
from functools import lru_cache
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageDraw, ImageFont
from .brand import FONT, MONO, INK


@lru_cache(maxsize=5)
def font_bytes(weight):
    f = TTFont(MONO if weight == 0 else FONT)
    if weight:
        f = instantiateVariableFont(f, {"wght": weight})
    f.flavor = None
    stream = io.BytesIO()
    f.save(stream)
    return stream.getvalue()


@lru_cache(maxsize=128)
def font(size, weight=650):
    return ImageFont.truetype(io.BytesIO(font_bytes(weight)), size)


def title(text, bounding, start, weight, color, max_lines):
    w, h = bounding
    for size in range(start, 39, -2):
        f = font(size, weight)
        lines = []
        for word in text.split():
            if not lines or f.getlength(lines[-1] + " " + word) > w - 10:
                lines.append(word)
            else:
                lines[-1] += " " + word
        if any(f.getlength(line) > w - 10 for line in lines) or len(lines) > max_lines:
            continue
        # Balance ragged lines so the last word or a single article does not dominate a card.
        tokens=text.split()
        @lru_cache(maxsize=None)
        def balanced(offset,count):
            if count==0:
                return (0, []) if offset==len(tokens) else (float("inf"), [])
            best=(float("inf"), [])
            for end in range(offset+1,len(tokens)-count+2):
                line=" ".join(tokens[offset:end])
                length=f.getlength(line)
                if length>w-10:
                    break
                delta, tail=balanced(end,count-1)
                cost=(w-length)**2+delta
                if cost<best[0]:
                    best=(cost,[line]+tail)
            return best
        lines=balanced(0,len(lines))[1] or lines
        lead = round(size * 1.09)
        block = Image.new("RGBA", (w, lead * len(lines) + 68))
        draw = ImageDraw.Draw(block)
        for idx, line in enumerate(lines):
            draw.text((4, 10 + idx * lead + size), line, font=f, fill=color, anchor="ls")
        bounds = block.getbbox()
        if bounds and bounds[3] - bounds[1] <= h:
            return block.crop(bounds)
    raise ValueError("The reviewed line does not fit the frame")


def words(draw, xy, text, size, weight=650, color=INK, align="lm", bound=900):
    f = font(size, weight)
    if f.getlength(text) > bound:
        raise ValueError("A label exceeds its available width")
    draw.text(xy, text, fill=color, font=f, anchor=align)
