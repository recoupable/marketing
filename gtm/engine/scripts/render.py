"""Render original vertical Recoup campaign drafts from the generated creative file. No network or voice service."""

import argparse
import hashlib
import io
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from functools import lru_cache
from urllib.parse import urlparse

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageDraw, ImageFont

WIDTH, HEIGHT, FPS = 1080, 1920, 24
ROOT = Path(__file__).resolve().parents[3]
FONT = ROOT / "node_modules" / "@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2"
MONO = ROOT / "node_modules" / "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2"
INK, GREEN, PAPER, WHITE = "#132B26", "#153F34", "#F0F6EA", "#FFFFFF"
LIME, FADE, SLATE, BLUE = "#D6FF62", "#BDD2CA", "#47645F", "#007EBD"
# Illustrative inputs and review decisions. No customer records, endorsements or performance claims.
CASES = {
    "transfer": ("Catalog intake", "rights", [("Delivery ID", "US-A01"), ("Imported ID", "US-A10"), ("Next step", "Check the mapping")]),
    "balance": ("Royalty close", "finance", [("Source · USD", "12,400"), ("Import · USD", "12,100"), ("Difference", "$300 to review")]),
    "territory": ("Rights review", "rights", [("Deal A · UK", "Jan to Jun"), ("Deal B · UK", "May to Dec"), ("Overlap", "May and June")]),
    "diligence": ("Diligence", "finance", [("Model A", "8% growth"), ("Model B", "5% growth"), ("Check", "Source of forecast")]),
    "exceptions": ("Royalty close", "rights", [("Statement", "Line 174"), ("Difference", "$68.20"), ("Owner", "Royalties team")]),
    "forecast": ("Cash forecast", "finance", [("October earnings", "$24,000"), ("Paid to date", "$16,000"), ("Due in January", "$8,000")]),
    "spike": ("Catalog review", "finance", [("Statement total", "$35,000"), ("One-time sync", "$15,000"), ("Other income", "$20,000")]),
    "splits": ("Writer shares", "rights", [("Writer A", "60%"), ("Writer B", "50%"), ("Claimed", "110% · review")]),
    "license": ("License review", "rights", [("Request", "UK · July"), ("Master term", "Ends in June"), ("Action", "Seek renewal")]),
    "pilot": ("Royalty review", "rights", [("Baseline", "10 tracks"), ("Trial", "Same statement"), ("Compare", "Time and misses")]),
}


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


def renderer(asset):
    label, style, data = CASES[asset["id"]]
    brand = logo()
    base = Image.new("RGB", (WIDTH, HEIGHT), INK)
    draw = ImageDraw.Draw(base)
    place(base, brand, 87, 153)
    words(draw, (87, 342), label.upper(), 29, 0, LIME)
    draw.line((87, 398, 967, 398), fill="#406257", width=3)
    heads = [
        title(s["line"], (872, 468), [123, 91, 81, 112][i], [720,620,600,715][i], LIME if i == 3 else WHITE, [4,5,6,4][i])
        for i, s in enumerate(asset["script"])
    ]
    rows = [row_layer(k,v,i==2) for i,(k,v) in enumerate(data)]
    panel = Image.new("RGBA", (882, 605))
    p = ImageDraw.Draw(panel)
    p.rounded_rectangle((0,0,881,604),38,fill=PAPER)
    words(p,(37,68),asset["frame"],44,700,bound=588)
    words(p,(842,69),"EXAMPLE",24,0,SLATE,align="rm",bound=148)
    domain = urlparse(asset["urls"]["meta"]).hostname
    destination = domain + asset["path"]
    call = title(destination,(858,110),49,550,WHITE,2)
    steps = [title(s,(755,82),49,570,WHITE,1) for s in asset["steps"]]

    def frame(t):
        idx = 3 if t>=12 else 2 if t>=7 else 1 if t>=3 else 0
        start = asset["script"][idx]["at"]
        progress = ease((t-start)/.39)
        if idx==0:
            progress = .75 + .25 * progress
        im = base.copy()
        d = ImageDraw.Draw(im)
        decoration(d,903,206,style,t,LIME)
        d.line((87,398,87+round(880*t/15),398),fill=LIME,width=4)
        place(im,heads[idx],88,452+round(36*(1-progress)),progress)
        if idx < 3:
            place(im,panel,87,984)
            for j,row in enumerate(rows):
                x = ease((t-(j*.28+.10))/.55)
                if j==2 and t<3:
                    x=0
                elif j==2:
                    x=ease((t-3.1)/.5)
                if j==2 and t<3.1:
                    d.rounded_rectangle((121,1414,934,1553),24,outline="#96B2A3",width=3)
                    words(d,(526,1481),"What needs review?",40,540,SLATE,align="mm")
                place(im,row,121+round(32*(1-x)),1108+j*153,x)
            if idx==2:
                x = ease((t-7)/.72)
                d.rounded_rectangle((121,1414,121+max(7,round(813*x)),1421),4,fill=BLUE)
        else:
            for j,step in enumerate(steps):
                move=ease((t-12-j*.14)/.42)
                y=971+j*134
                d.line((87,y,967,y),fill="#42675A",width=2)
                words(d,(88,y+65),"0"+str(j+1),35,0,LIME)
                place(im,step,188+round((1-move)*26),y+65-step.height/2,move)
            place(im,call,89,1478,ease((t-12.38)/.3))
        return im
    return frame


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def render(directory, asset):
    if asset["id"] not in CASES or [s["at"] for s in asset["script"]] != [0,3,7,12]:
        raise ValueError("Unknown or mistimed storyboard")
    frame=renderer(asset)
    id_=asset["id"]
    with tempfile.TemporaryDirectory(dir=directory) as scratch:
        tmp = Path(scratch)
        image = tmp / (id_+".png")
        frame(1.8).save(image)
        for second in (4,8,14):
            frame(second)
        movie = tmp / (id_+".mp4")
        args=["ffmpeg","-loglevel","error","-f","rawvideo","-pix_fmt","rgb24","-s","1080x1920","-r",str(FPS),"-i","pipe:0",
              "-an","-vcodec","libx264","-threads","3","-preset","veryfast","-crf","17","-pix_fmt","yuv420p","-movflags","+faststart",str(movie)]
        with subprocess.Popen(args,stdin=subprocess.PIPE) as process:
            for i in range(15*FPS):
                process.stdin.write(frame(i/FPS).tobytes())
            process.stdin.close()
            if process.wait()!=0:
                raise RuntimeError("Video encoder failed")
        stats=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-of","json",str(movie)]))["streams"]
        if len(stats)!=1 or stats[0]["width"]!=WIDTH or stats[0]["height"]!=HEIGHT or float(stats[0]["duration"])!=15:
            raise RuntimeError("Unexpected dimensions, duration or audio")
        item={"id":id_,"version":asset["version"],"sha256":digest(movie),"poster":digest(image),"renderer":digest(Path(__file__))}
        for path in (image,movie):
            os.replace(path,directory/path.name)
        return item


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir",type=Path,required=True)
    parser.add_argument("--only",choices=CASES)
    args = parser.parse_args()
    os.umask(0o077)
    if args.dir.absolute() != args.dir.resolve():
        raise ValueError("Use a private path without symlinks")
    directory = args.dir.resolve()
    if directory.stat().st_mode & 0o077 or (directory/"creative.json").is_symlink():
        raise ValueError("Choose a private, generated GTM directory")
    for tool in ["rsvg-convert","ffmpeg","ffprobe"]:
        if not shutil.which(tool):
            raise RuntimeError("Install "+tool+" before rendering")
    with (directory/"operation.lock").open("x") as guard:
        guard.write(str(os.getpid()))
        try:
            assets = json.loads((directory/"creative.json").read_text())
            manifest = directory/"media.json"
            if manifest.is_symlink():
                raise ValueError("Refusing a linked manifest")
            items = json.loads(manifest.read_text()) if manifest.exists() else []
            for a in assets:
                if args.only and args.only!=a["id"]:
                    continue
                if a["id"] not in CASES or not re.fullmatch("[a-f0-9]{64}",a["version"]):
                    raise ValueError("Use the campaign manifest from the GTM build")
                files = [directory/(a["id"]+"."+ext) for ext in ("mp4","png")]
                old = next((v for v in items if v["id"]==a["id"]),None)
                if old and old["renderer"]==digest(Path(__file__)) and old["version"]==a["version"] and all(
                    p.is_file() and not p.is_symlink() and digest(p)==old[k] for p,k in zip(files,("sha256","poster"))):
                    print("Verified",a["id"],flush=True)
                    continue
                item = render(directory,a)
                items = [v for v in items if v["id"]!=a["id"]] + [item]
                with tempfile.NamedTemporaryFile(mode="w",dir=directory,delete=False) as f:
                    json.dump(items,f,indent=2)
                os.replace(f.name,manifest)
                print("Rendered",a["id"],flush=True)
        finally:
            (directory/"operation.lock").unlink(missing_ok=True)


if __name__=="__main__":
    main()
