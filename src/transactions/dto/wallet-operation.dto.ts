import { ApiProperty } from '@nestjs/swagger';

export type WalletOperationType = 'topup' | 'charge';

export class WalletOperationDto {
  @ApiProperty({ enum: ['topup', 'charge'] })
  type: WalletOperationType;

  @ApiProperty()
  amount: number;

  @ApiProperty()
  reason: string;

  @ApiProperty()
  idempotencyKey: string;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  balanceAfter: number;
}
