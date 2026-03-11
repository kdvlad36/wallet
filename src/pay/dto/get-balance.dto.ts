import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export const DEFAULT_BALANCE_OPERATIONS_LIMIT = 10;

/** Длины согласованы с entity Wallet. */
const USER_ID_MAX_LENGTH = 64;
const CURRENCY_MAX_LENGTH = 8;

export class GetBalanceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_ID_MAX_LENGTH)
  userId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(CURRENCY_MAX_LENGTH)
  currency: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit = DEFAULT_BALANCE_OPERATIONS_LIMIT;
}
