import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { TransactionsService } from '@transactions/transactions.service';
import { ChargeDto } from '@transactions/dto/charge.dto';
import { GetBalanceDto } from '@transactions/dto/get-balance.dto';
import { TopupDto } from '@transactions/dto/topup.dto';
import { BalanceResponseDto } from '@transactions/dto/balance-response.dto';
import { WalletOperationResultDto } from '@transactions/dto/wallet-operation-result.dto';

@ApiTags('Кошелёк (transactions)')
@Controller()
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post('topup')
  @ApiOperation({ summary: 'Пополнение баланса' })
  @ApiBody({ type: TopupDto })
  @ApiResponse({ status: 201, description: 'Успешное пополнение', type: WalletOperationResultDto })
  @ApiResponse({ status: 400, description: 'Невалидное тело запроса' })
  topup(@Body() topupDto: TopupDto) {
    return this.transactionsService.topup(topupDto);
  }

  @Post('charge')
  @ApiOperation({ summary: 'Списание средств' })
  @ApiBody({ type: ChargeDto })
  @ApiResponse({ status: 201, description: 'Успешное списание', type: WalletOperationResultDto })
  @ApiResponse({ status: 400, description: 'Невалидное тело запроса' })
  @ApiResponse({ status: 422, description: 'INSUFFICIENT_FUNDS или LIMIT_EXCEEDED' })
  charge(@Body() chargeDto: ChargeDto) {
    return this.transactionsService.charge(chargeDto);
  }

  @Get('balance')
  @ApiOperation({ summary: 'Баланс и последние операции' })
  @ApiQuery({ name: 'userId', required: true, description: 'Идентификатор пользователя' })
  @ApiQuery({ name: 'limit', required: false, description: 'Лимит операций в ответе (по умолчанию 10)' })
  @ApiResponse({ status: 200, description: 'Баланс и список операций', type: BalanceResponseDto })
  @ApiResponse({ status: 400, description: 'Невалидные query-параметры' })
  getBalance(@Query() getBalanceDto: GetBalanceDto) {
    return this.transactionsService.getBalance(getBalanceDto);
  }
}
