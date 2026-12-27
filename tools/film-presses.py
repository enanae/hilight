#!/usr/bin/env python3
"""One film of several presses, from the pictures e2e/press-steps-probe.e2e.mjs keeps (STEPS_FILM=<folder>).

    python3 tools/film-presses.py <folder> <out.mp4> "tap-a-word=Tap a word" "next-word=Go to the next word" ...

Each press is played as it happened, then four times slower, with a dot where the finger is and the time since it came
down. Needs Pillow, ffmpeg and the Inter font (Debian: fonts-inter).
"""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FPS = 30
SCALE = 1.6
PHONE = (375, 812)
MARGIN = 20
HEADER = 116
PAPER, INK, GREY = (244, 236, 221), (30, 28, 24), (110, 102, 90)
FONT = '/usr/share/fonts/opentype/inter/Inter-%s.otf'
BEFORE_MS, AFTER_MS = 500, 700
SLOWER = 4
SLOW_UNTIL_MS = 700

SIZE = tuple(2 * round(v / 2) for v in (PHONE[0] * SCALE + 2 * MARGIN, PHONE[1] * SCALE + HEADER + MARGIN))
TITLE, NOTE = ImageFont.truetype(FONT % 'SemiBold', 30), ImageFont.truetype(FONT % 'Regular', 22)


def finger_at(path, up, ms):
    """Where the finger is at `ms`, or None while it is off the screen."""
    if ms < 0 or ms > up or not path:
        return None
    return next(point for point in reversed(path) if point[0] <= max(ms, path[0][0]))[1:]


def draw(screen, title, speed, ms, finger):
    frame = Image.new('RGB', SIZE, PAPER)
    frame.paste(screen, (MARGIN, HEADER))
    pen = ImageDraw.Draw(frame)
    pen.text((MARGIN, 22), title, font=TITLE, fill=INK)
    pen.text((MARGIN, 66), speed, font=NOTE, fill=GREY)
    clock = f'{max(ms, 0) / 1000:.2f} s'
    pen.text((SIZE[0] - MARGIN - pen.textlength(clock, font=TITLE), 60), clock, font=TITLE, fill=INK)
    if finger:
        x, y = MARGIN + finger[0] * SCALE, HEADER + finger[1] * SCALE
        dot = Image.new('RGBA', SIZE, (0, 0, 0, 0))
        ImageDraw.Draw(dot).ellipse((x - 30, y - 30, x + 30, y + 30), fill=(47, 111, 208, 120), outline=(47, 111, 208, 255), width=3)
        frame.paste(dot, (0, 0), dot)
    return frame


def frames(folder, title):
    film = json.loads((folder / 'film.json').read_text())
    size = tuple(round(v * SCALE) for v in PHONE)
    screens = [Image.open(folder / f'{i}.png').convert('RGB').resize(size, Image.LANCZOS) for i in range(len(film['times']))]

    def at(ms, speed):
        shown = max(i for i, time in enumerate(film['times']) if i == 0 or time <= ms)
        return draw(screens[shown], title, speed, ms, finger_at(film['path'], film['up'], ms))

    step = 1000 / FPS
    end = film['done'] + AFTER_MS
    for i in range(round((BEFORE_MS + end) / step)):
        yield at(i * step - BEFORE_MS, 'As it happened')
    slow_end = min(film['done'] + 100, max(SLOW_UNTIL_MS, film['result'] + 100))
    for i in range(round(slow_end * SLOWER / step)):
        yield at(i * step / SLOWER, 'Four times slower')
    for _ in range(FPS // 2):
        yield at(slow_end, 'Four times slower')


def main():
    folder, out, *steps = sys.argv[1:]
    encoder = subprocess.Popen(
        ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{SIZE[0]}x{SIZE[1]}', '-r', str(FPS), '-i', '-',
         '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
        stdin=subprocess.PIPE,
    )
    for step in steps:
        name, title = step.split('=', 1)
        for frame in frames(Path(folder) / name, title):
            encoder.stdin.write(frame.tobytes())
    encoder.stdin.close()
    sys.exit(encoder.wait())


if __name__ == '__main__':
    main()
