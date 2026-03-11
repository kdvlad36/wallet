import { Test, TestingModule } from '@nestjs/testing';
import { DataSource, EntityManager } from 'typeorm';
import { TransactionsService } from '@transactions/transactions.service';
import { InsufficientFundsException } from '@transactions/errors/insufficient-funds.exception';
import { LimitExceededException } from '@transactions/errors/limit-exceeded.exception';
import { TestTable } from '@transactions/entities/test-table.entity';

const NOW = new Date('2026-03-11T12:00:00Z');

function createMockQueryBuilder(dailyTotal = 0) {
  return {
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getRawOne: jest.fn().mockResolvedValue({ total: String(dailyTotal) }),
  };
}

function createMockManager(dailyTotal = 0): jest.Mocked<EntityManager> {
  const manager = {
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    create: jest.fn().mockImplementation((_entity: unknown, data: object) => ({
      ...data,
    })),
    save: jest
      .fn()
      .mockImplementation((_entity: unknown, data: object) =>
        Promise.resolve(data),
      ),
    createQueryBuilder: jest
      .fn()
      .mockReturnValue(createMockQueryBuilder(dailyTotal)),
  };
  return manager as unknown as jest.Mocked<EntityManager>;
}

function createMockQueryRunner(manager: jest.Mocked<EntityManager>) {
  return {
    connect: jest.fn().mockResolvedValue(undefined),
    startTransaction: jest.fn().mockResolvedValue(undefined),
    commitTransaction: jest.fn().mockResolvedValue(undefined),
    rollbackTransaction: jest.fn().mockResolvedValue(undefined),
    release: jest.fn().mockResolvedValue(undefined),
    manager,
  };
}

function createMockDataSource(manager: jest.Mocked<EntityManager>) {
  const queryRunner = createMockQueryRunner(manager);
  return {
    createQueryRunner: jest.fn().mockReturnValue(queryRunner),
  };
}

describe('TransactionsService', () => {
  let service: TransactionsService;
  let manager: jest.Mocked<EntityManager>;
  let dataSource: { createQueryRunner: jest.Mock };

  beforeEach(async () => {
    manager = createMockManager();
    dataSource = createMockDataSource(manager);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionsService,
        { provide: DataSource, useValue: dataSource },
        TestTable,
      ],
    }).compile();

    service = module.get<TransactionsService>(TransactionsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('topup', () => {
    it('должен создавать кошелёк и операцию topup при валидных данных', async () => {
      // Arrange
      const dto = {
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'topup-1',
        reason: 'manual topup',
        amount: 100,
      };
      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      (manager.save as jest.Mock)
        .mockResolvedValueOnce({
          id: 1,
          userId: dto.userId,
          currency: dto.currency,
          balance: 0,
        })
        .mockResolvedValueOnce({
          id: 1,
          userId: dto.userId,
          currency: dto.currency,
          balance: 100,
        })
        .mockResolvedValueOnce({
          type: 'topup',
          amount: 100,
          reason: dto.reason,
          idempotencyKey: dto.idempotencyKey,
          balanceAfter: 100,
          createdAt: NOW,
        });

      // Act
      const result = await service.topup(dto);

      // Assert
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
      expect(manager.save).toHaveBeenCalledTimes(3);
    });

    it('должен возвращать кэшированный результат при повторном idempotencyKey', async () => {
      // Arrange
      const dto = {
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'dup-key',
        reason: 'dup',
        amount: 50,
      };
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

      // Act
      const result = await service.topup(dto);

      // Assert
      expect(result.balance).toBe(50);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('должен откатывать транзакцию и пробрасывать ошибку при сбое', async () => {
      // Arrange
      const dto = {
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'fail-key',
        reason: 'test',
        amount: 10,
      };
      (manager.findOne as jest.Mock).mockResolvedValueOnce(null);
      (manager.findOne as jest.Mock).mockRejectedValueOnce(
        new Error('DB error'),
      );

      const queryRunner = dataSource.createQueryRunner();
      const rollbackSpy = queryRunner.rollbackTransaction as jest.Mock;
      const releaseSpy = queryRunner.release as jest.Mock;

      // Act & Assert
      await expect(service.topup(dto)).rejects.toThrow('DB error');
      expect(rollbackSpy).toHaveBeenCalledTimes(1);
      expect(releaseSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('charge', () => {
    it('должен списывать сумму и возвращать результат при достаточном балансе', async () => {
      // Arrange
      const dto = {
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'charge-1',
        reason: 'purchase',
        amount: 25,
      };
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

      // Act
      const result = await service.charge(dto);

      // Assert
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

    it('должен бросать InsufficientFundsException при недостатке средств', async () => {
      // Arrange
      const dto = {
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'charge-low',
        reason: 'purchase',
        amount: 50,
      };
      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 1,
          userId: 'user-1',
          currency: 'USD',
          balance: 10,
        });

      // Act & Assert
      await expect(service.charge(dto)).rejects.toThrow(
        InsufficientFundsException,
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('должен бросать LimitExceededException при превышении дневного лимита', async () => {
      // Arrange
      const managerWithHighDaily = createMockManager(9990);
      const ds = createMockDataSource(managerWithHighDaily);
      const module: TestingModule = await Test.createTestingModule({
        providers: [TransactionsService, { provide: DataSource, useValue: ds }],
      }).compile();
      const svc = module.get<TransactionsService>(TransactionsService);

      (managerWithHighDaily.findOne as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 1,
          userId: 'user-1',
          currency: 'USD',
          balance: 50_000,
        });

      const dto = {
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'charge-limit',
        reason: 'purchase',
        amount: 20,
      };

      // Act & Assert
      await expect(svc.charge(dto)).rejects.toThrow(LimitExceededException);
    });

    it('должен возвращать кэшированный результат при повторном idempotencyKey', async () => {
      // Arrange
      const dto = {
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'charge-dup',
        reason: 'purchase',
        amount: 25,
      };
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

      // Act
      const result = await service.charge(dto);

      // Assert
      expect(result.balance).toBe(475);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('должен разрешать списание при dailyTotal + amount равном лимиту 10000', async () => {
      // Arrange: уже списано 9975, списываем 25 — итого 10000
      const managerAtLimit = createMockManager(9975);
      const ds = createMockDataSource(managerAtLimit);
      const module: TestingModule = await Test.createTestingModule({
        providers: [TransactionsService, { provide: DataSource, useValue: ds }],
      }).compile();
      const svc = module.get<TransactionsService>(TransactionsService);

      (managerAtLimit.findOne as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 1,
          userId: 'user-1',
          currency: 'USD',
          balance: 1000,
        });
      (managerAtLimit.save as jest.Mock)
        .mockResolvedValueOnce({
          id: 1,
          userId: 'user-1',
          currency: 'USD',
          balance: 975,
        })
        .mockResolvedValueOnce({
          type: 'charge',
          amount: 25,
          reason: 'purchase',
          idempotencyKey: 'charge-edge',
          balanceAfter: 975,
          createdAt: NOW,
        });

      const dto = {
        userId: 'user-1',
        currency: 'USD',
        idempotencyKey: 'charge-edge',
        reason: 'purchase',
        amount: 25,
      };

      // Act
      const result = await svc.charge(dto);

      // Assert
      expect(result.balance).toBe(975);
      expect(managerAtLimit.save).toHaveBeenCalledTimes(2);
    });
  });

  describe('getBalance', () => {
    it('должен возвращать balance 0 и пустой массив операций при отсутствии кошелька', async () => {
      // Arrange
      const dto = { userId: 'user-1', limit: 5 };
      (manager.findOne as jest.Mock).mockResolvedValueOnce(null);

      // Act
      const result = await service.getBalance(dto);

      // Assert
      expect(result).toEqual({
        userId: 'user-1',
        currency: '',
        balance: 0,
        operations: [],
      });
      expect(manager.find).not.toHaveBeenCalled();
    });

    it('должен возвращать баланс и операции для существующего кошелька', async () => {
      // Arrange
      const dto = { userId: 'user-1', limit: 10 };
      const wallet = {
        id: 1,
        userId: 'user-1',
        currency: 'USD',
        balance: 300,
      };
      const operations = [
        {
          type: 'charge' as const,
          amount: 50,
          reason: 'purchase',
          idempotencyKey: 'op-2',
          balanceAfter: 300,
          createdAt: NOW,
        },
        {
          type: 'topup' as const,
          amount: 350,
          reason: 'deposit',
          idempotencyKey: 'op-1',
          balanceAfter: 350,
          createdAt: new Date('2026-03-11T11:00:00Z'),
        },
      ];
      (manager.findOne as jest.Mock).mockResolvedValueOnce(wallet);
      (manager.find as jest.Mock).mockResolvedValueOnce(operations);

      // Act
      const result = await service.getBalance(dto);

      // Assert
      expect(result.userId).toBe('user-1');
      expect(result.currency).toBe('USD');
      expect(result.balance).toBe(300);
      expect(result.operations).toHaveLength(2);
      expect(result.operations[0].type).toBe('charge');
      expect(result.operations[0].amount).toBe(50);
      expect(result.operations[1].type).toBe('topup');
      expect(result.operations[1].createdAt).toBe(
        operations[1].createdAt.toISOString(),
      );
    });

    it('должен вызывать startTransaction с REPEATABLE READ', async () => {
      // Arrange
      (manager.findOne as jest.Mock).mockResolvedValueOnce(null);
      const queryRunner = dataSource.createQueryRunner();
      const startSpy = queryRunner.startTransaction as jest.Mock;

      // Act
      await service.getBalance({
        userId: 'user-1',
        limit: 5,
      });

      // Assert
      expect(startSpy).toHaveBeenCalledWith('REPEATABLE READ');
    });

    it('должен откатывать транзакцию и вызывать release при ошибке', async () => {
      // Arrange
      (manager.findOne as jest.Mock).mockRejectedValueOnce(
        new Error('Read error'),
      );
      const queryRunner = dataSource.createQueryRunner();
      const rollbackSpy = queryRunner.rollbackTransaction as jest.Mock;
      const releaseSpy = queryRunner.release as jest.Mock;

      // Act & Assert
      await expect(
        service.getBalance({
          userId: 'user-1',
          limit: 5,
        }),
      ).rejects.toThrow('Read error');
      expect(rollbackSpy).toHaveBeenCalledTimes(1);
      expect(releaseSpy).toHaveBeenCalledTimes(1);
    });
  });
});
