import io
import math
import subprocess
from PIL import Image, ImageDraw
from .brand import ROOT, INK, LIME, SLATE, WHITE
from .typography import font, words


def ease(x):
    return 1 - (1 - min(1.0, max(0.0, x))) ** 3


def place(img, layer, x, y, amount=1.0):
    if amount <= 0:
        return
    mask = layer.getchannel("A")
    if amount < 1:
        mask = mask.point(lambda a: round(a * amount))
    img.paste(layer, (round(x), round(y)), mask)


def logo():
    path = ROOT / "public/brand/recoup-wordmark-white.svg"
    png = subprocess.check_output(["rsvg-convert", "-w", "340", str(path)])
    img = Image.open(io.BytesIO(png)).convert("RGBA")
    return img.crop(img.getbbox())


def row_layer(label, value, last):
    layer = Image.new("RGBA", (814, 140))
    draw = ImageDraw.Draw(layer)
    draw.rounded_rectangle((0, 0, 813, 139), 24, fill=LIME if last else WHITE)
    words(draw, (31, 68), label, 30, 500, SLATE if not last else INK, bound=265)
    size = 46
    while font(size, 680).getlength(value) > 462:
        size -= 1
    words(draw, (782, 68), value, size, 680, align="rm", bound=465)
    return layer


def decoration(draw, x, y, style, t, color):
    if style == "rights":
        for j in range(4):
            r = 16 + j * 13
            a = (t * 45 + j * 39) % 360
            draw.arc((x-r, y-r, x+r, y+r), a, a+292, fill=color, width=6)
        draw.ellipse((x-6,y-6,x+6,y+6),fill=color)
    elif style == "finance":
        for j in range(5):
            h = 18 + 12 * j + int(10 * math.sin(t * 4 + j * 1.6))
            draw.rounded_rectangle((x-51+j*23, y+40-h, x-37+j*23,y+40),6,fill=color)
    else:
        for j in range(3):
            shift = int(math.sin(t * 2 + j) * 12)
            draw.rounded_rectangle((x - 45+shift, y - 36+j*30, x+35+shift,y-18+j*30),8,fill=color)
