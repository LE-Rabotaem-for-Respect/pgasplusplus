const updateButton = document.getElementById("check-update");
const updatePanel = document.getElementById("update-panel");
const updateStatus = document.getElementById("update-status");
updateButton.textContent = "v" + chrome.runtime.getManifest().version;

async function showUpdate(force) {
  updateButton.disabled = true;
  if (force) updateStatus.textContent = "Проверяем обновления…";
  try {
    const { error, update } = await chrome.runtime.sendMessage({ type: "pgas-update", force });
    updateStatus.textContent = error ? "Проверка не удалась. Нажмите на версию для повтора." :
      force && !update ? "Установлена последняя версия." : "";
    updatePanel.hidden = !update;
    if (update) {
      document.getElementById("new-version").textContent = "Доступна версия " + update.version;
      document.getElementById("download-update").href = update.url;
      document.getElementById("release-page").href = update.page;
      document.getElementById("release-notes").textContent = update.notes;
    }
  } catch {
    updateStatus.textContent = "Чтобы повторить проверку, откройте расширение заново.";
  } finally {
    updateButton.disabled = false;
  }
}
updateButton.onclick = () => showUpdate(true);
showUpdate(false);
