// Расширение «Баллы ПГАС СФУ»: работает на странице https://i.sfu-kras.ru/sfu/achievement/list/
// Собирает достижения под вашей сессией, считает баллы и возвращает текст отчёта в popup.

const PGAS = (() => {
  const MIN_POINTS = 0.5;
  const COEFFS = [1, 0.5, 0.25]; // текущий, прошлый, позапрошлый семестр

  // ------------------------------------------------------------ разбаловка
  const PUBLIC = {
    "Россия":            { призёр: 10, руководитель: null, организатор: 8, волонтер: 6, участник: 2 },
    "Федеральный округ": { призёр: 9,  руководитель: null, организатор: 7, волонтер: 5, участник: 1 },
    "Город, регион":     { призёр: 7,  руководитель: 6,    организатор: 5, волонтер: 4, участник: 0 },
    "Университет":       { призёр: 5,  руководитель: 5,    организатор: 4, волонтер: 3, участник: 0 },
    "Институт":          { призёр: 2,  руководитель: 4,    организатор: 3, волонтер: 2, участник: 0 },
    "Повторяющееся":     { призёр: 0,  руководитель: 0,    организатор: 2, волонтер: 1, участник: 0 },
  };
  const PUBLICATIONS = { scopus: 10, "вак": 10, "ринц": 10, "монография": 5 };
  // 1, 2, 3 место, лауреат, очное участие, заочное
  const SCIENCE_EVENTS = {
    "Scopus":        [15, 14, 13, 10, 10, 0],
    "Международный": [15, 14, 13, 8, 4, 0],
    "Всероссийский": [9, 8, 7, 5, 2, 0],
    "Ведомственный": [8, 7, 6, 4, 1, 0],
    "Региональный":  [7, 6, 5, 3, 1, 0],
    "Повторяющееся": [6, 5, 4, 2, 1, 0],
  };
  // [профильный 1,2,3,лауреат], [предметный 1,2,3,лауреат]
  const STUDY = {
    "Международный|финал":     [[20, 18, 16, 14], [10, 9, 8, 7]],
    "Международный|полуфинал": [[13, 12, 11, 10], [7, 6, 5, 5]],
    "Всероссийский|финал":     [[16, 14, 12, 10], [8, 7, 6, 5]],
    "Всероссийский|полуфинал": [[10, 9, 8, 6], [6, 5, 4, 3]],
    "Ведомственный|":          [[12, 10, 8, 6], [6, 5, 4, 3]],
    "Региональный|":           [[8, 6, 4, 3], [4, 3, 2, 1]],
  };
  const LABELS = { public: "Общественная", science: "Научная", study: "Учебная", other: "Прочее" };

  // ------------------------------------------------------------ семестры
  // Осень: сен-янв, весна: фев-авг.
  const semIndex = (y, m) => (m >= 9 ? y : y - 1) * 2 + (m >= 2 && m <= 8 ? 1 : 0);
  const semName = (idx) => {
    const y = Math.floor(idx / 2);
    return `${idx % 2 ? "весна" : "осень"} ${y}/${y + 1}`;
  };
  const isoParts = (iso) => iso.split("-").map(Number);
  const decay = (age) => (age >= 0 && age < COEFFS.length ? COEFFS[age] : 0);
  const fmt = (n) => String(Math.round(n * 100) / 100).replace(".", ",");

  // ------------------------------------------------------------ базовые баллы
  const placeNo = (t) => { const m = /\d+/.exec(t || ""); return m ? +m[0] : null; };
  const starts = (text, key) => (text || "").toLowerCase().startsWith(key.toLowerCase().slice(0, 6));

  function basePoints(a) {
    try {
      if (a.section === "public") {
        const lvl = Object.keys(PUBLIC).find((k) => starts(a.level, k));
        const st = (a.status || "").toLowerCase();
        let role = ["призёр", "призер", "лауреат", "руководитель", "организатор", "волонтер", "участник"]
          .find((r) => st.startsWith(r.slice(0, 5)));
        if (role === "призер" || role === "лауреат") role = "призёр";
        const pts = PUBLIC[lvl][role];
        return pts == null ? [null, `${lvl}: роль «${role}» не предусмотрена`] : [pts, `${lvl} / ${role}`];
      }
      if (a.kind === "publication") {
        const key = Object.keys(PUBLICATIONS).find((k) => (a.index || "").toLowerCase().includes(k));
        return [PUBLICATIONS[key], `публикация (${a.index})`];
      }
      if (a.kind === "nir_award") {
        const lvl = Object.keys(SCIENCE_EVENTS).find((k) => starts(a.level, k));
        const row = SCIENCE_EVENTS[lvl];
        const p = placeNo(a.place);
        if (p >= 1 && p <= 3) return [row[p - 1], `${lvl}, ${p} место`];
        if ((a.place || "").toLowerCase().includes("лауреат")) return [row[3], `${lvl}, лауреат`];
        return [/заоч/i.test(a.form || "") ? row[5] : row[4], `${lvl}, участие`];
      }
      if (a.kind === "competition") {
        const lvl = ["Международный", "Всероссийский", "Ведомственный", "Региональный"]
          .find((k) => (a.level || "").startsWith(k));
        let stage = "";
        if (lvl === "Международный" || lvl === "Всероссийский")
          stage = /полуфинал/i.test(a.stage || "") ? "полуфинал" : "финал";
        const [prof, subj] = STUDY[`${lvl}|${stage}`];
        const row = /^проф/i.test(a.profile || "") ? prof : subj;
        const p = placeNo(a.place);
        return [row[p >= 1 && p <= 3 ? p - 1 : 3],
          `${lvl}${stage ? ", " + stage : ""}, ${a.profile}, ${a.place}`];
      }
    } catch (e) { /* не нашлось в разбаловке */ }
    return [null, "нет в разбаловке"];
  }

  // ------------------------------------------------------------ сбор с портала
  const MONTHS = { января: 1, февраля: 2, марта: 3, апреля: 4, мая: 5, июня: 6, июля: 7,
    августа: 8, сентября: 9, октября: 10, ноября: 11, декабря: 12 };
  function ruDate(t) {
    const m = /(\d{1,2})\s+([а-я]+)\s+(\d{4})/.exec((t || "").trim());
    return m && MONTHS[m[2]]
      ? `${m[3]}-${String(MONTHS[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
  }

  function parseItem(url, A) {
    const nx = (prefix) => { const i = A.findIndex((l) => l.startsWith(prefix)); return i >= 0 && A[i + 1] ? A[i + 1] : ""; };
    const cat = A[0] || "";
    const a = { id: url.replace(/\/$/, "").split("/").pop(), category: cat,
      name: nx("Название") || nx("Наименование"), date: ruDate(nx("Дата начала") || nx("Дата публикации")) };
    if (cat.startsWith("Мероприятия университета")) {
      const i = A.indexOf("Группа/категория мероприятия");
      Object.assign(a, { section: "public", level: A[i + 2], status: nx("Укажите статус") });
    } else if (cat.startsWith("Публикации в научных журналах")) {
      Object.assign(a, { section: "science", kind: "publication", index: nx("Журнал, индексируемый в") });
    } else if (cat.startsWith("Награды за результаты НИР")) {
      Object.assign(a, { section: "science", kind: "nir_award", level: nx("Уровень мероприятия:"),
        form: nx("Вид участия:"), place: nx("Результат (место)") });
    } else if (cat.startsWith("Учебная деятельность (победа")) {
      const i = A.findIndex((l) => l.startsWith("Профиль/Уровень"));
      Object.assign(a, { section: "study", kind: "competition", profile: A[i + 1],
        level: (A[i + 2] || "").replace(/^вид мероприятия\s+|\s+уровень$/g, ""),
        stage: nx("Этап проведения"), place: nx("Место") });
    } else if (/^Отч[её]т, дневник по практике/.test(cat)) {
      Object.assign(a, { section: "study", kind: "practice", date: ruDate(nx("Дата начала практики")) });
    } else {
      Object.assign(a, { section: "other", kind: "unknown" });
    }
    // У неверифицированных достижений на странице есть кнопка «Редактировать»
    a.verified = !A.includes("Редактировать");
    return a;
  }

  async function collect(onProgress) {
    const more = () => [...document.querySelectorAll("*")].find(
      (e) => e.children.length === 0 && /Показать еще/.test(e.textContent) && e.offsetParent);
    for (let i = 0; i < 50; i++) {
      const b = more();
      if (!b) break;
      b.click();
      await new Promise((r) => setTimeout(r, 1500));
    }
    const links = [...new Set([...document.querySelectorAll("a")]
      .filter((a) => /list\/\d+\/\d{6,}\/$/.test(a.href)).map((a) => a.href))];
    const items = [];
    for (let n = 0; n < links.length; n++) {
      onProgress && onProgress(n + 1, links.length);
      let t = await (await fetch(links[n], { credentials: "include" })).text();
      t = t.replace(/<(script|style)[\s\S]*?<\/\1>/g, "")
        .replace(/<\/?(div|p|br|li|tr|td|th|dt|dd|h\d|span|label|b)\b[^>]*>/gi, "\n");
      const L = new DOMParser().parseFromString(t, "text/html").body.textContent
        .split("\n").map((s) => s.trim()).filter(Boolean);
      const i = L.indexOf("← К списку");
      const j = L.findIndex((l) => l.startsWith("Вопросы и предложения"));
      items.push(parseItem(links[n], L.slice(i + 1, j)));
    }
    const nameEl = document.querySelector("#user-name");
    return { fio: nameEl ? nameEl.textContent.trim() : "(ФИО не найдено)", items };
  }

  // ------------------------------------------------------------ расчёт и отчёт
  function report(fio, items, today, includeUnverified = true, overrides = {}) {
    const cur = semIndex(today.getFullYear(), today.getMonth() + 1);
    const totals = { public: 0, science: 0, study: 0, other: 0 };
    const rows = [], manual = [], skipped = [];
    for (const a of items) {
      if (!includeUnverified && !a.verified) { skipped.push(a); continue; }
      if (!a.date) { manual.push(a); continue; }
      const [y, m] = isoParts(a.date);
      const k = decay(cur - semIndex(y, m));
      let [base, why] = a.id in overrides ? [overrides[a.id], "баллы заданы вручную"] : basePoints(a);
      if (base == null) { manual.push(a); continue; }
      let final = base * k;
      if (final < MIN_POINTS) final = 0;
      totals[a.section] += final;
      rows.push({ a, base, k, final, why, sem: semName(semIndex(y, m)) });
    }
    rows.sort((x, y) => x.a.section.localeCompare(y.a.section) || y.final - x.final || x.a.date.localeCompare(y.a.date));

    const dd = (d) => `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
    const out = [`ФИО: ${fio}`, `Дата расчёта: ${dd(today)}, текущий семестр: ${semName(cur)}`,
      `Неверифицированные достижения: ${includeUnverified ? "учитываются" : "не учитываются"}`, ""];
    for (const s of Object.keys(LABELS)) if (s !== "other" || totals[s]) out.push(`${LABELS[s]} - ${fmt(totals[s])}`);
    out.push(`ИТОГО - ${fmt(Object.values(totals).reduce((x, y) => x + y, 0))}`, "", "Подробно:");
    for (const s of Object.keys(LABELS)) {
      const sub = rows.filter((r) => r.a.section === s);
      if (!sub.length) continue;
      out.push("", LABELS[s]);
      for (const r of sub)
        out.push(`  ${fmt(r.final).padStart(5)} = ${fmt(r.base)} x ${fmt(r.k)} | ${r.a.date} ${r.sem} | ${r.a.name.slice(0, 60)} [${r.why}]${r.final ? "" : " (не засчитывается)"}${r.a.verified ? "" : " (не верифицировано)"}`);
    }
    if (manual.length) {
      out.push("", "Не удалось оценить автоматически (учтены как 0):");
      for (const a of manual) out.push(`  - ${a.name.slice(0, 80)} (${a.category}, id ${a.id})`);
    }
    if (skipped.length) {
      out.push("", "Не учтены (не верифицированы):");
      for (const a of skipped) out.push(`  - ${a.name.slice(0, 80)} (${a.category}, id ${a.id})`);
    }
    return { text: out.join("\n") + "\n", totals };
  }

  return { collect, report };
})();

const api = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
let cache = null; // собранные данные: при смене галочки заново читать портал не нужно
if (api && api.runtime && api.runtime.onMessage) {
  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === "pgas-calc") {
      const today = msg.today ? new Date(msg.today + "T12:00:00") : new Date();
      const tell = (n, total) => { try { Promise.resolve(api.runtime.sendMessage({ type: "pgas-progress", n, total })).catch(() => {}); } catch (e) {} };
      const incl = msg.includeUnverified !== false;
      (msg.refresh || !cache ? PGAS.collect(tell).then((d) => (cache = d)) : Promise.resolve(cache))
        .then(({ fio, items }) => sendResponse({ ok: true, ...PGAS.report(fio, items, today, incl), count: items.length,
          unverified: items.filter((a) => !a.verified).length }))
        .catch((e) => sendResponse({ ok: false, error: String(e) }));
      return true; // ответ придёт асинхронно
    }
  });
}

if (typeof module !== "undefined") module.exports = PGAS;
