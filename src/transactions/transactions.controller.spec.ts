import { Test, TestingModule } from '@nestjs/testing';
import { TransactionsController } from '@transactions/transactions.controller';
import { TransactionsService } from '@transactions/transactions.service';

describe('TransactionsController', () => {
  let controller: TransactionsController;
  let service: jest.Mocked<TransactionsService>;

  beforeEach(async () => {
    const mockTopup = jest.fn();
    const mockCharge = jest.fn();
    const mockGetBalance = jest.fn();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TransactionsController],
      providers: [
        {
          provide: TransactionsService,
          useValue: {
            topup: mockTopup,
            charge: mockCharge,
            getBalance: mockGetBalance,
          },
        },
      ],
    }).compile();

    controller = module.get<TransactionsController>(TransactionsController);
    service = module.get(TransactionsService);
  });

  it('должен быть определён', () => {
    expect(controller).toBeDefined();
  });

  describe('topup', () => {
    it('вызывает сервис и возвращает результат', async () => {
      const dto = {
        userId: 'u1',
        currency: 'USD',
        idempotencyKey: 'k1',
        reason: 'r',
        amount: 100,
      };
      const result = { userId: 'u1', currency: 'USD', balance: 100, operation: {} };
      (service.topup as jest.Mock).mockResolvedValue(result);

      await expect(controller.topup(dto)).resolves.toEqual(result);
      expect(service.topup).toHaveBeenCalledWith(dto);
    });
  });

  describe('charge', () => {
    it('вызывает сервис и возвращает результат', async () => {
      const dto = {
        userId: 'u1',
        currency: 'USD',
        idempotencyKey: 'k1',
        reason: 'r',
        amount: 50,
      };
      const result = { userId: 'u1', currency: 'USD', balance: 50, operation: {} };
      (service.charge as jest.Mock).mockResolvedValue(result);

      await expect(controller.charge(dto)).resolves.toEqual(result);
      expect(service.charge).toHaveBeenCalledWith(dto);
    });
  });

  describe('getBalance', () => {
    it('вызывает сервис и возвращает результат', async () => {
      const dto = { userId: 'u1', limit: 10 };
      const result = { userId: 'u1', currency: 'USD', balance: 100, operations: [] };
      (service.getBalance as jest.Mock).mockResolvedValue(result);

      await expect(controller.getBalance(dto)).resolves.toEqual(result);
      expect(service.getBalance).toHaveBeenCalledWith(dto);
    });
  });
});
