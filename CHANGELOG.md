# Changelog

Формат: Keep a Changelog; версии по RULES.md 11.1 (`MAJOR.MINOR.PATCH build N`).

## 0.1.0 build 1 — 2026-10-17

### Added
- BFF-архитектура: прокси `/api/grocy/*` к Grocy (deny-by-default, метод-allowlist, таймауты, лимит размера), конфиг подключения в зашифрованной AES-256-GCM httpOnly-cookie или env.
- Экран подключения к Grocy (URL + API-ключ, проверка живости, пресет демо).
- Модуль «Склад»: обзор остатков (поиск, фильтры локация/группа/статус, сортировка; таблица на десктопе, карточки на мобайле), сводка (стоимость/due/overdue).
- Карточка товара: enriched-данные, партии, цены; операции пополнить/списать/инвентаризация/перенести/вскрыть с валидацией форм (RHForm + zod).
- Журнал операций с фильтрами и отменой транзакций (undo) в один клик, undo-тосты после каждой мутации.
- Сканер штрихкодов: native BarcodeDetector + ZXing-фолбэк, режимы списать/пополнить/карточка.
- PWA: manifest, иконки, service worker (precache офлайн-страницы, network-first кэш GET API для офлайн-просмотра).
- i18n ru/en (next-intl), тёмная тема, адаптивный паритет десктоп/мобайл.
- Типизированный клиент Grocy API: все 87 операций OpenAPI-спеки 4.7.1 с zod-валидацией.
- Тесты: 45 юнит/интеграционных (vitest + MSW), strict TypeScript.
- Релизная инфраструктура: Dockerfile (multi-stage, non-root, digest-pin), docker-compose, deploy.sh, CI (lint/typecheck/test/build/audit), SBOM.
