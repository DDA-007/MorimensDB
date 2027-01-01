"""Build the offline stage atlas from the six public map tables. No network IO."""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
SOURCE = "https://qingdengbuyi.top/morimens-tools.html#zones"
SNAPSHOT = "2026-12-21T08:00:00Z"
CATEGORIES = ["融灾", "主线", "活动 / 支线", "日常挑战", "无光之境", "记忆回廊", "模拟战", "尖塔模式", "其他"]
STAGE_FIELDS = ("chapter_number", "stage_number", "difficulty", "period", "wave", "style",
                "zone", "floor", "variant", "series")


def stage_fields(stage):
    """Facets come from the stage's own code and display name, never its monster level."""
    cat, text, name = stage["category"], stage["label"], stage["name"]
    if cat == "主线":
        number, difficulty = text.split()
        chapter_no, stage_no = map(int, number.split("-"))
        return dict(difficulty=difficulty, chapter_number=chapter_no, stage_number=stage_no)
    if cat == "融灾":
        # G1–G5 use the localized difficulty placeholder @4. Keep the raw map code in label.
        diff = "癫狂" if text.startswith("G") else name.split("·")[-1].removeprefix("危险等级")
        return dict(difficulty=diff, wave=int(text[1:]))
    if cat == "日常挑战":
        match = re.search(r"风格(\d+)难度(\d+)$", text)
        if match:
            return dict(series="幻梦深潜", style=int(match[1]), difficulty=match[2])
        return dict(series="月沼之镜", stage_number=int(text))
    if cat == "无光之境":
        match = re.fullmatch(r"无光之境(.+?)(轮转间隙|间隙)第(\d+)层(?:_(\d+))?", text)
        if match:
            return dict(zone=match[1], series=match[2], floor=int(match[3]),
                        **({"variant": int(match[4])} if match[4] else {}))
    if cat == "记忆回廊":
        return dict(difficulty=name.split("·")[-1])
    if cat == "模拟战":
        match = re.fullmatch(r"模拟战(.+?)(\d+)难度", text)
        if match:
            return dict(series=match[1], difficulty=match[2])
    if cat == "尖塔模式":
        return dict(difficulty=name)
    if cat in ("活动 / 支线", "其他"):
        match = re.fullmatch(r"(.+?)第(\d+)层(\d+)", text)
        if match:
            return dict(series=match[1] if cat == "其他" else "活动",
                        floor=int(match[2]), stage_number=int(match[3]))
        match = re.search(r"第(\d+)关难度(\d+)$", text)
        if match:
            return dict(series="活动", stage_number=int(match[1]), difficulty=match[2])
        match = re.search(r"([上下]?)支线关卡(普通|困难|癫狂)(\d+)$", text)
        if match:
            return dict(series="支线" + ("·" + match[1] if match[1] else ""),
                        difficulty=match[2], stage_number=int(match[3]))
        if cat == "其他":
            for part in ("周常BOSS", "技能本", "日常", "饰品", "试玩", "测试", "RAID", "战斗教学", "剧本迷思"):
                if part in text:
                    return dict(series=part)
            return dict(series="未分类")
    return {}


def stage_label(x):
    """A human-readable identifier for duplicate stage names."""
    code = x["cn"].removeprefix("关卡@")
    if x["c"] == "主线":
        match = re.search(r"_(\d+)_(\d+)$", code)
        if match:
            diff = "困难" if "困难" in code else "癫狂" if "癫狂" in code else "普通"
            return f"{match[1]}-{match[2]} {diff}"
    if x["c"] == "融灾":
        return code.split("期")[-1]
    if x["c"] == "日常挑战":
        return code.removeprefix("日常挑战")
    return code


def stage_sort(x):
    cat = x["category"]
    prefix = CATEGORIES.index(cat) if cat in CATEGORIES else 100
    if cat == "融灾":
        return prefix, -int(x.get("period", 0)), x["label"]
    if cat == "主线":
        diff = ["普通", "困难", "癫狂"].index(x["label"].split()[-1])
        return prefix, x["chapter"], diff, list(map(int, re.findall(r"\d+", x["label"])))
    return prefix, x["chapter"], [int(n) for n in re.findall(r"\d+", x["label"])], x["level"] or 0, x["id"]


def unique(seq):
    return list(dict.fromkeys(seq))


def relic_lookup(index, catalog):
    """Join map game IDs to exact catalog variants, independently of period order."""
    records = {r["id"]: r for r in catalog["records"] if r["type"] == "relic"}
    result = {}
    for game_id, ref in index["records"].items():
        record = records[ref["id"]]
        variant = next((v for v in record["details"]["variants"] if v["id"] == ref["variant_id"]), None)
        if not variant or not variant.get("effect"):
            raise ValueError(f"Missing starting relic variant for game ID {game_id}")
        item = dict(game_id=int(game_id), id=record["id"], variant_id=variant["id"],
                    name=ref.get("name", variant.get("name_zh", record["name"])), label=variant["label"],
                    effect=variant["effect"], account_level=100)
        for field in ("group_zh", "set_id", "set_points", "upgraded_from", "upgrade_to"):
            if field in variant:
                item[field] = variant[field]
        if "set_id" in item:
            group = next(g for g in record["details"]["sets"] if g["id"] == item["set_id"])
            item["set_bonuses"] = [dict(pieces=b["pieces"], effect=b["effect"]) for b in group["bonuses"]]
        result[int(game_id)] = item
    return result


def build_atlas(root=ROOT / "sources" / "maps", cutoff=SNAPSHOT, catalog=None):
    def read(key):
        return json.loads((root / f"{key}.json").read_text("utf-8-sig"))
    index, geo, battles, monsters, stats, train = (
        read(key) for key in ("index", "maps", "battles", "monsters", "stage-stats", "train")
    )
    if catalog is None:
        catalog = json.loads((ROOT / "data/catalog.json").read_text("utf-8-sig"))
    initial = relic_lookup(read("initial-relics"), catalog)
    when = datetime.fromisoformat(cutoff.replace("Z", "+00:00"))
    stages, layouts, groups, nodes, fights, enemies, bases, kinds = [], {}, {}, {}, {}, {}, {}, {}
    incomplete = []
    stages_seen = set()
    for x in index["stages"]:
        if x.get("u") and datetime.fromisoformat(x["u"].replace("Z", "+00:00")) > when:
            continue
        key = str(x["id"])
        if key in stages_seen:
            raise ValueError("Duplicate stage " + key)
        stages_seen.add(key)
        if x.get("t"):
            kind = "branch"
        elif x["q"]:
            kind = "chain"
        elif x["m"] and all(str(i) in geo["maps"] for i in x["m"]):
            kind = "hex"
        else:
            incomplete.append({"id": x["id"], "name": x["n"], "maps": x["m"]})
            continue
        # @N is an in-game placeholder. Retain the raw value for audit.
        clean = re.sub(r"·?@\d+", "", x["n"]) or x["n"]
        if x["c"] == "融灾" and stage_label(x).startswith("G") and "癫狂" not in clean:
            clean += "·癫狂"
        stage = dict(id=x["id"], name=clean, category=x["c"], chapter=x["s"],
                     code=x["cn"], label=stage_label(x), level=x["lv"], kind=kind)
        stage.update(stage_fields(stage))
        if clean != x["n"]:
            stage["source_name"] = x["n"]
        if x["p"]:
            stage["period"] = x["p"]
        if x["c"] == "融灾":
            # Adjacent difficulties can have different loadouts even within the same wave.
            stage["initial_relics"] = [initial[i] for i in x["ir"]]
        if x.get("u"):
            stage["unlock_time"] = x["u"]
        if x["sm"] is not None and str(x["sm"]) in stats:
            sm = str(x["sm"])
            stage["stats_id"] = x["sm"]
            bases[sm] = list(stats[sm].values())
        node_ids, fight_ids, enemy_ids = [], [], []
        if kind == "hex":
            stage["layouts"] = x["m"]
            for mid in x["m"]:
                cells = geo["maps"][str(mid)]
                walls = geo["walls"].get(str(mid), [])
                if any(not (1 <= x1 <= 13 and 1 <= y1 <= 8) for x1, y1, *_ in cells):
                    raise ValueError(f"Stage {key}: invalid cell")
                layouts[str(mid)] = dict(cells=cells, walls=walls)
                node_ids.extend(i for row in cells for i in row[2:])
        elif kind == "chain":
            stage["chain"] = x["q"]
            node_ids.extend(x["q"])
        else:
            stage["segments"] = []
            for seg in train["stages"][key]:
                stage["segments"].append(dict(name=seg["cn"], random=seg["t"] == "P", groups=seg["g"]))
                for gid in seg["g"]:
                    group = train["groups"][str(gid)]
                    options = []
                    for tid, name, ids, *story in group["nodes"]:
                        hit = dict(type=tid, name=name, battles=ids)
                        if story:
                            hit.update(title=story[0], text=story[1])
                        elif tid == 128222 and group["cn"]:
                            # The command is named by the segment in the train table.
                            hit.update(title=group["cn"], text=group["cn"])
                        options.append(hit)
                        fight_ids.extend(ids)
                        kinds[str(tid)] = index["nodeTypes"].get(str(tid), [name, ""])
                    groups[str(gid)] = dict(name=group["cn"], options=options)
        for node_id in unique(node_ids):
            tid, battle = geo["nodes"][str(node_id)]
            kinds[str(tid)] = index["nodeTypes"][str(tid)]
            nodes[str(node_id)] = dict(type=tid)
            if battle:
                nodes[str(node_id)]["battle"] = battle
                fight_ids.append(battle)
        for bid in unique(fight_ids):
            rank, squad = battles[str(bid)]
            fights[str(bid)] = dict(rank=rank, enemies=squad)
            enemy_ids.extend(i for i, pos in squad)
        stage["enemy_ids"] = unique(enemy_ids)
        for eid in stage["enemy_ids"]:
            if str(eid) in enemies:
                continue
            m = monsters["monsters"][str(eid)]
            image = "assets/images/monsters/" + str(m["i"]) + ".webp"
            clean = re.sub(r"@\d+", "", m["n"]).replace("「：", "「") or m["n"]
            entry = dict(name=clean, description=m["d"], grade=m["c"], stat_type=m["bt"],
                         hp=m["hp"], attack=m["atk"], defense=m["df"])
            if clean != m["n"]:
                entry["source_name"] = m["n"]
            if re.fullmatch(r"assets/images/monsters/[a-zA-Z0-9_-]+\.webp", image) and (ROOT / image).is_file():
                entry["image"] = image
            enemies[str(eid)] = entry
        # Keep source order for the labels that can be searched in the atlas.
        labels = [kinds[str(nodes[str(n)]["type"])][0] for n in node_ids]
        for segment in stage.get("segments", []):
            for gid in segment["groups"]:
                labels.extend(o["name"] for o in groups[str(gid)]["options"])
        stage["node_names"] = unique(labels)
        stages.append(stage)
    # Technical debug text in the raw start marker is not a player instruction.
    kinds["18402"] = ["开始", "调查的起始位置。"]
    counts = dict(Counter(x["category"] for x in stages))
    positions = sum(len(s.get("chain", []))
                    + sum(len(layouts[str(i)]["cells"]) for i in s.get("layouts", []))
                    + sum(len(groups[str(i)]["options"]) for seg in s.get("segments", []) for i in seg["groups"])
                    for s in stages)
    counts_per_cell = Counter(len(c)-2 for lay in layouts.values() for c in lay["cells"])
    meta = dict(source=SOURCE, source_note=index["generatedFrom"], snapshot=cutoff,
                total=len(stages), categories={c: counts[c] for c in CATEGORIES if c in counts},
                node_positions=positions, node_types=len(kinds), distinct_cells=sum(counts_per_cell.values()),
                multi_option_cells=sum(n for size, n in counts_per_cell.items() if size > 1),
                kinds=dict(Counter(x["kind"] for x in stages)), incomplete=incomplete,
                future=len(index["stages"]) - len(stages_seen), layouts=len(layouts),
                coordinates="Each cell is [x, y, node_id, ...other_possible_node_ids]. x=1..13, y=1..8. Odd y shifted right by 0.5. North is +y. Walls are [x,y].",
                base_stats="For the matching stat_type: [level, base_hp, base_attack, base_defense, stat_type]. Multiply by the corresponding enemy factors. Estimates only.")
    return dict(meta=meta, stages=sorted(stages, key=stage_sort), layouts=layouts, nodes=nodes,
                node_types=kinds, battles=fights, enemies=enemies, base_stats=bases, groups=groups)


def attach_encounters(cat, atlas):
    """Join the existing bestiary by exact display name, without equating combat stats."""
    seen = defaultdict(Counter)
    variants = defaultdict(list)
    for stage in atlas["stages"]:
        if stage.get("series") == "测试":
            continue
        for name in {atlas["enemies"][str(i)]["name"] for i in stage["enemy_ids"]}:
            seen[name][stage["category"]] += 1
    for key, value in atlas["enemies"].items():
        variants[value["name"]].append((int(key), value))
    for row in cat["records"]:
        if row["type"] != "enemy" or row["name"] not in seen:
            continue
        name = row["name"]
        ids, matches = zip(*variants[name])
        images = {m["image"] for m in matches if m.get("image")}
        descriptions = unique(m["description"] for m in matches if m.get("description"))
        counts = seen[name]
        row["details"]["map_encounters"] = dict(enemy_ids=list(ids), stage_count=sum(counts.values()),
            categories={key:counts[key] for key in CATEGORIES if key in counts},
            descriptions=descriptions, source_url=SOURCE, snapshot=atlas["meta"]["snapshot"])
        if len(images) == 1 and not row.get("image"):
            row["image"] = dict(path=images.pop(), source_url=SOURCE, accessed_at=atlas["meta"]["snapshot"])


def named_locations(atlas, stage, battles):
    """One occurrence per coordinate, chain step or branch step, preserving alternatives."""
    def option(o):
        desc = o.get("text") or atlas["node_types"][str(o["type"])][1]
        item = {"type_id": o["type"], "name": o["name"]}
        if o.get("title"):
            item["title"] = o["title"]
        if desc:
            item["description"] = desc
        if o.get("battles"):
            item["battles"] = [dict(id=i, **battles[str(i)]) for i in o["battles"]]
        return item

    def node(nid):
        n = atlas["nodes"][str(nid)]
        name = atlas["node_types"][str(n["type"])][0]
        item = dict(node_id=nid, **option(dict(type=n["type"], name=name, title=n.get("title"), text=n.get("text"),
                    battles=[n["battle"]] if n.get("battle") else [])))
        if event_id := n.get("event_id"):
            item.update(event_id=event_id, event_ids=n["event_ids"], title=atlas["events"][str(event_id)]["name"])
        return item

    if stage["kind"] == "hex":
        for layout, mid in enumerate(stage["layouts"], 1):
            for x, y, *ids in atlas["layouts"][str(mid)]["cells"]:
                yield dict(layout=layout, layout_id=mid, x=x, y=y, options=[node(i) for i in ids])
    elif stage["kind"] == "chain":
        for step, nid in enumerate(stage["chain"], 1):
            choices = atlas["nodes"][str(nid)].get("node_ids")
            if choices:
                yield dict(step=step, random_node_id=nid, options=[node(i) for i in choices])
            else:
                yield dict(step=step, options=[node(nid)])
    else:
        for segment, seg in enumerate(stage["segments"], 1):
            for group_id in seg["groups"]:
                group = atlas["groups"][str(group_id)]
                for step, o in enumerate(group["options"], 1):
                    options = [node(i) for i in o["node_ids"]] if o.get("node_ids") else [option(o)]
                    position = dict(segment=segment, segment_name=seg["name"], random_branch=seg["random"],
                                    group_id=group_id, group_name=group["name"], step=step, options=options)
                    if "random_node_id" in o:
                        position["random_node_id"] = o["random_node_id"]
                    yield position


def stage_document(atlas, stage):
    """A self-contained record suitable for a single model query or JSONL row."""
    def get(what, i):
        return atlas[what][str(i)]

    result = dict(stage, id="stage:" + str(stage["id"]), game_id=stage["id"], type="stage",
                  source_url=SOURCE, snapshot=atlas["meta"]["snapshot"])
    if stage.get("source_kind") == "game_data":
        result.update(source_url=atlas["meta"]["game_source"], snapshot=atlas["meta"]["game_snapshot"])
    ids, bids = [], []
    if stage["kind"] == "hex":
        result["layouts"] = {str(i): get("layouts", i) for i in stage["layouts"]}
        result["coordinates"] = atlas["meta"]["coordinates"]
        ids = [k for obj in result["layouts"].values() for cell in obj["cells"] for k in cell[2:]]
    elif stage["kind"] == "chain":
        ids = [k for nid in stage["chain"] for k in (nid, *get("nodes", nid).get("node_ids", []))]
    else:
        result["groups"] = {str(g): get("groups", g) for s in stage["segments"] for g in s["groups"]}
        ids = [i for g in result["groups"].values() for o in g["options"] for i in o.get("node_ids", [])]
        bids = [i for g in result["groups"].values() for o in g["options"] for i in o["battles"]]
    if ids:
        result["nodes"] = {}
        for nid in unique(ids):
            node = get("nodes", nid)
            result["nodes"][str(nid)] = dict(node, name=get("node_types", node["type"])[0])
            if node.get("battle"):
                bids.append(node["battle"])
    def enemy(eid, pos):
        entry = get("enemies", eid)
        row = dict(id=eid, position=pos, name=entry["name"])
        if record := entry.get("record_id"):
            row.update(record_id=record, page="index.html#" + record.replace(":", "/") + "/foe-" + str(eid))
        return row

    if key := stage.get("resonance_group"):
        group = atlas["resonances"][key]
        result.update(resonance_name=group["name"], resonance_ids=[v["id"] for v in group["nodes"]])
    if sid := stage.get("stats_id"):
        result["base_stats"] = get("base_stats", sid)
    if tiers := stage.get("guide", {}).get("difficulties"):
        result["tier_stats"] = {str(t["stats_id"]): get("base_stats", t["stats_id"]) for t in tiers}
    if stage.get("enemy_ids"):
        result["enemies"] = {str(i): get("enemies", i) for i in stage["enemy_ids"]}
    if atlas["meta"].get("game_snapshot"):
        result["game_snapshot"] = atlas["meta"]["game_snapshot"]
    if bids:
        result["battles"] = {str(i): dict(rank=get("battles", i)["rank"], enemies=[
            enemy(eid, pos) for eid, pos in get("battles", i)["enemies"]
        ]) for i in unique(bids)}
    result["node_list"] = list(named_locations(atlas, stage, result.get("battles", {})))
    if not result["node_list"]:
        raise ValueError(f"Stage {stage['id']} has no named locations")
    if stage.get("random_steps"):
        rolls = [n for n in result["node_list"] if n.get("random_node_id")]
        if len(rolls) != stage["random_steps"] or any(len(n["options"]) < 2 for n in rolls):
            raise ValueError(f"Stage {stage['id']} has an incomplete random route")
    return result
