"""Show which gwent cards a Witcher 3 save is still missing, and where to get them.

    python3 tools/check_save.py              # newest save in Documents/The Witcher 3/gamesaves
    python3 tools/check_save.py path/to.sav  # a specific save
    python3 tools/check_save.py --dlc        # also list Hearts of Stone / Blood and Wine cards

Also writes missing.js next to index.html, so the map greys out spots where you already have every card.
"""
import datetime
import json
import os
import re
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import w3lib  # noqa: E402

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def collection(body):
    """Card indices in CR4GwintManager's saved collection (normal cards and leaders)."""
    names, table = w3lib.save_names(body)
    ix = {n: i for i, n in enumerate(names)}
    h = lambda n: struct.pack("<H", ix[n])  # noqa: E731
    owned = {}
    for block in ("SBCollectionCard", "SBLeaderCollectionCard"):
        if block not in ix:
            continue
        pat = re.escape(b"BS" + h(block) + b"VL" + h("cardIndex")) + b"..(....)" + re.escape(b"VL" + h("numCopies")) + b"..(....)"
        for m in re.finditer(pat, body[:table], re.S):
            idx, num = struct.unpack("<i", m.group(1))[0], struct.unpack("<i", m.group(2))[0]
            owned[idx] = owned.get(idx, 0) + num
    if not owned:
        raise SystemExit("no gwent collection found in this save")
    return owned


def norm(s):
    return s.lower().removeprefix("(buy) ").strip()


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    show_dlc = "--dlc" in sys.argv
    path = args[0] if args else w3lib.newest_save()
    body = w3lib.read_save(path)
    owned = collection(body)

    cards = json.load(open(os.path.join(HERE, "cards.json")))
    spots = json.load(open(os.path.join(HERE, "spots.json")))
    where = {}
    for s in spots:
        for c in s["cards"]:
            how = "buy" if c.startswith("(buy)") or s["kind"] == "shop" else "win"
            miss_tag = " (MISSABLE)" if s.get("missable") else ""
            where.setdefault(norm(c), []).append(f'{how}: {s["t"].replace(" (buy)", "")}, {s["place"]}{miss_tag}')
    where.setdefault(norm("Foltest: The Siegemaster"), []).append("win: Nilfgaardian nobleman, Vizima palace garden (prologue only)")

    types = {}
    for c in cards:
        if c["dlc"] == "bonus" or (c["dlc"] and not show_dlc):
            continue
        t = types.setdefault(c["name"], {"name": c["name"], "faction": "Leader" if c["leader"] else c["faction"], "dlc": c["dlc"], "have": False})
        if owned.get(c["index"]):
            t["have"] = True

    have = [t for t in types.values() if t["have"]]
    miss = [t for t in types.values() if not t["have"]]
    save = os.path.basename(path)
    when = datetime.datetime.fromtimestamp(os.path.getmtime(path)).strftime("%Y-%m-%d %H:%M")
    print(f"Save: {save} ({when})")
    print(f"Have {len(have)} of {len(types)} {'card types' if show_dlc else 'base-game card types'}; missing {len(miss)}.\n")
    order = ["Leader", "Neutral", "Northern Realms", "Nilfgaard", "Scoia'tael", "Monsters", "Skellige"]
    for f in order:
        group = sorted((t for t in miss if t["faction"] == f), key=lambda t: t["name"])
        if not group:
            continue
        print(f"{f} ({len(group)} missing)")
        for t in group:
            src = where.get(norm(t["name"]))
            src = [x for x in src if x not in src[:src.index(x)]] if src else src
            tag = f' [{t["dlc"]}]' if t["dlc"] else ""
            print(f'  - {t["name"]}{tag}: {"; ".join(src) if src else "random reward from gwent players or merchant stock"}')
        print()

    js = os.path.join(HERE, "missing.js")
    with open(js, "w") as f:
        f.write("window.GWENT_SAVE = " + json.dumps({
            "save": save, "date": when, "missing": sorted(t["name"] for t in miss),
            "have": sorted(t["name"] for t in have)}, ensure_ascii=False) + ";\n")
    print(f"Map data updated: {js}")


if __name__ == "__main__":
    main()
