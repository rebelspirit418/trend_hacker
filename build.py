#!/usr/bin/env python3
"""Собирает один HTML-файл (данные внутри) и Windows .exe."""
import re, pathlib, subprocess, shutil, os
root = pathlib.Path(__file__).parent
html = (root/"src/app.html").read_text(encoding="utf-8")
data = (root/"src/data.js").read_text(encoding="utf-8")
html = re.sub(r"<!--DATA-->.*?<!--/DATA-->", lambda m: "<script>\n"+data+"\n</script>", html, flags=re.S)
test = (root/"src/test.js").read_text(encoding="utf-8")
html = re.sub(r"<!--TEST-->.*?<!--/TEST-->", lambda m: "<script>\n"+test+"\n</script>", html, flags=re.S)
radar = (root/"src/radar.js").read_text(encoding="utf-8")
html = re.sub(r"<!--RADAR-->.*?<!--/RADAR-->", lambda m: "<script>\n"+radar+"\n</script>", html, flags=re.S)
v = root/"vendor"
vend = "".join("<script>"+(v/f).read_text(encoding="utf-8")+"</script>\n" for f in ["d3-array.min.js","d3-geo.min.js","topojson-client.min.js"])
vend += "<script>window.WORLD="+(v/"countries-110m.json").read_text(encoding="utf-8")+"</script>\n"
html = html.replace("<!--VENDOR-->", vend, 1)
(root/"dist").mkdir(exist_ok=True)
(root/"dist/trend_hacker.html").write_text(html, encoding="utf-8")
(root/"launcher/app.html").write_text(html, encoding="utf-8")
if shutil.which("go"):
    env = dict(os.environ, GOOS="windows", GOARCH="amd64", CGO_ENABLED="0")
    subprocess.run(["go","build","-trimpath","-ldflags","-s -w -H windowsgui","-o","../dist/TrendHacker.exe","."], cwd=root/"launcher", env=env, check=True)
print("ok")
