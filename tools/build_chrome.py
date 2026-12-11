import json
from pathlib import Path
import zipfile

from build_zip import ROOT, FILES


def build():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    manifest.pop("browser_specific_settings", None)
    out = ROOT / "dist" / "pgasplusplus-chrome.zip"
    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2).encode())
        for name in FILES:
            if name != "manifest.json":
                z.write(ROOT / name, name)
        for name in sorted(set(manifest["icons"].values())):
            z.write(ROOT / name, name)
    return out, manifest["version"]


if __name__ == "__main__":
    print(build())
