"""只读查询忘却前夜本地数据库。输出 UTF-8 JSON，不启动服务器。"""
from __future__ import annotations

import argparse
from contextlib import closing
import json
from pathlib import Path
import sqlite3
import sys
from urllib.parse import urlencode
from atlas_maps import STAGE_FIELDS
from equipment import read_effect

from field_index import KINDS, experience
from lookup_index import ARCHIVES, MODES, SECTIONS, SKILL_SECTIONS, TYPES, fold, source_url

DB = Path(__file__).resolve().parent / "data" / "morimens.sqlite3"
STEPS = (10, 20, 30, 40, 50, 60)
TABLE = {"skill": "skills", "stage": "stages", "pvp_card": "pvp_cards",
         **dict.fromkeys(KINDS, "field_entries")}


def connect(path=DB):
    if not path.is_file():
        raise ValueError("缺少本地数据库，运行 python build.py 生成。")
    con = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    if con.execute("pragma user_version").fetchone()[0] != 7:
        con.close()
        raise ValueError("数据库结构需要更新，请运行 python build.py。")
    con.execute("PRAGMA query_only=ON")
    return con


def stats(con):
    meta = {k: json.loads(v) for k, v in con.execute("SELECT key,value_json FROM metadata")}
    meta["counts"] = dict(con.execute("SELECT type,COUNT(*) FROM records GROUP BY type"))
    meta["archives"] = {
        key: sum(meta["counts"].get(t, 0) for t in kinds) for key, kinds in ARCHIVES.items()
    }
    meta["mode_counts"] = dict(con.execute("SELECT mode_scope,COUNT(*) FROM records GROUP BY mode_scope"))
    meta["records"] = sum(meta["counts"].values())
    meta["skills"] = dict(con.execute("SELECT section,COUNT(*) FROM skills GROUP BY section"))
    meta["skill_modifiers"] = dict(con.execute("SELECT trigger,COUNT(*) FROM skill_modifiers GROUP BY trigger"))
    meta["pvp_cards"] = dict(con.execute("SELECT kind, COUNT(*) FROM pvp_cards GROUP BY kind"))
    meta["field_entries"] = dict(con.execute("SELECT type, COUNT(*) FROM field_entries GROUP BY type"))
    meta["stage_enemies"] = con.execute("SELECT COUNT(*) FROM stage_enemies").fetchone()[0]
    meta["wheel_levels"] = con.execute("SELECT COUNT(*) FROM wheel_levels").fetchone()[0]
    return meta


def matching_variant(variants, tokens, cost):
    """Artwork-only variations share their parent skill. Upgrades can change cost."""
    choices = [v for v in variants if v.get("game_skill_id")]
    for term in tokens:
        hits = [v for v in choices if term in fold(v["name_zh"]) or term == str(v["game_skill_id"])]
        if hits:
            choices = hits
    return next((v for v in choices if cost is None or str(v["cost"]) == str(cost)), None)


def search(con, query="", *, limit=20, offset=0, **filters):
    params, where = [], []
    needle = fold(query)
    tokens = [t for t in map(fold, query.split()) if t]
    if query.strip() and not tokens:
        return 0, []
    kind = filters.get("type")
    if kind:
        kind = TYPES.get(kind, kind)
        kinds = ("skill", "wheel_card") if kind == "pve_card" else ARCHIVES.get(kind, (kind,))
        where.append("type IN (" + ",".join("?" for _ in kinds) + ")")
        params.extend(kinds)
        if kind == "pve_card":
            where.append("category IS NOT 'derived_effects'")
    for key in ("role", "rarity", "category", "mode_scope"):
        if filters.get(key):
            where.append(key + "=?")
            params.append(filters[key])
    cost = filters.get("cost")
    if cost is not None:
        # Apply the same choice before COUNT and pagination as when returning a match.
        faces = con.execute("""SELECT id, json_extract(record_json,'$.card_image_variants')
                               FROM skills WHERE section='derived_cards'
                               AND json_extract(record_json,'$.card_image_variants[0].game_skill_id') IS NOT NULL""")
        matches = [key for key, data in faces if matching_variant(json.loads(data), tokens, cost)]
        where.append("""CASE WHEN json_extract(summary_json,'$.card_image_variants[0].game_skill_id') IS NULL
                        THEN CAST(json_extract(summary_json,'$.cost') AS TEXT)=?
                        ELSE id IN (SELECT value FROM json_each(?)) END""")
        params.extend([str(cost).upper(), json.dumps(matches)])
    if filters.get("realm"):
        where.append("(realm=? OR substr(realm,instr(realm,'·')+1)=?)")
        params.extend([filters["realm"].replace("晦暝", "晦瞑")] * 2)
    if filters.get("monster_id") is not None:
        if kind == "enemy_skill":
            where.append("id IN (SELECT skill_id FROM enemy_skill_owners WHERE monster_id=?)")
        elif kind == "enemy_form":
            where.append("id='enemy_form:'||?")
        elif kind == "enemy":
            where.append("id IN (SELECT record_id FROM stage_enemies WHERE monster_id=?)")
        else:
            where.append("id IN (SELECT stage_id FROM stage_enemies WHERE monster_id=?)")
        params.append(filters["monster_id"])
    if filters.get("event_id") is not None:
        where.append("id IN (SELECT stage_id FROM stage_events WHERE event_id=?)")
        params.append(filters["event_id"])
    if filters.get("initial_relic"):
        value = str(filters["initial_relic"])
        where.append("id IN (SELECT stage_id FROM stage_initial_relics "
                     "WHERE game_id=? OR relic_id=? OR variant_id=? OR name=?)")
        params.extend([value]*4)
    if filters.get("enemy"):
        where.append("EXISTS (SELECT 1 FROM json_each(search_index.summary_json,'$.enemies') WHERE value=?)")
        params.append(filters["enemy"])
        if filters.get("series") != "测试":
            where.append("json_extract(summary_json,'$.series') IS NOT '测试'")
    for key in ("chapter", *STAGE_FIELDS):
        val = filters.get(key)
        if key == "difficulty" and str(val).upper() == "G":
            # Only G-coded stages matched this legacy filter. Earlier periods also have 癫狂.
            where.append("category='融灾' AND json_extract(summary_json,'$.label') GLOB 'G[1-5]'")
            continue
        if val is not None:
            where.append(f"json_extract(summary_json,'$.{key}')=?")
            params.append(val)
    for token in tokens:
        where.append("instr(content, ?) > 0")
        params.append(token)
    condition = (" WHERE " + " AND ".join(where)) if where else ""
    total = con.execute("SELECT COUNT(*) FROM search_index" + condition, params).fetchone()[0]
    order = ""
    if needle:
        order = """CASE WHEN id=? OR folded_name=? THEN 0
                     WHEN instr(' '||aliases||' ', ' '||?||' ')>0 THEN 1
                     WHEN instr(folded_name,?)>0 THEN 2
                     WHEN instr(aliases,?)>0 THEN 3 ELSE 4 END, """
        params.extend([query, needle, needle, needle, needle])
    sql = ("SELECT summary_json FROM search_index" + condition + " ORDER BY " + order +
           "CASE type WHEN 'character' THEN 0 WHEN 'wheel' THEN 1 WHEN 'skill' THEN 2 "
           "WHEN 'stage' THEN 4 ELSE 3 END, rowid LIMIT ? OFFSET ?")
    results = [json.loads(row[0]) for row in con.execute(sql, [*params, limit, offset])]
    for item in results:
        if variants := item.get("card_image_variants"):
            selected = matching_variant(variants, tokens, cost)
            if selected and selected is not variants[0]:
                item["matched_variant"] = selected
    return total, results


def brief(con, key):
    item = con.execute("SELECT summary_json FROM search_index WHERE id=?", (key,)).fetchone()
    if item:
        return json.loads(item[0])
    # These targets come from a wheel effect. They are accessible by ID without
    # duplicating their parent records in the normal search results.
    if key.startswith("wheel_card:") and key[11:].isdecimal() and len(key) <= 21:
        alias = con.execute("SELECT card_id, effect_rank FROM wheel_card_levels WHERE game_id=?",
                            (int(key[11:]),)).fetchone()
        if alias:
            return dict(brief(con, alias[0]), matched_rank=alias[1], matched_game_id=int(key[11:]))
    if key.startswith("wheel_event:"):
        wheel_id = "wheel:" + key.split(":", 1)[1]
        base = record(con, wheel_id)
        if base and (name := base["details"].get("event_name")):
            levels = base["details"]["enhancement"]["levels"]
            return dict(id=key, type="wheel_event", name=name, mode_scope="pve", wheel_id=wheel_id,
                        page="index.html#" + wheel_id.replace(":", "/"), source_url=source_url(base),
                        effects=[lv["effect"].splitlines()[-1] for lv in levels[:4]])
    if key.startswith("relic-set-"):
        group = fetch_set(con, key)
        if group:
            return dict(relic_sets(con, {"sets": [group]}, None)[0],
                        mode_scope="pve", type="relic_set")
    return None


def record(con, key):
    mini = brief(con, key)
    if not mini:
        return None
    if mini["type"] in ("wheel_event", "relic_set"):
        return mini
    if mini.get("matched_game_id"):
        return dict(record(con, mini["id"]), matched_game_id=mini["matched_game_id"], matched_rank=mini["matched_rank"])
    table = TABLE.get(mini["type"], "records")
    doc = json.loads(con.execute(f"SELECT record_json FROM {table} WHERE id=?", (key,)).fetchone()[0])
    if mini["type"] == "skill":
        doc.update(name=mini["name"], type="skill", mode_scope="pve")
    return doc


def modifier_summary(modifier, level=None):
    """A card level selects skill values only. Star chapter talent levels remain independent."""
    doc = dict(modifier)
    if doc.get("changes") and level is not None:
        def value(v):
            if not isinstance(v, list):
                return v
            return v[level-1] if 1 <= level <= len(v) else None
        doc["changes"] = [dict(c, before=value(c["before"]), after=value(c["after"])) for c in doc["changes"]]
    if level is None or doc["level_axis"] == "talent":
        return doc
    values = doc.pop("effects")
    if doc["level_axis"] == "fixed":
        doc.update(effect=values[0])
    elif 1 <= level <= len(values):
        doc.update(level=level, effect=values[level-1])
    else:
        doc.update(level=level, effect=None, available_levels=len(values))
    return doc


def modifier_data(con, row, level):
    if row["type"] not in ("character", "skill"):
        return None
    if level is not None and not 1 <= level <= 6:
        raise ValueError("效果变化的技能等级为 1 至 6。")
    key = row["id"]
    where, args = ("character_id=?", (key,)) if row["type"] == "character" else (
        "target_id=? OR source_id=?", (key, key))
    rows = con.execute("SELECT target_id,target_name,record_json FROM skill_modifiers WHERE " + where, args)
    return [dict(modifier_summary(json.loads(raw), level), target_id=target, target_name=name)
            for target, name, raw in rows]


def skill_summary(skill, level=None):
    doc = {k: skill[k] for k in ("id", "name_zh", "name_en", "slot", "slot_label", "form", "family", "cost", "cost_unit",
                                 "keywords", "max_level", "wording", "card_image", "card_image_kind",
                                 "card_image_source", "card_image_variants", "aliases", "flavor", "game_skill_id",
                                 "game_skill_ids", "game_state_id", "node_kind", "member_ids", "child_card_ids",
                                 "derived_from_id", "conditions",
                                 "potency_id", "potency_label", "talent_group_id", "realm_change", "references") if skill.get(k) is not None}
    if "talent_costs" in skill:
        doc["talent_costs"] = [v for v in skill["talent_costs"] if level is None or v["level"] == level]
    effects = skill["effects"]
    if level is None:
        doc["effects"] = effects
    elif level < 1:
        raise ValueError("技能等级从 1 开始。")
    elif len(effects) == 1:
        doc.update(level_independent=True, effect=effects[0])
    elif level <= len(effects):
        doc.update(level=level, effect=effects[level-1])
    else:
        doc.update(level=level, effect=None, available_levels=len(effects))
    if skill.get("modifiers"):
        doc["modifiers"] = [modifier_summary(m, level) for m in skill["modifiers"]]
    elif skill.get("upgrade", {}).get("effects"):
        upgrade = skill["upgrade"]
        doc["upgrade"] = skill_summary(dict(name_zh=upgrade["name_zh"], slot=upgrade["slot"],
                                             effects=upgrade["effects"]), level)
    return doc


def map_locations(row, *, layout=None, x=None, y=None, step=None, segment=None,
                  group_id=None, keyword=None, limit=None, offset=0):
    """Describe actual positions, preserving all possible nodes and encounters at one position."""
    if not row or row.get("type") != "stage":
        raise ValueError("需要一个有效的关卡 ID，例如 stage:153550。")
    kind = row["kind"]
    if (x is None) != (y is None):
        raise ValueError("请同时指定 x 和 y。")
    if kind != "hex" and (layout is not None or x is not None):
        raise ValueError("只有六边格地图有布局和坐标。")
    if kind != "branch" and (segment is not None or group_id is not None):
        raise ValueError("只有分支关卡有段号和分支编号。")
    if kind == "hex" and step is not None:
        raise ValueError("六边格用坐标定位。")
    if x is not None and not (1 <= x <= 13 and 1 <= y <= 8):
        raise ValueError("坐标范围为 x 1 至 13，y 1 至 8。")
    if any(v is not None and v < 1 for v in (layout, step, segment, group_id, limit)) or offset < 0:
        raise ValueError("布局、步骤、分段、分支和条数从 1 开始，偏移量不能为负。")
    result = {k:row[k] for k in ("id", "name", "category", "chapter", "label", "kind", "source_url", "snapshot")}
    result.update({k:row[k] for k in (*STAGE_FIELDS, "game_snapshot", "recommended_level", "open_date",
                                     "route_id", "random_steps") if k in row})
    if "initial_relics" in row:
        result["initial_relics"] = row["initial_relics"]
    result["position_count"] = len(row["node_list"])
    rows = row["node_list"]
    if kind == "hex":
        layouts = list(row["layouts"])
        if layout is not None and layout > len(layouts):
            raise ValueError(f"此关卡仅有 {len(layouts)} 个布局。")
        result.update(layout_ids=[int(k) for k in layouts],
                      coordinates="x 向右、y 向上，奇数行右移半格。坐标未代表通行顺序。")
        if x is not None:
            rows = []
            for i, key in enumerate(layouts, 1):
                if layout is not None and layout != i:
                    continue
                walls = {tuple(z) for z in row["layouts"][key]["walls"]}
                cells = {(n["x"], n["y"]):n for n in row["node_list"] if n["layout"] == i}
                def terrain(a,b):
                    return "node" if (a,b) in cells else "wall" if (a,b) in walls else "unmarked"
                here = dict(cells.get((x,y), dict(layout=i,layout_id=int(key),x=x,y=y,options=[])))
                here["terrain"] = terrain(x,y)
                here["terrain_name"] = {"node":"节点","wall":"墙","unmarked":"未标记空格"}[here["terrain"]]
                side = x + (1 if y % 2 else -1)
                neighbors = [(x-1,y),(x+1,y),(x,y-1),(x,y+1),(side,y-1),(side,y+1)]
                here["adjacent"] = [
                    dict(x=a, y=b, terrain=terrain(a,b),
                         names=list(dict.fromkeys(o["name"] for o in cells.get((a,b),{}).get("options",[]))))
                    for a,b in neighbors if 1<=a<=13 and 1<=b<=8]
                rows.append(here)
            result["adjacency"] = "几何相邻，未计算门锁、密道、进入条件与通行方向。"
    elif kind == "branch":
        result["route"] = "各段按序连接。同一段的不同 group_id 代表不同分支，step 为分支内部顺序。"
    elif row.get("random_steps"):
        result["route"] = "按 step 顺序前进。标有 random_node_id 的步骤从 options 中随机出现一个节点。"
    else:
        result["route"] = "step 按关卡顺序从 1 开始。"
    filters = dict(layout=layout, step=step, segment=segment, group_id=group_id)
    if keyword is not None and not fold(keyword):
        raise ValueError("请指定节点、事件或敌人的名称。")
    def matches(n):
        if any(n.get(k) != v for k,v in filters.items() if v is not None):
            return False
        if not keyword:
            return True
        names = [n.get("group_name"),n.get("segment_name"),n.get("terrain_name"),n.get("random_node_id")]
        for o in n["options"]:
            names.extend([o["name"], o.get("node_id"), o.get("title"), *o.get("event_ids", [])])
            names.extend(value for b in o.get("battles", []) for e in b["enemies"]
                         for value in (e["name"], e["id"], e.get("record_id")))
        return any(fold(keyword) in fold(name) for name in names if name)
    matched = [n for n in rows if matches(n)]
    items = [dict(n) for n in matched[offset:offset+limit if limit else None]]
    if row.get("series") != "测试":
        result["page"] = f"index.html#map/{row['game_id']}"
        for item in items:
            if item["options"]:
                target = {k:item[k] for k in ("layout","x","y","segment","group_id","step") if k in item}
                item["page"] = result["page"] + "?" + urlencode(target)
    end = offset + len(items)
    if any(len(n["options"]) > 1 or n.get("random_branch") or
           any(len(o.get("battles", [])) > 1 for o in n["options"]) for n in items):
        result["alternatives"] = ("多个 options 或 battles 是候选。random_branch 表示随机分支。"
                                  "重复项保留原始顺序，不表示已知概率。仅标为事件的格子没有指定事件剧情。")
    result.update(total=len(matched), offset=offset, next_offset=end if end<len(matched) else None, items=items)
    return result


def event_refs(con, positions, *, branches=False):
    """Return links in the queried stage, even when a story appears in multiple difficulties."""
    pages = {}
    for item in positions:
        for option in item["options"]:
            if "event_id" not in option:
                continue
            for eid in option["event_ids"] if branches else [option["event_id"]]:
                pages.setdefault(eid, item["page"] + "&event=" + str(eid))
    return [dict(brief(con, f"event:{eid}"), page=page) for eid, page in pages.items()]


def stage_nodes(con, key, **filters):
    if str(key).isdigit():
        key = "stage:" + str(key)
    data = map_locations(record(con, key), **filters)
    events = event_refs(con, data["items"])
    if events:
        data["events"] = events
    return data


def relic_sets(con, details, level):
    """A set belongs only to the variants whose set_id matches, even on a shared record."""
    result = []
    for group in details.get("sets", []):
        members = []
        for key in group["member_ids"]:
            rec = record(con, key)
            variants = [v for v in rec["details"]["variants"] if v.get("set_id") == group["id"]]
            members.append(dict(id=key, name=rec["name"], variants=[
                dict(id=v["id"], name=v["name_zh"], tier=v["tier_zh"], set_points=v["set_points"],
                     page="index.html#" + key.replace(":", "/", 1) + "/" + v["id"]) for v in variants]))
        bonuses = [dict(pieces=b["pieces"], effect=read_effect(b, level)["effect"]) for b in group["bonuses"]]
        result.append(dict(id=group["id"], name=group["name"], category=group["category_zh"],
                           bonuses=bonuses, account_level=100 if level is None else level, members=members,
                           source_url=group["source_url"]))
    return result


def stage_tier(row, level):
    if level is not None and not 1 <= level <= 100:
        raise ValueError("守密人等级为 1 至 100。")
    return next((tier for tier in row.get("guide", {}).get("difficulties", [])
                 if tier["minimum"] <= (level or 100) <= tier["maximum"]), None)


def stage_enemies(row, level):
    """Use the same battle tag, level choice and integer rounding as the in-page estimates."""
    tier = stage_tier(row, level)
    bases = row["tier_stats"][str(tier["stats_id"])] if tier else row.get("base_stats", [])
    stage_level = tier["level"] if tier else row["level"]
    result = {}
    for mid, enemy in row.get("enemies", {}).items():
        info = dict(enemy, id="enemy_form:"+mid)
        if tier:
            info.update(account_level=level or 100, stage_level=stage_level)
        matches = [b for b in bases if b[4] == enemy["stat_type"]]
        base = next((b for b in matches if b[0] == stage_level), matches[0] if len(matches) == 1 else None)
        if base and enemy["hp"] is not None and enemy["attack"] is not None:
            info["estimated_stats"] = dict(level=base[0], **{
                k: int(base[i]*enemy[k] + 0.5) if enemy[k] is not None else None
                for i, k in enumerate(("hp", "attack", "defense"), 1)})
        result[mid] = info
    return result


def effect_rank(level):
    if level is None:
        return None
    if not 0 <= level <= 15:
        raise ValueError("命轮强化范围为 0 至 15，对应 E0 至 E3+12。")
    return min(level, 3)


def wheel_card(card, level):
    """Use a stable E0 ID even if the game has a different skill ID at each rank."""
    index = effect_rank(level)
    if index is None:
        return card
    game_ids = card["game_ids"]
    return dict({key: value for key, value in card.items() if key != "effects"},
                enhance=level, effect_rank=index, game_id=game_ids[index if len(game_ids) > 1 else 0],
                effect=card["effects"][index])


def fetch_set(con, key):
    hit = con.execute("""SELECT g.value FROM records r, json_each(r.details_json,'$.sets') g
                         WHERE r.type='relic' AND json_extract(g.value,'$.id')=? LIMIT 1""", (key,)).fetchone()
    return json.loads(hit[0]) if hit else None


def wheel_set(con, ref, level=None):
    group = fetch_set(con, ref["id"])
    if not group:
        raise ValueError("找不到造物套装 " + ref["id"])
    return dict(relic_sets(con, {"sets": [group]}, level)[0],
                wheel_pieces=ref["pieces"])


def glossary_effect(row, level):
    d = row["details"]
    out = {k: d[k] for k in ("state_ids", "skill_id", "conditions", "cost", "cost_unit", "card_image",
                              "keywords", "references", "wheel_id", "rank_effects") if k in d}
    out["effect"] = row["summary"]
    if level is not None and d.get("rank_effects"):
        i = effect_rank(level)
        out.update(effect_rank=i, effect=out.pop("rank_effects")[i])
    return out


def keyword_data(con, row, level):
    """Expand one hop only. References may form cycles or share a label across characters."""
    d = row.get("details", row)
    scopes = [d if row["type"] == "skill" else dict(id=row["id"], references=d.get("references", {}))]
    tier = None
    if row["type"] == "character":
        scopes = [json.loads(raw) for (raw,) in con.execute(
            "SELECT record_json FROM skills WHERE character_id=? ORDER BY section, position", (row["id"],))]
        if key := d.get("dimensional_image_id"):
            image = record(con, key)
            scopes.append(dict(id=key, references=image["details"].get("references", {})))
    elif row["type"] == "wheel":
        scopes.extend(d.get("derived_cards", []))
        tier = effect_rank(level)
    elif row["type"] == "wheel_card" or d.get("rank_effects"):
        tier = effect_rank(level)
    matches = {}
    for scope in scopes:
        links = list(scope.get("references", {}).items())
        for m in scope.get("modifiers", ()):
            links.append((m["name"], m["source_id"]))
            links.extend(m.get("references", {}).items())
        for label, key in links:
            item = matches.setdefault(key, dict(id=key, labels=[], source_ids=[]))
            if label not in item["labels"]:
                item["labels"].append(label)
            if scope["id"] not in item["source_ids"]:
                item["source_ids"].append(scope["id"])
    for key, item in matches.items():
        if key.startswith("relic-set-"):
            group = wheel_set(con, d["relic_set"])
            item.update(type="relic_set", name=group["name"], bonuses=group["bonuses"],
                        wheel_pieces=group["wheel_pieces"])
            continue
        if key.startswith("wheel_event:"):
            lines = [lv["effect"].splitlines()[-1] for lv in d["enhancement"]["levels"][:4]]
            item.update(type="wheel_event", name=d["event_name"], wheel_id=row["id"],
                        effect=lines[tier] if tier is not None else lines)
            continue
        doc = record(con, key)
        if not doc:
            raise ValueError("找不到关联条目 " + key)
        item.update(name=doc["name"], type=doc["type"])
        if doc["type"] == "glossary":
            item.update(glossary_effect(doc, tier))
        elif doc["type"] == "wheel_card":
            item.update(wheel_card(doc, level))
        elif doc["type"] == "skill":
            item["character_id"] = doc["character_id"]
            for field in ("section", "node_kind", "slot_label", "member_ids", "game_state_id", "game_skill_id",
                          "game_skill_ids", "card_image_kind", "card_image", "card_image_variants", "conditions"):
                if field in doc:
                    item[field] = doc[field]
            index = 0
            if row["type"] in ("character", "skill") and level and 1 <= level <= len(doc["effects"]) and not doc.get("max_level"):
                index = level - 1
            item["effect"] = doc["effects"][index]
            if len(doc["effects"]) > 1:
                item["levels"] = len(doc["effects"])
        else:
            item["summary"] = doc["summary"]
            if doc["details"].get("skill_only"):
                for field in ("game_skill_id", "card_image", "skill_only"):
                    item[field] = doc["details"][field]
    return list(matches.values())


def section_data(con, row, section, level=None):
    details = row.get("details", {})
    p = details.get("pve_profile", {})
    if section == "modifiers":
        return modifier_data(con, row, level)
    if section == "keywords":
        if row["type"] == "pvp_card":
            return row.get("keywords", [])
        return keyword_data(con, row, level)
    if row["type"] == "wheel_event":
        if section == "effect":
            return row["effects"] if level is None else row["effects"][effect_rank(level)]
        if section == "related":
            return [brief(con, row["wheel_id"])]
    if row["type"] == "relic_set" and section in ("sets", "effect"):
        return relic_sets(con, {"sets": [fetch_set(con, row["id"])]}, level)[0]
    if row["type"] == "wheel_card" and section == "effect":
        return wheel_card(row, level)
    if row["type"] == "glossary" and section == "effect":
        return glossary_effect(row, level)
    if row["type"] == "wheel":
        if section in ("derived_cards", "cards"):
            return [wheel_card(q, level) for q in details.get("derived_cards", [])]
        if section == "sets":
            return [wheel_set(con, details["relic_set"], level)] if details.get("relic_set") else []
    if row["type"] == "event":
        if section == "choices":
            return row["choices"]
        if section == "story":
            return row["text"]
        if section == "related":
            refs = dict.fromkeys(key for c in row["choices"] for key in
                                 ([f"event:{c['next_event']}"] if c.get("next_event") else []) +
                                 [r["id"] for r in c.get("relics", [])])
            return [brief(con, key) for key in refs]
    if row["type"] == "resonance":
        if section == "effect":
            if level is None:
                return row["levels"]
            if not 1 <= level <= len(row["levels"]):
                raise ValueError("没有此级共鸣。")
            return row["levels"][level-1]
        if section == "related":
            required = dict.fromkeys(i for t in row["levels"] for i in t["prerequisites"])
            return [brief(con, f"resonance:{i}") for i in required]
    if row["type"] == "stage":
        guide = row.get("guide", {})
        if section == "events":
            return event_refs(con, map_locations(row)["items"], branches=True)
        if section == "resonances":
            return [record(con, i) for i in row.get("resonance_ids", [])]
        if section in ("guide", "rewards", "objectives", "stars"):
            if section in ("objectives", "stars"):
                return guide.get(section)
            out = dict(guide if section == "guide" else guide.get("rewards", {}))
            if level is not None and (tier := stage_tier(row, level)):
                out.pop("difficulties", None)
                out["selected_difficulty"] = dict(tier, account_level=level)
            elif section == "rewards" and guide.get("difficulties"):
                out["difficulties"] = guide["difficulties"]
            if section == "rewards" and "first_clear_multiplier" in guide:
                out["first_clear_multiplier"] = guide["first_clear_multiplier"]
            return out or None
    if section == "related" and row["type"] in KINDS:
        return [brief(con, key) for key in row["owner_ids"]]
    if section in ("skills", "enemy_skills"):
        if row["type"] == "enemy_form":
            return [brief(con, f"enemy_skill:{i}") for i in row["skill_ids"]]
        if row["type"] == "enemy":
            return [dict(q, id=f"enemy_skill:{q['skill_id']}") for q in details["enemy_skills"]]
    if section == "combat_forms":
        if row["type"] == "enemy_skill":
            return [brief(con, f"enemy_form:{mid}") for mid in row["monster_ids"]]
        if "combat_forms" in details:
            return [dict(f, id=f"enemy_form:{f['monster_id']}") for f in details["combat_forms"]]
    if section == "effect" and row["type"] == "enemy_skill":
        return row
    if section == "story":
        if row["type"] == "story":
            return row["text"]
        if row["type"] == "relic":
            return [dict(variant_id=v["id"], game_id=v["game_id"], name=v["name_zh"], story=v["story"])
                    for v in details["variants"] if v.get("story")] or None
        return details.get("story") or row.get("story")
    if section in ("stories", "pieces") and section in details:
        kind, field = ("story", "story_id") if section == "stories" else ("covenant_piece", "item_id")
        return [dict(entry, id=f"{kind}:{entry[field]}") for entry in details[section]]
    if section == "outfits" and "illustration" in details:
        return [dict(name="初始外观", illustration=details["illustration"], card_image=row["image"]["path"]),
                *details.get("outfits", [])]
    if section == "recommended_covenants" and "recommended_covenants" in details:
        return [brief(con, key) for key in details["recommended_covenants"]]
    if section in ("farm_stages", "arena"):
        return details.get(section)
    if section in ("seasons", "ranks", "training"):
        arena = details.get("arena", {})
        if section == "seasons" and details.get("season_mode"):
            rows = record(con, "mode:traphase")["details"]["arena"]["seasons"]
            return [s for s in rows if s.get("mode") == details["season_mode"]]
        return arena.get(section)
    if section == "enemies" and row["type"] == "stage":
        return stage_enemies(row, level)
    if section == "experience":
        return experience(p.get("progression", {}).get("experience"), level)
    if section == "realm_rules":
        if details.get("realm_id"):
            return record(con, details["realm_id"])["details"]["realm_rules"]
        if "realm_change" in row:
            return {side: dict(ref, rules=record(con, ref["id"])["details"]["realm_rules"])
                    for side, ref in row["realm_change"].items()}
        return details.get("realm_rules")
    if section in ("potencies", "deepening", "affinity", "milestones"):
        if section == "deepening":
            steps = [t for t in p.get("potencies", []) if t["kind"] == "人格深化"]
        else:
            steps = p.get("potencies") if section == "potencies" else p.get("progression", {}).get(section)
        if not steps or level is None:
            return steps
        key = {"potencies": "position", "deepening": "rank"}.get(section, "level")
        selected = next((t for t in steps if t[key] == level), None)
        if not selected:
            raise ValueError("没有该阶段的成长记录。")
        if section == "affinity":
            return dict(selected, cumulative=sum(t["required"] for t in steps if t["level"] <= level))
        if section in ("potencies", "deepening") and "skill_id" in selected:
            return dict(selected, skill=brief(con, selected["skill_id"]))
        return selected
    if section == "pvp":
        if row["type"].startswith("pvp_"):
            return [row]
        return [record(con, key) for key in row.get("related_ids", [])
                if key.startswith(("pvp_kit:", "pvp_wheel:", "pvp_posse:"))] or None
    if row["type"] == "pvp_card" and section == "effect":
        return row
    if row["type"] == "pvp_state":
        if section == "effect":
            return details["effect"]
        if section in ("cards", "related"):
            ids = dict.fromkeys(i for values in details.get("references", {}).values() for i in values)
            return [brief(con, f"pvp_card:{i}") for i in ids]
    if "traphase_cards" in details:
        if section in ("cards", "derived_cards"):
            return details.get("traphase_cards" if section == "cards" else "traphase_derived", [])
        if section == "effect" and row["type"] in ("pvp_wheel", "pvp_posse"):
            return details["traphase_cards"][0]
        if section == "skills":
            return {k: details.get(k, []) for k in ("traphase_cards", "traphase_derived")}
    if section == "animation":
        if row["type"] != "character":
            return None
        return dict(viewer=details.get("sprite_viewer"), local_videos=details.get("local_video", []),
                    other_media=row.get("animations") or ([row["animation"]] if row.get("animation") else []))
    if section == "materials":
        return p.get("progression") or details.get("materials")
    if section == "related":
        if row.get("realm_change"):
            return [brief(con, t["id"]) for t in row["realm_change"].values()]
        return [brief(con, key) for key in row.get("related_ids", [])]
    if section == "profile":
        if "bio" in details:
            return dict(details["bio"], introduction=details.get("introduction"), chapter=details.get("chapter"))
        return None
    if section == "forms":
        if row.get("form_effects"):
            return row["form_effects"]
        if level is not None and details.get("forms"):
            return [dict(name=alt["name_zh"], groups=[
                dict(name=g["title_zh"], intro=g.get("intro_zh",""),
                     entries=[skill_summary(q, level) for q in g["entries"]])
                for g in [*alt["skillGroups"],*alt.get("upgradeGroups",[])]])
                for alt in details["forms"]["alternatives"]]
        return details.get("forms")
    if section == "node_list" and row["type"] == "stage":
        return map_locations(row)
    if section == "initial_relics" and row["type"] == "stage":
        out = []
        for item in row.get("initial_relics", []):
            relic = record(con, item["id"])["details"]
            variants = relic["variants"]
            variant = next(v for v in variants if v["id"] == item["variant_id"])
            view = dict(item, **read_effect(variant, level))
            if "set_id" in item:
                group = next(g for g in relic["sets"] if g["id"] == item["set_id"])
                view["set_bonuses"] = [dict(pieces=b["pieces"], effect=read_effect(b, level)["effect"])
                                       for b in group["bonuses"]]
            out.append(view)
        return out
    if section == "dimensional_image" and row["type"] == "character":
        if key := details.get("dimensional_image_id"):
            image = record(con, key)
            variant = image["details"]["variants"][0]
            return dict(id=key, name=image["name"], variant_id=variant["id"],
                        references=image["details"].get("references", {}), **read_effect(variant, level))
        return None
    if section == "sets" and row["type"] == "relic":
        return relic_sets(con, details, level)
    if section in ("effect", "variants") and row["type"] in ("relic", "posse"):
        keys = ("id", "label", "name_zh", "category_zh", "tier_zh", "group_zh", "set_id",
                "set_points", "upgrade_to", "upgraded_from", "acquisition_modes", "initial_stage_count",
                "game_id", "stage_count", "unlock_level", "max_count", "event_sources", "relic_sources", "grants")
        variants = [dict({k:v[k] for k in keys if k in v}, **read_effect(v, level))
                    for v in details.get("variants", [])]
        if section == "variants":
            return variants if level is not None else details.get("variants", [])
        result = read_effect(details, level)
        if details.get("references"):
            result["references"] = details["references"]
        if variants:
            result["variants"] = variants
        if details.get("sets"):
            result["sets"] = relic_sets(con, details, level)
        return result
    if section in ("variants", "sets", "map_encounters"):
        return details.get(section)
    if section == "builds" and details.get("builds"):
        def label(key):
            item = brief(con, key)
            return dict(id=key, name=item["name"])

        return [dict(build, covenants=[label(k) for k in build["covenants"]], wheels=[
            dict(tier=g["tier"], label=g["label"], choices=[label(k) for k in g["ids"]])
            for g in build["wheels"]]) for build in details["builds"]]
    if section == "recommended_for":
        return [dict(ref, character_name=brief(con, ref["character_id"])["name"])
                for ref in details.get("recommended_for", [])]
    if section == "stats" and level is not None:
        model = p.get("stats", {})
        values = next((s for s in model.get("level_snapshots", []) if s["level"] == level), None)
        if values is None:
            raise ValueError("没有此等级的属性快照，支持 1 和 10 至 90 的整十等级。")
        return dict(values, units=model.get("substat_units"),
                    default_bonus_levels=model.get("source_default_bonus_levels"))
    if section in SKILL_SECTIONS and p:
        return [skill_summary(q, level) for q in p.get(section, [])]
    if section == "skills" and p:
        return {group: [skill_summary(q, level) for q in p.get(group, [])]
                for group in ("cards", "exalts", "derived_cards", "derived_effects")}
    if section == "effect" and row["type"] == "skill":
        return skill_summary(row, level)
    if section in ("enhancement", "effect") and row["type"] == "wheel":
        wheel = details["enhancement"]
        if wheel.get("upgradable") is False:
            if level not in (None, 0):
                raise ValueError("这枚纪念命轮没有强化档位。")
            return dict(wheel["levels"][0], main_stat_name=details["main_stat"],
                        classification=details["classification_zh"], upgradable=False)
        extras = {k: details[k] for k in ("relic_set", "event_name", "references") if k in details}
        if "derived_cards" in details:
            extras["derived_cards"] = [wheel_card(q, level) for q in details["derived_cards"]]
        if level is not None:
            effect_rank(level)
            return dict(wheel["levels"][level], main_stat_name=details["main_stat"], **extras)
        return dict(wheel, **extras)
    if section in ("layouts", "nodes", "battles", "chain", "groups", "segments"):
        return row.get(section)
    return p.get(section)


def get(con, key, section=None, level=None):
    row = record(con, key)
    if not row:
        return None
    if level is None and row.get("matched_rank") is not None:
        level = row["matched_rank"]
    if level is not None and not section:
        section = {"wheel_event": "effect", "relic_set": "effect", "skill": "effect", "wheel": "enhancement", "wheel_card": "effect", "character": "stats",
                   "posse":"effect", "relic":"effect", "resonance":"effect"}.get(row["type"])
        if not section:
            raise ValueError("本条目没有等级选项。")
    if not section:
        return row
    result = dict(id=row["id"], type=row["type"], name=row["name"], section=section,
                  mode_scope=row.get("mode_scope", "unknown"), source_url=source_url(row),
                  data=section_data(con, row, section, level))
    if section in ("keywords", "derived_cards", "derived_effects", "stories", "story", "potencies", "deepening", "realm_rules", "outfits", "affinity", "arena", "seasons",
                   "training", "ranks", "experience", "milestones", "combat_forms", "enemy_skills", "modifiers",
                   "pieces", "farm_stages", "recommended_covenants") or row["type"] == "enemy" and section == "skills":
        game = next((s for s in row.get("sources", []) if s.get("source_kind") == "game_data"), {})
        if game:
            result.update(source_url=game["url"], snapshot=game["snapshot"])
    if row["type"] == "stage" and row.get("game_snapshot"):
        result["game_snapshot"] = row["game_snapshot"]
    if section == "pvp" and result["data"]:
        result.update(mode_scope="pvp", source_url=source_url(result["data"][0]))
    if section == "animation" and result["data"]:
        if viewer := result["data"]["viewer"]:
            result["source_url"] = viewer["source_url"]
        if result["data"]["local_videos"]:
            result["note"] = "local_videos 中的 src 相对于图鉴根目录，可直接播放。"
    if section == "sets" and row["type"] == "relic" and result["data"]:
        result["source_url"] = result["data"][0]["source_url"]
    if section == "builds" and result["data"]:
        result["source_url"] = result["data"][0]["source_url"]
        result["note"] = "SKeyDB 社区推荐方案，角色与命轮的资料关联另见 related。"
    if section == "map_encounters" and result["data"]:
        result["source_url"] = result["data"]["source_url"]
        result["note"] = "按地图中的完整同名敌人关联，每关计一次。包含候选遭遇，排除测试关。"
    if result["data"] is None:
        result["note"] = "本条目没有这一部分数据。"
        if section == "experience" and row["type"] == "wheel":
            result["note"] = ("纪念命轮效果固定，无需经验。"
                              if row["details"]["enhancement"].get("upgradable") is False else
                              "命轮不使用升级经验。用 enhancement 或 effect 查询叠位等阶 0 至 15。")
    return result


def budget(con, key, from_cap=10, to_cap=60, from_skill=1, to_skill=6, cards=1, exalt=1):
    r = record(con, key)
    if not r or r["type"] != "character":
        raise ValueError("计算养成费用需要有效的唤醒体 ID。")
    if from_cap not in STEPS or to_cap not in STEPS or from_cap > to_cap:
        raise ValueError("升格上限应为 10 至 60 的整十等级，目标不小于当前值。")
    if not 1 <= from_skill <= to_skill <= 6 or not 0 <= cards <= 5 or exalt not in (0, 1):
        raise ValueError("技能等级范围为 1 至 6，目标不小于当前值。选择 0 至 5 张指令卡及 0 或 1 个狂气爆发。")
    counts = {}

    def add(items, factor=1):
        for i in items:
            name = i.get("name_zh") or i["name_en"]
            counts[name] = counts.get(name, 0) + i["quantity"] * factor

    p = r["details"]["pve_profile"]["progression"]
    for step in p["breakthroughs"]:
        if from_cap <= step["level_from"] and step["level_to"] <= to_cap:
            add(step["items"])
    for step in p["skills"]:
        if from_skill <= step["level"] < to_skill:
            add(step["command_items"], cards)
            add(step["exalt_items"], exalt)
    return dict(id=key, name=r["name"], level_caps=[from_cap, to_cap], skill_levels=[from_skill, to_skill],
                cards=cards, exalt=exalt, totals={k: v for k, v in counts.items() if v},
                source_url=source_url(r), note="仅统计对应升格和技能步骤，不含角色经验、天赋等其他消耗。")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    mutually = parser.add_mutually_exclusive_group()
    mutually.add_argument("--id", help="完整 ID，如 character:awakener-0063 或 stage:153550")
    mutually.add_argument("--stats", action="store_true", help="数据范围及数量")
    parser.add_argument("query", nargs="?", help="关键词，可用空格分隔")
    for field in ("type", "realm", "rarity", "role", "category", "chapter", "cost"):
        parser.add_argument("--"+field, help=f"按 {field} 筛选")
    parser.add_argument("--mode-scope", "--mode", choices=MODES)
    parser.add_argument("--difficulty", help="难度或危险等级，如 困难、SSS、癫狂、12")
    parser.add_argument("--series", help="关卡组，如 轮转间隙、月沼之镜、幻梦深潜")
    parser.add_argument("--zone", help="无光之境界域路线，如 深海之遗")
    parser.add_argument("--monster-id", type=int, help="按战斗配置编号查关卡，配合 --type enemy_skill 查招式")
    parser.add_argument("--event-id", type=int, help="按事件编号查出入口或后续分支所在的关卡")
    parser.add_argument("--initial-relic", help="按初始造物完整名称、游戏编号、档案或版本 ID 查关卡")
    parser.add_argument("--enemy", help="按完整敌人名称筛选关卡，保留「」等符号")
    for key, desc in {"stage-number":"关号", "period":"融灾期数", "wave":"禁区或波次", "style":"日常风格",
                      "floor":"层数", "variant":"轮转版本"}.items():
        parser.add_argument("--" + key, type=int, help=desc)
    parser.add_argument("--chapter-number", type=int, help="主线章节编号，序章为 0")
    parser.add_argument("--limit", type=int, help="默认搜索 20 条，指定关卡读取节点时默认全部")
    parser.add_argument("--offset", type=int, default=0)
    parser.add_argument("--section", choices=SECTIONS)
    parser.add_argument("--level", type=int, help="角色等级快照、技能等级、命轮强化序号、守密人等级、经验目标或成长阶段")
    for key, desc in (("layout","布局序号"),("x","横坐标"),("y","纵坐标"),("step","步骤"),
                      ("segment","分支段号"),("group-id","分支编号")):
        parser.add_argument("--"+key, type=int, help="按"+desc+"查关卡节点，配合 --id 使用")
    parser.add_argument("--node", dest="keyword", help="在指定关卡按节点、事件或敌人名称查找位置")
    detail = parser.add_mutually_exclusive_group()
    detail.add_argument("--brief", action="store_true", help="只读摘要，关键字查询默认使用")
    detail.add_argument("--full", action="store_true", help="搜索返回完整记录")
    parser.add_argument("--budget", action="store_true", help="计算指定角色的养成消耗")
    fields = {"from_cap":10, "to_cap":60, "from_skill":1, "to_skill":6, "cards":1, "exalt":1}
    for key, default in fields.items():
        parser.add_argument("--" + key.replace("_", "-"), type=int, default=default)
    parser.add_argument("--db", type=Path, default=DB)
    args = parser.parse_args(argv)
    if (args.limit is not None and not 1 <= args.limit <= 250) or args.offset < 0:
        parser.error("limit 应在 1 至 250 之间，offset 不能为负数。")
    filters = {k: getattr(args, k) for k in ("type", "realm", "rarity", "role", "mode_scope", "category", "enemy", "monster_id", "initial_relic", "event_id", "cost",
                                            "chapter", *STAGE_FIELDS)}
    if (args.id or args.stats) and (args.query or any(v is not None for v in filters.values())):
        parser.error("--id 或 --stats 不能同时用于关键字搜索。")
    if args.budget and (not args.id or args.section or args.level is not None):
        parser.error("--budget 与 --id 一起使用，独立于 --section 和 --level。")
    if args.brief and (args.section or args.level is not None):
        parser.error("--brief 与 --section 和 --level 不能同时使用。")
    locations={k:getattr(args,k) for k in ("layout","x","y","step","segment","group_id","keyword")}
    locate=any(v is not None for v in locations.values()) or (args.id and args.section=="node_list")
    if locate and (not args.id or args.section not in (None,"node_list") or args.budget or args.full
                   or args.brief or args.level is not None):
        parser.error("查节点时请指定一个 --id，可加 --section node_list。")
    try:
        with closing(connect(args.db)) as con:
            if args.stats:
                result = stats(con)
            elif locate:
                result = stage_nodes(con, args.id, limit=args.limit,
                                     offset=args.offset, **locations)
            elif args.budget:
                result = budget(con, args.id, **{k: getattr(args, k) for k in fields})
            else:
                if args.id:
                    hit = brief(con, args.id)
                    total, rows = (1, [hit]) if hit else (0, [])
                else:
                    total, rows = search(con, args.query or "", limit=args.limit or 20, offset=args.offset, **filters)
                if (args.id and not args.brief) or args.full or args.section or args.level is not None:
                    rows = [get(con, args.id or r["id"], args.section, args.level) for r in rows]
                result = dict(schema_version=3, matched=total, shown=len(rows), offset=args.offset, records=rows)
    except (ValueError, sqlite3.Error) as exc:
        parser.error(str(exc))
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
