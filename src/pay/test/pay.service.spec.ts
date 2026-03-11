import { Test, TestingModule } from '@nestjs/testing';
import { DataSource, EntityManager } from 'typeorm';
import { PayService } from '../pay.service';

const NOW = new Date('2026-03-11T12:00:00Z');

function createMockManager(): EntityManager {
  const manager: Partial<EntityManager> = {
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockImplementation(function (_entity, data) {
      return { ...data };
    }),
    save: jest.fn().mockImplementation(function (_entity, data) {
      return data;
    }),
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

  it('returns the charge contract shape', () => {
    const result = service.charge({
      userId: 'user-1',
      currency: 'USD',
      idempotencyKey: 'charge-1',
      reason: 'purchase',
      amount: 25,
    });

    expect(result).toMatchObject({
      userId: 'user-1',
      currency: 'USD',
      balance: 0,
      operation: {
        type: 'charge',
        amount: 25,
        reason: 'purchase',
        idempotencyKey: 'charge-1',
        balanceAfter: 0,
      },
    });
    expect(typeof result.operation.createdAt).toBe('string');
  });

  it('returns the balance contract shape', () => {
    expect(
      service.getBalance({
        userId: 'user-1',
        currency: 'USD',
        limit: 5,
      }),
    ).toEqual({
      userId: 'user-1',
      currency: 'USD',
      balance: 0,
      operations: [],
    });
  });
});
