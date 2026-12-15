"""Собирает zip расширения для загрузки на addons.mozilla.org.

Запуск из корня репозитория:
    python tools/build_zip.py
Результат: dist/pgasplusplus-<версия>.zip (manifest.json в корне архива, пути через «/»).
"""
import argparse
import json
import pathlib
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ["manifest.json", "content.js", "popup.html", "popup.js", "logo.svg"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--amo", action="store_true", help="Сборка для каталога Firefox Add-ons")
    args = parser.parse_args()
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    if args.amo:
        manifest["browser_specific_settings"]["gecko"].pop("update_url", None)
        version += "-amo"
    files = FILES + sorted(f"icons/{p.name}" for p in (ROOT / "icons").glob("*.png"))
    out = ROOT / "dist" / f"pgasplusplus-{version}.zip"
    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name in files:
            if args.amo and name == "manifest.json":
                z.writestr(name, json.dumps(manifest, ensure_ascii=False, indent=2))
            else:
                z.write(ROOT / name, name)
    print(f"Готово: {out}")
    if args.amo:
        return
    print("Загрузите его на addons.mozilla.org → Upload New Version (вариант «On your own»),")
    print("потом скачайте подписанный .xpi и выполните: python tools/publish_release.py <путь к .xpi>")


if __name__ == "__main__":
    main()
