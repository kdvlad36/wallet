import { Test, TestingModule } from '@nestjs/testing';
import { DataSource, EntityManager } from 'typeorm';
import { PayService } from '../pay.service';
import { InsufficientFundsException } from '../errors/insufficient-funds.exception';
import { LimitExceededException } from '../errors/limit-exceeded.exception';

const NOW = new Date('2026-03-11T12:00:00Z');

function createMockQueryBuilder(dailyTotal = 0) {
  const qb = {
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getRawOne: jest.fn().mockResolvedValue({ total: dailyTotal }),
  };

  return qb;
}

function createMockManager(dailyTotal = 0): EntityManager {
  const manager: Partial<EntityManager> = {
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockImplementation(function (_entity, data) {
      return { ...data };
    }),
    save: jest.fn().mockImplementation(function (_entity, data) {
      return data;
    }),
    createQueryBuilder: jest
      .fn()
      .mockReturnValue(createMockQueryBuilder(dailyTotal)),
  };

  return manager as EntityManager;
}

function createMockDataSource(manager: EntityManager): Partial<DataSource> {
  return {
    createQueryRunner: jest.fn().mockReturnValue({
      connect: jest.fn().mockResolvedValue(undefined),
      startTransaction: jest.fn().mockResolvedValue(undefined),
      commitTransaction: jest.fn().mockResolvedValue(undefined),
      rollbackTransaction: jest.fn().mockResolvedValue(undefined),
      release: jest.fn().mockResolvedValue(undefined),
      manager,
    }),
  };
}

describe('PayService', () => {
  let service: PayService;
  let manager: EntityManager;

  beforeEach(async () => {
    manager = createMockManager();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PayService,
        { provide: DataSource, useValue: createMockDataSource(manager) },
      ],
    }).compile();

    service = module.get<PayService>(PayService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('topup', () => {
    it('creates wallet and returns topup result', async () => {
      (manager.save as jest.Mock)
        .mockResolvedValueOnce({
          id: 1,
          userId: 'user-1',
          currency: 'USD',
          balance: 0,
        })
        .mockResolvedValueOnce({
          id: 1,
          userId: 'user-1',
          currency: 'USD',
          balance: 100,
        })
        .mockResolvedValueOnce({
          type: 'topup',
          amount: 100,
          reason: 'manual topup',
          idempotencyKey: 'topup-1',
          balanceAfter: 100,
          createdAt: NOW,
        });

      const result = await service.topup({
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'topup-1',
        reason: 'manual topup',
        amount: 100,
      });

      expect(result).toMatchObject({
        userId: 'user-1',
        currency: 'USD',
        balance: 100,
        operation: {
          type: 'topup',
          amount: 100,
          reason: 'manual topup',
          idempotencyKey: 'topup-1',
          balanceAfter: 100,
        },
      });
      expect(typeof result.operation.createdAt).toBe('string');
    });

    it('returns cached result on duplicate idempotencyKey', async () => {
      const cachedOp = {
        type: 'topup',
        amount: 50,
        reason: 'dup',
        idempotencyKey: 'dup-key',
        balanceAfter: 50,
        createdAt: NOW,
        wallet: { userId: 'user-1', currency: 'USD', balance: 50 },
      };

      (manager.findOne as jest.Mock).mockResolvedValueOnce(cachedOp);

      const result = await service.topup({
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'dup-key',
        reason: 'dup',
        amount: 50,
      });

      expect(result.balance).toBe(50);
      expect(manager.save).not.toHaveBeenCalled();
    });
  });

  describe('charge', () => {
    it('deducts amount and returns charge result', async () => {
      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 1,
          userId: 'user-1',
          currency: 'USD',
          balance: 500,
        });

      (manager.save as jest.Mock)
        .mockResolvedValueOnce({
          id: 1,
          userId: 'user-1',
          currency: 'USD',
          balance: 475,
        })
        .mockResolvedValueOnce({
          type: 'charge',
          amount: 25,
          reason: 'purchase',
          idempotencyKey: 'charge-1',
          balanceAfter: 475,
          createdAt: NOW,
        });

      const result = await service.charge({
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'charge-1',
        reason: 'purchase',
        amount: 25,
      });

      expect(result).toMatchObject({
        userId: 'user-1',
        currency: 'USD',
        balance: 475,
        operation: {
          type: 'charge',
          amount: 25,
          idempotencyKey: 'charge-1',
          balanceAfter: 475,
        },
      });
    });

    it('throws INSUFFICIENT_FUNDS when balance is too low', async () => {
      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 1,
          userId: 'user-1',
          currency: 'USD',
          balance: 10,
        });

      await expect(
        service.charge({
          userId: 'user-1',
          currency: 'USD',
          idempotencyKey: 'charge-low',
          reason: 'purchase',
          amount: 50,
        }),
      ).rejects.toThrow(InsufficientFundsException);
    });

    it('throws LIMIT_EXCEEDED when daily limit is breached', async () => {
      const managerWithHighDaily = createMockManager(9990);
      const ds = createMockDataSource(managerWithHighDaily);

      const module: TestingModule = await Test.createTestingModule({
        providers: [PayService, { provide: DataSource, useValue: ds }],
      }).compile();

      const svc = module.get<PayService>(PayService);

      (managerWithHighDaily.findOne as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 1,
          userId: 'user-1',
          currency: 'USD',
          balance: 50_000,
        });

      await expect(
        svc.charge({
          userId: 'user-1',
          currency: 'USD',
          idempotencyKey: 'charge-limit',
          reason: 'purchase',
          amount: 20,
        }),
      ).rejects.toThrow(LimitExceededException);
    });

    it('returns cached result on duplicate idempotencyKey', async () => {
      const cachedOp = {
        type: 'charge',
        amount: 25,
        reason: 'purchase',
        idempotencyKey: 'charge-dup',
        balanceAfter: 475,
        createdAt: NOW,
        wallet: { userId: 'user-1', currency: 'USD', balance: 475 },
      };

      (manager.findOne as jest.Mock).mockResolvedValueOnce(cachedOp);

      const result = await service.charge({
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'charge-dup',
        reason: 'purchase',
        amount: 25,
      });

      expect(result.balance).toBe(475);
      expect(manager.save).not.toHaveBeenCalled();
    });
  });

  describe('getBalance', () => {
    it('returns zero balance when wallet does not exist', async () => {
      const result = await service.getBalance({
        userId: 'user-1',
        currency: 'USD',
        limit: 5,
      });

      expect(result).toEqual({
        userId: 'user-1',
        currency: 'USD',
        balance: 0,
        operations: [],
      });
    });

    it('returns balance and operations for existing wallet', async () => {
      (manager.findOne as jest.Mock).mockResolvedValueOnce({
        id: 1,
        userId: 'user-1',
        currency: 'USD',
        balance: 300,
      });

      (manager.find as jest.Mock) = jest.fn().mockResolvedValueOnce([
        {
          type: 'charge',
          amount: 50,
          reason: 'purchase',
          idempotencyKey: 'op-2',
          balanceAfter: 300,
          createdAt: NOW,
        },
        {
          type: 'topup',
          amount: 350,
          reason: 'deposit',
          idempotencyKey: 'op-1',
          balanceAfter: 350,
          createdAt: new Date('2026-03-11T11:00:00Z'),
        },
      ]);

      const result = await service.getBalance({
        userId: 'user-1',
        currency: 'USD',
        limit: 10,
      });

      expect(result.userId).toBe('user-1');
      expect(result.balance).toBe(300);
      expect(result.operations).toHaveLength(2);
      expect(result.operations[0].type).toBe('charge');
      expect(result.operations[1].type).toBe('topup');
    });
  });
});
