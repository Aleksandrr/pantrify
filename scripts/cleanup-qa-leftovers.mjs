#!/usr/bin/env node
/**
 * Одноразовая уборка QA-остатков на демо-стенде Grocy (demo.grocy.info).
 *
 * Назначение: vision-QA итерации #14 оставил на стенде тестовые разделы
 * («Хухня», «Рузня») со скрытыми журналами — они засоряли сайдбар и «Ещё».
 * Скрипт удаляет перечисленные сущности ПОЛНЫМ каскадом (как
 * deleteSectionCascade в приложении, gotcha №40): записи → поля раздела →
 * журнал (записи + поля + сущность) → сама сущность.
 *
 * Использование: node scripts/cleanup-qa-leftovers.mjs [имя1 имя2 …]
 *   без аргументов — стандартный набор мусорных имён из vision-QA-14;
 *   имена передаются как entity.name (латиницей, как в Grocy).
 * Требования: переменная окружения GROCY_BASE_URL (по умолчанию демо-стенд),
 * API-ключ демо («demo») — как в seed-demo.mjs.
 *
 * Идемпотентен: отсутствующие сущности пропускаются молча.
 */

const BASE = process.env.GROCY_BASE_URL ?? "https://demo.grocy.info";
const KEY = process.env.GROCY_API_KEY ?? "demo";
const DEFAULT_LEFTOVERS = ["huhnya", "ruznya"];

const api = async (path, method = "GET", body) => {
  const response = await fetch(`${BASE}/api/${path}`, {
    method,
    headers: { "GROCY-API-KEY": KEY, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    throw new Error(`${method} /${path} → ${response.status} ${await response.text()}`);
  }
  const text = await response.text();
  return text.length > 0 ? JSON.parse(text) : null;
};

const journalName = (id) => `journal-${id}`;

async function deleteSectionCascade(name) {
  const entities = await api("objects/userentities");
  const section = entities.find((row) => row.name === name);
  if (section === undefined) {
    console.log(`— «${name}»: не найдена, пропуск`);
    return;
  }
  const journal = entities.find((row) => row.name === journalName(section.id));

  for (const target of [section, journal]) {
    if (target === undefined) continue;
    const objects = (await api("objects/userobjects")).filter((row) => row.userentity_id === target.id);
    for (const row of objects) await api(`objects/userobjects/${row.id}`, "DELETE");
    const defs = (await api("objects/userfields")).filter((row) => row.entity === `userentity-${target.name}`);
    for (const def of defs) await api(`objects/userfields/${def.id}`, "DELETE");
    await api(`objects/userentities/${target.id}`, "DELETE");
  }
  console.log(`— «${name}» (id ${section.id}): сущность, записи, поля и журнал удалены`);
}

const main = async () => {
  const names = process.argv.slice(2).length > 0 ? process.argv.slice(2) : DEFAULT_LEFTOVERS;
  console.log(`Уборка QA-остатков на ${BASE}: ${names.join(", ")}`);
  for (const name of names) {
    await deleteSectionCascade(name);
  }
  const remaining = await api("objects/userentities");
  console.log(`Осталось сущностей: ${remaining.length} — ${remaining.map((r) => r.caption).join(", ")}`);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
