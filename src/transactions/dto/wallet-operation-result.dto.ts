import { WalletOperationDto } from '@transactions/dto/wallet-operation.dto';

export class WalletOperationResultDto {
  userId: string;
  currency: string;
  balance: number;
  operation: WalletOperationDto;
}
