import { Injectable } from '@nestjs/common';
import { BalanceResponseDto } from './dto/balance-response.dto';
import { ChargeDto } from './dto/charge.dto';
import { GetBalanceDto } from './dto/get-balance.dto';
import { TopupDto } from './dto/topup.dto';
import { WalletAmountOperationDto } from './dto/wallet-amount-operation.dto';
import {
  WalletOperationDto,
  WalletOperationType,
} from './dto/wallet-operation.dto';
import { WalletOperationResultDto } from './dto/wallet-operation-result.dto';

@Injectable()
export class PayService {
  topup(topupDto: TopupDto): WalletOperationResultDto {
    return this.buildOperationResult('topup', topupDto, topupDto.amount);
  }

  charge(chargeDto: ChargeDto): WalletOperationResultDto {
    return this.buildOperationResult('charge', chargeDto, 0);
  }

  getBalance(getBalanceDto: GetBalanceDto): BalanceResponseDto {
    return {
      userId: getBalanceDto.userId,
      currency: getBalanceDto.currency,
      balance: 0,
      operations: [],
    };
  }

  private buildOperationResult(
    type: WalletOperationType,
    operationDto: WalletAmountOperationDto,
    balance: number,
  ): WalletOperationResultDto {
    const operation: WalletOperationDto = {
      type,
      amount: operationDto.amount,
      reason: operationDto.reason,
      idempotencyKey: operationDto.idempotencyKey,
      createdAt: new Date().toISOString(),
      balanceAfter: balance,
    };

    return {
      userId: operationDto.userId,
      currency: operationDto.currency,
      balance,
      operation,
    };
  }
}
