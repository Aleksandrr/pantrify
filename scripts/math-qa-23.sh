#!/usr/bin/env bash
# Iteration #23 — NUMERIC layout verification (the math half of QA):
# DOM rects + computed styles checked with hard inequalities, no eyeballing.
set -u
BASE="http://localhost:3000"
AB="agent-browser"

echo "══ 1. Акценты: 7 свотчей, 7 РАЗНЫХ вычисленных цветов ══"
$AB open "$BASE/?view=settings" >/dev/null; sleep 6
$AB eval '(() => {
  const sw = [...document.querySelectorAll(".accent-swatch")];
  const colors = sw.map(n => getComputedStyle(n).backgroundColor);
  return JSON.stringify({
    count: sw.length,
    unique: new Set(colors).size,
    colors,
    inlineStyles: sw.filter(n => n.getAttribute("style") !== null).length,
  });
})()'

echo "══ 2. Кладка: нижняя панель не наезжает на контент (мобайл 390) ══"
$AB set viewport 390 844 >/dev/null
$AB open "$BASE/?view=stock" >/dev/null; sleep 6
$AB eval '(() => {
  const nav = document.querySelector("nav.fixed");
  const main = document.getElementById("main");
  if (!nav || !main) return "missing";
  const n = nav.getBoundingClientRect();
  const m = main.getBoundingClientRect();
  return JSON.stringify({
    navTop: n.top, mainBottomWithPadding: m.bottom,
    mainPaddingBottomPx: parseFloat(getComputedStyle(main).paddingBottom),
    navHeight: n.height,
    // main's content box bottom must sit above the bar
    contentAboveBar: m.bottom - parseFloat(getComputedStyle(main).paddingBottom) <= n.top + 1,
    docHorizontalOverflow: document.documentElement.scrollWidth > 390,
  });
})()'

echo "══ 3. Таблица задач: строка колоночных фильтров ══"
$AB set viewport 1280 900 >/dev/null
$AB open "$BASE/?view=household&tab=tasks" >/dev/null; sleep 6
$AB eval '(() => {
  const table = document.querySelector("table");
  const heads = [...document.querySelectorAll("thead th")];
  const filterInputs = [...document.querySelectorAll("thead input[type=search]")];
  // Every filter input sits strictly INSIDE its th (no bleed-over).
  const inside = filterInputs.every(i => {
    const ir = i.getBoundingClientRect();
    const th = i.closest("th").getBoundingClientRect();
    return ir.left >= th.left - 1 && ir.right <= th.right + 1 && ir.top >= th.top - 1 && ir.bottom <= th.bottom + 1;
  });
  return JSON.stringify({
    theadRows: document.querySelectorAll("thead tr").length,
    filterInputCount: filterInputs.length,
    filterAriaLabels: filterInputs.map(i => i.getAttribute("aria-label")),
    inputsInsideTheirCells: inside,
    tableWidth: table.getBoundingClientRect().width,
    viewport: window.innerWidth,
  });
})()'

echo "══ 4. Журнал: таблица + фильтры колонок, ширина в экране ══"
$AB open "$BASE/?view=history" >/dev/null; sleep 6
$AB eval '(() => {
  const rows = document.querySelectorAll("tbody tr").length;
  const filterInputs = document.querySelectorAll("thead input[type=search]").length;
  const err = document.querySelector("[role=alert]");
  const table = document.querySelector("table");
  return JSON.stringify({
    dataRows: rows,
    columnFilters: filterInputs,
    errorShown: err !== null,
    tableFits: table ? table.getBoundingClientRect().width <= window.innerWidth + 1 : null,
  });
})()'

echo "══ 5. Склад (1280): чипы и селекты шапки на одной линии ══"
$AB open "$BASE/?view=stock" >/dev/null; sleep 6
$AB eval '(() => {
  const search = document.querySelector("input[type=search]");
  const selects = [...document.querySelectorAll("select, [role=combobox]")].slice(0, 3);
  const tops = [search, ...selects].filter(Boolean).map(el => Math.round(el.getBoundingClientRect().top));
  return JSON.stringify({ controlTops: tops, alignedWithin: Math.max(...tops) - Math.min(...tops) });
})()'

echo "══ MATH DONE ══"
