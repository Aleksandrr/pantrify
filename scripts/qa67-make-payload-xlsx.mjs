#!/usr/bin/env node
/**
 * qa67-make-payload-xlsx.mjs — build the iteration #67 ADVERSARIAL fixture:
 * a PayloadsAllTheThings-style .xlsx hammered into the custom asset record
 * import (formula/DDE injection, XSS payloads, javascript:/data: URIs,
 * unicode-number tricks, prototype keys, NUL noise, impossible dates).
 *
 * Usage: node scripts/qa67-make-payload-xlsx.mjs [outfile]
 * (expects src/lib/xlsx.ts compiled to /tmp/qa67-xlsx.mjs via esbuild)
 *
 * Rows (header included), fields of the QA stand «QA импорт 67»:
 *   Название, Примечание, Количество, Стоимость, Дата, Расходник, Ссылка, Ссылка с заголовком, __proto__, Лишняя
 *   Нож (dup→update) …  formula payloads in text …  hostile links → error rows
 */
import { buildXlsx } from "/tmp/qa67-xlsx.mjs";

const out = process.argv[2] ?? "scripts/qa67-payload.xlsx";
const rows = [
  [
    "Запись", "Примечание", "Количество", "Стоимость", "Дата", "Расходник",
    "Ссылка", "Ссылка с заголовком", "__proto__", "Лишняя",
  ],
  // 1 — classic CSV/formula injection payloads as TEXT (PAT CSV Injection):
  // must import verbatim; the XLSX export writes them as inline strings and
  // the CSV export guards with an apostrophe (#30).
  [
    "=cmd|'/c calc'!A0", "=2+5+cmd|' /C calc'!A0", 2, 100, "01.10.2026", "да",
    "https://grocy.info", "", "constructor", "x",
  ],
  // 2 — XSS payloads as text (React escapes the preview; PAT XSS filter).
  [
    "<script>alert(1)</script>", "<img src=x onerror=alert(1)> {{7*7}} ${7*7}", 3, "49,9", "02.11.2026", "нет",
    "example.com/inert", "", "__defineGetter__", "y",
  ],
  // 3 — hostile URIs in link fields → ERROR rows (javascript-URI XSS vector).
  [
    "javascript:title", "jav\tascript: в примечании безвреден", 1, 5, "03.11.2026", "да",
    "javascript:alert(document.domain)", JSON.stringify({ title: "кликни", link: "data:text/html,<script>alert(1)</script>" }), "", "z",
  ],
  // 4 — numeric/date/option unicode tricks → ERROR row (full-width, e999…).
  [
    "Нож", "дубль для режима обновления", "１２３", "1e999", "31.02.2026", "maybe",
    "mailto:x@y.z", "", "toString", "w",
  ],
  // 5 — honest row with NBSP thousands + JSON round-trip + NUL noise in text.
  [
    "Ложка NBSP", "шум \u0000 вычищается", "1\u00A0250", "1\u00A0250,50", "2026-11-02", "ДА",
    "https://example.com/qa", JSON.stringify({ title: "Обзор", link: "https://example.com/review" }), "", "",
  ],
];

const blob = await buildXlsx([{ name: "QA импорт 67", rows }]);
const bytes = new Uint8Array(await blob.arrayBuffer());
const fs = await import("node:fs");
fs.writeFileSync(out, bytes);
console.log(`written: ${out} (${bytes.length} bytes)`);
