#!/usr/bin/env node
/**
 * qa66-make-import-xlsx.mjs — build the iteration #66 QA fixture: an .xlsx
 * with every validation case for the custom asset record import.
 *
 * Usage: node scripts/qa66-make-import-xlsx.mjs [outfile]
 * (compiles src/lib/xlsx.ts to /tmp/qa66-xlsx.mjs via esbuild first — see
 *  the caller; the import below falls back to that path.)
 *
 * Sheet rows (header included):
 *   Запись, Количество, Стоимость, Дата покупки, Расходник, Место, Фото, Лишняя
 *   Нож   2    100       01.10.2026  да   Кухня     нож.jpg    x  → дубль (есть на демо)
 *   Ложка 3    49,9      02.11.2026  нет  ГАРАЖ     ложка.png  y  → новая (валидна)
 *   Вилка abc  30        31.02.2026  да   Кухня     —          z  → ошибка (число+дата)
 *   (пустая строка)                                            → пропущена
 *   Ложка 5    —         —          —    —         —          —  → дубль внутри файла
 */
import { buildXlsx } from "/tmp/qa66-xlsx.mjs";

const out = process.argv[2] ?? "scripts/qa66-import.xlsx";
const rows = [
  ["Запись", "Количество", "Стоимость", "Дата покупки", "Расходник", "Место", "Фото", "Лишняя"],
  ["Нож", 2, 100, "01.10.2026", "да", "Кухня", "нож.jpg", "x"],
  ["Ложка", 3, "49,9", "02.11.2026", "нет", "ГАРАЖ", "ложка.png", "y"],
  ["Вилка", "abc", 30, "31.02.2026", "да", "Кухня", "", "z"],
  ["", "", "", "", "", "", "", ""],
  ["Ложка", 5, "", "", "", "", "", ""],
];

const blob = await buildXlsx([{ name: "QA импорт 66", rows }]);
const bytes = new Uint8Array(await blob.arrayBuffer());
const fs = await import("node:fs");
fs.writeFileSync(out, bytes);
console.log(`written: ${out} (${bytes.length} bytes)`);
