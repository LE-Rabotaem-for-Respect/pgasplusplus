const api = typeof browser !== "undefined" ? browser : chrome;
const $ = (id) => document.getElementById(id);
const LIST_URL = "https://i.sfu-kras.ru/sfu/achievement/list/";
let lastText = "";

api.runtime.onMessage.addListener((m) => {
  if (m && m.type === "pgas-progress") $("status").textContent = `Читаю достижения: ${m.n} из ${m.total}…`;
});

const whenMode = () => document.querySelector('input[name="when"]:checked').value;
const whenDate = () => (whenMode() === "date" && $("date").value) || null; // null = сегодня

async function run(refresh) {
  if (whenMode() === "date" && !$("date").value) {
    $("status").textContent = "Выберите дату.";
    return;
  }
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (!tab || !(tab.url || "").startsWith(LIST_URL)) {
    $("status").innerHTML = `Откройте страницу <a href="${LIST_URL}" target="_blank">${LIST_URL}</a>, войдите в аккаунт и нажмите снова.`;
    return;
  }
  $("go").disabled = true;
  $("status").textContent = "Собираю достижения… Не закрывайте это окно.";
  try {
    const r = await api.tabs.sendMessage(tab.id, { type: "pgas-calc", today: whenDate(),
      includeUnverified: $("unv").checked, refresh });
    if (!r || !r.ok) throw new Error(r ? r.error : "нет ответа");
    lastText = r.text;
    $("status").textContent = `Готово, достижений: ${r.count}, из них неверифицированных: ${r.unverified}.`;
    const f = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
    const names = r.labels || { study: "Учебная", science: "Научная", public: "Общественная",
      culture: "Культурно-творческая", sport: "Спортивная" };
    $("tiles").innerHTML = Object.entries(names)
      .map(([k, n]) => `<div class="tile"><b>${f(r.totals[k])}</b><span>${n}</span></div>`).join("");
    $("totals").classList.add("on");
    $("full").textContent = r.text;
    $("det").hidden = false;
    $("save").disabled = false;
  } catch (e) {
    $("status").textContent = "Ошибка: " + e.message + ". Обновите страницу достижений (F5) и повторите.";
  }
  $("go").disabled = false;
}

$("go").onclick = () => run(true);
// Смена галочки или даты: пересчитать по уже собранным данным, без повторного чтения портала
$("unv").onchange = () => { if (lastText) run(false); };
$("date").onchange = () => { if (lastText) run(false); };
document.querySelectorAll('input[name="when"]').forEach((r) => {
  r.onchange = () => {
    $("date").disabled = whenMode() !== "date";
    if (whenMode() === "date" && !$("date").value) $("date").value = new Date().toISOString().slice(0, 10);
    if (lastText) run(false);
  };
});

$("save").onclick = () => {
  const url = URL.createObjectURL(new Blob(["﻿" + lastText], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "pgas_result.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
