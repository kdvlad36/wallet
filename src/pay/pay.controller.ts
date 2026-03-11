import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { PayService } from './pay.service';
import { ChargeDto } from './dto/charge.dto';
import { GetBalanceDto } from './dto/get-balance.dto';
import { TopupDto } from './dto/topup.dto';

@Controller()
export class PayController {
  constructor(private readonly payService: PayService) {}

  @Post('topup')
  topup(@Body() topupDto: TopupDto) {
    return this.payService.topup(topupDto);
  }

  @Post('charge')
  charge(@Body() chargeDto: ChargeDto) {
    return this.payService.charge(chargeDto);
  }

  @Get('balance')
  getBalance(@Query() getBalanceDto: GetBalanceDto) {
    return this.payService.getBalance(getBalanceDto);
  }
}
