export type WalletOperationType = 'topup' | 'charge';

export class WalletOperationDto {
  type: WalletOperationType;
  amount: number;
  reason: string;
  idempotencyKey: string;
  createdAt: string;
  balanceAfter: number;
}
