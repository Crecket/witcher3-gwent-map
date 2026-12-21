"""Readers for Witcher 3 files: save games (.sav), bundles (xml.bundle) and string tables (.w3strings, v164).

Formats were worked out against the current next-gen PC build (w3strings version 164).
"""
import os
import re
import struct
import zlib

WIN_HOME = "/mnt/c/Users/creck"
SAVE_DIR = f"{WIN_HOME}/Documents/The Witcher 3/gamesaves"
GAME_DIRS = [
    "/mnt/c/Program Files (x86)/Steam/steamapps/common/The Witcher 3",
    "/mnt/d/SteamLibrary/steamapps/common/The Witcher 3",
]


def game_dir():
    for g in GAME_DIRS:
        if os.path.isdir(g):
            return g
    raise SystemExit("Witcher 3 install not found; add its path to GAME_DIRS in tools/w3lib.py")


# ---------- save games ----------

def _lz4_block(src, size):
    dst = bytearray()
    i, n = 0, len(src)
    while i < n:
        tok = src[i]; i += 1
        lit = tok >> 4
        if lit == 15:
            while True:
                b = src[i]; i += 1; lit += b
                if b != 255:
                    break
        dst += src[i:i + lit]; i += lit
        if i >= n:
            break
        off = src[i] | (src[i + 1] << 8); i += 2
        m = tok & 15
        if m == 15:
            while True:
                b = src[i]; i += 1; m += b
                if b != 255:
                    break
        m += 4
        st = len(dst) - off
        if off >= m:
            dst += dst[st:st + m]
        else:
            for k in range(m):
                dst.append(dst[st + k])
    if len(dst) != size:
        raise ValueError("bad LZ4 chunk")
    return bytes(dst)


def read_save(path):
    """Return the decompressed body of a .sav file."""
    d = open(path, "rb").read()
    if d[:8] != b"SNFHFZLC":
        raise ValueError(f"not a Witcher 3 save: {path}")
    count, header = struct.unpack_from("<II", d, 8)
    out = bytearray()
    pos = header
    for c in range(count):
        cs, ds, _end = struct.unpack_from("<III", d, 16 + 12 * c)
        out += _lz4_block(d[pos:pos + cs], ds)
        pos += cs
    return bytes(out)


def save_names(body):
    """Name table ("MANU" block). Index 0 is empty; the body refers to names by u16 index."""
    p = body.find(b"MANU")
    n = struct.unpack_from("<I", body, p + 4)[0]
    q = p + 12
    names = [""]
    for _ in range(n):
        ln = body[q]; q += 1
        names.append(body[q:q + ln].decode("latin1")); q += ln
    return names, p


def player_inventory(body):
    """Item names in Geralt's inventory.

    Inventory items are records that start with a u16 name index and carry the bytes 55 00 56 00
    at offset 13. Records of one inventory sit close together, so they are grouped into runs;
    Geralt's run is the one holding 'Geralt fists'.
    """
    names, table = save_names(body)
    starts = [m.start() - 13 for m in re.finditer(re.escape(b"\x55\x00\x56\x00"), body[:table])]
    starts = [x for x in starts if x > 0 and 0 < struct.unpack_from("<H", body, x)[0] < len(names)]
    runs, cur = [], []
    for x in starts:
        if cur and x - cur[-1] > 1500:
            runs.append(cur); cur = []
        cur.append(x)
    if cur:
        runs.append(cur)
    for r in runs:
        items = [names[struct.unpack_from("<H", body, x)[0]] for x in r]
        if "Geralt fists" in items:
            return items
    raise ValueError("Geralt's inventory not found in save")


def newest_save(folder=SAVE_DIR):
    saves = [os.path.join(folder, f) for f in os.listdir(folder) if f.endswith(".sav")]
    if not saves:
        raise SystemExit(f"no saves in {folder}")
    return max(saves, key=os.path.getmtime)


# ---------- bundles ----------

def read_bundle(path, want):
    """Yield (name, bytes) for entries of a POTATO70 bundle whose name passes want(name)."""
    d = open(path, "rb").read()
    if d[:8] != b"POTATO70":
        raise ValueError("not a bundle")
    toc = struct.unpack_from("<I", d, 16)[0]
    for i in range(toc // 0x130):
        e = 0x20 + i * 0x130
        name = d[e:e + 0x100].split(b"\0")[0].decode("latin1")
        if not want(name):
            continue
        off, _, size, zsize, _crc, comp = struct.unpack_from("<IIIIII", d, e + 0x110)
        raw = d[off:off + zsize]
        if comp == 1:
            raw = zlib.decompress(raw)
        elif comp != 0:
            raise ValueError(f"unsupported compression {comp} for {name}")
        yield name, raw


# ---------- string tables ----------

W3S_MAGIC = {0x43975139: 0x79321793}  # en


def _bit6(b, p):
    v = b[p]; p += 1
    val = v & 0x3F
    if v & 0x40:
        sh = 6
        while True:
            n = b[p]; p += 1
            val |= (n & 0x7F) << sh; sh += 7
            if not n & 0x80 or sh >= 27:
                break
    return val, p


def key_hash(key):
    h = 0
    for c in key.encode():
        h = (h * 31 + c) & 0xFFFFFFFF
    return h


def read_strings(path):
    """Return a function that looks up a localisation key (e.g. 'gwint_name_zerri') in a v164 .w3strings file."""
    b = open(path, "rb").read()
    if b[:4] != b"RTSW":
        raise ValueError("not a w3strings file")
    k1 = struct.unpack_from("<H", b, 8)[0]
    k2 = struct.unpack_from("<H", b, len(b) - 2)[0]
    magic = W3S_MAGIC[(k1 << 16) | k2]
    p = 10
    n1, p = _bit6(b, p)
    ents = [struct.unpack_from("<III", b, p + 12 * i) for i in range(n1)]; p += 12 * n1
    n2, p = _bit6(b, p)
    keys = {kh: sid ^ magic for kh, sid in (struct.unpack_from("<II", b, p + 8 * i) for i in range(n2))}; p += 8 * n2
    _n3, p = _bit6(b, p)
    base = p
    loc = {hid ^ magic: (off, ln) for hid, off, ln in ents}

    def text(sid):
        off, ln = loc[sid]
        raw = b[base + off:base + off + ln]
        sk = (magic >> 8) & 0xFFFF
        out = bytearray()
        for c in raw:
            out.append(c ^ (((ln + 1) * sk) & 0xFF))
            sk = ((sk << 1) | (sk >> 15)) & 0xFFFF
        return out.decode("utf-8", "replace")

    def lookup(key):
        sid = keys.get(key_hash(key))
        return text(sid) if sid is not None else None

    return lookup
