"""Публикует подписанный Mozilla .xpi на GitHub и включает автообновление.

Запуск из корня репозитория (нужен вход в GitHub CLI: gh auth login):
    python tools/publish_release.py C:/путь/к/подписанному.xpi

Что делает:
  1. проверяет, что .xpi подписан Mozilla и это наше расширение;
  2. создаёт релиз v<версия> на GitHub с файлом pgasplusplus-<версия>.xpi;
  3. добавляет версию в updates.json, коммитит и пушит его —
     после этого установленные расширения (с версии 1.2) обновятся сами.
"""
import hashlib
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import zipfile

REPO = "LE-Rabotaem-for-Respect/pgasplusplus"
ADDON_ID = "pgasplusplus@kirshtald"
ROOT = pathlib.Path(__file__).resolve().parent.parent
UPDATES = ROOT / "updates.json"


def run(*cmd):
    print("$", " ".join(cmd))
    subprocess.run(cmd, cwd=ROOT, check=True)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    xpi = pathlib.Path(sys.argv[1])
    with zipfile.ZipFile(xpi) as z:
        names = z.namelist()
        manifest = json.loads(z.read("manifest.json"))
    if "META-INF/mozilla.rsa" not in names and "META-INF/cose.sig" not in names:
        sys.exit("Файл не подписан Mozilla: скачайте подписанный .xpi со страницы версии на addons.mozilla.org")
    if manifest["browser_specific_settings"]["gecko"]["id"] != ADDON_ID:
        sys.exit("Это .xpi другого расширения")
    version = manifest["version"]

    updates = json.loads(UPDATES.read_text(encoding="utf-8"))
    entries = updates["addons"][ADDON_ID]["updates"]
    if any(e["version"] == version for e in entries):
        sys.exit(f"Версия {version} уже есть в updates.json")

    name = f"pgasplusplus-{version}.xpi"
    sha = hashlib.sha256(xpi.read_bytes()).hexdigest()
    head = subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, check=True,
                          capture_output=True, text=True).stdout.strip()

    with tempfile.TemporaryDirectory() as tmp:
        asset = pathlib.Path(tmp) / name
        shutil.copyfile(xpi, asset)
        notes = (f"Подписанное Mozilla расширение для Firefox 140+.\n\n"
                 f"Установка: скачайте `{name}`, откройте `about:addons` → ⚙ → "
                 f"«Установить дополнение из файла…». Уже установленное расширение обновится само.")
        run("gh", "release", "create", f"v{version}", str(asset), "-R", REPO,
            "--target", head, "--title", f"ПГАС++ {version}", "--notes", notes)

    entries.append({
        "version": version,
        "update_link": f"https://github.com/{REPO}/releases/download/v{version}/{name}",
        "update_hash": f"sha256:{sha}",
    })
    UPDATES.write_text(json.dumps(updates, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    run("git", "add", "updates.json")
    run("git", "commit", "-m", f"Выпуск {version}: автообновление")
    run("git", "push", "origin", "HEAD")
    print(f"\nГотово: https://github.com/{REPO}/releases/tag/v{version}")


if __name__ == "__main__":
    main()
