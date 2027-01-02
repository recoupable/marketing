from urllib.parse import urlparse
from PIL import Image, ImageDraw
from .brand import BLUE, CASES, HEIGHT, INK, LIME, PAPER, SLATE, WHITE, WIDTH
from .typography import title, words
from .effects import decoration, ease, logo, place, row_layer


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
