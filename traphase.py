"""Build the PvP card index from the website records. No game installation is needed."""
from collections import Counter, defaultdict

from lookup_index import source_url


def card_id(number):
    return f"pvp_card:{number}"


def card_index(catalog):
    """One row per skill ID, even when more than one card creates the same derivative."""
    by_id = {r["id"]: r for r in catalog["records"]}
    coverage = catalog.get("coverage", {}).get("traphase")
    if not coverage:
        return []
    cards, owners, urls = {}, defaultdict(list), {}
    expected = {"pvp_kit": "character", "pvp_wheel": "wheel", "pvp_posse": "posse"}
    references = defaultdict(lambda: defaultdict(set))
    for r in by_id.values():
        key, fields = r["id"], r["details"]
        if r["type"] not in expected:
            continue
        deck = fields["traphase_cards"]
        parent = by_id[fields.get("character_id") or fields["parent_id"]]
        if (parent["type"] != expected[r["type"]] or key not in parent["related_ids"]
                or parent["id"] not in r["related_ids"] or r.get("mode_scope") != "pvp"):
            raise ValueError(f"{key}: missing reciprocal link or wrong mode")
        if r["type"] == "pvp_kit":
            slots = [c["slot"] for c in deck]
            if slots != ["Strike", "Skill1", "Skill2", "Skill3", "Super"]:
                raise ValueError(f"{key}: incomplete or misordered deck")
            distribution = Counter(fields["deck_skill_ids"])
            if (distribution != {c["skill_id"]: c["count"] for c in deck[:-1]}
                    or list(c["count"] for c in deck) != [2, 1, 1, 1, 1]
                    or fields["exalt_skill_id"] != deck[-1]["skill_id"]
                    or fields["traphase_role"] != r["role"] or fields["traphase_hp"] <= 0):
                raise ValueError(f"{key}: incorrect card counts, role, HP or exalt")
        elif len(deck) != 1 or deck[0]["name_zh"] != r["name"]:
            raise ValueError(f"{key}: equipment card mismatch")
        for card in [*deck, *fields.get("traphase_derived", [])]:
            n = card["skill_id"]
            if cards.setdefault(n, card) != card or key in owners[n]:
                raise ValueError(f"{key}: inconsistent or duplicate skill {n}")
            if (not card["effect"] or not card["name_zh"] or "[" in card["effect"]
                    or "<" in card["effect"] or "X" in card["effect"]
                    or (card.get("cost") == "X") != bool(card.get("scaling"))):
                raise ValueError(f"{key}: incomplete PvP text or scaling in {n}")
            for term in card.get("keywords", []):
                if by_id[term["id"]]["type"] != "pvp_state" or term["label"] not in card["effect"]:
                    raise ValueError(f"{key}: invalid term in {n}")
                references[term["id"]][key].add(n)
            owners[n].append(key)
            urls[n] = source_url(r)
    types = Counter(r["type"] for r in by_id.values())
    main = sum(len(r["details"]["traphase_cards"]) for r in by_id.values() if r["type"] == "pvp_kit")
    counts = dict(kits=types["pvp_kit"], weapons=types["pvp_wheel"], keeper_skills=types["pvp_posse"],
                  states=types["pvp_state"], skills=len(cards), cards=main,
                  derived=len(cards) - main - types["pvp_wheel"] - types["pvp_posse"],
                  card_faces=len({card["card_image"] for card in cards.values()}))
    if any(coverage.get(k) != count for k, count in counts.items()):
        raise ValueError(f"PvP coverage does not agree with records: {counts}")
    for r in by_id.values():
        if r["type"] == "pvp_state":
            actual = {k: set(ids) for k, ids in r["details"].get("references", {}).items()}
            if actual != references[r["id"]]:
                raise ValueError(f"{r['id']}: stale reverse references")
    result = []
    for n, card in cards.items():
        # Show a character's own derivative first when a wheel or a key can also create it.
        origin = min(owners[n], key=lambda k: by_id[k]["type"] != "pvp_kit")
        parent = by_id[origin]
        terms = [dict(t, name=by_id[t["id"]]["name"], effect=by_id[t["id"]]["summary"])
                 for t in card.get("keywords", [])]
        children = [dict(id=card_id(k), name=cards[k]["name_zh"]) for k in card.get("linked_skill_ids", [])]
        page = "index.html#" + origin.replace(":", "/", 1) + "/skill-" + str(n)
        doc = dict(card, id=card_id(n), type="pvp_card", mode_scope="pvp", name=card["name_zh"],
                   owner_ids=owners[n], keywords=terms, linked_cards=children, page=page,
                   related_ids=owners[n] + [t["id"] for t in terms + children],
                   source_url=urls[n], source_snapshot=parent["details"]["source_snapshot"])
        result.append(doc)
    return result
