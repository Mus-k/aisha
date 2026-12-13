#!/usr/bin/env python3
"""Turn an episode script (JSON) into a vertical 1080x1920 YouTube Short.

Each slide is drawn as HTML, photographed with headless Chrome, voiced with
the macOS `say` command, and the pieces are joined with ffmpeg.

Usage:  python3 make_short.py episodes/<folder>/episode.json
Output: episodes/<folder>/out/short.mp4
"""
import html
import json
import subprocess
import sys
from pathlib import Path

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
W, H, FPS = 1080, 1920, 30
TAIL = 0.45  # seconds of silence after each voice line

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden}
body{font-family:-apple-system,'Helvetica Neue',Arial,sans-serif;color:#f4f6f3;
 background:radial-gradient(120% 80% at 50% 0%,#17442e 0%,#0c2419 55%,#07140e 100%);
 display:flex;flex-direction:column;padding:150px 80px 330px}
.kicker{font-size:40px;letter-spacing:.2em;text-transform:uppercase;color:#9fe3b4;font-weight:700}
h1{font-size:104px;line-height:1.04;font-weight:800;margin-top:28px;letter-spacing:-.02em}
.sub{font-size:46px;color:#c9d6cd;margin-top:28px;line-height:1.3}
.main{flex:1;display:flex;flex-direction:column;justify-content:center;gap:50px}
.score{display:flex;flex-direction:column;gap:36px}
.team{display:flex;align-items:center;justify-content:space-between;
 background:rgba(255,255,255,.07);border-radius:36px;padding:44px 52px;border-left:18px solid var(--c)}
.team .n{font-size:76px;font-weight:800}
.team .g{font-size:150px;font-weight:900;line-height:1}
.row{display:flex;flex-direction:column;gap:16px}
.row .lab{font-size:42px;color:#c9d6cd;text-align:center;text-transform:uppercase;letter-spacing:.12em;font-weight:700}
.row .vals{display:flex;justify-content:space-between;font-size:96px;font-weight:900}
.bar{display:flex;height:34px;border-radius:17px;overflow:hidden;gap:8px}
.bar i{display:block;height:100%}
.legend{display:flex;justify-content:space-between;font-size:44px;font-weight:800}
.ev{display:flex;align-items:center;gap:34px;background:rgba(255,255,255,.07);
 border-radius:30px;padding:30px 38px;border-left:16px solid var(--c)}
.ev .m{font-size:60px;font-weight:900;width:130px;color:#9fe3b4}
.ev .w{flex:1}
.ev .p{font-size:54px;font-weight:800}
.ev .d{font-size:38px;color:#c9d6cd;margin-top:6px}
.ev .s{font-size:62px;font-weight:900}
.tr{display:flex;align-items:center;gap:30px;background:rgba(255,255,255,.07);
 border-radius:30px;padding:34px 40px;font-size:58px;font-weight:800}
.tr.hi{background:rgba(159,227,180,.2);outline:4px solid #9fe3b4}
.tr .pos{width:80px;color:#9fe3b4}
.tr .nm{flex:1}
.big{font-size:330px;font-weight:900;line-height:.9;color:#9fe3b4;letter-spacing:-.04em}
.points{display:flex;flex-direction:column;gap:34px}
.points div{font-size:62px;font-weight:700;line-height:1.25;padding-left:44px;border-left:12px solid #9fe3b4}
.foot{position:absolute;left:80px;right:80px;bottom:250px;display:flex;justify-content:space-between;
 font-size:32px;color:#8ea596;letter-spacing:.08em;text-transform:uppercase}
"""


def esc(value):
    return html.escape(str(value))


def body_for(slide, ep):
    kind = slide["kind"]
    a, b = ep["home"], ep["away"]
    if kind == "score":
        return f"""<div class="score">
          <div class="team" style="--c:{a['color']}"><span class="n">{esc(a['name'])}</span><span class="g">{esc(slide['home_goals'])}</span></div>
          <div class="team" style="--c:{b['color']}"><span class="n">{esc(b['name'])}</span><span class="g">{esc(slide['away_goals'])}</span></div>
        </div>"""
    if kind == "stats":
        rows = ""
        for r in slide["rows"]:
            total = (r["home"] + r["away"]) or 1
            rows += f"""<div class="row"><div class="lab">{esc(r['label'])}</div>
              <div class="vals"><span>{esc(r['home'])}{esc(r.get('unit',''))}</span><span>{esc(r['away'])}{esc(r.get('unit',''))}</span></div>
              <div class="bar"><i style="width:{r['home']/total*100:.1f}%;background:{a['color']}"></i>
              <i style="width:{r['away']/total*100:.1f}%;background:{b['color']}"></i></div></div>"""
        return f"""<div class="legend"><span style="color:{a['color']}">{esc(a['name'])}</span>
          <span style="color:{b['color']}">{esc(b['name'])}</span></div>{rows}"""
    if kind == "timeline":
        out = ""
        for e in slide["events"]:
            team = a if e["team"] == "home" else b
            out += f"""<div class="ev" style="--c:{team['color']}"><span class="m">{esc(e['minute'])}'</span>
              <span class="w"><div class="p">{esc(e['player'])}</div><div class="d">{esc(e['detail'])}</div></span>
              <span class="s">{esc(e['score'])}</span></div>"""
        return out
    if kind == "table":
        out = ""
        for r in slide["rows"]:
            cls = "tr hi" if r.get("highlight") else "tr"
            out += f"""<div class="{cls}"><span class="pos">{esc(r['pos'])}</span>
              <span class="nm">{esc(r['team'])}</span><span>{esc(r['pts'])} pts</span></div>"""
        return out
    if kind == "big":
        return f"""<div class="big">{esc(slide['number'])}</div>"""
    if kind == "points":
        return '<div class="points">' + "".join(f"<div>{esc(p)}</div>" for p in slide["points"]) + "</div>"
    raise ValueError(f"Unknown slide kind: {kind}")


def slide_html(slide, ep, index, total):
    sub = f'<div class="sub">{esc(slide["sub"])}</div>' if slide.get("sub") else ""
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>
      <div class="kicker">{esc(slide.get('kicker', ep['competition']))}</div>
      <h1>{esc(slide['title'])}</h1>{sub}
      <div class="main">{body_for(slide, ep)}</div>
      <div class="foot"><span>{esc(ep.get('brand', 'Match Breakdown'))}</span><span>{esc(ep['date_label'])} · {index}/{total}</span></div>
    </body></html>"""


def run(cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def duration(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        check=True, capture_output=True, text=True)
    return float(out.stdout.strip())


def main():
    ep_path = Path(sys.argv[1]).resolve()
    ep = json.loads(ep_path.read_text())
    out_dir = ep_path.parent / "out"
    work = out_dir / "work"
    work.mkdir(parents=True, exist_ok=True)
    slides = ep["slides"]
    segments = []

    for i, slide in enumerate(slides, 1):
        page, png = work / f"slide{i}.html", work / f"slide{i}.png"
        aiff, seg = work / f"voice{i}.aiff", work / f"seg{i}.mp4"
        page.write_text(slide_html(slide, ep, i, len(slides)))
        run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
             "--force-device-scale-factor=1", f"--window-size={W},{H}",
             f"--screenshot={png}", page.as_uri()])
        run(["say", "-v", ep.get("voice", "Daniel"), "-r", str(ep.get("rate", 178)),
             "-o", str(aiff), slide["voice"]])
        secs = duration(aiff) + TAIL
        frames = int(secs * FPS) + 1
        zoom = (f"scale={W*2}:{H*2},zoompan=z='1+0.05*on/{frames}':"
                f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={W}x{H}:fps={FPS}")
        run(["ffmpeg", "-y", "-i", str(png), "-i", str(aiff), "-filter_complex",
             f"[0:v]{zoom},format=yuv420p[v];[1:a]apad[a]", "-map", "[v]", "-map", "[a]",
             "-t", f"{secs:.2f}", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
             "-c:a", "aac", "-b:a", "160k", "-ar", "44100", "-ac", "2", str(seg)])
        segments.append(seg)
        print(f"slide {i}/{len(slides)}: {secs:.1f}s")

    listing = work / "list.txt"
    listing.write_text("".join(f"file '{s}'\n" for s in segments))
    final = out_dir / "short.mp4"
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(listing),
         "-c", "copy", "-movflags", "+faststart", str(final)])
    print(f"done: {final} ({duration(final):.1f}s)")


if __name__ == "__main__":
    main()
