"""Собирает zip расширения для загрузки на addons.mozilla.org.

Запуск из корня репозитория:
    python tools/build_zip.py
Результат: dist/pgasplusplus-<версия>.zip (manifest.json в корне архива, пути через «/»).
"""
import json
import pathlib
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ["manifest.json", "content.js", "popup.html", "popup.js", "logo.svg"]


def main():
    version = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))["version"]
    files = FILES + sorted(f"icons/{p.name}" for p in (ROOT / "icons").glob("*.png"))
    out = ROOT / "dist" / f"pgasplusplus-{version}.zip"
    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name in files:
            z.write(ROOT / name, name)
    print(f"Готово: {out}")
    print("Загрузите его на addons.mozilla.org → Upload New Version (вариант «On your own»),")
    print("потом скачайте подписанный .xpi и выполните: python tools/publish_release.py <путь к .xpi>")


if __name__ == "__main__":
    main()
