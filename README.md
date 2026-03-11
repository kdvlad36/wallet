## Wallet: идемпотентность и гонки

Модуль кошелька (`TransactionsModule`) реализует пополнение, списание и запрос баланса.

- **Идемпотентность:** для `POST /topup` и `POST /charge` используется `idempotencyKey`. Повторный запрос с тем же ключом не меняет баланс и возвращает сохранённый результат первой операции (поиск по уникальному ключу в таблице операций).
- **Гонки:** каждая операция изменения баланса выполняется в транзакции; кошелёк блокируется через `pessimistic_write`. Создание кошелька при одновременных запросах обрабатывается повторной попыткой при нарушении уникального ключа (MySQL ER_DUP_ENTRY).
- **Структура:** бизнес-логика в `TransactionsService`, контроллер только маршрутизация; DTO с валидацией; доменные ошибки `INSUFFICIENT_FUNDS`, `LIMIT_EXCEEDED`.

**Упрощение по ТЗ:** кошелёк считается не мультивалютным. В `GET /balance` убран параметр `currency` — баланс запрашивается только по `userId` и `limit` (последние N операций). Соответствие формулировке ТЗ: «GET /balance?userId=…&limit=N».

**Swagger:** после `npm run start` документация API доступна по `GET http://localhost:3000/api`.

## Как запустить

1. **Поднять БД** (MySQL в Docker):

```bash
docker compose up -d
```

2. **Установить зависимости и запустить приложение:**

```bash
npm install
npm run start
```

Для разработки с hot-reload: `npm run start:dev`.

3. **Переменные окружения** (по умолчанию совпадают с `docker-compose.yml`):

| Переменная   | По умолчанию |
|-------------|--------------|
| `DB_HOST`   | localhost    |
| `DB_PORT`   | 3306 (задан в коде) |
| `DB_USER`   | app          |
| `DB_PASSWORD` | app        |
| `DB_NAME`   | wallet       |

После запуска: API — `http://localhost:3000`, Swagger — `http://localhost:3000/api`.

**Разделение прод / тесты:** данные e2e-тестов не должны попадать в продовую БД. Приложение по умолчанию подключается к БД `wallet` (прод), e2e-тесты — к `wallet_test`. В Docker при первом старте создаётся БД `wallet_test` (см. `docker/init-wallet-test.sql`).

### Скриншоты

Подключение в DBeaver: две БД — `wallet` (прод) и `wallet_test` (тесты):

![wallet и wallet_test](docs/Снимок экрана 2026-03-11 в 18.25.19.png)

Таблица `wallets` в БД `wallet_test` (данные e2e-тестов):

![wallets в wallet_test](docs/Снимок экрана 2026-03-11 в 18.25.31.png)

Таблица `wallet_operations` в БД `wallet_test`:

![wallet_operations в wallet_test](docs/Снимок экрана 2026-03-11 в 18.25.33.png)

## Test

Есть unit-тесты (`*.spec.ts`) и e2e-тесты (`test/*.e2e-spec.ts`, `src/transactions/tests/*.e2e-spec.ts`). E2e подключаются к БД **wallet_test** (`DB_NAME=wallet_test` в скрипте `npm run test:e2e`), поэтому данные тестов не попадают в продовую БД `wallet`.

**Перед e2e поднять БД** (см. `docker-compose.yml`; при первом `up` создаётся и `wallet_test`):

```bash
docker compose up -d
```

```bash
# unit-тесты
npm run test

# e2e-тесты (нужна запущенная БД)
npm run test:e2e

# unit + e2e одной командой
npm run test:all

# покрытие
npm run test:cov
```