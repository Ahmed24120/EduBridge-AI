"""Create a local A/B listening sheet for files produced by benchmark.py."""

import html
import json
import re

from benchmark import OUT, SAMPLES

rows = {}
for path in sorted(OUT.glob("*.json"), key=lambda path: path.stat().st_mtime):
    if path.name not in {"local.json", "measurements.json"}:
        continue
    for entry in json.loads(path.read_text()):
        voice, rate = entry["voice"], entry["rate"]
        if re.fullmatch(r"[a-zA-Z0-9_-]+", voice) and rate in (100, 120):
            rows[voice, rate] = entry

parts = [
    """<!doctype html><html lang="fr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>EduBridge · Écoute comparative</title>
<style>
body{max-width:62rem;margin:auto;padding:1rem;font:18px/1.5 system-ui;background:#f6f1e4;color:#1b2420}
article{background:#fffaf0;border:1px solid #918f84;border-radius:1rem;padding:1rem;margin-block:1rem}
h1,h2{font-family:Georgia,serif} h2{border-bottom:3px solid #bd8714}
h3{margin:0}section{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))}
audio{width:100%;margin-block:.5rem} p{max-width:70ch}small{display:block}
</style><h1>Écoute comparative</h1>
<p>Chaque voix lit la même phrase aux deux débits. Comparez la prononciation des termes techniques,
la clarté des syllabes, les pauses et le naturel. La durée et la latence sont des mesures techniques.
Aucune note subjective n’est préremplie.</p>"""
]
for lang, title in [("ar", "Arabe"), ("fr", "Français"), ("en", "Anglais")]:
    parts.append(
        f'<h2>{title}</h2><p lang="{lang}" dir="auto">{html.escape(SAMPLES[lang])}</p>'
    )
    for voice in sorted({v for v, _ in rows if v.startswith(lang)}):
        local = "_" in voice
        provider = "Piper" if local else "Edge"
        parts.append(f"<article><h3>{provider} · {voice}</h3><section>")
        for rate in (100, 120):
            item = rows.get((voice, rate))
            name = f"{voice}-{rate}." + ("wav" if local else "mp3")
            if not item or "error" in item or not (OUT / name).is_file():
                parts.append("<p>Essai indisponible</p>")
                continue
            parts.append(f"""<div><strong>Débit {rate} %</strong>
            <audio controls preload="none" aria-label="{voice} à {rate} pour cent" src="{name}"></audio>
            <small>Durée {item["duration"]} s · Génération {item["seconds"]} s · {item["bytes"]} octets</small></div>""")
        parts.append("</section></article>")
parts.append("""<script>document.addEventListener('play',event=>{
document.querySelectorAll('audio').forEach(a=>{if(a!==event.target)a.pause()})},true)</script></html>""")
(OUT / "listen.html").write_text("\n".join(parts))
