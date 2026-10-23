# @hookform/resolvers + react-hook-form — кэш знаний агента

## Зачем в проекте

Резолверы zod-схем для react-hook-form: все 10 диалоговых форм валидируются
`zodResolver(schema)` (RULES.md 3.3 — валидация на границе, тип из схемы).

- Версия: @hookform/resolvers 6.0.0 (мажор с 5.9.2, итерация #29), react-hook-form 7.x, zod 4.6.7
- Дата актуализации кэша: 2026-10-23
- Первоисточники: github.com/react-hook-form/resolvers/releases, npm

## Используемые API

```tsx
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
const schema = z.object({ ... });            // zod 4
const form = useForm<z.input<typeof schema>>({ resolver: zodResolver(schema) });
```

## Мажор 5→6 (итерация #29)

- Единственный BREAKING в 6.0.0 — effect-ts-резолвер требует effect ^4 (мы effect не
  используем — не задело). zod 4 поддержан нативно, API zodResolver не изменился.
- PeerOptional-конфликт: resolvers 6 хочет effect@^4 (optional), в дереве остался
  effect@3.22.4 от @typeschema/* — npm ERESOLVE при генерации package-lock;
  bun разрешает штатно. Лечится `npm i --package-lock-only --legacy-peer-deps`
  (lock локальный, в поставку не входит).
- Миграция кода не потребовалась: tsc 0, тесты форм 366/366 зелёные сразу.

## Гочча RHF (давно известная)

`form.watch()` не мемоизируется безопасно — eslint-plugin-react-hooks 7.x
помечает `react-hooks/incompatible-library` (warning) на 4 формах: известный
паттерн, ворота это допускают (бейзлайн предупреждений).
