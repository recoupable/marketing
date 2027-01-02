import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
from functools import lru_cache
from .brand import CASES, FONT, MONO, ROOT, WIDTH, HEIGHT, FPS
from .frames import renderer


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


@lru_cache(maxsize=1)
def renderer_digest():
    """Include every rendering dependency, independent of checkout location."""
    scripts = Path(__file__).resolve().parent
    files = sorted(scripts.glob("*.py")) + [
        scripts.parent / "render.py", FONT, MONO, ROOT / "public/brand/recoup-wordmark-white.svg"
    ]
    identity = hashlib.sha256()
    for path in files:
        identity.update(path.name.encode())
        identity.update(bytes.fromhex(digest(path)))
    return identity.hexdigest()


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
        item={"id":id_,"version":asset["version"],"sha256":digest(movie),"poster":digest(image),"renderer":renderer_digest()}
        for path in (image,movie):
            os.replace(path,directory/path.name)
        return item
