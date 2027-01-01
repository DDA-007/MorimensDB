"""Derive addressable game entries from the same records used by the local reader."""

KINDS = ("enemy_form", "enemy_skill", "covenant_piece", "story", "resonance", "event", "wheel_card")


def moves(form):
    """Keep each distinct action once for matching. The form itself retains sequence and repeats."""
    return list(dict.fromkeys(i for slot in ("opening", "cycle", "alternate", "alternatives")
                              for i in form.get(slot, [])))


def field_entries(cat, atlas):
    """One searchable entry per game ID. Shared moves retain every battle form and owner."""
    items = {}
    for row in cat["records"]:
        d = row["details"]
        key, name = row["id"], row["name"]
        game = next((s for s in row["sources"] if s.get("source_kind") == "game_data"), {})
        base = "index.html#" + key.replace(":", "/", 1)

        def add(kind, game_id, payload, label, category, path):
            source = dict(source_url=game.get("url"), snapshot=game.get("snapshot"))
            entry = dict(payload, id=f"{kind}:{game_id}", type=kind, name=label, game_id=game_id,
                         mode_scope="pve", category=category, page=base+path,
                         owner_ids=[key], owner_names=[name], **source)
            if entry["id"] in items:
                raise ValueError(f"Repeated game ID {entry['id']}")
            items[entry["id"]] = entry
            return entry

        if row["type"] == "wheel":
            for card in d.get("derived_cards", []):
                i = card["game_ids"][0]
                if card["id"] != f"wheel_card:{i}" or len(card["game_ids"]) not in (1, 4) or len(card["effects"]) != 4:
                    raise ValueError(f"{key}: invalid E0–E3 card data for {card['name']}")
                add("wheel_card", i, card, card["name"], "命轮衍生牌", f"/card-{i}")

        for story in d.get("stories", []):
            i = story["story_id"]
            add("story", i, story, name + " · " + story["title"], story["condition"], f"/profile/story-{i}")
        for piece in d.get("pieces", []):
            i = piece["item_id"]
            add("covenant_piece", i, piece, piece["name"], piece["slot"], f"/piece-{i}")

        if not d.get("combat_forms"):
            continue
        skills = {q["skill_id"]: q for q in d["enemy_skills"]}
        found = set()
        for form in d["combat_forms"]:
            mid = form["monster_id"]
            path = f"/foe-{mid}"
            config = add("enemy_form", mid, form, name, form["battle"], path)
            config["skill_ids"] = moves(form)
            for sid in config["skill_ids"]:
                q = skills[sid]
                found.add(sid)
                entry = items.get(f"enemy_skill:{sid}")
                if entry is None:
                    entry = add("enemy_skill", sid, q, q["name"], q["intent"], path+f"/skill-{sid}")
                    entry["monster_ids"] = []
                    entry["forms"] = []
                elif any(entry.get(k) != v for k, v in q.items()):
                    raise ValueError(f"Conflicting intent {sid}")
                if key not in entry["owner_ids"]:
                    entry["owner_ids"].append(key)
                    entry["owner_names"].append(name)
                entry["monster_ids"].append(mid)
                entry["forms"].append(dict(monster_id=mid, record_id=key, battle=form["battle"],
                                           page=base+path+f"/skill-{sid}"))
        if found != set(skills):
            raise ValueError(f"Unlinked battle intent on {key}")
    for key, event in atlas.get("events", {}).items():
        event_key = "event:" + key
        items[event_key] = dict(event, id=event_key, game_id=int(key), type="event", mode_scope="pve",
            owner_ids=[], owner_names=[], source_url=atlas["meta"].get("game_source"),
            snapshot=atlas["meta"].get("game_snapshot"))
    for key, group in atlas.get("resonances", {}).items():
        for node in group["nodes"]:
            num = node["game_id"]
            if node["id"] in items:
                raise ValueError(f"Repeated resonance {num}")
            items[node["id"]] = dict(node, type="resonance", category=group["name"], mode_scope="pve",
                group_id=key, stage_count=group["stage_count"], owner_ids=[], owner_names=[group["name"]],
                page=f"index.html#map/{group['stage_id']}?resonance={num}",
                source_url=atlas["meta"].get("game_source"), snapshot=atlas["meta"].get("game_snapshot"))
    return list(items.values())


def experience(steps, level=None):
    """The actor curve ends with a zero sentinel. The weapon curve ends with the cost of 59 → 60."""
    if not steps:
        return None
    costs = steps[:-1] if steps[-1] == 0 else steps
    cap = len(costs) + 1
    if level is not None and not 1 <= level <= cap:
        raise ValueError(f"升级经验的目标等级应在 1 至 {cap} 之间。")
    result = dict(max_level=cap, level=level or cap, total_from_1=sum(costs[:(level or cap)-1]))
    if level is None:
        result["cost_by_current_level"] = costs
    else:
        result["next_level_cost"] = costs[level-1] if level < cap else None
    return result
