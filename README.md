## Wallet: идемпотентность и гонки

Модуль кошелька (`TransactionsModule`) реализует пополнение, списание и запрос баланса.

- **Идемпотентность:** для `POST /topup` и `POST /charge` используется `idempotencyKey`. Повторный запрос с тем же ключом не меняет баланс и возвращает сохранённый результат первой операции (поиск по уникальному ключу в таблице операций).
- **Гонки:** каждая операция изменения баланса выполняется в транзакции; кошелёк блокируется через `pessimistic_write`. Создание кошелька при одновременных запросах обрабатывается повторной попыткой при нарушении уникального ключа (MySQL ER_DUP_ENTRY).
- **Структура:** бизнес-логика в `TransactionsService`, контроллер только маршрутизация; DTO с валидацией; доменные ошибки `INSUFFICIENT_FUNDS`, `LIMIT_EXCEEDED`.

**Упрощение по ТЗ:** кошелёк считается не мультивалютным. В `GET /balance` убран параметр `currency` — баланс запрашивается только по `userId` и `limit` (последние N операций). Соответствие формулировке ТЗ: «GET /balance?userId=…&limit=N».

**Swagger:** после `npm run start` документация API доступна по `GET http://localhost:3000/api`.

## Test

Есть unit-тесты (`*.spec.ts`) и e2e-тесты (`test/*.e2e-spec.ts`, `src/transactions/tests/*.e2e-spec.ts`). E2e ходят в реальную БД (topup, charge, balance, проверка `test_table`).

**Перед e2e поднять БД** (см. `docker-compose.yml`):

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