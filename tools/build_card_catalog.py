"""Build cards.json from the installed game: every gwent card index (as the save's collection stores it),
its English name, faction, and whether it belongs to an expansion. Only needs re-running after a game patch.

    python3 tools/build_card_catalog.py
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import w3lib  # noqa: E402

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = {
    "cards": "gameplay\\items\\def_gwint_cards_final.xml",
    "leaders": "gameplay\\items\\def_gwint_battle_king_cards.xml",
}
FACTIONS = {"F_NEUTRAL": "Neutral", "F_NORTHERN_KINGDOM": "Northern Realms", "F_NILFGAARD": "Nilfgaard",
            "F_SCOIATAEL": "Scoia'tael", "F_NO_MANS_LAND": "Monsters", "F_SKELLIGE": "Skellige"}
LEADER_FACTION = {1: "Northern Realms", 2: "Nilfgaard", 3: "Scoia'tael", 4: "Monsters", 5: "Skellige"}
# Expansion cards per the wiki categories "Hearts of Stone gwent" and "Blood and Wine gwent".
HOS = {"olgierd", "mrmirror", "mrmirror_foglet", "cow", "cow_czart", "toad", "schirru"}
BAW = {"mushroom", "skellige_storm"}
SKIP = {"roach"}  # free bonus card, not part of Collect 'Em All


def cards_in(xml):
    xml = re.sub(r"(?s)<!--.*?-->", "", xml)
    for m in re.finditer(r"<card\s+index=\"(\d+)\"(.*?)>", xml, re.S):
        attrs = dict(re.findall(r'(\w+)="([^"]*)"', m.group(2)))
        yield int(m.group(1)), attrs


def main():
    g = w3lib.game_dir()
    want = set(FILES.values())
    xml = {n: b.decode("utf-8-sig") for n, b in w3lib.read_bundle(f"{g}/content/content0/bundles/xml.bundle", want.__contains__)}
    loc = w3lib.read_strings(f"{g}/content/content0/en.w3strings")

    out = []
    for kind, path in FILES.items():
        for idx, a in cards_in(xml[path]):
            key, short = a.get("title", ""), a.get("name", "")
            name = (loc(key) or key).replace("<br>", ": ").strip()
            if name.lower() == "mysterious elf":
                name = "Mysterious Elf"
            if kind == "leaders":
                faction, leader = LEADER_FACTION[idx // 1000], True
            else:
                faction, leader = FACTIONS.get(a.get("faction_index"), "Neutral"), False
            base = re.sub(r"\d+$", "", short)
            if faction == "Skellige" or base in BAW:
                dlc = "Blood and Wine"
            elif base in HOS or short.endswith("_platinium"):
                dlc = "Hearts of Stone"
            elif base in SKIP or name.startswith("map_location"):
                dlc = "bonus"
            else:
                dlc = None
            out.append({"index": idx, "key": short, "name": name, "faction": faction, "leader": leader, "dlc": dlc})

    path = os.path.join(HERE, "cards.json")
    json.dump(out, open(path, "w"), indent=1, ensure_ascii=False)
    base_types = {c["name"] for c in out if not c["dlc"]}
    print(f"{len(out)} cards, {len(base_types)} base-game card types -> {path}")


if __name__ == "__main__":
    main()
