import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';

/** Длины полей согласованы с сущностями (Wallet, WalletOperation). */
const USER_ID_MAX_LENGTH = 64;
const CURRENCY_MAX_LENGTH = 8;
const IDEMPOTENCY_KEY_MAX_LENGTH = 128;
const REASON_MAX_LENGTH = 255;

export abstract class WalletAmountOperationDto {
  @ApiProperty({ example: 'user-123', maxLength: USER_ID_MAX_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_ID_MAX_LENGTH)
  userId: string;

  @ApiProperty({ example: 'RUB', maxLength: CURRENCY_MAX_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(CURRENCY_MAX_LENGTH)
  currency: string;

  @ApiProperty({ example: 'idem-key-abc', maxLength: IDEMPOTENCY_KEY_MAX_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(IDEMPOTENCY_KEY_MAX_LENGTH)
  idempotencyKey: string;

  @ApiProperty({ example: 'Пополнение', maxLength: REASON_MAX_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(REASON_MAX_LENGTH)
  reason: string;

  @ApiProperty({ example: 100, minimum: 0.01 })
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  amount: number;
}
