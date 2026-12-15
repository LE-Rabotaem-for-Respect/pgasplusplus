const { test } = require("node:test");
const assert = require("node:assert/strict");
const { selectUpdate } = require("../updates-worker.js");

function release(tag_name, options = {}) {
  return { tag_name, assets: [{ name: "pgasplusplus-chrome.zip", size: 44, state: "uploaded" }], ...options };
}

test("Select the highest stable version with a complete Chromium ZIP", () => {
  const versions = [release("v1.9"), release("v1.11", { draft: true }),
    release("chromium-v1.10"), release("v1.12", { prerelease: true }),
    release("v1.15", { assets: [] }), release("v1.13-rc1"), release("v1.14/other"),
    release("v1.20", { assets: [{ name: "pgasplusplus-chrome.zip", size: 0, state: "starter" }] })];
  const update = selectUpdate(versions, "1.8");
  assert.equal(update.version, "1.10");
  assert.equal(update.url, "https://github.com/LE-Rabotaem-for-Respect/pgasplusplus/releases/download/chromium-v1.10/pgasplusplus-chrome.zip");
  assert.equal(selectUpdate(versions, "1.10.0"), null);
  assert.equal(selectUpdate(versions, "2"), null);
});

test("Release text and asset URLs cannot replace the download origin", () => {
  const data = release("v1.4.1", { body: "https://example.org" });
  data.assets[0].browser_download_url = "https://example.org";
  assert.equal(new URL(selectUpdate([data], "1.4").url).hostname, "github.com");
});
