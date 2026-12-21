"""Mirror approved Firefox builds from AMO, preserving the legacy update URL."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.request import Request, urlopen
import zipfile

from publish_release import ADDON_ID, REPO, ROOT, UPDATES

AMO = f"https://addons.mozilla.org/api/v5/addons/addon/{ADDON_ID}/"
LIMIT = 16 * 1024 * 1024


def run(*args):
    return subprocess.check_output(args, cwd=ROOT, text=True, encoding="utf-8").strip()


def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": "pgasplusplus-release-sync/1"}), timeout=45) as res:
        data = res.read(LIMIT + 1)
        if len(data) > LIMIT:
            raise ValueError("Unexpected response size")
        return data


def version_key(version):
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]+){1,3}", version):
        raise ValueError("Unexpected version")
    parts = tuple(map(int, version.split(".")))
    return parts + (0,) * (4 - len(parts))


def candidate(addon, entries):
    if addon["guid"] != ADDON_ID:
        raise ValueError("Unexpected AMO add-on")
    current = addon["current_version"]
    if not current or current["file"]["status"] != "public":
        return None
    key = version_key(current["version"])
    if key < version_key("1.5") or any(version_key(e["version"]) >= key for e in entries):
        return None
    return current


def validate(current, data):
    if "sha256:" + hashlib.sha256(data).hexdigest() != current["file"]["hash"]:
        raise ValueError("AMO SHA-256 mismatch")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if not {"META-INF/mozilla.rsa", "META-INF/manifest.mf"} <= set(z.namelist()):
            raise ValueError("Missing signature files")
        if z.namelist().count("manifest.json") != 1 or z.getinfo("manifest.json").file_size > 65536:
            raise ValueError("Invalid manifest")
        manifest = json.loads(z.read("manifest.json"))
        gecko = manifest["browser_specific_settings"]["gecko"]
        if gecko["id"] != ADDON_ID or manifest["version"] != current["version"] or "update_url" in gecko:
            raise ValueError("Not the expected listed Firefox build")
        return gecko["strict_min_version"]


def source_commit(version):
    for sha in run("git", "log", "--format=%H", "--", "manifest.json").splitlines():
        if json.loads(run("git", "show", f"{sha}:manifest.json"))["version"] == version:
            return sha
    raise ValueError("No matching manifest in main")


def publish(current, data, minimum):
    version = current["version"]
    sha = source_commit(version)
    tag = f"firefox-v{version}"
    name = f"pgasplusplus-{version}.xpi"
    gh = ("gh", "release")
    repo = ("--repo", REPO)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / name
        path.write_bytes(data)
        # Resume safely after a release was created but the feed push failed.
        try:
            run(*gh, "view", tag, *repo, "--json", "tagName")
        except subprocess.CalledProcessError:
            run(*gh, "create", tag, *repo, "--target", sha, "--latest=false",
                "--title", f"ПГАС++ {version} для Firefox",
                "--notes", "Подписанная версия из https://addons.mozilla.org/ru/firefox/addon/pgasplusplus/",
                str(path))
        release = json.loads(run(*gh, "view", tag, *repo, "--json", "assets,isDraft,isPrerelease"))
        if release["isDraft"] or release["isPrerelease"]:
            raise ValueError("Release is not public")
        asset = next(a for a in release["assets"] if a["name"] == name)
        if asset["state"] != "uploaded" or asset["digest"] != current["file"]["hash"]:
            raise ValueError("GitHub asset does not match AMO")
    return {
        "version": version,
        "update_link": f"https://github.com/{REPO}/releases/download/{tag}/{name}",
        "update_hash": current["file"]["hash"],
        "applications": {"gecko": {"strict_min_version": minimum}},
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    feed = json.loads(UPDATES.read_text(encoding="utf-8"))
    entries = feed["addons"][ADDON_ID]["updates"]
    addon = json.loads(fetch(AMO))
    current = candidate(addon, entries)
    if not current:
        print("No new approved version from 1.5 onwards. Public version:",
              (addon["current_version"] or {}).get("version"))
        return
    url = current["file"]["url"]
    if not url.startswith("https://addons.mozilla.org/firefox/downloads/file/"):
        raise ValueError("Unexpected AMO file URL")
    data = fetch(url)
    minimum = validate(current, data)
    print("Validated public Firefox version", current["version"])
    if args.publish:
        entries.append(publish(current, data, minimum))
        UPDATES.write_text(json.dumps(feed, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
