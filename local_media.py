"""Copy the existing character videos from a Morimens Steam installation for portable viewing."""
from __future__ import annotations
import argparse
import json
from pathlib import Path
import os
import re
import shutil
import hashlib

ROOT = Path(__file__).resolve().parent
BUNDLE = ROOT / "assets/videos"
EVENTS = {"D10":"Arachne","B11":"Caraboo","B10":"Doresain","C03EX":"GenesisOgier",
          "C04EX":"LotanCetarchon","O13":"Pontos","B15":"Saya","C20":"Vivian"}
VIDEOS = [(key, "活动立绘", f"Vx/UI_Events_Panel_{name}.mp4") for key, name in EVENTS.items()] + [
    ("B11", "活动入场", "Vx/UI_Events_Panel_Caraboo_In.mp4"),
    ("B05EX", "形态演出", "GN_Switch/B05EX_AF_Rgb.mp4"),
    ("C01EX", "形态演出", "GN_Switch/C01EX_AF_Rgb.mp4"),
    ("C01", "切换演出", "GN_Switch/C01_BF_Rgb.mp4"),
    ("D04", "超维演出", "Video_Awaker_D04_SuperDimension.mp4"),
    ("B11", "战斗特效", "Fx/B11_AF_Normal.mp4"),
    ("B15", "战斗特效", "Fx/B15_AF_Normal2.mp4"),
    ("C03EX", "战斗特效", "Fx/C03EX_AF_Normal.mp4"),
    ("B12", "战斗特效", "B12_AF_Normal.mp4"),
    ("D13", "战斗特效", "D13_AF_Normal.mp4"),
    ("C01EX", "战斗特效", "C01EX_AF.mp4"),
    ("C02EX", "战斗特效", "C02EX_AF.mp4"),
]


def locate_game():
    """Check conventional Steam locations only. A missing game never blocks building the atlas."""
    roots = [Path(os.environ[k]) / "Steam" for k in ("ProgramFiles(x86)", "ProgramFiles") if k in os.environ]
    if os.name == "nt":
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as key:
                roots.append(Path(winreg.QueryValueEx(key, "SteamPath")[0]))
        except OSError:
            pass
    for candidate in roots[:]:
        manifest = candidate / "steamapps/libraryfolders.vdf"
        if manifest.is_file():
            paths = re.findall(r'"path"\s+"([^"]+)"', manifest.read_text("utf8", errors="replace"))
            roots.extend(Path(s.replace("\\\\", "\\")) for s in paths)
    for lib in roots:
        folder = lib if lib.name == "Morimens" else lib / "steamapps/common/Morimens"
        if (folder / "Morimens_Data/StreamingAssets/Video").is_dir():
            return folder
    return None


def digest(path):
    hasher = hashlib.sha256()
    with path.open("rb") as stream:
        for part in iter(lambda: stream.read(1024 * 1024), b""):
            hasher.update(part)
    return hasher.hexdigest()


def index(game, catalog):
    """Only accept the listed MP4 files. Keep existing copies when the game isn't installed."""
    video = game.resolve() / "Morimens_Data/StreamingAssets/Video" if game else None
    if video and not video.is_dir():
        raise ValueError("指定的游戏目录中缺少 StreamingAssets/Video。")
    actors = {r["details"]["game_id"]: r for r in catalog["records"] if r["type"] == "character"}
    entries = {}
    BUNDLE.mkdir(parents=True, exist_ok=True)
    for key, label, file in VIDEOS:
        if key not in actors:
            continue
        actor = actors[key]
        name = re.sub(r'[^\u4e00-\u9fff0-9·A-Za-z「」]', '', actor["name"])
        target = BUNDLE / (name + "-" + label + ".mp4")
        if target.resolve().parent != BUNDLE.resolve() or target.is_symlink():
            raise ValueError("演出目标路径异常。")
        source = video / file if video else None
        if source and source.is_file():
            if not source.resolve().is_relative_to(video.resolve()):
                raise ValueError("演出来源路径异常。")
            with source.open("rb") as stream:
                if stream.read(8)[4:] != b"ftyp":
                    raise ValueError("演出文件格式异常。")
            expected = digest(source)
            if not target.is_file() or digest(target) != expected:
                temp = target.with_suffix(".mp4.part")
                with source.open("rb") as src, temp.open("xb") as dst:
                    shutil.copyfileobj(src, dst)
                if digest(temp) != expected:
                    raise IOError("演出文件复制校验失败。")
                temp.replace(target)
        if target.is_file():
            entries.setdefault(actor["id"], []).append(dict(label=label, src=target.relative_to(ROOT).as_posix()))
    return entries


def write_index(game=None):
    catalog = ROOT / "data/catalog.json"
    cat = json.loads(catalog.read_text("utf-8-sig"))
    results = index(game or locate_game(), cat)
    if not results:
        raise FileNotFoundError("没有找到可用的演出文件。现有索引已保留。")
    for actor in cat["records"]:
        if actor["type"] == "character":
            actor["details"]["local_video"] = results.get(actor["id"], [])
    body = "window.MORIMENS_GAME_MOVIES=" + json.dumps(results, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (ROOT / "data/game-media.js").write_text(body, "utf-8")
    catalog.write_text(json.dumps(cat, ensure_ascii=False, indent=1) + "\n", "utf-8")
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game", type=Path, help="Steam 安装目录下的 Morimens 文件夹")
    entries = write_index(parser.parse_args().game)
    print("Characters:", len(entries), "Portable videos:", sum(map(len, entries.values())))
