"""Render original vertical Recoup campaign drafts from the generated creative file. No network or voice service."""

import argparse
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
from visuals.brand import CASES, FONT, MONO
from visuals.encode import digest, render, renderer_digest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir",type=Path,required=True)
    parser.add_argument("--only",choices=CASES)
    args = parser.parse_args()
    os.umask(0o077)
    path = args.dir.absolute()
    if any(p.is_symlink() for p in (path, *path.parents)) or Path(os.path.abspath(path)) != path.resolve():
        raise ValueError("Use a private path without symlinks")
    directory = args.dir.resolve()
    if (directory.stat().st_mode & 0o777) != 0o700 or (directory/"creative.json").is_symlink():
        raise ValueError("Choose a private, generated GTM directory")
    if not FONT.is_file() or not MONO.is_file():
        raise RuntimeError("Install the marketing root dependencies to provide both brand fonts")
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
                if old and old["renderer"]==renderer_digest() and old["version"]==a["version"] and all(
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
