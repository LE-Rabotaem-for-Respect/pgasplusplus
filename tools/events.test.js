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

test("Личная карточка без количества участников — статус волонтёра, таблица 6, группа 3", () => {
  const item = parseItem("/123456/", [personal,
    "Название мероприятия", "Всероссийский фестиваль «Студенческая весна»",
    "Дата начала мероприятия", "24 июня 2026",
    "Дата окончания мероприятия", "29 июня 2026",
    "Группа/категория мероприятия",
    "Общественно значимая деятельность социального, культурного, правозащитного, общественно полезного характера, проводимая сторонними организациями в области молодежной политики региона/округа/страны",
    "Россия", "Укажите ваш статус в данном мероприятии", "Волонтер (участие в проведении мероприятия)",
    "Результат", "Благодарственное письмо", "Описание деятельности", "Волонтёр логистики"]);
  assert.equal(item.level, "Россия");
  assert.equal(item.status, "Волонтер (участие в проведении мероприятия)");
  assert.equal(item.date, "2026-06-24");
  const full = calculate(item, false, new Date(2026, 11, 24));
  assert.equal(full.totals.public, 3);
  assert.match(full.text, /п\. 5\.10/);
  assert.equal(calculate({ ...item, government: false }).totals.public, 0);
  assert.match(full.text, /табл\. 6, гр\. 3: Россия \/ волонтёр/);
  assert.equal(calculate(item, false, new Date(2026, 11, 25)).totals.public, 1.5);
  assert.equal(calculate(item, false, new Date(2027, 5, 25)).totals.public, 0);
});

test("Личное спортивное мероприятие — статус организатора и неразрывные пробелы", () => {
  const item = event(personal, ["Группа/категория мероприятия", "Проведение спортивных мероприятий сторонними организациями",
    "Всероссийский", "Укажите\u00a0Ваш статус в данном мероприятии:", "Организатор", "Результат", "Благодарность"]);
  assert.equal(calculate(item).totals.public, 4);
  assert.match(calculate(item).text, /табл\. 7/);
});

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
