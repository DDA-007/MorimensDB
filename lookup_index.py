"""Compact, Unicode-aware search projections shared by the builder, CLI and MCP."""
import json
import unicodedata
from atlas_maps import STAGE_FIELDS

TYPES = {
    "角色": "character", "唤醒体": "character", "命轮": "wheel", "技能": "skill", "卡牌": "skill",
    "地图": "stage", "关卡": "stage", "术语": "glossary", "玩法": "mode",
    "资料库": "book", "全部资料": "book", "相位对弈": "pvp",
    "对弈卡组": "pvp_kit", "对弈命轮": "pvp_wheel", "对弈钥令": "pvp_posse",
    "对弈卡牌": "pvp_card", "对弈词条": "pvp_state",
    "怪物": "enemy", "造物": "relic", "钥令": "posse", "密契":"covenant", "刻印":"orison", "公共卡":"card",
}
# Match the website's two archive screens. The separate card index is for individual skill lookup.
ARCHIVES = {
    "book": ("relic", "posse", "covenant", "orison", "enemy", "mode", "glossary"),
    "pvp": ("pvp_kit", "pvp_wheel", "pvp_posse", "pvp_state"),
}
SKILL_SECTIONS = ("cards", "exalts", "derived_cards", "talents", "enlightens")
SECTIONS = ("stats", *SKILL_SECTIONS, "skills", "materials", "pvp", "animation", "profile", "forms",
            "builds", "recommended_for", "sets", "variants", "enhancement", "effect", "related",
            "initial_relics", "dimensional_image",
            "layouts", "nodes", "node_list", "battles", "chain", "segments", "groups", "map_encounters")
MODES = ("pve", "pvp", "shared", "unknown")


def fold(text):
    value = unicodedata.normalize("NFKC", str(text or "")).casefold()
    return "".join(c for c in value if not c.isspace() and not unicodedata.category(c).startswith("P"))


def source_url(record):
    links = [s["url"] for s in record.get("sources", [])]
    return next((s for s in links if s.startswith("https://skeydb.com/")), links[0] if links else record.get("source_url"))


def search_tuple(summary, aliases, parts):
    """Store folded strings once. Avoid parsing large, repeated numerical tables at query time."""
    def terms(seq):
        return " ".join(dict.fromkeys(fold(v) for v in seq if v is not None))
    fields = ["id", "type", "name", "realm", "role", "rarity", "mode_scope", "category"]
    mini = {k: v for k, v in summary.items() if v is not None and v != []}
    return (*(summary.get(k) for k in fields), fold(summary["name"]), terms(aliases),
            terms([summary.get(k) for k in fields] + aliases + parts),
            json.dumps(mini, ensure_ascii=False, separators=(",", ":")))


def projections(cat, skills, atlas, pvp_cards):
    records = {row["id"]: row for row in cat["records"]}
    for r in records.values():
        d = r["details"]
        mini = {k: r.get(k) for k in ("id", "type", "name", "realm", "role", "rarity", "aliases")}
        mini.update(mode_scope=r.get("mode_scope", "unknown"), main_stat=d.get("main_stat"),
                    summary=(r.get("summary") or d.get("description_en") or "")[:240], source_url=source_url(r))
        mini["page"] = "index.html#" + r["id"].replace(":", "/", 1)
        parts = [d.get(k) for k in ("availability", "main_stat", "game_id", "description_en", "name_en")]
        for key in ("owner", "traits", "search_tags"):
            vals = d.get(key)
            parts.extend(vals if isinstance(vals, list) else [vals])
        parts.extend([r.get("summary"), r.get("mode_note")])
        parts.extend(d.get("map_encounters", {}).get("descriptions", []))
        for key in r["related_ids"]:
            if key in records and key.startswith(("character:", "relic:", "posse:", "wheel:")):
                parts.extend([records[key]["name"], *records[key]["aliases"]])
        if r["type"].startswith("pvp_"):
            parts.append("相位对弈")
            mini.update(category=d.get("topic"), hp=d.get("traphase_hp"), character_id=d.get("character_id"),
                        parent_id=d.get("parent_id"))
            if r["type"] in ("pvp_wheel", "pvp_posse"):
                card = d["traphase_cards"][0]
                mini.update(cost=card["cost"], cost_unit=card["cost_unit"], cost_mode=card["cost_mode"])
        for card in [*d.get("traphase_cards", d.get("card_cost_examples", [])), *d.get("traphase_derived", [])]:
            parts.extend([card.get("skill_id"), card.get("name_en"), card.get("name_zh"), card.get("effect"),
                          *card.get("aliases", []), *(t["label"] for t in card.get("keywords", []))])
        parts.extend([d.get("traphase_role_en"), d.get("realm_label")])
        if r["type"] == "character":
            player = d.get("sprite_viewer", {})
            parts.extend(player.get("actions", []))
            parts.extend(player.get("alternate", {}).get("actions", []) if player.get("alternate") else [])
            parts.extend(v["label"] for v in d.get("local_video", []))
            profile = d.get("pve_profile", {})
            for section in SKILL_SECTIONS:
                for q in profile.get(section, []):
                    parts.extend([q["name_zh"], q.get("name_en"), *q.get("aliases", []), q["description"], q.get("description_en")])
                    parts.extend(k.get("label") for k in q.get("keywords", []))
                    parts.extend(q["effects"][:1])
            for alt in d.get("forms", {}).get("alternatives", []):
                parts.extend([alt["name_zh"],alt.get("name")])
                for g in [*alt["skillGroups"],*alt.get("upgradeGroups",[])]:
                    for q in g["entries"]:
                        parts.extend([q["name_zh"], q.get("name_en"), q.get("title"), q["description"]])
        if r["type"] == "wheel":
            parts.extend(q["effect"] for q in d.get("enhancement", {}).get("levels", [])[:4])
        for build in d.get("builds", []):
            parts.extend([build["name"], *build["main_stats"]])
            for item in build["covenants"] + [i for g in build["wheels"] for i in g["ids"]]:
                parts.extend([records[item]["name"], *records[item]["aliases"]])
        for usage in d.get("recommended_for", []):
            parts.append(records[usage["character_id"]]["name"])
        for variant in d.get("variants", []):
            parts.extend([variant.get("effect"),variant.get("label"),variant.get("tier"),
                          variant.get("group_zh"),variant.get("name_zh"),*variant.get("acquisition_modes", [])])
        if r["type"] == "relic":
            for group in d.get("sets", []):
                mini.update(category=group["name"], set_id=group["id"])
                parts.extend([group["name"]+"套装", group["name_en"], group["id"], "组合效果"])
                parts.extend(f"{b['pieces']}件效果 {b['effect']}" for b in group["bonuses"])
        yield search_tuple(mini, r["aliases"] + d.get("pinyin", []), parts)
    for q in skills:
        r = records[q["character_id"]]
        mini = dict(id=q["id"], type="skill", name=q["name_zh"], character_id=r["id"],
                    character_name=r["name"], category=q["section"], slot=q.get("slot"),
                    realm=r.get("realm"), rarity=r.get("rarity"), role=r.get("role"), mode_scope="pve",
                    cost=q.get("cost"), cost_unit=q.get("cost_unit"), form=q.get("form"),
                    levels=len(q["effects"]), first_effect=q["effects"][0], source_url=q.get("source_url"),
                    card_image=q.get("card_image"),card_image_kind=q.get("card_image_kind"))
        yield search_tuple(mini, [q.get("name_en"), *q.get("aliases", [])], [
            r["name"], *r["aliases"], *r["details"].get("pinyin", []), q.get("slot_label"), q.get("form"),
            q.get("slot"), q.get("description_en"), q.get("description"), *q["effects"],
            *(k["label"] for k in q.get("keywords", []))
        ])
    for q in pvp_cards:
        owners = [records[key] for key in q["owner_ids"]]
        owner = next((r for r in owners if r["type"] == "pvp_kit"), owners[0])
        mini = {key: q[key] for key in ("id", "type", "mode_scope", "name", "skill_id", "slot", "cost",
                                        "cost_unit", "cost_mode", "count", "effect", "owner_ids", "page",
                                        "card_image", "source_url")}
        mini.update(category=q["kind"], role=owner["role"], realm=owner["realm"], rarity=owner["rarity"],
                    owner_name=owner["name"], character_id=owner["details"].get("character_id"))
        aliases = [q.get("name_en"), *q.get("aliases", [])]
        yield search_tuple(mini, aliases, [
            "相位对弈", q["skill_id"], q["effect"], q["kind"], q["cost_mode"], q["slot"],
            f"{q['cost']}费" if q["cost_unit"] == "算力" else None,
            *(k["name"] for k in q["keywords"]), *(k["name"] for k in q["linked_cards"]),
            *(v for r in owners for v in [r["name"], *r["aliases"], *r["details"].get("pinyin", [])])
        ])
    for s in atlas["stages"]:
        names = list(dict.fromkeys(atlas["enemies"][str(i)]["name"] for i in s["enemy_ids"]))
        mini = dict(id="stage:" + str(s["id"]), type="stage", name=s["name"], category=s["category"],
                    chapter=s["chapter"], label=s["label"], level=s["level"], kind=s["kind"],
                    enemies=names, node_names=s["node_names"], source_url=atlas["meta"]["source"], mode_scope="unknown")
        mini.update({k:s[k] for k in STAGE_FIELDS if k in s})
        if "initial_relics" in s:
            mini["initial_relic_names"] = [r["name"] for r in s["initial_relics"]]
        if s.get("series") != "测试":
            mini["page"] = f"index.html#map/{s['id']}"
        yield search_tuple(mini, [str(s["id"]), s["label"]], [
            s["kind"], s["code"], s["chapter"], "Lv" + str(s["level"]),
            f"第{s['chapter_number']}章" if "chapter_number" in s else None,
            f"第{s['wave']}波" if "wave" in s else None, s.get("series"),
            f"版本{s['variant']}" if "variant" in s else None, *names, *s["node_names"],
            s.get("difficulty"), "G档" if s["category"]=="融灾" and s["label"].startswith("G") else None,
            *mini.get("initial_relic_names", []),
            *(item.get("group_zh") for item in s.get("initial_relics", [])),
            *(alias for item in s.get("initial_relics", []) for alias in records[item["id"]]["aliases"])
        ])


def create_search_index(con, cat, skills, atlas, pvp_cards):
    con.execute("""CREATE TABLE search_index(
      id TEXT PRIMARY KEY NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL, realm TEXT, role TEXT,
      rarity TEXT, mode_scope TEXT, category TEXT, folded_name TEXT, aliases TEXT, content TEXT, summary_json TEXT
    )""")
    con.executemany("INSERT INTO search_index VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", projections(cat, skills, atlas, pvp_cards))
    con.execute("CREATE INDEX search_type ON search_index(type,category)")
