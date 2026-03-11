import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Wallet } from './entities/wallet.entity';
import { WalletOperation } from './entities/wallet-operation.entity';
import { PayController } from './pay.controller';
import { PayService } from './pay.service';

@Module({
  imports: [TypeOrmModule.forFeature([Wallet, WalletOperation])],
  controllers: [PayController],
  providers: [PayService],
})
export class PayModule {}
