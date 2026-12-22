"""Inline the reader shell for an isolated iframe that cannot access the filesystem."""
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parent

def build():
    page=(ROOT/'frame.template.html').read_text('utf-8-sig')
    css=(ROOT/'frame.css').read_text('utf-8-sig')
    js=(ROOT/'frame.js').read_text('utf-8-sig')
    nonce=re.search(r"'nonce-([^']+)'",page)[1]
    page=page.replace('<link rel="stylesheet" href="frame.css">','<style>'+css+'</style>')
    page=page.replace('<script defer src="frame.js"></script>',f'<script nonce="{nonce}">\n{js}</script>')
    page=page.replace("script-src file: 'self'",'script-src').replace("style-src file: 'self'",'style-src')
    (ROOT/'frame.html').write_text(page,encoding='utf-8')

if __name__=='__main__':build()
