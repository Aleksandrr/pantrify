# Pantrify

User-friendly PWA-фронтенд для [Grocy](https://grocy.info) — self-hosted менеджера продуктов и домашнего хозяйства.

## Возможности

- **Склад**: остатки с поиском и фильтрами, пополнение/списание/инвентаризация/перенос/вскрытие, журнал операций с отменой в один клик
- **Сканер штрихкодов** камерой (native BarcodeDetector + ZXing-фолбэк)
- **PWA**: установка на домашний экран, офлайн-просмотр остатков из кэша service worker
- **Подключение к любому инстансу Grocy** через экран настройки (ключ API хранится на сервере в зашифрованной cookie — браузер его не видит)
- **RU/EN**, тёмная тема, адаптивный UI (десктоп-таблицы / мобильные карточки с нижней навигацией)
- Типизированное покрытие **всех 87 операций** REST API Grocy 4.7.x (zod-валидация на границе)

## Стек

Next.js 16 (App Router, standalone) · React 19 · TypeScript strict · Tailwind CSS 4 · shadcn/ui · TanStack Query v5 · next-intl · zod · vitest + MSW

## Разработка

```bash
bun install
cp .env.example .env      # GROCY_BASE_URL, SESSION_SECRET
bun run dev               # http://localhost:3000
bun run lint && bunx tsc --noEmit && bunx vitest run
```

## Развёртывание

Docker: см. `README-DEPLOY.md` и `deploy.sh` (или деплой-архив релиза).

## Безопасность

BFF-прокси между браузером и Grocy: API-ключ не покидает сервер, security-заголовки (CSP и др.), строгая валидация входов, аудит зависимостей в CI. Модель угроз: `docs/project/security.md`.

## Лицензия

MIT
