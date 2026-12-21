const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseItem, report, basePoints } = require("../content.js");
const today = new Date(2026, 8, 1);
const calc = (...items) => report("Тест", items, today);
let seq = 0;
const card = (cat, ...fields) => parseItem("/" + (++seq) + "/", [
  cat, "Название мероприятия", "Олимпиада", "Дата мероприятия", "1 июня 2026", ...fields
]);
const points = a => basePoints(a)[0];
const journal = card("Публикации в научных журналах", "Журнал, индексируемый в:", "ВАК");

test("П. 1.8 — полгода, год и будущие записи", () => {
  for (const [date, want] of [["2025-08-31", 0], ["2025-09-01", 5], ["2026-02-28", 5],
    ["2026-03-01", 10], ["2026-09-01", 10], ["2026-09-02", 0]]) {
    assert.equal(calc({ ...journal, date }).totals.science, want);
  }
  assert.equal(report("", [{ ...journal, date: "2024-02-29" }], new Date(2024, 7, 31)).totals.science, 10);
});
test("П. 7.7 — ГТО без понижения, только на дату расчёта", () => {
  const gto = card("Золотой знак ГТО");
  assert.equal(calc({ ...gto, date: "2024-03-01" }).totals.sport, 2);
  assert.equal(calc({ ...gto, date: "2026-09-02" }).totals.sport, 0);
  assert.equal(calc({ ...gto, currentAge: false }).totals.sport, 0);
});
test("П. 3.1 — оценки только при вводе обоих параметров", () => {
  assert.equal(calc().totals.study, 0);
  assert.ok(Math.abs(report("", [], today, false, { n: 4, d: 4.75 }).totals.study - 3.8) < 1e-10);
});
const study = (stage, place = "1 место") => card("Учебная деятельность (победа)",
  "Профиль", "Профильный", "Всероссийский", "Этап проведения мероприятия", stage, "Место", place);
test("Табл. 1 — 4 место, городской уровень и лауреат", () => {
  assert.equal(points(study("Финал", "4 место")), 0);
  assert.equal(points(study("Финал", "Лауреат")), 10);
  assert.equal(points({ ...study("Финал"), level: "Муниципальный" }), 0);
});
test("П. 3.3.5 — лучший этап независимо от порядка, разные ID сохраняются", () => {
  const x = study("Полуфинал"), y = study("Финал");
  assert.equal(calc(x, y).totals.study, 16);
  assert.equal(calc(y, x).totals.study, 16);
  assert.equal(calc({ ...x, eventId: "1" }, { ...y, eventId: "2" }).totals.study, 26);
  assert.equal(calc(x, { ...y, verified: false }).totals.study, 10);
  assert.equal(calc(x, { ...y, date: "2026-01-01" }).totals.study, 10);
});
test("Табл. 3 — международное участие и доклад, лучший научный этап", () => {
  const a = card("Награды за результаты НИР", "Уровень мероприятия", "Всероссийский (в т.ч. с международным участием)",
    "Результат (место)", "1 место", "Вид участия", "Очное", "Этап", "Финал");
  assert.equal(points(a), 9);
  assert.equal(points({ ...a, place: "Участник", talk: false }), 0);
  assert.equal(calc(a, { ...a, id: "b", stage: "Полуфинал", place: "2 место" }).totals.science, 9);
});
test("Табл. 4–5 — дата включения и WoS", () => {
  assert.equal(points({ ...journal, index: "Web of Science" }), 20);
  assert.equal(points({ rule: "sci_proc", index: "Web of Science" }), 10);
  const a = card("Участие в научно-исследовательских работах", "Дата включения в коллектив исполнителей", "01.12.2025");
  assert.equal(calc(a).totals.science, 7.5);
});
test("П. 5.3 — одна деятельность в разных формах, одинаковые названия без ID", () => {
  const a = card("Разработка сайта"), b = card("Осуществление верстки");
  assert.equal(calc(a, b).totals.public, 13);
  assert.match(calc(a, b).text, /возможный повтор/);
  assert.equal(calc({ ...a, activityId: "7" }, { ...b, activityId: "7" }).totals.public, 9);
  assert.equal(calc(a, a).totals.public, 9);
});
test("Табл. 6–7 — город, сторонняя организация и неподходящая роль", () => {
  const a = card("Проведение (обеспечение проведения) мероприятий", "Группа/категория",
    "Мероприятия сторонних организаций", "Город, регион", "Количество участников", "100", "Статус", "Волонтёр");
  assert.equal(points(a), 1);
  assert.equal(points({ ...a, government: false }), 0);
  assert.equal(points({ ...a, group: "Спортивные мероприятия сторонних организаций", status: "Призёр" }), null);
});
test("Табл. 9 — публикация вне официальных аккаунтов", () => {
  assert.equal(points(card("Создание видеороликов", "Статус", "Организатор", "Тип видеоролика",
    "Видеоролик, относящийся к деятельности института, но публикующийся вне официальных аккаунтов")), 2);
});
test("Табл. 10–11 — длительность и контекст", () => {
  assert.equal(points(card("Деятельность старосты", "Количество месяцев", "2")), 0);
  assert.equal(points(card("Деятельность по техническому сопровождению", "Дата начала деятельности", "1 марта 2026",
    "Дата окончания деятельности", "1 сентября 2026")), 10);
  const role = { rule: "pub_role", text: "Руководитель информационного направления" };
  assert.equal(points({ ...role, context: "В Волонтерском центре" }), 7);
  assert.equal(points({ ...role, context: "По информационному обеспечению" }), 5);
  assert.equal(points(role), null);
});
test("Табл. 12 — отбор не прерывает отчёт", () => {
  const a = card("Мероприятия в культурно-творческой деятельности", "Вид участия", "Очное", "Региональный",
    "Этап проведения мероприятия", "Отборочный", "Итог", "1 место");
  const r = calc(a, journal);
  assert.equal(r.totals.science, 10);
  assert.match(r.text, /этап не предусмотрен/);
});
test("Табл. 13 — стаж и роль", () => {
  for (const [role, tenure, expected] of [["Лидер", "", 10], ["Участник", "11 месяцев", 2],
    ["Участник", "1 год", 4], ["Участник", "2 года", 4], ["Участник", "2 года 1 месяц", 8]]) {
    assert.equal(points(card("Участие в творческих коллективах", "Роль", role, "Стаж", tenure)), expected);
  }
});
test("Табл. 14 — юниоры, минимум участников и дробные баллы", () => {
  const a = card("Участие в спортивном соревновании", "Уровень соревнований", "Первенство мира среди юниоров",
    "Результат", "1 место");
  assert.equal(points(a), 12);
  assert.equal(points({ ...a, level: "Чемпионат России среди юниоров" }), 8);
  const b = { ...a, place: "Участник", level: "Кубок города Красноярска" };
  assert.equal(points({ ...b, participants: 5 }), 0);
  assert.equal(calc({ ...b, participants: 6, date: "2025-12-01" }).totals.sport, 0.05);
});
test("П. 7.3 — один ранг и вид спорта или совпадение даты и места", () => {
  const a = card("Участие в спортивном соревновании", "Уровень соревнований", "Чемпионат России",
    "Результат", "1 место", "Место проведения", "Зал 1", "Вид спорта", "Бокс");
  const b = { ...a, id: "b", place: "2 место", date: "2026-07-01" };
  assert.equal(calc(a, b).totals.sport, 9);
  assert.equal(calc(a, { ...b, sport: "Борьба", date: a.date }).totals.sport, 9);
  assert.equal(calc(a, { ...b, sport: "Борьба" }).totals.sport, 16);
});
