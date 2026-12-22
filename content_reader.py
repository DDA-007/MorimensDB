"""Load the website's JSON fragments without running any JavaScript."""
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
    if len(catalog["records"]) != sum(catalog["coverage"]["counts"].values()):
        raise ValueError("Some record files are missing")
    if len(atlas["stages"]) != atlas["meta"]["total"]:
        raise ValueError("Some map files are missing")
    return catalog, atlas


def materialize(root=ROOT):
    catalog, atlas = load_parts(root)
    data = root / "data"
    data.mkdir(exist_ok=True)
    target = data / "catalog.json"
    if not target.exists():
        target.write_text(json.dumps(catalog, ensure_ascii=False, indent=1) + "\n", "utf-8")
    return target, atlas
