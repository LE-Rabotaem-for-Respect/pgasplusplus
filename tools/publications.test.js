const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseItem, report } = require("../content.js");

for (const name of ["Проспект Свободный — 2026", "Другая конференция"]) {
  for (const [index, points] of [["РИНЦ", 0], ["---", 0], ["Scopus", 10], ["Web of Science Core Collection", 10]]) {
    test(name + " / " + index, () => {
      const item = parseItem("/1/", [
        "Публикации в сборниках научных мероприятий", "Название публикации", "Доклад",
        "Название сборника", name, "Дата публикации", "10 августа 2026",
        "Сборник, индексируемый в:", index, "Квартиль в Scopus", "---"
      ]);
      for (const [date, k] of [["2026-12-16", 1], ["2027-03-16", 0.5]]) {
        const r = report("Тест", [item], new Date(date + "T12:00:00"));
        assert.equal(r.totals.science, points * k);
        assert.match(r.text, /Доклад \[.*сборник/);
      }
    });
  }
}
