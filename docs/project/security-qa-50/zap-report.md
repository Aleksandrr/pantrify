# ZAP-отчёт — итерация #50 «Массовые QR во всех таблицах + закрытие находок ZAP #46» (RULES.md 7.3)

Дата: 2026-10-27 · скрипт: scripts/zap-50.sh · цель: прод standalone http://127.0.0.1:3001 (BFF → demo.grocy.info, PUBLIC_APP_URL=https://pantrify.example.com).

Сырой отчёт: docs/project/security-qa-50/zap-prod.json.

## Сводка

| Цель | High/Critical | Medium | Low | Info |
|---|---|---|---|---|
| prod :3001 | **0** | **0** | **0** | 3 (шум) |

Ворота RULES.md 7.3: **ПРОЙДЕНЫ**. Активное сканирование завершилось без падений цели.

## Что закрыто по сравнению с аудитом #46

| Находка #46 | Фикс #50 | Наблюдение повторного скана |
|---|---|---|
| 10055 Medium: CSP Wildcard Directive — `img-src … https:` | Wildcard убран: `img-src 'self' blob: data:` — все картинки Grocy идут через same-origin BFF (`/api/grocy/files/…`, src/lib/grocy/file-url.ts), внешний https-хост больше не грузим вообще | **алерт исчез** |
| 10055 Medium: CSP style-src unsafe-inline | Сплит: `style-src 'self'; style-src-attr 'unsafe-inline'` — <style>-элементы закрыты (прод-CSS — внешний <link> с nonce, 0 инлайн-тегов в HTML), style-атрибуты React/Radix работают (style-src-attr) | **алерт исчез** |
| 10037 Low: X-Powered-By: Next.js | `poweredByHeader: false` (next.config.ts) — заголовок больше не отдаётся | **алерт исчез** |

Остаточные INFO-алерты — идентичны #46, диспозиции не меняются:
- 10027 «Suspicious Comments» — слова «from/select» в минифицированном коде бандлов (не комментарии разработчика).
- 10109 «Modern Web Application» — констатация SPA (не уязвимость).
- 10104 «User Agent Fuzzer» — устойчивость ответов на UA-фаззинг (падений нет).

## Методическая заметка

Первый прогон скана поймал Low «Private IP Disclosure» с evidence `192.168.1.99:3000` — это был артефакт тестового стенда: прод :3001 поднимался в #48 с PUBLIC_APP_URL=http://192.168.1.99:3000 для runtime-доказательства (адрес попадает в RSC-пейлоад HTML как appUrl). Стенд перезапущен с нейтральным PUBLIC_APP_URL (https://pantrify.example.com) — алерт исчез; в реальном деплое эта переменная несёт публичный домен сервера, так что класс находки «инъекция конфигурацией стенда», не кода.

Вторая проверка фикса style-src — живой браузер (Chromium, agent-browser) против прода: консоль без единого CSP-violation и без ошибок; страница отрисовывается полностью (навигация, виджеты, диалоги). Инлайн <style> в HTML: 0 (стили — внешние чанки с nonce).

## Артефакты

- scripts/zap-50.sh — обёртка запуска (java -jar zap-2.16.0.jar -cmd -quickurl …)
- docs/project/security-qa-50/zap-prod.json — сырой отчёт
- /tmp/ZAP_2.16.0/ — дистрибутив ZAP (вне проекта)
- zap-rules.tsv — строки 10055 обновлены с WARN на PASS-after-fix (см. сам файл)
