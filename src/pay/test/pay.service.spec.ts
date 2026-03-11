import { Test, TestingModule } from '@nestjs/testing';
import { PayService } from '../pay.service';

describe('PayService', () => {
  let service: PayService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PayService],
    }).compile();

    service = module.get<PayService>(PayService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('returns the topup contract shape', () => {
    const result = service.topup({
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
