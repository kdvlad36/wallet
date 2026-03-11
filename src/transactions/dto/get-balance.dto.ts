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

/**
 * Запрос баланса. Без currency — кошелёк не мультивалютный (один кошелёк на пользователя).
 */
export class GetBalanceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_ID_MAX_LENGTH)
  userId: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit = DEFAULT_BALANCE_OPERATIONS_LIMIT;
}
