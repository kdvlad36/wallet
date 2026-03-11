import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { TransactionsService } from './transactions.service';
import { ChargeDto } from './dto/charge.dto';
import { GetBalanceDto } from './dto/get-balance.dto';
import { TopupDto } from './dto/topup.dto';

@Controller()
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post('topup')
  topup(@Body() topupDto: TopupDto) {
    return this.transactionsService.topup(topupDto);
  }

  @Post('charge')
  charge(@Body() chargeDto: ChargeDto) {
    return this.transactionsService.charge(chargeDto);
  }

  @Get('balance')
  getBalance(@Query() getBalanceDto: GetBalanceDto) {
    return this.transactionsService.getBalance(getBalanceDto);
  }
}
