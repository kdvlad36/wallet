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
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_ID_MAX_LENGTH)
  userId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(CURRENCY_MAX_LENGTH)
  currency: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(IDEMPOTENCY_KEY_MAX_LENGTH)
  idempotencyKey: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(REASON_MAX_LENGTH)
  reason: string;

  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  amount: number;
}
