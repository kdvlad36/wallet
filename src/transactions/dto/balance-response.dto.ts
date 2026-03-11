import { ApiProperty } from '@nestjs/swagger';
import { WalletOperationDto } from '@transactions/dto/wallet-operation.dto';

export class BalanceResponseDto {
  @ApiProperty()
  userId: string;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  balance: number;

  @ApiProperty({ type: [WalletOperationDto] })
  operations: WalletOperationDto[];
}
