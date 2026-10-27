# Развёртывание Pantrify

## Требования

- Docker 24+ (с compose v2)
- Доступный инстанс Grocy 4.7.x (http/https)

## Быстрый старт

```bash
unzip deploy-<version>.zip && cd deploy-<version>
./deploy.sh            # интерактивный мастер: проверит окружение, спросит подтверждение
                       # или: ./deploy.sh --non-interactive  (для CI/скриптов)
```

Мастер: сборка образа на месте → запуск контейнера → healthcheck → smoke-проверка (`/` + `/api/grocy/system/info`). Тег образа и версия в UI настроек читаются из файла `VERSION` в архиве — руками не задаются.

## Переменные окружения (`.env`)

| Переменная | Обязательна | Описание |
|------------|-------------|----------|
| `GROCY_BASE_URL` | да | Адрес Grocy по умолчанию (например `https://grocy.example.com` или `http://192.168.1.10:8080`) |
| `GROCY_API_KEY` | нет | Ключ API Grocy (пуст для demo-режима; можно задать через UI) |
| `SESSION_SECRET` | да (генерируется автоматически) | 32+ байта hex — ключ шифрования cookie подключения (`openssl rand -hex 32`) |
| `PANTRIFY_PORT` | нет | Внешний порт (по умолчанию 3000) |
| `PANTRIFY_VERSION` | нет | Тег образа (экспортируется `deploy.sh` из `VERSION`; вручную — только для ручной `docker compose build`) |
| `ALLOW_PRIVATE_GROCY` | нет (`false`) | Публичный профиль: подключение через UI к приватным/loopback-адресам запрещено (SSRF-гвард). `true` — только для self-hosted LAN, где сервер в одной сети с Grocy |
| `RATE_LIMIT_CONNECTION_PER_MINUTE` | нет (10) | Лимит POST/DELETE `/api/connection` на IP в минуту |
| `RATE_LIMIT_PROXY_PER_5MINUTES` | нет (600) | Лимит запросов BFF-прокси на IP за 5 минут |
| `PUBLIC_APP_URL` | нет | Внешний адрес этого сервера (например `https://pantrify.example.com`). QR-этикетки записей кодируют абсолютную ссылку `…/?view=assets&entity=…&id=…` — код, отсканированный камерой телефона ВНЕ приложения, открывает запись в браузере. Пусто/не задано — код содержит внутреннюю схему `kladovaya://` (работает только сканером приложения). Читается при каждом запросе: смена значения требует только рестарта контейнера, без пересборки образа |

## Публичное развёртывание (интернет) — обязательный профиль

Приложение будет доступно из интернета — держите его **только за TLS reverse-прокси**:

1. **TLS обязателен.** Прямое открытие `3000` наружу — мисконфигурация: cookie без `Secure`, нет HSTS, rate-limiter не видит реальных IP (заголовок `X-Forwarded-For` подделывается клиентом напрямую).
2. Прокси должен проставлять `X-Forwarded-For` (клиентский IP) и `X-Forwarded-Proto: https` — по ним включаются `Secure`-cookie и учёт IP в лимитах.
3. Пример Caddy (домен + автоматический Let's Encrypt + HSTS):

```caddyfile
grocy-frontend.example.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000
    header Strict-Transport-Security "max-age=31536000; includeSubDomains"
}
```

   Пример nginx (эквивалентный профиль; проверен живым сканом итерации #45 —
   origin-gate, Secure-cookie, ключинг рейт-лимита):

```nginx
server {
    listen 443 ssl;
    server_name grocy-frontend.example.com;
    # ssl_certificate …; ssl_certificate_key …;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;                          # критично: origin-gate сверяет Origin с Host
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;  # ключ рейт-лимита (последняя запись — IP клиента)
        proxy_set_header X-Forwarded-Proto $scheme;           # включает Secure-флаг cookie
        client_max_body_size 5m;                              # дефолт nginx 1m режет легитимные PUT (BFF допускает 5 MiB)
    }
}
```

4. Лимиты по умолчанию: 10 подключений/мин и 600 запросов прокси/5 мин на IP (`429` + `Retry-After`). Тюнинг — переменными выше. Для нескольких реплик за балансировщиком текущий in-memory лимитер изолирован на реплику — выносите лимиты на прокси/edge (напр., Caddy `rate_limit`) или в Redis.
5. `ALLOW_PRIVATE_GROCY=false` (дефолт): пользовательские подключения через UI к `127.0.0.1`, `10/8`, `172.16/12`, `192.168/16`, `169.254.0.0/16` (метаданные облака) и прочим IANA special-purpose диапазонам отклоняются до какого-либо исходящего запроса. Env-цель `GROCY_BASE_URL` не проверяется — она принадлежит деплойеру.
6. Логи не содержат секретов; подключение/прокси пишут только метод/путь/статус/длительность.

## Смена инстанса Grocy без пересборки

Экран «Подключение» в UI: URL + ключ сохраняются в зашифрованной cookie (AES-256-GCM) — env остаётся дефолтом.

## Обновление / откат

```bash
./deploy.sh                 # новая версия: пересборка + замена контейнера (идемпотентно)
docker compose down         # остановка
# откат: развернуть архив предыдущей версии тем же скриптом
```

## Устранение неполадок

- `503 no_connection` — не задан env и cookie: настройте подключение в UI или `.env`.
- `401 unauthorized` — ключ API отклонён Grocy: перевыпустите ключ.
- Healthcheck красный: `docker logs pantrify`.
- Приложение stateless: своего состояния нет, бэкапы — на стороне Grocy.
