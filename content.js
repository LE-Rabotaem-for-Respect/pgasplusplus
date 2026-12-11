// Расширение «Баллы ПГАС СФУ»: работает на странице https://i.sfu-kras.ru/sfu/achievement/list/
// Собирает достижения под вашей сессией, считает баллы и возвращает текст отчёта в popup.
// Баллы — по «Алгоритму составления рейтинга студентов для назначения ПГАС»
// (приложение 1 к приказу СФУ № 785 от 18.05.2026). Номера таблиц в комментариях — оттуда.

const PGAS = (() => {
  // ------------------------------------------------------------ давность (п. 1.8 алгоритма)
  // Отсчёт от даты расчёта (заявочной кампании):
  //   получено за последние 6 месяцев  — ×1;
  //   раньше, но в пределах года       — ×0,5 (баллы даются за достижения «в течение года»);
  //   старше года                      — не учитывается.
  const RECENT_MONTHS = 6;
  const MAX_MONTHS = 12;

  const LABELS = { study: "Учебная", science: "Научная", public: "Общественная",
    culture: "Культурно-творческая", sport: "Спортивная" };

  // ------------------------------------------------------------ 3. Учебная
  // Таблица 1: [профильный 1,2,3,лауреат], [предметный 1,2,3,лауреат]
  const T1 = {
    "Международный|финал":     [[20, 18, 16, 14], [10, 9, 8, 7]],
    "Международный|полуфинал": [[13, 12, 11, 10], [7.5, 6, 5.5, 5]],
    "Всероссийский|финал":     [[16, 14, 12, 10], [8, 7, 6, 5]],
    "Всероссийский|полуфинал": [[10, 9, 8, 7], [5, 4.5, 4, 3.5]],
    "Ведомственный|":          [[12, 10, 8, 6], [6, 5, 4, 3]],
    "Региональный|":           [[8, 6, 4, 2], [4, 3, 2, 1]],
  };
  // Таблица 2: «Я – профессионал»: [профильный, предметный]
  const T2 = [[/золот/, 20, 14], [/серебр/, 18, 12], [/бронз/, 16, 10], [/победител/, 12, 7], [/призер|призёр/, 8, 5]];

  // ------------------------------------------------------------ 4. Научная
  // Таблица 3: 1, 2, 3 место, лауреат, очное/онлайн участие, заочное участие
  const T3 = [
    [/scopus|web of science/i, "Международная конф. Scopus/WoS", [15, 14, 13, 10, 10, 0]],
    [/междунар/i,               "Международный",                  [15, 14, 13, 8, 4, 0]],
    [/всеросс/i,                "Всероссийский",                  [9, 8, 7, 5, 2, 0]],
    [/ведомств/i,               "Ведомственный",                  [8, 7, 6, 4, 1, 0]],
    [/регион|межрегион|окруж/i, "Региональный",                   [7, 6, 5, 3, 1, 0]],
    [/внутривуз|институт|город/i, "Внутривузовский",              [6, 5, 4, 2, 1, 0]],
  ];

  // ------------------------------------------------------------ 5. Общественная
  // Таблица 6. Столбцы: призёр/лауреат, руководитель всего мероприятия, организатор, волонтёр, участник
  const T6 = {
    1: { "Россия": [10, null, 8, 6, 2], "Федеральный округ": [9, null, 7, 5, 1], "Город, регион": [7, 6, 5, 4, 0],
         "Университет": [5, 5, 4, 3, 0], "Институт": [2, 4, 3, 2, 0], "Повторяющееся": [0, 0, 2, 1, 0] },
    2: { "Россия": [12, null, 6, 5, 3], "Федеральный округ": [10, null, 5, 4, 2], "Город, регион": [8, 5, 4, 3, 0],
         "Университет": [5, 4, 3, 2, 0], "Институт": [1, 3, 2, 1, 0], "Повторяющееся": [0, 0, 1, 0.5, 0] },
    3: { "Россия": [8, null, 4, 3, 2], "Федеральный округ": [7, null, 4, 2, 1], "Город, регион": [6, 4, 3, 1, 0],
         "Университет": [0, 3, 2, 0.5, 0], "Институт": [0, 2, 1, 0.5, 0], "Повторяющееся": [0, 0, 0.5, 0, 0] },
  };
  const T6_GROUP = { 1: "организуемые университетом", 2: "с участием университета", 3: "сторонних организаций" };
  // Таблица 7 (спортивные мероприятия). Столбцы: международный, всероссийский, ФО, город/регион, университет, институт
  const T7 = {
    1: { руководитель: [null, null, null, null, 5, 4], организатор: [9, 7, 6, 5, 4, 3], волонтер: [6, 5, 4.5, 4, 3, 2] },
    2: { руководитель: [null, null, null, null, 4, 3], организатор: [7, 5, 4.5, 4, 3, 2], волонтер: [6, 4, 3.5, 3, 2, 1] },
    3: { руководитель: [null, null, null, null, 3, 2], организатор: [6, 4, 3.5, 3, 2, 1], волонтер: [5, 3, 2, 1, 0.5, 0.5] },
  };
  const T7_LEVELS = ["международный", "всероссийский", "федеральный округ", "город/регион", "университет", "институт"];
  // Таблица 8 (по количеству материалов: [нижняя граница, балл])
  const T8_ACCOUNTS = [[2, 2], [4, 4], [8, 6], [13, 8], [17, 10], [22, 12], [26, 14], [31, 16], [36, 18]];
  const T8_SITE = [[2, 3], [3, 6], [5, 9], [7, 11], [9, 16]];
  const T8_PODCAST = [[2, 7], [5, 10], [9, 13], [13, 16], [17, 20]];
  const T8_SOCIAL = [[2, 2], [5, 4], [8, 5], [14, 7], [20, 9], [26, 11], [31, 13], [36, 15]];
  const T8_VISUAL = [[2, 1], [5, 2], [8, 3], [14, 4], [20, 5], [26, 6], [31, 7], [36, 8]];
  // Таблица 10, п. 7: руководитель молодёжного центра (по количеству мероприятий)
  const T10_MC = [[7, 17], [10, 25], [13, 30], [16, 35], [19, 40], [22, 45], [25, 50], [35, 55]];
  // Таблица 11: роли в общественных объединениях
  const T11 = [
    [/руководитель ссо/i, 7], [/санитарной тройки \(в общежитии с количеством комнат более/i, 7],
    [/член ссо|пожарн/i, 5], [/командир|комиссар/i, 7], [/кураторского отдела|старостата/i, 7],
    [/руководитель волонтерского центра/i, 5], [/медиахолдинг|медиапарк/i, 5],
    [/руководитель информационного направления/i, 5],
  ];
  // Таблицы 8 и 10: фиксированные баллы по категории достижения
  const FIXED_PUBLIC = [
    [/^Осуществление верстки/, 4, "вёрстка газеты/журнала"],
    [/^Разработка сайта/, 9, "разработка сайта"],
    [/^Деятельность в стипендиальной комиссии/, 5, "стипендиальная комиссия"],
    [/^Деятельность в юридической клинике/, 5, "юридическая клиника"],
    [/^Кураторская деятельность/, 8, "куратор 1 курса"],
    [/^Деятельность, направленная на преодоление последствий/, 10, "преодоление последствий ЧС"],
    [/^Деятельность старосты/, 5, "староста группы"],
    [/^Деятельность по техническому сопровождению/, 10, "техническое сопровождение"],
  ];

  // ------------------------------------------------------------ 6. Культурно-творческая
  // Таблица 12. Столбцы: Гран-при, 1, 2, 3, дипломант/призёр (спец. приз), участник
  const T12 = {
    "очное|Международный|финал": [18, 16, 14, 12, 10, 0], "очное|Международный|полуфинал": [9, 8, 7, 6, 5, 0],
    "очное|Всероссийский|финал": [14, 12, 10, 8, 6, 0],   "очное|Всероссийский|полуфинал": [7, 6, 5, 4, 3, 0],
    "очное|Региональный|финал":  [10, 8, 6, 4, 2, 0],     "очное|Региональный|полуфинал":  [5, 4, 3, 2, 4, 0],
    "онлайн|Международный|финал": [14, 12, 11, 10, 8, 0], "онлайн|Международный|полуфинал": [7, 6, 5.5, 5, 4, 0],
    "онлайн|Всероссийский|финал": [10, 8, 7, 6, 4, 0],    "онлайн|Всероссийский|полуфинал": [5, 4, 3.5, 3, 2, 0],
    "онлайн|Региональный|финал":  [8, 6, 5, 4, 2, 0],     "онлайн|Региональный|полуфинал":  [4, 3, 2.5, 2, 4, 0],
    "заочное|Международный|финал": [9, 8, 7, 6, 3, 0],   "заочное|Международный|полуфинал": [4.5, 4, 3.5, 3, 1.5, 0],
    "заочное|Всероссийский|финал": [6, 5, 4, 3, 2, 0],   "заочное|Всероссийский|полуфинал": [3, 2.5, 2, 1.5, 1, 0],
    "заочное|Региональный|финал":  [4, 3, 2, 1, 0, 0],   "заочное|Региональный|полуфинал":  [2, 1.5, 1, 0.5, 0, 0],
  };
  // Таблица 13, п. 1: систематическое участие (по количеству мероприятий)
  const T13_SYS = [[0, 0], [6, 2], [12, 4], [18, 6], [23, 8], [28, 10], [33, 12], [38, 14], [43, 16]];

  // ------------------------------------------------------------ 7. Спортивная
  // Таблица 14: [проверка уровня, 1, 2, 3 место, участник]. Порядок важен: от частного к общему.
  const J = "(среди студентов|юниор)";
  const T14 = [
    [/^олимпийские игры/i, [50, 40, 30, 10]],
    [/чемпионат\S* мира .*не олимпийским/i, [20, 15, 10, 5]],
    [/чемпионат\S* мира .*олимпийским/i, [30, 20, 10, 6]],
    [/^всемирная универсиада/i, [15, 12, 10, 4]],
    [new RegExp(`^первенство мира ${J}`, "i"), [12, 10, 8, 1]],
    [new RegExp(`^кубок мира.*${J}`, "i"), [12, 10, 8, 1]],
    [/^первенство мира|^кубок мира/i, [20, 18, 15, 4]],
    [new RegExp(`^этап кубка мира.*${J}`, "i"), [9, 7, 6, 0.9]],
    [/^этап кубка мира/i, [10, 8, 7, 1]],
    [new RegExp(`^чемпионат европы ${J}|EUSA`, "i"), [10, 8, 7, 1]],
    [/^чемпионат европы/i, [12, 10, 8, 1]],
    [new RegExp(`^(первенство|кубок) европы.*${J}`, "i"), [9, 7, 6, 0.9]],
    [/^первенство европы|^кубок европы/i, [10, 8, 7, 1]],
    [new RegExp(`^этап кубка европы.*${J}`, "i"), [8, 6, 5, 0.8]],
    [/^этап кубка европы/i, [9, 7, 6, 0.9]],
    [new RegExp(`^чемпионат россии ${J}`, "i"), [8, 6, 5, 0.8]],
    [/^чемпионат россии/i, [9, 7, 6, 0.9]],
    [new RegExp(`^первенство россии ${J}`, "i"), [7, 5, 4, 0.5]],
    [/^первенство россии|^финал всероссийской универсиады|всероссийская (зимняя|летняя)/i, [8, 6, 5, 0.8]],
    [new RegExp(`^этап кубка россии.*${J}`, "i"), [6, 4, 3, 0.4]],
    [/^этап кубка россии/i, [8, 6, 5, 0.8]],
    [new RegExp(`^кубок россии.*${J}|^всероссийские соревнования среди студентов`, "i"), [7, 5, 4, 0.5]],
    [new RegExp(`^(чемпионат|первенство) (сфо|сибирского федерального округа).*${J}`, "i"), [4, 2.5, 1.5, 0.2]],
    [/^(чемпионат|первенство) (сфо|сибирского федерального округа)/i, [5, 3, 2, 0.2]],
    [/^кубок (сибирского федерального округа|красноярского края)|^краевые соревнования по фиджитал/i, [1, 0.5, 0.2, 0.1]],
    [new RegExp(`^(чемпионат|первенство) (красноярского края|республики хакасия).*${J}`, "i"), [2, 1, 0.5, 0.1]],
    [/^региональный этап асск|^дополнительный \(региональный\) этап асск/i, [2, 1, 0.5, 0.1]],
    [/^краевая универсиада|^региональный этап всероссийских|^асб дивизион|^(чемпионат|первенство) (красноярского края|республики хакасия)|^фестиваль массового студенческого спорта|фиджитал спорт/i, [3, 2, 1, 0.2]],
    [/^(чемпионат|первенство) (города )?(красноярска|абакана|лесосибирска)|^кубок города красноярска/i, [0.1, 0.1, 0.1, 0.1]],
    [/^спартакиада|^чемпионат сфу|^основной \(внутривузовский\) этап асск|^фиджитал соревнования/i, [0.7, 0.7, 0.7, 0.7]],
  ];
  // Таблица 15: спортивные звания
  const T15 = [[/заслуженный мастер спорта/i, 4], [/международного класса/i, 3], [/мастер спорта/i, 2]];

  // Категории, за которые алгоритм ПГАС баллов не даёт
  const NO_POINTS = /^(Отч[её]т, дневник по практике|Курсовые проекты|Эссе и рефераты|Прочие значимые работы|Учебная деятельность \(сертификаты МООК\)|Поданная заявка на грант|Повышение квалификации|Профессиональная переподготовка|Опыт \(стаж\)|Владение иностранными|Статус эксперта|Дополнительные профессиональные|Членство в диссертационных|Почетные звания|Награды$|Участие в выставках|Руководство|Выпускники|Дополнительные сведения|Ученое звание|Организация персональной|Подготовка|Научное консультирование|Аттестационный лист)/;

  // ------------------------------------------------------------ давность
  const isoParts = (iso) => iso.split("-").map(Number);
  const monthsBack = (today, n) => {   // та же дата n месяцев назад (31 марта − 1 мес. = 28/29 февраля)
    const d = new Date(today.getFullYear(), today.getMonth() - n, 1);
    d.setDate(Math.min(today.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return d;
  };
  const ageCoeff = (iso, today) => {
    const [y, m, dd] = isoParts(iso);
    const d = new Date(y, m - 1, dd);
    if (d >= monthsBack(today, RECENT_MONTHS)) return [1, "последние 6 мес."];
    if (d >= monthsBack(today, MAX_MONTHS)) return [0.5, "6–12 мес. назад"];
    return [0, "старше года"];
  };
  const fmt = (n) => String(Math.round(n * 100) / 100).replace(".", ",");

  // ------------------------------------------------------------ помощники
  const placeNo = (t) => { const m = /(\d+)\s*(-?е)?\s*мест/i.exec(t || "") || /^\s*(\d)\b/.exec(t || ""); return m ? +m[1] : null; };
  const lowerBound = (t) => { const m = /\d+/.exec(t || ""); return m ? +m[0] : null; };
  const byCount = (table, t) => {
    const n = lowerBound(t);
    if (n == null) return null;
    let pts = 0;
    for (const [lb, p] of table) if (n >= lb) pts = p;
    return pts;
  };
  const roleIdx = (s) => {
    s = (s || "").toLowerCase();
    if (/призёр|призер|лауреат/.test(s)) return 0;
    if (/руковод/.test(s)) return 1;
    if (/организ/.test(s)) return 2;
    if (/волонт/.test(s)) return 3;
    if (/участ/.test(s)) return 4;
    return null;
  };
  const ROLE_NAMES = ["призёр", "руководитель", "организатор", "волонтёр", "участник"];
  const publicLevel = (t) => {
    t = (t || "").toLowerCase();
    if (/повтор|онлайн|заочн/.test(t)) return "Повторяющееся";
    if (/федеральн/.test(t)) return "Федеральный округ";
    if (/росси/.test(t)) return "Россия";
    if (/город|регион/.test(t)) return "Город, регион";
    if (/университет/.test(t)) return "Университет";
    if (/институт|филиал/.test(t)) return "Институт";
    return null;
  };
  const sportLevel = (t) => {
    t = (t || "").toLowerCase();
    if (/междунар/.test(t)) return 0;
    if (/всеросс|росси/.test(t)) return 1;
    if (/федеральн/.test(t)) return 2;
    if (/город|регион/.test(t)) return 3;
    if (/университет/.test(t)) return 4;
    if (/институт|филиал/.test(t)) return 5;
    return null;
  };
  const groupNo = (t) => {
    t = (t || "").toLowerCase();
    if (/сторонн/.test(t)) return 3;
    if (/с участием/.test(t)) return 2;
    if (/самостоятельно|организуем/.test(t)) return 1;
    return null;
  };
  const stageOf = (t) => (/полуфинал/i.test(t || "") ? "полуфинал" : /отборочн/i.test(t || "") ? "отбор" : "финал");
  const studyLevel = (t) => ["Международный", "Всероссийский", "Ведомственный", "Региональный", "Внутривузовский"]
    .find((k) => (t || "").toLowerCase().includes(k.toLowerCase().slice(0, 7)));

  // Результат: [балл, пояснение]; балл null — нужна ручная оценка; nopoints — алгоритм баллов не даёт
  function basePoints(a) {
    const R = (p, why) => [p, why];
    const MANUAL = (why) => [null, why];
    switch (a.rule) {
      // ---------- учебная
      case "study_comp": {
        const lvl = studyLevel(a.level);
        if (!lvl) return MANUAL(`уровень «${a.level}» не распознан`);
        if (lvl === "Внутривузовский") return R(0, "внутривузовский/городской уровень (п. 3.3.11)");
        const stage = stageOf(a.stage);
        if (stage === "отбор") return R(0, "отборочный этап не учитывается");
        const p = placeNo(a.place);
        const laureate = /лауреат/i.test(a.place || "");
        if (!p && !laureate) return R(0, `${a.place || "участие"} — баллы только за 1–3 место и лауреата`);
        const key = `${lvl}|${lvl === "Международный" || lvl === "Всероссийский" ? stage : ""}`;
        const prof = /^проф/i.test(a.profile || "");
        const row = T1[key][prof ? 0 : 1];
        const pts = row[p >= 1 && p <= 3 ? p - 1 : 3];
        return R(pts, `табл. 1: ${lvl}${key.endsWith("|") ? "" : ", " + stage}, ${prof ? "профильный" : "предметный"}${a.profileGuessed ? " (по умолчанию)" : ""}, ${p ? p + " место" : "лауреат"}`);
      }
      case "study_yap": {
        const prof = /профильн/i.test(a.text);
        const r = T2.find(([re]) => re.test(a.text.toLowerCase()));
        if (!r) return MANUAL("не найден тип диплома «Я – профессионал»");
        return R(prof ? r[1] : r[2], `табл. 2: ${prof ? "профильный" : "предметный"}`);
      }
      // ---------- научная
      case "sci_nir": {
        const r = T3.find(([re]) => re.test(a.level || ""));
        if (!r) return MANUAL(`уровень «${a.level}» не распознан`);
        const row = r[2];
        const p = placeNo(a.place);
        if (p >= 1 && p <= 3) return R(row[p - 1], `табл. 3: ${r[1]}, ${p} место`);
        if (/лауреат|специальн/i.test(a.place || "")) return R(row[3], `табл. 3: ${r[1]}, лауреат`);
        return /заоч/i.test(a.form || "") ? R(row[5], `табл. 3: ${r[1]}, заочное участие`)
          : R(row[4], `табл. 3: ${r[1]}, очное/онлайн участие`);
      }
      case "sci_journal": {
        if (/scopus|web of science core/i.test(a.index)) return R(20, "табл. 5: журнал Scopus/WoS");
        if (/ВАК/i.test(a.index)) return R(10, "табл. 5: журнал ВАК");
        return R(0, `журнал ${a.index || "без индексации"} — баллы только за Scopus/WoS и ВАК`);
      }
      case "sci_proc":
        if (/(?:^|[^а-яёa-z])проспект[\s‑–—-]+свободный(?![а-яёa-z])/i.test(a.collection))
          return R(10, "исключение: сборник «Проспект Свободный» — как журнал ВАК");
        return /scopus|web of science core/i.test(a.index) ? R(10, "табл. 5: сборник Scopus/WoS")
          : R(0, `сборник ${a.index || "без индексации"} — баллы только за Scopus/WoS`);
      case "sci_book":
        return /монограф/i.test(a.kindText) ? R(5, "табл. 5: монография") : R(0, `${a.kindText || "публикация"} — баллы только за монографию`);
      case "sci_ip": {
        const t = (a.kindText || "").toLowerCase();
        if (/изобретен/.test(t)) return R(12, "табл. 4: патент на изобретение");
        if (/полезн/.test(t)) return R(6, "табл. 4: патент на полезную модель");
        if (/эвм|программ|баз|микросхем/.test(t)) return R(3, `табл. 4: свидетельство (${a.kindText})`);
        return MANUAL(`тип РИД «${a.kindText}» не распознан`);
      }
      case "sci_niokr":
        return R(15, "табл. 4: выполнение НИР/ОКР");
      // ---------- общественная
      case "pub_event": {
        const g = groupNo(a.group);
        const role = roleIdx(a.status);
        if (role == null) return MANUAL(`статус «${a.status}» не распознан`);
        if (/спортив/i.test(a.group)) {
          const li = sportLevel(a.level);
          const key = ["руководитель", "руководитель", "организатор", "волонтер", null][role];
          if (!g || li == null || !key) return MANUAL(`спортивное мероприятие: «${a.group} / ${a.level} / ${a.status}» не распознано`);
          const pts = T7[g][key][li];
          if (pts == null) return R(0, `табл. 7: роль «${key}» на уровне «${T7_LEVELS[li]}» не предусмотрена`);
          return R(pts, `табл. 7: спорт, ${T6_GROUP[g]}, ${T7_LEVELS[li]} / ${key}`);
        }
        const lvl = publicLevel(a.level);
        if (!g || !lvl) return MANUAL(`группа/уровень «${a.group} / ${a.level}» не распознаны`);
        const pts = T6[g][lvl][role];
        if (pts == null) return R(0, `табл. 6: роль «${ROLE_NAMES[role]}» на уровне «${lvl}» не предусмотрена`);
        return R(pts, `табл. 6, гр. ${g}: ${lvl} / ${ROLE_NAMES[role]}`);
      }
      case "pub_video": {
        const org = /организ/i.test(a.status);
        if (!org && !/волонт/i.test(a.status)) return MANUAL(`статус «${a.status}» не распознан`);
        const t = (a.kindText || "").toLowerCase();
        const row = /позиционир/.test(t) ? [4, 3, "позиционирующий"] : /не относящ/.test(t) ? [2, 1, "не относящийся к деятельности"]
          : /относящ/.test(t) ? [3, 2, "о деятельности объединения/института"] : null;
        if (!row) return MANUAL(`тип видеоролика «${a.kindText}» не распознан`);
        return R(org ? row[0] : row[1], `табл. 9: ${row[2]} / ${org ? "организатор" : "волонтёр"}`);
      }
      case "pub_media": {
        const org = /организ/i.test(a.status);
        const uni = /университет\)/i.test(a.group);
        return R(uni ? (org ? 4 : 3) : (org ? 3 : 2), `табл. 9.1: ${uni ? "уровень университета" : "уровень института"} / ${org ? "организатор" : "волонтёр"}`);
      }
      case "pub_count": {
        const pts = byCount(a.table, a.count);
        return pts == null ? MANUAL("не указано количество материалов") : R(pts, `${a.tableName}: ${a.count}`);
      }
      case "pub_infomat": {
        const t = (a.kindText || "").toLowerCase();
        if (/комикс/.test(t)) return R(2, "табл. 8: комикс");
        if (/лонгрид.*сфу/.test(t)) return R(4, "табл. 8: лонгрид для СФУ");
        if (/лонгрид/.test(t)) return R(2, "табл. 8: лонгрид для института/объединения");
        if (/иллюстрац/.test(t)) return R(1, "табл. 8: иллюстрация");
        return MANUAL(`тип материала «${a.kindText}» не распознан`);
      }
      case "pub_role": {
        const r = T11.find(([re]) => re.test(a.text));
        return r ? R(r[1], "табл. 11: роль в объединении") : MANUAL("роль в объединении не найдена в табл. 11");
      }
      case "fixed":
        return R(a.points, a.why);
      // ---------- культурно-творческая
      case "cult_award": {
        const form = /заочн/i.test(a.text) ? "заочное" : /онлайн/i.test(a.text) ? "онлайн" : "очное";
        const lvl = /междунар/i.test(a.text) ? "Международный" : /всеросс/i.test(a.text) ? "Всероссийский"
          : /регион|ведомств/i.test(a.text) ? "Региональный" : null;
        if (!lvl) return MANUAL("уровень мероприятия не распознан");
        const row = T12[`${form}|${lvl}|${stageOf(a.text)}`];
        const res = (a.result || "").toLowerCase();
        const i = /гран/.test(res) ? 0 : /дипломант|призер|призёр/.test(res) ? 4 : /участ/.test(res) ? 5 : placeNo(res);
        if (i == null) return MANUAL(`итог «${a.result}» не распознан`);
        return R(row[i], `табл. 12: ${form}, ${lvl}, ${stageOf(a.text)}, ${a.result}`);
      }
      case "cult_conduct": {
        const t = (a.level || "").toLowerCase();
        if (/университет/.test(t)) return R(2, "табл. 13: проведение культ.-творч. мероприятия, университет");
        if (/институт/.test(t)) return R(1, "табл. 13: проведение культ.-творч. мероприятия, институт");
        return MANUAL(`уровень «${a.level}» не распознан`);
      }
      // ---------- спортивная
      case "sport_comp": {
        const r = T14.find(([re]) => re.test(a.level || ""));
        if (!r) return MANUAL(`уровень соревнований «${a.level}» нет в табл. 14`);
        const p = placeNo(a.place);
        const pts = r[1][p >= 1 && p <= 3 ? p - 1 : 3];
        return R(pts, `табл. 14: ${a.level}, ${p ? p + " место" : "участник"}`);
      }
      case "sport_title": {
        const r = T15.find(([re]) => re.test(a.text));
        return r ? R(r[1], "табл. 15: спортивное звание") : MANUAL("звание не найдено в табл. 15");
      }
      case "nopoints":
        return [0, "алгоритм ПГАС за это баллов не даёт", "nopoints"];
    }
    return MANUAL("категория не знакома расширению");
  }

  // ------------------------------------------------------------ разбор страницы достижения
  const MONTHS = { января: 1, февраля: 2, марта: 3, апреля: 4, мая: 5, июня: 6, июля: 7,
    августа: 8, сентября: 9, октября: 10, ноября: 11, декабря: 12 };
  function ruDate(t) {
    const m = /(\d{1,2})\s+([а-я]+)\s+(\d{4})/.exec((t || "").trim());
    return m && MONTHS[m[2]]
      ? `${m[3]}-${String(MONTHS[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
  }

  // Подписи полей, на которых заканчивается многострочное значение
  const FIELD_STOP = /^(Ссылка|Публикация из|Наличие иностранцев|В публикации|Порядок аффилиации|Квартиль|Количество|Место проведения|Документ|Идентификатор|Дата|Организатор|Страна|Город|Этап проведения|География|Вид участия|Тип участия|Итог|Укажите|Число спикеров)/;

  function parseItem(url, A) {
    const at = (label) => A.findIndex((l) => l === label || l === label + ":" || l.replace(/:$/, "") === label);
    const val = (label) => { const i = at(label); return i >= 0 && A[i + 1] ? A[i + 1] : ""; };
    const nx = (prefix) => { const i = A.findIndex((l) => l.startsWith(prefix)); return i >= 0 && A[i + 1] ? A[i + 1] : ""; };
    const block = (prefix) => {   // все строки значения поля до следующей подписи
      const i = A.findIndex((l) => l.startsWith(prefix));
      if (i < 0) return "";
      const out = [];
      for (let k = i + 1; k < A.length && !FIELD_STOP.test(A[k]); k++) out.push(A[k]);
      return out.join(" | ");
    };
    const firstDate = (...labels) => { for (const l of labels) { const d = ruDate(nx(l)); if (d) return d; } return null; };

    const cat = A[0] || "";
    const a = { id: url.replace(/\/$/, "").split("/").pop(), category: cat,
      name: nx("Название") || nx("Наименование") || cat,
      date: firstDate("Дата окончания деятельности", "Дата окончания вашей деятельности", "Дата последней публикации",
        "Дата начала мероприятия", "Дата мероприятия", "Дата проведения", "Дата начала", "Дата публикации",
        "Дата выдачи охранного документа", "Дата выхода", "Дата приоритета", "Дата окончания работ", "Дата первой публикации"),
      // У неверифицированных достижений на странице есть кнопка «Редактировать»
      verified: !A.includes("Редактировать") };
    const set = (section, rule, extra = {}) => Object.assign(a, { section, rule }, extra);
    const fixed = FIXED_PUBLIC.find(([re]) => re.test(cat));

    // ---------- учебная
    if (cat.startsWith("Учебная деятельность (победа")) {
      const t = block("Профиль");
      set("study", "study_comp", { profile: /предметн/i.test(t) ? "Предметный" : "Профильный", level: t,
        stage: val("Этап проведения мероприятия"), place: val("Место") || t });
    } else if (cat.startsWith("Интеллектуальные конкурсы")) {
      // Поля «профильный/предметный» здесь нет: по определению алгоритма это предметные мероприятия
      set("study", "study_comp", { profile: "Предметный", profileGuessed: true, level: val("Уровень мероприятия"),
        stage: val("Этап проведения мероприятия"), place: val("Место") });
    } else if (cat.startsWith("Олимпиада «Я")) {
      set("study", "study_yap", { text: block("Вид мероприятия") });
    // ---------- научная
    } else if (cat.startsWith("Награды за результаты НИР")) {
      set("science", "sci_nir", { level: val("Уровень мероприятия"), form: val("Вид участия"), place: val("Результат (место)") });
    } else if (cat.startsWith("Публикации в научных журналах")) {
      set("science", "sci_journal", { index: block("Журнал, индексируемый в") });
    } else if (cat.startsWith("Публикации в сборниках")) {
      set("science", "sci_proc", { collection: val("Название сборника"), index: block("Сборник, индексируемый в") });
    } else if (cat.startsWith("Научные, учебные, методические")) {
      set("science", "sci_book", { kindText: val("Вид публикации") });
    } else if (cat.startsWith("Интеллектуальная собственность")) {
      set("science", "sci_ip", { kindText: val("Тип") });
    } else if (cat.startsWith("Участие в научно-исследовательских")) {
      set("science", "sci_niokr");
    // ---------- общественная
    } else if (cat.startsWith("Мероприятия университета")) {
      const g = at("Группа/категория мероприятия");
      let q = A.findIndex((l, k) => k > g && l === "Количество участников");
      if (q < 0) q = g + 3;
      const seg = A.slice(g + 1, q);   // название группы может разбиться на несколько строк
      set("public", "pub_event", { group: seg.slice(0, -1).join(" "), level: seg[seg.length - 1] || "",
        status: nx("Укажите статус") });
    } else if (cat.startsWith("Создание видеороликов")) {
      set("public", "pub_video", { kindText: val("Тип видеоролика"), status: val("Статус") });
    } else if (cat.startsWith("Медиа обеспечение")) {
      set("public", "pub_media", { group: val("Группа/категория"), status: val("Статус") });
    } else if (cat.startsWith("Ведение официальных аккаунтов")) {
      set("public", "pub_count", { table: T8_ACCOUNTS, tableName: "табл. 8: аккаунты СФУ", count: nx("Укажите количество") });
    } else if (cat.startsWith("Создание информационных материалов для сайта")) {
      set("public", "pub_count", { table: T8_SITE, tableName: "табл. 8: материалы для сайта/газеты", count: nx("Укажите количество") });
    } else if (cat.startsWith("Создание информационных материалов для общеуниверситетских")) {
      const visual = /визуальн/i.test(val("Направление задачи"));
      set("public", "pub_count", { table: visual ? T8_VISUAL : T8_SOCIAL, count: nx("Количество публикаций"),
        tableName: visual ? "табл. 8: визуальное оформление" : "табл. 8: материалы для аккаунтов" });
    } else if (cat.startsWith("Создание аудиоподкастов")) {
      set("public", "pub_count", { table: T8_PODCAST, tableName: "табл. 8: подкасты/радио", count: nx("Количество информационных") });
    } else if (cat.startsWith("Руководство молодежным центром")) {
      set("public", "pub_count", { table: T10_MC, tableName: "табл. 10: руководитель МЦ", count: nx("Укажите количество") });
    } else if (cat.startsWith("Создание информационных материалов")) {
      set("public", "pub_infomat", { kindText: val("Тип информационного материала") });
    } else if (cat.startsWith("Общественно полезная деятельность в составе")) {
      set("public", "pub_role", { text: block("Наименование деятельности") });
    } else if (fixed) {
      set("public", "fixed", { points: fixed[1], why: `табл. 10: ${fixed[2]}` });
    // ---------- культурно-творческая
    } else if (cat.startsWith("Мероприятия в культурно-творческой")) {
      set("culture", "cult_award", { text: block("Вид участия"), result: val("Итог") });
    } else if (cat.startsWith("Участие в проведении (обеспечении проведения) публичной культурно")) {
      set("culture", "cult_conduct", { level: val("Уровень") });
    } else if (cat.startsWith("Публичное представление")) {
      set("culture", "fixed", { points: 1, why: "табл. 13: публичное представление произведения" });
    } else if (cat.startsWith("Систематическое участие")) {
      set("culture", "pub_count", { table: T13_SYS, tableName: "табл. 13: систематическое участие", count: nx("Выберите количество") });
    // ---------- спортивная
    } else if (cat.startsWith("Участие в спортивном соревновании")) {
      set("sport", "sport_comp", { level: val("Уровень соревнований"), place: val("Результат") });
    } else if (cat.startsWith("Золотой знак ГТО")) {
      set("sport", "fixed", { points: 2, why: "п. 7.7: золотой знак ГТО (без понижения)", noDecay: true });
    } else if (cat.startsWith("Наличие спортивного звания")) {
      set("sport", "sport_title", { text: A.join(" | ") });
    } else if (NO_POINTS.test(cat)) {
      set("study", "nopoints");
    } else {
      set("other", "unknown");
    }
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
  function report(fio, items, today, includeUnverified = false) {
    today = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const totals = Object.fromEntries(Object.keys(LABELS).map((k) => [k, 0]));
    const rows = [], manual = [], skipped = [], nopoints = [];
    for (const a of items) {
      if (!includeUnverified && !a.verified) { skipped.push(a); continue; }
      const [base, why, flag] = basePoints(a);
      if (flag === "nopoints") { nopoints.push(a); continue; }
      if (base == null || !a.date || !LABELS[a.section]) { manual.push([a, a.date ? why : "не найдена дата"]); continue; }
      const [k, period] = a.noDecay ? [1, "без понижения"] : ageCoeff(a.date, today);
      const final = base * k;
      totals[a.section] += final;
      rows.push({ a, base, k, final, why, period });
    }
    const order = Object.keys(LABELS);
    rows.sort((x, y) => order.indexOf(x.a.section) - order.indexOf(y.a.section) || y.final - x.final || x.a.date.localeCompare(y.a.date));

    const dd = (d) => `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
    const out = [`ФИО: ${fio}`,
      `Дата расчёта: ${dd(today)}. Без понижения — с ${dd(monthsBack(today, RECENT_MONTHS))}, ×0,5 — с ${dd(monthsBack(today, MAX_MONTHS))}, раньше не учитывается`,
      `Неверифицированные достижения: ${includeUnverified ? "учитываются" : "не учитываются"}`, ""];
    for (const s of order) out.push(`${LABELS[s]} - ${fmt(totals[s])}`);
    out.push(`ИТОГО - ${fmt(Object.values(totals).reduce((x, y) => x + y, 0))}`,
      "",
      "Рейтинг ПГАС составляется отдельно по каждой номинации.",
      "В учебной номинации к этим баллам прибавляются баллы за оценки (N × d × 0,2) — их расширение не считает.",
      "", "Подробно:");
    for (const s of order) {
      const sub = rows.filter((r) => r.a.section === s);
      if (!sub.length) continue;
      out.push("", LABELS[s]);
      for (const r of sub)
        out.push(`  ${fmt(r.final).padStart(5)} = ${fmt(r.base)} x ${fmt(r.k)} | ${r.a.date} ${r.period} | ${r.a.name.slice(0, 60)} [${r.why}]${r.final || !r.base ? "" : " (не засчитывается: старше года)"}${r.a.verified ? "" : " (не верифицировано)"}`);
    }
    const list = (title, arr) => {
      if (!arr.length) return;
      out.push("", title);
      for (const x of arr) {
        const [a, why] = Array.isArray(x) ? x : [x, ""];
        out.push(`  - ${a.name.slice(0, 80)} (${a.category}, id ${a.id})${why ? " — " + why : ""}`);
      }
    };
    list("Не удалось оценить автоматически (учтены как 0):", manual);
    list("Не дают баллов по алгоритму ПГАС:", nopoints);
    list("Не учтены (не верифицированы):", skipped);
    return { text: out.join("\n") + "\n", totals };
  }

  return { collect, report, parseItem, basePoints, LABELS };
})();

const api = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
let cache = null; // собранные данные: при смене галочки заново читать портал не нужно
if (api && api.runtime && api.runtime.onMessage) {
  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === "pgas-calc") {
      const today = msg.today ? new Date(msg.today + "T12:00:00") : new Date();
      const tell = (n, total) => { try { Promise.resolve(api.runtime.sendMessage({ type: "pgas-progress", n, total })).catch(() => {}); } catch (e) {} };
      const incl = msg.includeUnverified === true;
      (msg.refresh || !cache ? PGAS.collect(tell).then((d) => (cache = d)) : Promise.resolve(cache))
        .then(({ fio, items }) => sendResponse({ ok: true, ...PGAS.report(fio, items, today, incl), count: items.length,
          unverified: items.filter((a) => !a.verified).length, labels: PGAS.LABELS }))
        .catch((e) => sendResponse({ ok: false, error: String(e) }));
      return true; // ответ придёт асинхронно
    }
  });
}

if (typeof module !== "undefined") module.exports = PGAS;
