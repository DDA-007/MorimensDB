"""Build a portable, deterministic media ZIP from assets already present on this computer."""
from pathlib import Path
import argparse
import hashlib
import json
import zipfile

ROOT = Path(__file__).resolve().parent
FILES = (("assets/images", "*.webp"), ("assets/videos", "*.mp4"), ("viewer/pages", "*.js"))


def build(output, base=ROOT):
    output.parent.mkdir(exist_ok=True, parents=True)
    entries = {}
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_STORED) as archive:
        for folder, pattern in FILES:
            for file in sorted((base / folder).rglob(pattern), key=lambda p: p.as_posix()):
                if not file.is_file() or file.is_symlink() or not file.resolve().is_relative_to(base):
                    continue
                path = file.relative_to(base).as_posix()
                if folder == "viewer/pages" and file.name != "shared.js" and not file.name.startswith("awakener-"):
                    continue
                data = file.read_bytes()
                info = zipfile.ZipInfo(path)
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data)
                # Exact positions allow local playback without extracting or executing the ZIP.
                entries[path] = [info.header_offset + 30 + len(path.encode("utf8")), len(data)]
    if not entries:
        raise ValueError("没有可打包的图片、视频或动作资料。")
    digest = hashlib.sha256()
    with output.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return dict(size=output.stat().st_size, sha256=digest.hexdigest(), entries=entries)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / ".workbench/MorimensDB-Media.zip")
    parser.add_argument("--index", type=Path, help="Write local media index for a matching web build.")
    args = parser.parse_args()
    info = build(args.out)
    if args.index:
        args.index.write_text(json.dumps(info, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(args.out.name, len(info["entries"]), "files,", info["size"], "bytes")
