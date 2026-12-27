#!/usr/bin/env python3
"""Writes tools/keyboard/layouts.json: what every key types, alone and with Shift, in the layouts of xkb-data.

    python3 tools/keyboard/read-layouts.py

xkb-data is the collection of keyboard layouts that Linux uses. It needs libxkbcommon and xkb-data on the computer. The
layouts follow the keyboards sold with Windows computers. A Mac's differ on a few keys, mostly signs.
"""
import ctypes
import json
import pathlib

LAYOUTS = {
    'us': ('US', 'us', ''), 'gb': ('British', 'gb', ''), 'no': ('Norwegian', 'no', ''), 'dk': ('Danish', 'dk', ''),
    'se': ('Swedish and Finnish', 'se', ''), 'de': ('German', 'de', ''), 'ch': ('Swiss German', 'ch', ''),
    'fr': ('French', 'fr', ''), 'be': ('Belgian', 'be', ''), 'es': ('Spanish', 'es', ''), 'it': ('Italian', 'it', ''),
    'pt': ('Portuguese', 'pt', ''), 'br': ('Brazilian', 'br', ''), 'tr': ('Turkish', 'tr', ''), 'cz': ('Czech', 'cz', ''),
    'hu': ('Hungarian', 'hu', ''), 'dvorak': ('US Dvorak', 'us', 'dvorak'), 'ru': ('Russian', 'ru', ''),
    'ua': ('Ukrainian', 'ua', ''), 'gr': ('Greek', 'gr', ''), 'ara': ('Arabic', 'ara', ''), 'il': ('Hebrew', 'il', ''),
    'th': ('Thai', 'th', ''), 'in': ('Hindi', 'in', 'deva'), 'jp': ('Japanese', 'jp', ''),
    'kana': ('Japanese, typing kana', 'jp', 'kana'),
}

# The place of each key as browsers name it (event.code), with its number in Linux.
PLACES = {'Backquote': 41, 'Minus': 12, 'Equal': 13, 'BracketLeft': 26, 'BracketRight': 27, 'Semicolon': 39, 'Quote': 40,
          'Backslash': 43, 'IntlBackslash': 86, 'Comma': 51, 'Period': 52, 'Slash': 53, 'Space': 57}
PLACES.update({f'Digit{(i + 1) % 10}': 2 + i for i in range(10)})
for row, first in (('QWERTYUIOP', 16), ('ASDFGHJKL', 30), ('ZXCVBNM', 44)):
    PLACES.update({f'Key{letter}': first + i for i, letter in enumerate(row)})

X11_OFFSET = 8

xkb = ctypes.CDLL('libxkbcommon.so.0')
for name in ('xkb_context_new', 'xkb_keymap_new_from_names'):
    getattr(xkb, name).restype = ctypes.c_void_p


class Names(ctypes.Structure):
    _fields_ = [(n, ctypes.c_char_p) for n in ('rules', 'model', 'layout', 'variant', 'options')]


def typed(keymap, place, shift):
    """What the key types. A key that waits for the next one (an accent) is "Dead", as browsers call it."""
    found = ctypes.POINTER(ctypes.c_uint32)()
    count = xkb.xkb_keymap_key_get_syms_by_level(ctypes.c_void_p(keymap), PLACES[place] + X11_OFFSET, 0, shift, ctypes.byref(found))
    if count < 1:
        return ''
    name = ctypes.create_string_buffer(64)
    xkb.xkb_keysym_get_name(found[0], name, 64)
    if name.value.startswith(b'dead_'):
        return 'Dead'
    character = xkb.xkb_keysym_to_utf32(found[0])
    return chr(character) if character else ''


def read(layout, variant):
    context = xkb.xkb_context_new(0)
    names = Names(b'evdev', b'pc105', layout.encode(), variant.encode(), b'')
    keymap = xkb.xkb_keymap_new_from_names(ctypes.c_void_p(context), ctypes.byref(names), 0)
    if not keymap:
        raise SystemExit(f'xkb-data has no layout "{layout}" "{variant}"')
    keys = {place: [typed(keymap, place, 0), typed(keymap, place, 1)] for place in PLACES}
    return {place: pair for place, pair in keys.items() if any(pair)}


if __name__ == '__main__':
    layouts = {id_: {'name': name, 'keys': read(layout, variant)} for id_, (name, layout, variant) in LAYOUTS.items()}
    lines = [f' {json.dumps(id_)}: {json.dumps(layout, ensure_ascii=False, separators=(",", ":"))}' for id_, layout in layouts.items()]
    pathlib.Path(__file__).with_name('layouts.json').write_text('{\n' + ',\n'.join(lines) + '\n}\n', encoding='utf-8')
