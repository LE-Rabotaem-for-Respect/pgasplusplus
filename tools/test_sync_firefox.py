import hashlib
import io
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch
import zipfile

import sync_firefox as sync


class FirefoxSyncTests(unittest.TestCase):
    def setUp(self):
        self.current = {"version": "1.5", "file": {"status": "public", "hash": "sha256:test"}}
        self.addon = {"guid": sync.ADDON_ID, "current_version": self.current}

    def test_wait_for_approval(self):
        self.current["version"] = "1.4"
        self.assertIsNone(sync.candidate(self.addon, []))
        self.current["version"] = "1.5"
        self.current["file"]["status"] = "pending"
        self.assertIsNone(sync.candidate(self.addon, []))

    def test_versions(self):
        for version in ["1.5", "1.5.0", "1.6"]:
            self.assertIsNone(sync.candidate(self.addon, [{"version": version}]))
        self.current["version"] = "1.10"
        self.assertEqual(sync.candidate(self.addon, [{"version": "1.9"}]), self.current)
        self.current["version"] = "../1.5"
        with self.assertRaises(ValueError):
            sync.candidate(self.addon, [])

    def test_xpi(self):
        def build(signed=True, **extra):
            buf = io.BytesIO()
            gecko = {"id": sync.ADDON_ID, "strict_min_version": "140.0", **extra}
            with zipfile.ZipFile(buf, "w") as z:
                z.writestr("manifest.json", json.dumps({"version": "1.5", "browser_specific_settings": {"gecko": gecko}}))
                if signed:
                    z.writestr("META-INF/mozilla.rsa", "fixture")
                    z.writestr("META-INF/manifest.mf", "fixture")
            self.current["file"]["hash"] = "sha256:" + hashlib.sha256(buf.getvalue()).hexdigest()
            return buf.getvalue()

        self.assertEqual(sync.validate(self.current, build()), "140.0")
        for options in [{"signed": False}, {"id": "wrong"}, {"update_url": "https://example.org"}]:
            with self.assertRaises(ValueError):
                sync.validate(self.current, build(**options))
        with self.assertRaises(ValueError):
            sync.validate(self.current, build() + b"x")

    @patch("sync_firefox.source_commit", return_value="abc")
    def test_publish_and_resume(self, _):
        asset = {"name": "pgasplusplus-1.5.xpi", "state": "uploaded", "digest": "sha256:test"}
        info = json.dumps({"isDraft": False, "isPrerelease": False, "assets": [asset]})
        for exists in (False, True):
            calls = []
            def fake(*args):
                calls.append(args[2])
                if len(calls) == 1 and not exists:
                    raise subprocess.CalledProcessError(1, args)
                if args[2] == "create":
                    self.assertEqual(Path(args[-1]).read_bytes(), b"xpi")
                return info
            with patch("sync_firefox.run", fake):
                entry = sync.publish(self.current, b"xpi", "140.0")
            self.assertEqual(calls.count("create"), int(not exists))
            self.assertTrue(entry["update_link"].endswith("/firefox-v1.5/pgasplusplus-1.5.xpi"))
            self.assertEqual(entry["update_hash"], asset["digest"])
        with patch("sync_firefox.run", return_value=info.replace("sha256:test", "sha256:wrong")):
            with self.assertRaises(ValueError):
                sync.publish(self.current, b"xpi", "140.0")


if __name__ == "__main__":
    unittest.main()
