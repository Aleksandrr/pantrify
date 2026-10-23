# Инструментальная цепочка TypeScript + ESLint — кэш знаний агента

## Состав (итерация #29, 2026-10-23)

- typescript 6.0.3 (мажор с 5.9.3) — tsc --noEmit как типовые ворота
- eslint 10.13.0 (мажор с 9.39.5) + eslint-config-next 16.4.2 (вровень с next 16.4.2)
- typescript-eslint 8.72 (транзитив из eslint-config-next), flat config
- vitest 5.0.5 / happy-dom 21.0.4 — прогон тестов от версий TS/ESLint не зависит

## Почему НЕ typescript 7 (важно!)

typescript-eslint (8.72, latest) имеет peer `typescript: >=4.8.4 <6.1.0` — TS 7
(нативный компилятор) НЕ поддержан линтер-цепочкой. Форсировать TS 7 = сломать
ворота eslint. Решение итерации #29: TS 6.0.3 — последний поддержанный
«мостовой» JS-релиз; TS 7 — отложен до поддержки typescript-eslint
(перепроверять `npm view @typescript-eslint/parser peerDependencies`).

## Почему НЕ выше eslint-config-next 16.1

16.4.2 выровнен с next@16.4.2 и допускает eslint >=9 (peer). Именно 16.4.2
подтягивает eslint-plugin-react-hooks ^7.1 с новыми правилами React
Compiler-эры (`incompatible-library` — warnings на RHF watch, бейзлайн).

## Гочча self-config (main pitfall)

eslint-config-next >=16.4 экспортирует типы под-путей (`./core-web-vitals`,
`./typescript`) как `export =` (CJS). В `eslint.config.mjs` (вне tsconfig,
типизируется через projectService allowDefaultProject) default-импорт не
резолвится → `@typescript-eslint/no-unsafe-assignment/no-unsafe-call` дают
5 ложных ошибок на САМ конфиг-файл. Лечение (см. eslint.config.mjs):
последний flat-config блок `files: ["eslint.config.mjs"]` с выключением
ровно этих двух правил (flat config: последний подходящий блок побеждает —
override ДО основного блока НЕ работает).

## Правила линтера проекта (эксплуатация)

strict-профиль RULES.md прил. А: no-explicit-any/no-unsafe-*/ban-ts-comment =
error. Известный бейзлайн: 0 ошибок, 9 предупреждений (RHF watch +
next/no-img-element). Состав предупреждений между версиями плагина
мигрирует (8 RHF+1 img → 4 incompatible-library+5 img), число стабильно.
