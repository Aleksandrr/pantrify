# Grocy API — рабочие примеры (проверено 2026-10-17 на demo.grocy.info 4.7.1)

## Авторизация

```
GROCY-API-KEY: <key>          # заголовок (основной способ)
?GROCY-API-KEY=<key>          # query-параметр (тоже работает)
# demo.grocy.info в demo-режиме: авторизация ОТКЛЮЧЕНА — ключ не нужен
# /api/system/info публичен и на обычных инстансах
```

## Проверенные вызовы

```bash
# Системная информация (публичный)
curl https://demo.grocy.info/api/system/info
# → {"grocy_version":{"Version":"4.7.1",...},"php_version":"8.5.11",...}

# Текущие остатки
curl https://demo.grocy.info/api/stock
# → [{ "id":..., "product_id":1, "amount":12, "best_before_date":"2027-04-15",
#      "purchased_date":..., "spoil_score_percent":..., "is_opened":0, ... }]

# Сводка склада
curl https://demo.grocy.info/api/stock/volatile  # → due/overdue/planned counts+value

# Продукт по id (обогащённое представление: единицы, цены, due-статистика)
curl https://demo.grocy.info/api/stock/products/1

# Пополнение
curl -X POST https://demo.grocy.info/api/stock/products/1/add \
  -H 'Content-Type: application/json' \
  -d '{"amount":1,"best_before_date":"2026-12-31","price":1.5,"store_id":null,"location_id":null}'
# → { "success": true, "transaction_id": 123, ... }  — transaction_id нужен для undo

# Списание
curl -X POST https://demo.grocy.info/api/stock/products/1/consume \
  -H 'Content-Type: application/json' \
  -d '{"amount":1,"spoiled":false,"transaction_type":"consume","location_id":null}'

# По штрихкоду (продукт определяется по barcode)
curl -X POST https://demo.grocy.info/api/stock/products/by-barcode/4006381333931/consume \
  -H 'Content-Type: application/json' -d '{"amount":1}'

# Отмена транзакции
curl -X POST https://demo.grocy.info/api/stock/transactions/123/undo
```

## Generic entity interactions

`GET/POST /api/objects/{entity}`, `GET/PUT/DELETE /api/objects/{entity}/{id}` — мастер-дата: products, locations, quantity_units, quantity_unit_conversions, product_groups, shopping_list, shopping_lists, stores, chores, chores_assignments, batteries, equipment, tasks, task_categories, recipes, recipe_pos, meal_plan, userfields, api_keys… Это 7 из 87 операций, но через них проходит вся мастер-дата.

## Остальные группы

Полный список путей — `grocy.openapi.json` (`.paths`). Клиент проекта повторяет все 87 операций 1:1 (`src/lib/grocy/endpoints/*`).
