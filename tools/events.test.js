const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseItem, report } = require("../content.js");

const personal = "Проведение (обеспечение проведения) мероприятий";
const university = "Мероприятия университета и общественных объединений";
function event(category, fields) {
  return parseItem("/123456/", [category, "Название мероприятия", "Матч ВХЛ «Сокол» - «Рубин»",
    "Дата мероприятия", "10 октября 2026", ...fields]);
}
const calculate = (item, include = false, date = new Date(2026, 11, 1)) =>
  report("Тест", [item], date, include);

for (const category of [personal, university]) {
  test(category + " — общее поле группы и уровня", () => {
    const item = event(category, ["Группа/категория мероприятия",
      "Проведение (обеспечение проведения) мероприятий, организуемые университетом самостоятельно",
      "Университет (количество участников из 5 и более институтов)", "Количество участников", "3000",
      "Укажите статус участников мероприятия", "Организатор", "Отправить на отмену верификации"]);
    assert.equal(calculate(item).totals.public, 4);
    assert.equal(calculate(item, false, new Date(2027, 4, 1)).totals.public, 2);
    assert.match(calculate(item).text, /табл\. 6/);
  });
}

test("Разбитое название спортивной группы и статус верификации", () => {
  const item = event(personal, ["Группа/категория мероприятия:", "Проведение (обеспечение проведения)",
    "спортивных", "мероприятий сторонних организаций", "Всероссийский", "Статус:", "Волонтёр", "Редактировать"]);
  assert.equal(calculate(item).totals.public, 0);
  assert.equal(calculate(item, true).totals.public, 3);
  assert.match(calculate(item, true).text, /табл\. 7/);
});

test("Уровень отдельным полем", () => {
  const item = event(personal, ["Группа/категория", "Мероприятия с участием университета",
    "Уровень мероприятия", "Город", "Статус участника", "Организатор"]);
  assert.equal(calculate(item).totals.public, 4);
});

test("Не угадываем группу и уровень по названию", () => {
  const item = event(personal, ["Статус", "Организатор"]);
  assert.equal(calculate(item).totals.public, 0);
  assert.match(calculate(item).text, /не найдены данные мероприятия: группа, уровень/);
});
