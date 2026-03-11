import { WalletOperationDto } from './wallet-operation.dto';

export class BalanceResponseDto {
  userId: string;
  currency: string;
  balance: number;
  operations: WalletOperationDto[];
}
