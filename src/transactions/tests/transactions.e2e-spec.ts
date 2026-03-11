import { ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as request from 'supertest';
import { AppModule } from '@app.module';
import { TestTable } from '@transactions/entities/test-table.entity';

/**
 * E2E Transactions API (кошелёк).
 *
 * Анализ:
 * - POST /topup, POST /charge — body: userId, currency, idempotencyKey, reason, amount
 * - GET /balance — query: userId, limit?
 * - Auth: нет
 * - Валидация: ValidationPipe (whitelist, forbidNonWhitelisted, transform)
 * - БД: MySQL (wallets, wallet_operations, test_table)
 *
 * Вопросы о поведении (≥8):
 * 1. Валидный POST /topup → 201, тело с balance, operation
 * 2. Невалидный body → 400
 * 3. Без auth → эндпоинты доступны
 * 4. GET /balance для несуществующего userId → 200, balance: 0, operations: []
 * 5. Валидация полей (пустые, лишние) → 400
 * 6. Состояние БД после topup/charge → проверка через GET /balance
 * 7. Идемпотентность по idempotencyKey → повторный запрос возвращает кэш
 * 8. InsufficientFunds → 422, code INSUFFICIENT_FUNDS
 * 9. LimitExceeded (дневной лимит) → 422, code LIMIT_EXCEEDED
 * 10. GET /balance невалидный query → 400
 *
 * Тест-кейсы (≥8):
 * 1. БД: запись и чтение test_table
 * 2. POST /topup валидный → 201, ожидаемое тело
 * 3. POST /topup невалидный body → 400
 * 4. POST /topup идемпотентность
 * 5. GET /balance после topup
 * 6. POST /charge валидный после topup → 201
 * 7. POST /charge недостаточно средств → 422
 * 8. GET /balance несуществующий userId → 200, balance 0
 * 9. GET /balance невалидный query → 400
 */

const uniqueUserId = (): string =>
  `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const validTopupBody = (overrides?: Record<string, unknown>) => ({
  userId: uniqueUserId(),
  currency: 'RUB',
  idempotencyKey: `key-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`,
  reason: 'e2e topup',
  amount: 100,
  ...overrides,
});

describe('TransactionsController (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    dataSource = moduleFixture.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('БД: test_table', () => {
    it('должен записать и прочитать из test_table (проверка доступности БД)', async () => {
      const repo = dataSource.getRepository(TestTable);
      const value = `e2e-${Date.now()}`;
      const saved = await repo.save(repo.create({ value }));
      expect(saved.id).toBeDefined();
      expect(saved.value).toBe(value);

      const found = await repo.findOne({ where: { id: saved.id } });
      expect(found).not.toBeNull();
      expect(found?.value).toBe(value);
    });
  });

  describe('POST /topup', () => {
    it('должен вернуть 201 и тело с balance и operation при валидном body', async () => {
      const body = validTopupBody();
      const res = await request(app.getHttpServer())
        .post('/topup')
        .send(body)
        .expect(201);

      expect(res.body).toMatchObject({
        userId: body.userId,
        currency: body.currency,
        balance: body.amount,
        operation: {
          type: 'topup',
          amount: body.amount,
          reason: body.reason,
          idempotencyKey: body.idempotencyKey,
          balanceAfter: body.amount,
        },
      });
      expect(res.body.operation.createdAt).toBeDefined();
    });

    it('должен вернуть 400 при невалидном body (пустой)', async () => {
      await request(app.getHttpServer())
        .post('/topup')
        .send({})
        .expect(400);
    });

    it('должен вернуть 400 при лишнем поле (forbidNonWhitelisted)', async () => {
      await request(app.getHttpServer())
        .post('/topup')
        .send({ ...validTopupBody(), extraField: 'x' })
        .expect(400);
    });

    it('должен быть идемпотентным по idempotencyKey: повторный запрос возвращает тот же результат', async () => {
      const body = validTopupBody();
      const first = await request(app.getHttpServer())
        .post('/topup')
        .send(body)
        .expect(201);
      const second = await request(app.getHttpServer())
        .post('/topup')
        .send(body)
        .expect(201);

      expect(second.body.balance).toBe(first.body.balance);
      expect(second.body.operation.idempotencyKey).toBe(body.idempotencyKey);
      expect(second.body.operation.createdAt).toBe(first.body.operation.createdAt);
    });
  });

  describe('GET /balance', () => {
    it('должен вернуть баланс и операции после topup', async () => {
      const body = validTopupBody();
      await request(app.getHttpServer()).post('/topup').send(body).expect(201);

      const res = await request(app.getHttpServer())
        .get('/balance')
        .query({ userId: body.userId })
        .expect(200);

      expect(res.body.userId).toBe(body.userId);
      expect(res.body.currency).toBe(body.currency);
      expect(res.body.balance).toBe(body.amount);
      expect(Array.isArray(res.body.operations)).toBe(true);
      expect(res.body.operations.length).toBeGreaterThanOrEqual(1);
      expect(res.body.operations[0]).toMatchObject({
        type: 'topup',
        amount: body.amount,
        idempotencyKey: body.idempotencyKey,
      });
    });

    it('должен вернуть 200 с balance 0 и пустыми operations для несуществующего userId', async () => {
      const res = await request(app.getHttpServer())
        .get('/balance')
        .query({ userId: 'non-existent-user-12345' })
        .expect(200);

      expect(res.body.userId).toBe('non-existent-user-12345');
      expect(res.body.balance).toBe(0);
      expect(res.body.operations).toEqual([]);
    });

    it('должен вернуть 400 при отсутствии userId в query', async () => {
      await request(app.getHttpServer()).get('/balance').query({}).expect(400);
    });
  });

  describe('POST /charge', () => {
    it('должен вернуть 201 при списании после topup', async () => {
      const topupBody = validTopupBody();
      await request(app.getHttpServer()).post('/topup').send(topupBody).expect(201);

      const chargeBody = {
        ...validTopupBody(),
        userId: topupBody.userId,
        currency: topupBody.currency,
        idempotencyKey: `charge-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`,
        reason: 'e2e charge',
        amount: 30,
      };
      const res = await request(app.getHttpServer())
        .post('/charge')
        .send(chargeBody)
        .expect(201);

      expect(res.body.userId).toBe(topupBody.userId);
      expect(res.body.balance).toBe(70);
      expect(res.body.operation.type).toBe('charge');
      expect(res.body.operation.amount).toBe(30);
    });

    it('должен вернуть 422 INSUFFICIENT_FUNDS при недостатке средств', async () => {
      const userId = uniqueUserId();
      const res = await request(app.getHttpServer())
        .post('/charge')
        .send({
          userId,
          currency: 'RUB',
          idempotencyKey: `charge-insufficient-${Date.now()}`,
          reason: 'e2e',
          amount: 1000,
        })
        .expect(422);

      expect(res.body.code).toBe('INSUFFICIENT_FUNDS');
      expect(res.body.message).toContain(userId);
    });

    it('должен вернуть 422 LIMIT_EXCEEDED при превышении дневного лимита списаний (10_000)', async () => {
      const topupBody = validTopupBody({ amount: 20_000 });
      await request(app.getHttpServer()).post('/topup').send(topupBody).expect(201);

      await request(app.getHttpServer())
        .post('/charge')
        .send({
          userId: topupBody.userId,
          currency: topupBody.currency,
          idempotencyKey: `charge-limit-1-${Date.now()}`,
          reason: 'e2e limit',
          amount: 10_000,
        })
        .expect(201);

      const res = await request(app.getHttpServer())
        .post('/charge')
        .send({
          userId: topupBody.userId,
          currency: topupBody.currency,
          idempotencyKey: `charge-limit-2-${Date.now()}`,
          reason: 'e2e limit',
          amount: 1,
        })
        .expect(422);

      expect(res.body.code).toBe('LIMIT_EXCEEDED');
      expect(res.body.message).toContain(topupBody.userId);
    });
  });
});
