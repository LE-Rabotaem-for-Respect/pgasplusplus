"""Submit the packaged release to Chrome Web Store API v2."""
import json
import os
from pathlib import Path
import re
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import zipfile


def request(url, data=None, token=None, mime="application/json"):
    headers = {"Content-Type": mime}
    if token:
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request(url, data=data, headers=headers), timeout=60) as response:
        return json.load(response)


def main():
    keys = ("publisher_id", "extension_id", "client_id", "client_secret", "refresh_token")
    cfg = {key: os.environ["CWS_" + key.upper()] for key in keys}
    if not all(cfg.values()):
        raise SystemExit("Missing CWS credentials")
    publisher = cfg.pop("publisher_id")
    item = cfg.pop("extension_id")
    if not re.fullmatch(r"[a-p]{32}", item) or not re.fullmatch(r"[a-zA-Z0-9_-]+", publisher):
        raise SystemExit("Check Chrome Web Store IDs")
    package = Path("dist/pgasplusplus-chrome.zip")
    with zipfile.ZipFile(package) as archive:
        version = json.loads(archive.read("manifest.json"))["version"]
    if os.environ.get("GITHUB_EVENT_NAME") == "release" and os.environ["GITHUB_REF_NAME"] != "v" + version:
        raise SystemExit("Release tag differs from package version")
    cfg["grant_type"] = "refresh_token"
    token = request("https://oauth2.googleapis.com/token", urlencode(cfg).encode(),
                    mime="application/x-www-form-urlencoded")["access_token"]
    host = "https://chromewebstore.googleapis.com"
    path = f"/v2/publishers/{publisher}/items/{item}"
    result = request(host + "/upload" + path + ":upload", package.read_bytes(), token, "application/zip")
    for _ in range(60):
        if result.get("uploadState") != "IN_PROGRESS":
            break
        time.sleep(5)
        status = request(host + path + ":fetchStatus", token=token)
        result = {"uploadState": status.get("lastAsyncUploadState")}
    if result.get("uploadState") != "SUCCEEDED":
        raise SystemExit("Upload incomplete. Check Developer Dashboard.")
    request(host + path + ":publish", b"{}", token)
    print("Submitted", version)


if __name__ == "__main__":
    main()
