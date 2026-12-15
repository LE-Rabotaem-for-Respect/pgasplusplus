const REPO = "LE-Rabotaem-for-Respect/pgasplusplus";
const ZIP = "pgasplusplus-chrome.zip";
const DAY = 86400000;
const ALARM = "pgas-releases";

function newer(a, b) {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 4; i++) {
    const diff = (x[i] || 0) - (y[i] || 0);
    if (diff) return diff > 0;
  }
  return false;
}

function selectUpdate(releases, installed) {
  let best = null;
  for (const release of releases) {
    const tag = release.tag_name;
    const match = /^(?:chromium-)?v(\d+(?:\.\d+){0,3})$/.exec(tag);
    if (!match || release.draft || release.prerelease || !newer(match[1], best?.version || installed)) continue;
    if (!release.assets?.some(a => a.name === ZIP && a.state === "uploaded" && a.size > 0)) continue;
    const root = "https://github.com/" + REPO + "/releases/";
    best = { version: match[1], url: root + "download/" + tag + "/" + ZIP,
      page: root + "tag/" + tag, notes: (release.body || "").trim().slice(0, 1500) };
  }
  return best;
}

if (typeof module !== "undefined") module.exports = { newer, selectUpdate };
else {
  let pending;
  async function check(force) {
    const installed = chrome.runtime.getManifest().version;
    let { releaseCheck: state } = await chrome.storage.local.get("releaseCheck");
    if (state?.installed !== installed) state = null;
    const age = Date.now() - (state?.time || 0);
    if (force || !state || age < 0 || age >= DAY) {
      try {
        const response = await fetch("https://api.github.com/repos/" + REPO + "/releases?per_page=30", {
          credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
          signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) throw new Error("GitHub " + response.status);
        state = { installed, time: Date.now(), update: selectUpdate(await response.json(), installed) };
      } catch {
        state = { installed, time: Date.now(), error: true, update: state?.update || null };
      }
      await chrome.storage.local.set({ releaseCheck: state });
    }
    await chrome.action.setBadgeBackgroundColor({ color: "#C82832" });
    await chrome.action.setBadgeText({ text: state.update ? "!" : "" });
    await chrome.alarms.create(ALARM, { when: state.time + DAY, periodInMinutes: 1440 });
    return state;
  }
  function refresh(force = false) {
    return pending ||= check(force).finally(() => { pending = null; });
  }
  chrome.runtime.onInstalled.addListener(() => refresh());
  chrome.runtime.onStartup.addListener(() => refresh());
  chrome.alarms.onAlarm.addListener(a => { if (a.name === ALARM) refresh(); });
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg?.type !== "pgas-update" || sender.url !== chrome.runtime.getURL("popup.html")) return;
    refresh(msg.force === true).then(reply, () => reply({ error: true }));
    return true;
  });
}
