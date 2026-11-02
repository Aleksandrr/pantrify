#!/usr/bin/env node
/**
 * qa67-upload-file.mjs — feed a local file into the import dialog through an
 * in-page DataTransfer (agent-browser's setInputFiles hits Chromium's
 * NotReadableError with this app — the #66 quirk; the code path exercised is
 * identical: input.files → change → parse(File) → FileReader/arrayBuffer).
 *
 * Usage: node scripts/qa67-upload-file.mjs <file> [name]
 */
import { readFileSync } from "node:fs";

const path = process.argv[2];
const name = process.argv[3] ?? path.split("/").pop() ?? "upload.xlsx";
const bytes = readFileSync(path);
const b64 = bytes.toString("base64");
const mime = name.endsWith(".csv") ? "text/csv" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const script = `(() => {
  const b64 = ${JSON.stringify(b64)};
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const file = new File([bytes], ${JSON.stringify(name)}, { type: ${JSON.stringify(mime)} });
  const dt = new DataTransfer();
  dt.items.add(file);
  const input = document.querySelector('input[type=file]');
  if (input === null) return 'no-input';
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return 'fed:' + file.size;
})()`;

console.log(script);
