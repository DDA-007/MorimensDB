"""Load the website's JSON fragments without running any JavaScript."""
import base64
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
PART = re.compile(r'window\.MORIMENS_PART\("([a-z_]+)",\n(.*)\n\);\s*', re.S)


def load_parts(root=ROOT):
    parts = {}
    for file in sorted((root / "content").glob("*.js")):
        match = PART.fullmatch(file.read_text("utf-8-sig"))
        if not match:
            raise ValueError(f"Invalid fragment {file.name}")
        key, body = match.groups()
        value = json.loads(body)
        if isinstance(value, list):
            parts.setdefault(key, []).extend(value)
        elif isinstance(value, dict):
            parts.setdefault(key, {}).update(value)
        else:
            raise ValueError(f"Expected array or object in {file.name}")
    catalog = dict(parts["catalog"], records=parts["records"])
    atlas = {key: parts["map_" + key] for key in parts["release"]["map_keys"]}
    # Expand the shared index so every exported stage is self-contained.
    initial_items = atlas.pop("initial_items", {})
    guides = atlas.pop("guides", {})
    for stage in atlas["stages"]:
        if guide := stage.pop("guide_id", None):
            stage["guide"] = guides[str(guide)]
        ids = stage.pop("initial_relic_ids", [])
        if ids:
            stage["initial_relics"] = [initial_items[str(game_id)] for game_id in ids]
    if len(catalog["records"]) != sum(catalog["coverage"]["counts"].values()):
        raise ValueError("Some record files are missing")
    if len(atlas["stages"]) != atlas["meta"]["total"]:
        raise ValueError("Some map files are missing")
    return catalog, atlas


def read_image(key, root=ROOT):
    """Read a local card face or a lazily bundled icon by its catalog path."""
    if not re.fullmatch(r"assets/images/(?:[\w-]+/)*[\w-]+\.webp", key):
        raise ValueError("Expected a local WebP catalog path")
    file = root / key
    if file.is_file():
        return file.read_bytes()

    def fragment(file, kind):
        match = PART.fullmatch(file.read_text("utf-8-sig"))
        if not match or match[1] != kind:
            raise ValueError(f"Invalid {kind} fragment")
        return json.loads(match[2])

    group = fragment(root / "content/icon-index.js", "art_index").get(key)
    if not group or not re.fullmatch(r"content/icons/[\w-]+\.js", group):
        raise FileNotFoundError(key)
    image = base64.b64decode(fragment(root / group, "icons")[key], validate=True)
    if image[:4] != b"RIFF" or image[8:12] != b"WEBP":
        raise ValueError("Expected a WebP image")
    return image


def materialize(root=ROOT):
    catalog, atlas = load_parts(root)
    data = root / "data"
    data.mkdir(exist_ok=True)
    target = data / "catalog.json"
    if not target.exists():
        target.write_text(json.dumps(catalog, ensure_ascii=False, indent=1) + "\n", "utf-8")
    return target, atlas
