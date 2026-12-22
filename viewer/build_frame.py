"""Build the isolated player for local files and GitHub Pages with identical resources."""
from pathlib import Path
import base64
import hashlib

ROOT = Path(__file__).resolve().parent


def read(name):
    return (ROOT / name).read_text(encoding="utf-8-sig").strip()


def csp_digest(value):
    digest = hashlib.sha256(value.encode("utf-8")).digest()
    return "'sha256-" + base64.b64encode(digest).decode("ascii") + "'"


def build():
    page = read("frame.template.html")
    css = read("frame.css")
    page = page.replace('<link rel="stylesheet" href="frame.css">', f"<style>{css}</style>")
    allowed = []
    for name in ("spine-webgl.min.js", "frame.js"):
        body = read(name)
        if "</script" in body.lower():
            raise ValueError(f"Unexpected script delimiter in {name}")
        allowed.append(csp_digest(body))
        page = page.replace(f'<script defer src="{name}"></script>', f"<script>{body}</script>")
    page = page.replace("script-src 'self' file:", "script-src " + " ".join(allowed))
    page = page.replace("style-src 'self' file:", "style-src " + csp_digest(css))
    (ROOT / "frame.html").write_text(page + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    build()
