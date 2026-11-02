#!/usr/bin/env node
/**
 * qa67-make-update-xlsx.mjs — round-trip fixture for the duplicate-update
 * mode: an export-shaped sheet (all the stand's columns) with two rows whose
 * «Запись» matches existing records (they must be PUT onto, not skipped) and
 * one new row. The «Ложка NBSP» row has an EMPTY note — an empty cell clears
 * the field on update (the documented semantics).
 */
import { buildXlsx } from "/tmp/qa67-xlsx.mjs";

const out = process.argv[2] ?? "scripts/qa67-update.xlsx";
const rows = [
  [
    "Запись", "Примечание", "Количество", "Стоимость", "Дата", "Расходник",
    "Ссылка", "Ссылка с заголовком",
  ],
  // Нож exists (#12) → update: new values everywhere, safe link replaces the
  // legacy javascript: one (the record card heals itself through the import).
  [
    "Нож", "обновлено импортом #67", "9", "250", "05.11.2026", "нет",
    "https://example.com/updated", JSON.stringify({ title: "Обновлено", link: "https://example.com/updated" }),
  ],
  // Ложка NBSP exists (#15) → update with an EMPTY note — the field clears.
  ["Ложка NBSP", "", "1", "2", "06.11.2026", "да", "example.com/x", ""],
  // Кастрюля is new → create.
  ["Кастрюля", "новая запись", "5", "10", "07.11.2026", "да", "", ""],
];

const blob = await buildXlsx([{ name: "QA импорт 67", rows }]);
const bytes = new Uint8Array(await blob.arrayBuffer());
const fs = await import("node:fs");
fs.writeFileSync(out, bytes);
console.log(`written: ${out} (${bytes.length} bytes)`);
