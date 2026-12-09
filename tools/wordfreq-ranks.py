#!/usr/bin/env python3
"""
Writes the words of a wordfreq word list (https://github.com/rspeer/wordfreq, data CC BY-SA 4.0), most used
first, one per line, for tools/build-character-families.mjs to rank Japanese words by:

    python3 tools/wordfreq-ranks.py wordfreq/data/large_ja.msgpack.gz > /tmp/ja-ranks.txt

The file is the large_ja.msgpack.gz inside the wordfreq wheel (a zip). Only the order of the words is used, not
their counts, and the list itself is not shipped. A small msgpack reader is enough: the file is one array of
arrays of strings, after a header map.
"""
import gzip
import struct
import sys


def unpack(b, i):
    t = b[i]
    if t <= 0x7f: return t, i + 1
    if 0x80 <= t <= 0x8f: return _map(b, i + 1, t & 0x0f)
    if 0x90 <= t <= 0x9f: return _arr(b, i + 1, t & 0x0f)
    if 0xa0 <= t <= 0xbf: n = t & 0x1f; return b[i+1:i+1+n].decode(), i + 1 + n
    if t == 0xc0: return None, i + 1
    if t in (0xc2, 0xc3): return t == 0xc3, i + 1
    if t == 0xcc: return b[i+1], i + 2
    if t == 0xcd: return struct.unpack('>H', b[i+1:i+3])[0], i + 3
    if t == 0xce: return struct.unpack('>I', b[i+1:i+5])[0], i + 5
    if t == 0xd9: n = b[i+1]; return b[i+2:i+2+n].decode(), i + 2 + n
    if t == 0xda: n = struct.unpack('>H', b[i+1:i+3])[0]; return b[i+3:i+3+n].decode(), i + 3 + n
    if t == 0xdc: return _arr(b, i + 3, struct.unpack('>H', b[i+1:i+3])[0])
    if t == 0xdd: return _arr(b, i + 5, struct.unpack('>I', b[i+1:i+5])[0])
    if t == 0xde: return _map(b, i + 3, struct.unpack('>H', b[i+1:i+3])[0])
    if t >= 0xe0: return t - 256, i + 1
    raise ValueError(hex(t))
def _arr(b, i, n):
    out = []
    for _ in range(n):
        v, i = unpack(b, i); out.append(v)
    return out, i
def _map(b, i, n):
    out = {}
    for _ in range(n):
        k, i = unpack(b, i); v, i = unpack(b, i); out[k] = v
    return out, i
def ordered_words(path):
    """The list's words, most used first: the file's buckets go from the most used down."""
    data, _ = unpack(gzip.open(path).read(), 0)
    seen = set()
    for words in data[1:]:
        for word in words:
            if word not in seen:
                seen.add(word)
                yield word
if __name__ == '__main__':
    sys.stdout.write(''.join(f'{word}\n' for word in ordered_words(sys.argv[1])))
