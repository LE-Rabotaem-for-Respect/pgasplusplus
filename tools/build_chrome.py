import argparse
import json
from pathlib import Path
import zipfile

from build_zip import ROOT, FILES


def build(github=False):
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    manifest.pop("browser_specific_settings", None)
    if github:
        manifest["permissions"].extend(["alarms", "storage"])
        manifest["background"] = {"service_worker": "updates-worker.js"}
    out = ROOT / "dist" / "pgasplusplus-chrome.zip"
    if github:
        out = out.parent / "github" / out.name
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2).encode())
        if github:
            for file in ("updates-worker.js", "updates-popup.js"):
                z.write(ROOT / file, file)
            html = (ROOT / "popup.html").read_text(encoding="utf-8")
            html = html.replace('hidden id="check-update"', 'id="check-update"')
            html = html.replace("</body>", '<script src="updates-popup.js"></script></body>')
            z.writestr("popup.html", html)
        for name in FILES:
            if github and name == "popup.html":
                continue
            if name != "manifest.json":
                z.write(ROOT / name, name)
        for name in sorted(set(manifest["icons"].values())):
            z.write(ROOT / name, name)
    return out, manifest["version"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--github", action="store_true")
    print(build(parser.parse_args().github))
