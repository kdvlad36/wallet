import { ApiProperty } from '@nestjs/swagger';
import { WalletOperationDto } from '@transactions/dto/wallet-operation.dto';

export class WalletOperationResultDto {
  @ApiProperty()
  userId: string;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  balance: number;

  @ApiProperty({ type: WalletOperationDto })
  operation: WalletOperationDto;
}
