# Grocy REST API — библиотечный кэш

- **Зачем в проекте**: весь функционал фронтенда работает через REST API Grocy.
- **Версия**: 4.7.1 (release-ветка, дата актуализации кэша: 2026-10-17).
- **Первоисточники**: https://grocy.info · https://github.com/grocy/grocy · спека: `grocy.openapi.json` (локальная копия релизной ветки; оригинал — `grocy.openapi.json` в репо grocy).
- **Объём**: 74 пути / 87 операций (OAS 3.1). Группы: Stock 29, Stock by-barcode 6, User mgmt 7, Generic entity 7, Chores 7, System 6, Recipes 6, Current user 5, Batteries 5, Tasks 3, Files 3, Calendar 2, Print 1.

## Актуализация

Кэш обновлять при: смене целевой версии Grocy, мажорном обновлении API (сверка changelog https://grocy.info/changelog), не реже чем перед каждым релизом (RULES.md 5.2, 4.1).
