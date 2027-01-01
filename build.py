"""Build the local AI exports from the same data used by the static website."""
from __future__ import annotations

import argparse
from collections import Counter
import datetime as dt
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import tempfile
from urllib.parse import urlsplit
from atlas_maps import attach_encounters, build_atlas, stage_document
from equipment import browser_values
from field_index import field_entries
from lookup_index import SKILL_SECTIONS, create_search_index
from traphase import card_index

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
SCHEMA_VERSION = 1
ID_RE = re.compile(r"^[a-z][a-z0-9_-]*:[^\s:/?#]{1,160}$", re.I)
TYPE_RE = re.compile(r"^[a-z][a-z0-9_-]{0,31}$")
MODE_SCOPES = ("pve", "pvp", "shared", "unknown")
IMAGE_RE = re.compile(r"assets/images/(?:[a-z0-9_-]+/)*[a-z0-9][a-z0-9._-]*\.(?:avif|gif|jpe?g|png|svg|webp)", re.I)


ANIMATION_RE = re.compile(r"assets/animations/(?:[a-z0-9_-]+/)*[a-z0-9][a-z0-9._-]*\.(?:gif|webp|mp4|webm)",re.I)

def dumps(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def checked_date(value):
    if not isinstance(value, str):
        return False
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            dt.date.fromisoformat(value)
            return True
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})", value):
            return dt.datetime.fromisoformat(value.replace("Z", "+00:00")).tzinfo is not None
        return False
    except ValueError:
        return False


def checked_url(value):
    if not isinstance(value, str) or any(char.isspace() for char in value):
        return False
    url = urlsplit(value)
    return url.scheme == "https" and url.hostname and not url.username and not url.password


def validate_motion(key, animation, modern=False):
    if not isinstance(animation, dict):
        raise ValueError(f"{key}: animation must be an object")
    path = animation.get("path") or animation.get("local_path")
    if path is not None and (not isinstance(path, str) or ".." in path or not ANIMATION_RE.fullmatch(path)):
        raise ValueError(f"{key}: invalid local animation path")
    if not checked_url(animation.get("source_url") or animation.get("url")):
        raise ValueError(f"{key}: animation needs a valid source")
    if animation.get("accessed_at") and not checked_date(animation["accessed_at"]):
        raise ValueError(f"{key}: invalid animation source date")
    if modern:
        if animation.get("kind") not in ("local","reference") or bool(path)!=(animation.get("kind")=="local"):
            raise ValueError(f"{key}: local animation requires path; reference does not")
        for field in ("key","variant_label","source_title","credit"):
            if not isinstance(animation.get(field),str) or not animation[field].strip():
                raise ValueError(f"{key}: animation needs {field}")
        if animation.get("variant_kind") not in ("base","skin","form"):
            raise ValueError(f"{key}: invalid animation variant")
        if animation.get("content_kind") not in ("in_game_2d_portrait","in_game_sprite"):
            raise ValueError(f"{key}: only original in-game motion is accepted")
        if not checked_date(animation.get("accessed_at")):
            raise ValueError(f"{key}: animation needs evidence date")
        if path and (not animation.get("license") or not isinstance(animation.get("sha256"),str)
                     or not re.fullmatch(r"[0-9a-f]{64}",animation["sha256"])):
            raise ValueError(f"{key}: local animation needs use-rights note and file SHA-256")


def load_catalog(path):
    cat = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(cat, dict) or cat.get("schema_version") != SCHEMA_VERSION:
        raise ValueError("catalog.json schema_version must be 1")
    if cat.get("generated_at") and not re.fullmatch(r"\d{4}-\d{2}-\d{2}(?:T[0-9:.+\-]+Z?)?", str(cat["generated_at"])):
        raise ValueError("generated_at must be an ISO date or timestamp")
    if not isinstance(cat.get("records"), list) or not cat["records"]:
        raise ValueError("records must be a non-empty list")
    ids = set()
    for i, row in enumerate(cat["records"], 1):
        if not isinstance(row, dict):
            raise ValueError(f"record {i}: expected object")
        key = row.get("id")
        typ = row.get("type")
        name = row.get("name")
        if not isinstance(key, str) or not ID_RE.fullmatch(key):
            raise ValueError(f"record {i}: missing/invalid id")
        if key in ids:
            raise ValueError(f"record {i}: duplicate id {key}")
        ids.add(key)
        if row.get("mode_scope", "unknown") not in MODE_SCOPES:
            raise ValueError(f"{key}: mode_scope must be one of {MODE_SCOPES}")
        if row.get("mode_note") is not None and not isinstance(row["mode_note"], str):
            raise ValueError(f"{key}: mode_note must be text or null")
        image = row.get("image")
        if image is not None:
            if not isinstance(image, dict):
                raise ValueError(f"{key}: image record must be an object")
            art_path = image.get("path") or image.get("local_path")
            if art_path is not None and (not isinstance(art_path, str) or ".." in art_path or not IMAGE_RE.fullmatch(art_path)):
                raise ValueError(f"{key}: local image must be a safe file under assets/images/")
            image_url = image.get("source_url") or image.get("url")
            if image_url and not checked_url(image_url):
                raise ValueError(f"{key}: incompatible image source URL")
            if not image_url and not art_path:
                raise ValueError(f"{key}: image needs a vetted source link or local artwork")
            if image.get("accessed_at") and not checked_date(image["accessed_at"]):
                raise ValueError(f"{key}: invalid image source date")
        animation = row.get("animation")
        if animation is not None:
            validate_motion(key,animation)
        animations = row.get("animations")
        if animations is not None:
            if typ!="character" or not isinstance(animations,list):
                raise ValueError(f"{key}: animations must be an array attached to a character")
            for motion in animations:
                validate_motion(key,motion,True)
            if len({motion["key"] for motion in animations})!=len(animations):
                raise ValueError(f"{key}: duplicate animation keys")
        if not isinstance(typ, str) or not TYPE_RE.fullmatch(typ):
            raise ValueError(f"{key}: missing/invalid type")
        if not key.startswith(typ + ":"):
            raise ValueError(f"{key}: ID prefix must match type")
        if not isinstance(name, str) or not name.strip():
            raise ValueError(f"{key}: missing name")
        for field in ("rarity", "realm", "role", "summary"):
            if row.get(field) is not None and not isinstance(row[field], str):
                raise ValueError(f"{key}: {field} should be text or null")
        for field in ("aliases", "related_ids"):
            row.setdefault(field, [])
            if (not isinstance(row[field], list)
                or any(not isinstance(v, str) or not v.strip() for v in row[field])):
                raise ValueError(f"{key}: {field} must be a list of nonempty strings")
            row[field] = list(dict.fromkeys(row[field]))
        row.setdefault("details", {})
        if not isinstance(row["details"], dict):
            raise ValueError(f"{key}: details must be an object")
        if not isinstance(row.get("sources"), list) or not row["sources"]:
            raise ValueError(f"{key}: at least one source is required")
        for source in row["sources"]:
            if not isinstance(source, dict) or not checked_url(source.get("url")):
                raise ValueError(f"{key}: invalid HTTPS source URL")
            for field in ("title", "site"):
                if not isinstance(source.get(field), str) or not source[field].strip():
                    raise ValueError(f"{key}: source needs nonempty {field}")
            if not checked_date(source.get("accessed_at")):
                raise ValueError(f"{key}: source accessed_at needs an ISO date or timezone-aware timestamp")
    validate_reader_links(cat)
    return cat


def validate_derivatives(profile, owner, posses):
    """Visual grouping alone does not tell us if a skill has a real card face."""
    cards = profile.get("derived_cards", ())
    effects = profile.get("derived_effects", ())
    members = {q["id"] for q in (*cards, *effects)} | posses
    for q in effects:
        kind, children = q.get("node_kind"), q.get("member_ids", [])
        if (kind not in ("group", "step", "state") or not q.get("slot_label")
                or q.get("card_image_kind") != "none"
                or any(k in q for k in ("card_image", "card_image_source", "card_image_variants",
                                        "game_skill_id", "game_skill_ids"))):
            raise ValueError(f"{owner}: invalid non-card effect {q['id']}")
        if kind == "state" and (not q.get("game_state_id") or children):
            raise ValueError(f"{owner}: invalid attached state {q['id']}")
        if kind != "state" and (not children or len(children) != len(set(children))
                                or q["id"] in children or not set(children) <= members
                                or not set(children) <= set(q.get("references", {}).values())):
            raise ValueError(f"{owner}: invalid members for {q['id']}")
    for q in cards:
        ids = q.get("game_skill_ids", [q.get("game_skill_id")])
        if (q.get("card_image_kind") not in ("awakener", "dedicated") or not q.get("card_image")
                or not ids or not all(type(i) is int and i > 0 for i in ids)
                or ("game_skill_ids" in q and "game_skill_id" in q)):
            raise ValueError(f"{owner}: invalid derived card {q['id']}")
        variants = q.get("card_image_variants")
        if variants:
            first = variants[0]
            if any(first.get(k) != q.get(k) for k in ("game_skill_id", "name_zh", "cost")):
                raise ValueError(f"{owner}: inconsistent default variant for {q['id']}")
            for v in variants[1:]:
                if (not v.get("game_skill_id") or not v.get("name_zh") or v.get("cost") is None
                        or v.get("rule_id") not in q.get("references", {}).values()):
                    raise ValueError(f"{owner}: incomplete variant for {q['id']}")


def validate_reader_links(cat):
    """Keep card paths local and verify membership against the specific relic variant."""
    groups, owners = {}, {}
    posses = {r["id"] for r in cat["records"] if r["type"] == "posse"}
    for row in cat["records"]:
        d, key = row["details"], row["id"]
        p = d.get("pve_profile", {})
        if p:
            validate_derivatives(p, key, posses)
        for section in ("cards", "exalts", "derived_cards", "enlightens", "deepening_skills", "traphase_cards", "traphase_derived"):
            cards = (d if section.startswith("traphase_") else p).get(section, [])
            for q in cards:
                path = q.get("card_image")
                if not path and not d.get("card_image") and not q.get("card_image_kind"):
                    continue
                if section in ("enlightens", "deepening_skills") and q.get("slot") != "OverExalt" and not path:
                    continue
                if not isinstance(path, str) or not IMAGE_RE.fullmatch(path) or ".." in path:
                    raise ValueError(f"{key}: invalid {section} card image")
                variants = q.get("card_image_variants", [])
                if variants:
                    if variants[0].get("path") != path:
                        raise ValueError(f"{key}: first card variant must be the default")
                    for variant in variants:
                        uri = variant.get("path")
                        if (not variant.get("label") or not isinstance(uri, str)
                                or not IMAGE_RE.fullmatch(uri) or ".." in uri):
                            raise ValueError(f"{key}: invalid card image variant")
                if q.get("card_image_kind") not in ("awakener", "shared", "dedicated"):
                    raise ValueError(f"{key}: unknown card image kind")
                if q.get("card_image_source") and not checked_url(q["card_image_source"]):
                    raise ValueError(f"{key}: invalid card image source")
                if q["card_image_kind"] != "dedicated" and d.get("card_image", path) != path:
                    raise ValueError(f"{key}: mismatched character artwork")
        if row["type"] == "wheel" and "experience" in d:
            raise ValueError(f"{key}: wheels use refinement ranks, not an experience curve")
        if row["type"] != "relic":
            continue
        variants = {v["id"]: v for v in d.get("variants", [])}
        local = {s["id"]: s for s in d.get("sets", [])}
        if set(local) != {v["set_id"] for v in variants.values() if "set_id" in v}:
            raise ValueError(f"{key}: wrong set for variants")
        for sid, group in local.items():
            if groups.setdefault(sid, group) != group:
                raise ValueError(f"{sid}: inconsistent set data")
            if [b["pieces"] for b in group["bonuses"]] != [3, 6] or not checked_url(group["source_url"]):
                raise ValueError(f"{sid}: check bonuses or source")
            owners.setdefault(sid, set()).add(key)
        for v in variants.values():
            modes = v.get("acquisition_modes", [])
            if (not isinstance(modes, list) or not all(isinstance(m, str) and m.strip() for m in modes)
                    or len(modes) != len(set(modes))):
                raise ValueError(f"{key}: invalid acquisition modes")
            if "initial_stage_count" in v and ("融灾禁区" not in modes
                    or type(v["initial_stage_count"]) is not int or v["initial_stage_count"] < 1):
                raise ValueError(f"{key}: invalid initial stage count")
            if "set_id" not in v:
                continue
            group = local[v["set_id"]]
            if (v["category_zh"], v["group_zh"]) != (group["category_zh"], group["name"]):
                raise ValueError(f"{key}: wrong chapter or set name")
            if v["set_points"] not in (1, 2):
                raise ValueError(f"{key}: invalid membership weight")
            for field, other in (("upgrade_to", "upgraded_from"), ("upgraded_from", "upgrade_to")):
                if field in v:
                    pair = variants.get(v[field], {})
                    if pair.get(other) != v["id"] or pair.get("set_id") != v["set_id"]:
                        raise ValueError(f"{key}: inconsistent upgrade pair")
    for sid, group in groups.items():
        members = group["member_ids"]
        if len(members) != len(owners[sid]) or set(members) != owners[sid]:
            raise ValueError(f"{sid}: membership does not match relics")


def iter_skills(cat):
    for row in cat["records"]:
        if row["type"] != "character":
            continue
        detail = row["details"]
        owner = dict(character_id=row["id"], character_name=row["name"])
        profile = detail.get("pve_profile", {})
        for group in SKILL_SECTIONS:
            for pos, q in enumerate(profile.get(group, ()), 1):
                yield dict(q, **owner, section=group, position=pos)
        for alt in detail.get("forms", {}).get("alternatives", []):
            ref = next((s["url"] for s in row["sources"] if "/records/awakeners/" in s["url"]),
                       next(s["url"] for s in row["sources"] if "skeydb.com/database/awakeners/" in s["url"]))
            for group in [*alt["skillGroups"], *alt.get("upgradeGroups", [])]:
                for pos, q in enumerate(group["entries"], 1):
                    yield dict(q, **owner, id=f"form.{alt['key']}.{group['key']}.{q['key']}",
                               form=alt["name_zh"], section="forms", slot=q.get("slot",group["title_zh"]),
                               name_en=q["title"], description_en=q["descriptionTemplate"],
                               source_url=q.get("source_url",ref), position=pos)


def check_modifiers(skills):
    """Validate the direction, unlock and independent level scale of each effect."""
    index = {q["id"]: q for q in skills}
    for q in skills:
        seen = set()
        for m in q.get("modifiers", ()):
            source = index.get(m["source_id"])
            if (not source or source is q or source["character_id"] != q["character_id"]
                    or source["id"] in seen or source["name_zh"] != m["name"]):
                raise ValueError(f"{q['id']}: invalid modifier source {m['source_id']}")
            seen.add(source["id"])
            trigger = m["trigger"]
            if trigger in ("E1", "E2", "E3", "Rouse", "OverExalt", "AbsoluteAxiom"):
                if source["slot"] != trigger:
                    raise ValueError(f"{q['id']}: incorrect trigger {trigger}")
            elif trigger == "Soulforge":
                if m["name"] != "灵塑适性" or m["level_axis"] != "talent":
                    raise ValueError(f"{q['id']}: invalid star chapter talent")
            elif trigger != "Talent" or source["section"] != "talents":
                raise ValueError(f"{q['id']}: unknown modifier {trigger}")
            levels = {"skill": 6, "talent": 10, "fixed": 1}.get(m["level_axis"])
            if (not levels or len(m["effects"]) != levels or not all(t.strip() for t in m["effects"])
                    or (m["level_axis"] == "talent") != (trigger == "Soulforge")):
                raise ValueError(f"{q['id']}: invalid modifier levels")
            if m.get("game_skill_id") and not any(
                    c["game_skill_id"] == m["game_skill_id"] and m["effects"] == [c["effect"]]
                    for c in q.get("conditions", [])):
                raise ValueError(f"{q['id']}: inconsistent conditional skill")
            for c in m.get("changes", []):
                values = (c["before"], c["after"])
                if c.get("reference_id") and c["reference_id"] not in m.get("references", {}).values():
                    raise ValueError(f"{q['id']}: missing comparison reference")
                if not c["label"] or not (all(isinstance(v, str) and v for v in values)
                        or all(isinstance(v, list) and len(v) == 6 and all(v) for v in values)):
                    raise ValueError(f"{q['id']}: compare fixed values or six matching skill levels")
        expected = {"Exalt": "OverExalt", "Rouse": "AbsoluteAxiom"}.get(q.get("slot"))
        if expected and not any(m["trigger"] == expected for m in q.get("modifiers", ())):
            raise ValueError(f"{q['id']}: missing {expected}")


def check_references(catalog, skills, entries):
    """Check the scoped links shared by the static pages, SQLite, CLI and MCP."""
    rows = catalog["records"]
    targets = {row["id"] for row in rows} | {s["id"] for s in skills}
    scopes = [(s["id"], s) for s in skills]
    check_modifiers(skills)
    scopes.extend((s["id"], m) for s in skills for m in s.get("modifiers", ()))
    scopes.extend((e["id"], e) for e in entries if e["type"] == "wheel_card")
    sets = {g["id"] for r in rows if r["type"] == "relic" for g in r["details"].get("sets", [])}
    game_ids = set()
    for r in rows:
        if r["type"] not in ("wheel", "glossary", "relic", "posse"):
            continue
        d = r["details"]
        scopes.append((r["id"], d))
        if d.get("rank_effects") and (len(d["rank_effects"]) != 4 or d.get("wheel_id") not in targets):
            raise ValueError(f"{r['id']}: invalid wheel effect ranks")
        if r["type"] != "wheel":
            continue
        if d.get("event_name"):
            targets.add("wheel_event:" + r["id"].split(":", 1)[1])
        if d.get("relic_set"):
            group = d["relic_set"]["id"]
            if group not in sets:
                raise ValueError(f"{r['id']}: unknown set {group}")
            targets.add(group)
        cards = d.get("derived_cards", [])
        card_ids = {c["id"] for c in cards}
        targets.update(card_ids)
        for q in cards:
            if q.get("next_id") and q["next_id"] not in card_ids:
                raise ValueError(f"{r['id']}: invalid next card in {q['id']}")
            if game_ids.intersection(q["game_ids"]):
                raise ValueError(f"{r['id']}: duplicated wheel skill")
            game_ids.update(q["game_ids"])
    for owner, scope in scopes:
        for label, key in scope.get("references", {}).items():
            if not label.strip() or key not in targets:
                raise ValueError(f"{owner}: invalid reference {label!r} -> {key!r}")


def save_sqlite(path, cat, atlas, skills, pvp_cards, entries):
    con = sqlite3.connect(path)
    try:
        con.executescript("""
        PRAGMA foreign_keys=ON;
        PRAGMA user_version=7;
        CREATE TABLE metadata(key TEXT PRIMARY KEY NOT NULL, value_json TEXT NOT NULL);
        CREATE TABLE records(
          id TEXT PRIMARY KEY NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL,
          rarity TEXT, realm TEXT, role TEXT, summary TEXT,
          mode_scope TEXT NOT NULL DEFAULT 'unknown' CHECK(mode_scope IN ('pve','pvp','shared','unknown')),
          mode_note TEXT, image_json TEXT, animation_json TEXT, animations_json TEXT,
          details_json TEXT NOT NULL, record_json TEXT NOT NULL
        );
        CREATE INDEX type_name ON records(type,name);
        CREATE INDEX name ON records(name);
        CREATE INDEX realm_role ON records(realm,role);
        CREATE INDEX mode_type_name ON records(mode_scope,type,name);
        CREATE TABLE aliases(
          record_id TEXT NOT NULL REFERENCES records(id), alias TEXT NOT NULL,
          PRIMARY KEY(record_id,alias)
        );
        CREATE INDEX alias ON aliases(alias);
        CREATE TABLE sources(
          record_id TEXT NOT NULL REFERENCES records(id), position INTEGER NOT NULL,
          site TEXT NOT NULL, url TEXT NOT NULL, title TEXT NOT NULL, accessed_at TEXT NOT NULL,
          revision TEXT, source_json TEXT NOT NULL, PRIMARY KEY(record_id,position)
        );
        CREATE TABLE relations(
          record_id TEXT NOT NULL REFERENCES records(id), related_id TEXT NOT NULL,
          PRIMARY KEY(record_id,related_id)
        );
        CREATE TABLE skills(
          id TEXT PRIMARY KEY NOT NULL, character_id TEXT NOT NULL REFERENCES records(id),
          section TEXT NOT NULL, name TEXT NOT NULL, name_en TEXT, position INTEGER NOT NULL,
          cost INTEGER, cost_unit TEXT, effects_json TEXT NOT NULL, record_json TEXT NOT NULL
        );
        CREATE INDEX skill_owner ON skills(character_id,section,position);
        CREATE INDEX skill_name ON skills(name);
        CREATE VIEW skill_modifiers AS
          SELECT s.character_id, s.id AS target_id, s.name AS target_name,
                 json_extract(m.value,'$.source_id') AS source_id,
                 json_extract(m.value,'$.name') AS source_name,
                 json_extract(m.value,'$.trigger') AS trigger,
                 json_extract(m.value,'$.label') AS label,
                 json_extract(m.value,'$.level_axis') AS level_axis,
                 json_extract(m.value,'$.effects') AS effects_json,
                 coalesce(json_extract(m.value,'$.included'),0) AS included,
                 m.value AS record_json
          FROM skills s, json_each(s.record_json,'$.modifiers') m;
        CREATE TABLE pvp_cards(
          id TEXT PRIMARY KEY NOT NULL, skill_id INTEGER UNIQUE NOT NULL, kind TEXT NOT NULL,
          name TEXT NOT NULL, cost, cost_unit TEXT, count INTEGER, effect TEXT NOT NULL,
          card_image TEXT NOT NULL, record_json TEXT NOT NULL
        );
        CREATE INDEX pvp_card_name ON pvp_cards(name);
        CREATE VIEW pvp_card_owners AS
          SELECT p.id AS card_id, p.skill_id, link.value AS record_id, p.name,
                 json_extract(p.record_json,'$.slot') AS slot
          FROM pvp_cards p, json_each(p.record_json,'$.owner_ids') link;
        CREATE TABLE field_entries(
          id TEXT PRIMARY KEY NOT NULL, type TEXT NOT NULL, game_id INTEGER NOT NULL,
          name TEXT NOT NULL, record_json TEXT NOT NULL, UNIQUE(type, game_id)
        );
        CREATE VIEW wheel_card_levels AS
          SELECT e.id AS card_id, json_extract(e.record_json,'$.owner_ids[0]') AS wheel_id,
                 e.name, tier.key AS effect_rank,
                 COALESCE(json_extract(e.record_json,'$.game_ids['||tier.key||']'), e.game_id) AS game_id,
                 json_extract(e.record_json,'$.cost') AS cost, tier.value AS effect,
                 json_extract(e.record_json,'$.next_id') AS next_id
          FROM field_entries e, json_each(e.record_json,'$.effects') tier WHERE e.type='wheel_card';
        CREATE VIEW keyword_links AS
          SELECT r.id AS source_id, k.key AS label, k.value AS target_id
          FROM records r, json_each(r.record_json,'$.details.references') k
          WHERE r.type IN ('wheel','glossary','relic','posse')
          UNION ALL
          SELECT s.id, k.key, k.value FROM skills s, json_each(s.record_json,'$.references') k
          UNION ALL
          SELECT e.id, k.key, k.value FROM field_entries e, json_each(e.record_json,'$.references') k
          WHERE e.type='wheel_card'
          UNION
          SELECT target_id, source_name, source_id FROM skill_modifiers
          UNION
          SELECT m.target_id, k.key, k.value FROM skill_modifiers m, json_each(m.record_json,'$.references') k;
        CREATE VIEW enemy_forms AS
          SELECT game_id AS monster_id, json_extract(record_json,'$.owner_ids[0]') AS record_id, name,
                 json_extract(record_json,'$.battle') AS battle, json_extract(record_json,'$.stage_count') AS stage_count,
                 json_extract(record_json,'$.opening') AS opening, json_extract(record_json,'$.cycle') AS cycle,
                 json_extract(record_json,'$.alternate') AS alternate, json_extract(record_json,'$.skill_ids') AS skill_ids
          FROM field_entries WHERE type='enemy_form';
        CREATE VIEW enemy_skill_owners AS
          SELECT f.id AS skill_id, f.game_id, f.name, json_extract(link.value,'$.record_id') AS record_id,
                 json_extract(link.value,'$.monster_id') AS monster_id, json_extract(link.value,'$.page') AS page
          FROM field_entries f, json_each(f.record_json,'$.forms') link WHERE f.type='enemy_skill';
        CREATE VIEW character_stories AS
          SELECT id, game_id AS story_id, json_extract(record_json,'$.owner_ids[0]') AS character_id,
                 json_extract(record_json,'$.title') AS title, json_extract(record_json,'$.text') AS text,
                 json_extract(record_json,'$.unlock') AS unlock, json_extract(record_json,'$.page') AS page
          FROM field_entries WHERE type='story';
        CREATE VIEW covenant_pieces AS
          SELECT id, game_id AS item_id, json_extract(record_json,'$.owner_ids[0]') AS covenant_id, name,
                 json_extract(record_json,'$.slot') AS slot, json_extract(record_json,'$.attributes') AS attributes,
                 json_extract(record_json,'$.image') AS image, json_extract(record_json,'$.story') AS story
          FROM field_entries WHERE type='covenant_piece';
        CREATE VIEW resonance_levels AS
          SELECT r.id, r.game_id, r.name, json_extract(r.record_json,'$.group_id') AS group_id,
                 json_extract(r.record_json,'$.category') AS chapter, json_extract(l.value,'$.level') AS level,
                 json_extract(l.value,'$.cost') AS cost, json_extract(l.value,'$.prerequisites') AS prerequisites,
                 json_extract(l.value,'$.effect') AS effect, json_extract(l.value,'$.story') AS story
          FROM field_entries r, json_each(r.record_json,'$.levels') l WHERE r.type='resonance';
        CREATE VIEW card_faces AS
          SELECT character_id, id AS card_id, section, position, name,
                 json_extract(record_json,'$.card_image') AS image,
                 json_extract(record_json,'$.card_image_kind') AS image_kind
          FROM skills WHERE section IN ('cards','exalts','derived_cards')
          UNION ALL
          SELECT json_extract(r.details_json,'$.character_id'), r.id || '/' || (c.key + 1),
                 'traphase_cards', c.key + 1, json_extract(c.value,'$.name_zh'),
                 json_extract(c.value,'$.card_image'), json_extract(c.value,'$.card_image_kind')
          FROM records r, json_each(r.details_json,'$.traphase_cards') c WHERE r.type='pvp_kit';
        CREATE VIEW derived_card_faces AS
          SELECT s.character_id, s.id AS card_id, g.value AS game_skill_id, s.name, s.cost,
                 json_extract(s.record_json,'$.card_image') AS image,
                 json_extract(s.record_json,'$.card_image_kind') AS image_kind, NULL AS rule_id
          FROM skills s, json_each(COALESCE(json_extract(s.record_json,'$.game_skill_ids'),
                                             json_array(json_extract(s.record_json,'$.game_skill_id')))) g
          WHERE s.section='derived_cards'
          UNION ALL
          SELECT s.character_id, s.id, json_extract(v.value,'$.game_skill_id'),
                 json_extract(v.value,'$.name_zh'), json_extract(v.value,'$.cost'),
                 json_extract(v.value,'$.path'), json_extract(s.record_json,'$.card_image_kind'),
                 json_extract(v.value,'$.rule_id')
          FROM skills s, json_each(s.record_json,'$.card_image_variants') v
          WHERE s.section='derived_cards' AND v.key>0;
        CREATE VIEW relic_variants AS
          SELECT r.id AS relic_id, json_extract(v.value,'$.id') AS variant_id,
                 coalesce(json_extract(v.value,'$.name_zh'),r.name) AS name,
                 json_extract(v.value,'$.label') AS label, json_extract(v.value,'$.category_zh') AS chapter,
                 json_extract(v.value,'$.tier_zh') AS tier, json_extract(v.value,'$.group_zh') AS group_name,
                 json_extract(v.value,'$.rarity') AS rarity, json_extract(r.details_json,'$.realm_label') AS realm,
                 json_extract(v.value,'$.acquisition_modes') AS acquisition_modes,
                 json_extract(v.value,'$.initial_stage_count') AS initial_stage_count,
                 json_extract(v.value,'$.game_id') AS game_id, json_extract(v.value,'$.stage_count') AS stage_count,
                 json_extract(v.value,'$.effect') AS effect
          FROM records r, json_each(r.details_json,'$.variants') v WHERE r.type='relic';
        CREATE VIEW relic_set_members AS
          SELECT json_extract(v.value,'$.set_id') AS set_id,
                 json_extract(v.value,'$.group_zh') AS set_name, r.id AS relic_id,
                 json_extract(v.value,'$.id') AS variant_id, json_extract(v.value,'$.name_zh') AS name,
                 json_extract(v.value,'$.tier_zh') AS tier, json_extract(v.value,'$.set_points') AS set_points,
                 json_extract(v.value,'$.upgrade_to') AS upgrade_to,
                 json_extract(v.value,'$.upgraded_from') AS upgraded_from
          FROM records r, json_each(r.details_json,'$.variants') v
          WHERE r.type='relic' AND json_extract(v.value,'$.set_id') IS NOT NULL;
        CREATE VIEW relic_set_bonuses AS
          SELECT json_extract(g.value,'$.id') AS set_id, json_extract(g.value,'$.name') AS set_name,
                 json_extract(b.value,'$.pieces') AS pieces, json_extract(b.value,'$.effect') AS effect,
                 b.value AS bonus_json
          FROM records r, json_each(r.details_json,'$.sets') g, json_each(g.value,'$.bonuses') b
          WHERE r.type='relic' AND r.id=json_extract(g.value,'$.member_ids[0]');
        CREATE TABLE wheel_levels(
          wheel_id TEXT NOT NULL REFERENCES records(id), enhance INTEGER NOT NULL,
          effect_rank INTEGER NOT NULL, main_stat TEXT, stat_value TEXT,
          effect TEXT NOT NULL, PRIMARY KEY(wheel_id,enhance)
        );
        CREATE TABLE stages(
          id TEXT PRIMARY KEY NOT NULL, game_id INTEGER NOT NULL UNIQUE, name TEXT NOT NULL,
          category TEXT NOT NULL, chapter TEXT, label TEXT, level INTEGER, kind TEXT NOT NULL,
          enemies TEXT NOT NULL, record_json TEXT NOT NULL
        );
        CREATE VIEW stage_stars AS
          SELECT s.id AS stage_id, s.name, t.key+1 AS stars, json_extract(t.value,'$.task_id') AS task_id,
                 json_extract(t.value,'$.turns') AS turns, json_extract(t.value,'$.name') AS description
          FROM stages s, json_each(s.record_json,'$.guide.stars') t;
        CREATE TABLE stage_events(
          stage_id TEXT NOT NULL REFERENCES stages(id), event_id INTEGER NOT NULL,
          PRIMARY KEY(stage_id, event_id)
        );
        CREATE INDEX event_stages ON stage_events(event_id,stage_id);
        CREATE VIEW event_choices AS
          SELECT e.game_id AS event_id, e.name, c.key+1 AS choice_number,
                 json_extract(c.value,'$.label') AS label, json_extract(c.value,'$.effect') AS effect,
                 json_extract(c.value,'$.visible_when') AS visible_when,
                 json_extract(c.value,'$.condition') AS condition,
                 json_extract(c.value,'$.next_event') AS next_event, c.value AS choice_json
          FROM field_entries e, json_each(e.record_json,'$.choices') c WHERE e.type='event';
        CREATE TABLE stage_enemies(
          stage_id TEXT NOT NULL REFERENCES stages(id), monster_id INTEGER NOT NULL, record_id TEXT REFERENCES records(id),
          PRIMARY KEY(stage_id, monster_id)
        );
        CREATE INDEX monster_stages ON stage_enemies(monster_id,stage_id);
        CREATE TABLE stage_initial_relics(
          stage_id TEXT NOT NULL REFERENCES stages(id), position INTEGER NOT NULL, game_id INTEGER NOT NULL,
          relic_id TEXT NOT NULL REFERENCES records(id), variant_id TEXT NOT NULL, name TEXT NOT NULL,
          PRIMARY KEY(stage_id, position)
        );
        CREATE INDEX relic_stages ON stage_initial_relics(game_id,stage_id);
        CREATE INDEX stage_chapter ON stages(category,chapter,kind);
        CREATE INDEX stage_name ON stages(name);
        CREATE TABLE layouts(id INTEGER PRIMARY KEY, cells_json TEXT NOT NULL, walls_json TEXT NOT NULL);
        CREATE TABLE stage_layouts(
          stage_id TEXT NOT NULL REFERENCES stages(id), layout_id INTEGER NOT NULL REFERENCES layouts(id),
          PRIMARY KEY(stage_id,layout_id)
        );
        CREATE VIEW stage_nodes AS
          SELECT s.id AS stage_id, s.name AS stage_name, s.kind AS kind,
                 json_extract(n.value,'$.layout') AS layout,
                 json_extract(n.value,'$.layout_id') AS layout_id,
                 json_extract(n.value,'$.x') AS x, json_extract(n.value,'$.y') AS y,
                 json_extract(n.value,'$.step') AS step, json_extract(n.value,'$.segment') AS segment,
                 json_extract(n.value,'$.group_id') AS group_id, json_extract(n.value,'$.group_name') AS group_name,
                 json_extract(n.value,'$.random_branch') AS random_branch,
                 json_extract(n.value,'$.random_node_id') AS random_node_id,
                 json_array_length(n.value,'$.options') AS option_count,
                 o.key + 1 AS option_number, json_extract(o.value,'$.node_id') AS node_id,
                 json_extract(o.value,'$.type_id') AS type_id, json_extract(o.value,'$.name') AS name,
                 json_extract(o.value,'$.title') AS title, json_extract(o.value,'$.description') AS description,
                 json_extract(o.value,'$.event_id') AS event_id, json_extract(o.value,'$.event_ids') AS event_ids,
                 json_extract(o.value,'$.battles') AS battles_json
          FROM stages AS s, json_each(s.record_json, '$.node_list') AS n, json_each(n.value, '$.options') AS o;
        """)
        with con:
            con.executemany("INSERT INTO metadata VALUES (?,?)",
                            ((k, dumps(v)) for k, v in cat.items() if k != "records"))
            for row in cat["records"]:
                key = row["id"]
                con.execute("INSERT INTO records VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (
                    key, row["type"], row["name"], row.get("rarity"), row.get("realm"),
                    row.get("role"), row.get("summary"), row.get("mode_scope","unknown"), row.get("mode_note"),
                    dumps(row["image"]) if row.get("image") is not None else None,
                    dumps(row["animation"]) if row.get("animation") is not None else None,
                    dumps(row["animations"]) if row.get("animations") is not None else None,
                    dumps(row["details"]), dumps(row)))
                con.executemany("INSERT INTO aliases VALUES (?,?)", ((key, a) for a in row["aliases"]))
                con.executemany("INSERT INTO relations VALUES (?,?)", ((key, a) for a in row["related_ids"]))
                con.executemany("INSERT INTO sources VALUES (?,?,?,?,?,?,?,?)", (
                    (key, i, s["site"], s["url"], s["title"], s["accessed_at"],
                     str(s["revision"]) if s.get("revision") is not None else None, dumps(s))
                    for i, s in enumerate(row["sources"])))
                if row["type"] == "wheel":
                    detail = row["details"]
                    con.executemany("INSERT INTO wheel_levels VALUES (?,?,?,?,?,?)", (
                        (key, q["enhance"], q["effect_rank"], detail.get("main_stat"),
                         q["main_stat"], q["effect"]) for q in detail.get("enhancement", {}).get("levels", [])))
            con.executemany("INSERT INTO skills VALUES (?,?,?,?,?,?,?,?,?,?)", (
                (q["id"], q["character_id"], q["section"], q["name_zh"], q.get("name_en"),
                 q["position"], q.get("cost"), q.get("cost_unit"), dumps(q["effects"]), dumps(q))
                for q in skills))
            con.executemany("INSERT INTO pvp_cards VALUES (?,?,?,?,?,?,?,?,?,?)", (
                (q["id"], q["skill_id"], q["kind"], q["name"], q["cost"], q["cost_unit"],
                 q["count"], q["effect"], q["card_image"], dumps(q)) for q in pvp_cards))
            con.executemany("INSERT INTO field_entries VALUES (?,?,?,?,?)", (
                (entry["id"], entry["type"], entry["game_id"], entry["name"], dumps(entry)) for entry in entries))
            con.execute("INSERT INTO metadata VALUES (?,?)", ("maps", dumps(atlas["meta"])))
            con.executemany("INSERT INTO layouts VALUES (?,?,?)", (
                (int(key), dumps(v["cells"]), dumps(v["walls"])) for key, v in atlas["layouts"].items()))
            with (path.parent / "stages.jsonl").open("w", encoding="utf-8", newline="\n") as out:
                for stage in atlas["stages"]:
                    doc = stage_document(atlas, stage)
                    enemy_names = dict.fromkeys(atlas["enemies"][str(i)]["name"] for i in stage["enemy_ids"])
                    body = dumps(doc)
                    con.execute("INSERT INTO stages VALUES (?,?,?,?,?,?,?,?,?,?)", (
                        doc["id"], stage["id"], stage["name"], stage["category"], stage["chapter"],
                        stage["label"], stage["level"], stage["kind"], " ".join(enemy_names), body))
                    con.executemany("INSERT INTO stage_layouts VALUES (?,?)", (
                        (doc["id"], mid) for mid in dict.fromkeys(stage.get("layouts", []))))
                    con.executemany("INSERT INTO stage_events VALUES (?,?)", (
                        (doc["id"], eid) for eid in stage.get("event_ids", [])))
                    con.executemany("INSERT INTO stage_enemies VALUES (?,?,?)", (
                        (doc["id"], mid, atlas["enemies"][str(mid)].get("record_id")) for mid in stage["enemy_ids"]))
                    con.executemany("INSERT INTO stage_initial_relics VALUES (?,?,?,?,?,?)", (
                        (doc["id"], pos, item["game_id"], item["id"], item["variant_id"], item["name"])
                        for pos, item in enumerate(stage.get("initial_relics", []), 1)))
                    out.write(body + "\n")
            create_search_index(con, cat, skills, atlas, pvp_cards, entries)
        if con.execute("PRAGMA integrity_check").fetchone() != ("ok",):
            raise RuntimeError("SQLite integrity_check failed")
        if con.execute("PRAGMA foreign_key_check").fetchone():
            raise RuntimeError("SQLite foreign_key_check failed")
    finally:
        con.close()


def build(source=DATA/"catalog.json", output=DATA):
    bundled = (ROOT / "content").is_dir()
    if bundled:
        from content_reader import load_parts
        published, atlas = load_parts()
        if source == DATA / "catalog.json":
            with tempfile.TemporaryDirectory(prefix="morimens-content-") as folder:
                validated = Path(folder) / "catalog.json"
                validated.write_text(dumps(published), encoding="utf-8")
                cat = load_catalog(validated)
        else:
            cat = load_catalog(source)
    else:
        cat = load_catalog(source)
        atlas = build_atlas(catalog=cat)
        attach_encounters(cat, atlas)
    skills = list(iter_skills(cat))
    pvp_cards = card_index(cat)
    entries = field_entries(cat, atlas)
    check_references(cat, skills, entries)
    if bundled and source == DATA / "catalog.json":
        check_card_art(cat, skills, pvp_cards)
    output.mkdir(parents=True, exist_ok=True)
    ids = {row["id"] for row in cat["records"]}
    unresolved = sorted({related for row in cat["records"] for related in row["related_ids"] if related not in ids})
    with tempfile.TemporaryDirectory(prefix="morimens-build-", dir=output) as tmp:
        tmp = Path(tmp)
        if bundled:
            (tmp/"catalog.json").write_text(dumps(cat)+"\n", encoding="utf-8")
        (tmp/"catalog.js").write_text("window.MORIMENS_CATALOG="+dumps(cat)+";\n"
                                      "window.MORIMENS_VALUES="+dumps(browser_values(cat))+";\n",
                                      encoding="utf-8")
        (tmp/"maps.json").write_text(dumps(atlas)+"\n", encoding="utf-8")
        (tmp/"maps.js").write_text("window.MORIMENS_MAPS="+dumps(atlas)+";\n", encoding="utf-8")
        with (tmp/"skills.jsonl").open("w", encoding="utf-8", newline="\n") as out:
            for q in skills:
                out.write(dumps(q)+"\n")
        with (tmp/"records.jsonl").open("w", encoding="utf-8", newline="\n") as out:
            for row in cat["records"]:
                out.write(dumps(row)+"\n")
        with (tmp/"pvp_cards.jsonl").open("w", encoding="utf-8", newline="\n") as out:
            for card in pvp_cards:
                out.write(dumps(card) + "\n")
        with (tmp/"field_entries.jsonl").open("w", encoding="utf-8", newline="\n") as out:
            for entry in entries:
                out.write(dumps(entry) + "\n")
        save_sqlite(tmp/"morimens.sqlite3", cat, atlas, skills, pvp_cards, entries)
        if bundled:
            (tmp/"catalog.json").replace(output/"catalog.json")
        for name in ("morimens.sqlite3", "records.jsonl", "catalog.js", "maps.js", "maps.json",
                     "skills.jsonl", "pvp_cards.jsonl", "field_entries.jsonl", "stages.jsonl"):
            (tmp/name).replace(output/name)
    return {"records": len(cat["records"]), "counts": dict(Counter(x["type"] for x in cat["records"])),
            "mode_counts": dict(Counter(x.get("mode_scope","unknown") for x in cat["records"])),
            "skills": len(skills), "pvp_cards": len(pvp_cards), "stages": len(atlas["stages"]), "layouts": len(atlas["layouts"]),
            "node_positions": atlas["meta"]["node_positions"],
            "field_entries": dict(Counter(e["type"] for e in entries)),
            "unresolved_related_ids": unresolved}


def check_card_art(catalog, skills, pvp_cards):
    """Verify card paths for both direct files and lazy artwork groups before release."""
    from content_reader import read_image
    keys = {q["card_image"] for q in skills if q.get("card_image")}
    keys.update(v["path"] for q in skills for v in q.get("card_image_variants", ()))
    keys.update(q["card_image"] for q in pvp_cards)
    for row in catalog["records"]:
        d = row["details"]
        if row["type"] == "wheel":
            keys.update(q["card_image"] for q in d.get("derived_cards", []))
        if row["type"] == "glossary" and d.get("card_image"):
            keys.add(d["card_image"])
        if row["type"].startswith("pvp_"):
            keys.update(d[k] for k in ("position_icon", "icon") if d.get(k))
    for key in keys:
        data = read_image(key)
        if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
            raise ValueError(f"Invalid local artwork: {key}")


def refresh_assets():
    """Update cache keys in the shared HTML entry point after editing JS or CSS."""
    path = ROOT / "index.html"
    source = path.read_text(encoding="utf-8")

    def stamp(match):
        file = match[2]
        digest = hashlib.sha256((ROOT / file).read_bytes()).hexdigest()[:12]
        return f'{match[1]}{file}?v={digest}"'

    pattern = r'((?:src|href)=")((?:assets|content)/[a-z0-9_./-]+\.(?:js|css))(?:\?v=[a-f0-9]+)?"'
    updated = re.sub(pattern, stamp, source)
    if source != updated:
        path.write_text(updated, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=DATA/"catalog.json")
    parser.add_argument("--output", type=Path, default=DATA)
    parser.add_argument("--refresh-assets", action="store_true",
                        help="Refresh JS and CSS cache keys in index.html after a successful build")
    args = parser.parse_args()
    result = build(args.input, args.output)
    if args.refresh_assets:
        refresh_assets()
    print(json.dumps(result, ensure_ascii=True))
