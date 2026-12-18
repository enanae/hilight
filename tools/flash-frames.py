"""
Find flashes in the stability probe's films (e2e/stability-probe.e2e.mjs).

    python3 tools/flash-frames.py <out>/frames/<size>

A flash is a frame, or a short run of frames under 200 ms, that looks clearly unlike the frames before and after it,
while those two look alike: the screen changed for a moment and changed back. Also reported: the largest change in
brightness between two frames in a row (a whole screen going light or dark at once). Prints one line per finding,
with the frame files, so they can be looked at.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

SMALL = (48, 96)
FLASH_MS = 200


def load(path):
    img = Image.open(path).convert("L").resize(SMALL)
    return np.asarray(img, dtype=np.int16)


def differs(a, b):
    """The share of the screen (0-1) where two frames differ by more than a faint change."""
    return float((np.abs(a - b) > 40).mean())


def scan(task_dir):
    meta = json.loads((task_dir / "frames.json").read_text())
    frames = meta["frames"]
    if len(frames) < 3:
        return []
    pics = [load(task_dir / f["file"]) for f in frames]
    times = [f["t"] for f in frames]
    found = []
    for i in range(1, len(pics) - 1):
        for j in range(i + 1, min(i + 6, len(pics))):
            # frames i..j-1 are the moment; i-1 and j the frames around it
            if times[j] - times[i] > FLASH_MS:
                break
            around = differs(pics[i - 1], pics[j])
            moment = max(differs(pics[i - 1], pics[k]) for k in range(i, j))
            if moment > 0.08 and around < moment / 4:
                found.append(
                    {
                        "kind": "flash",
                        "frames": [frames[k]["file"] for k in range(i - 1, j + 1)],
                        "ms": round(times[j] - times[i]),
                        "changed": round(moment * 100),
                        "after": round(around * 100),
                    }
                )
                break
    bright = [float(p.mean()) for p in pics]
    jumps = [(abs(bright[i] - bright[i - 1]), i) for i in range(1, len(pics))]
    top = max(jumps)
    if top[0] > 40:
        i = top[1]
        found.append({"kind": "brightness", "frames": [frames[i - 1]["file"], frames[i]["file"]], "change": round(top[0])})
    return found


def main():
    root = Path(sys.argv[1])
    for task_dir in sorted(p for p in root.iterdir() if p.is_dir()):
        for f in scan(task_dir):
            print(f"{task_dir.name}: {json.dumps(f)}")


if __name__ == "__main__":
    main()
