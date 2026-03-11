import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  @ApiProperty({ example: 'user-123', maxLength: USER_ID_MAX_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_ID_MAX_LENGTH)
  userId: string;

  @ApiPropertyOptional({ example: 10, default: DEFAULT_BALANCE_OPERATIONS_LIMIT, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit = DEFAULT_BALANCE_OPERATIONS_LIMIT;
}
