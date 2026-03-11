import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Wallet } from '@transactions/entities/wallet.entity';
import { WalletOperation } from '@transactions/entities/wallet-operation.entity';
import { TransactionsController } from '@transactions/transactions.controller';
import { TransactionsService } from '@transactions/transactions.service';

@Module({
  imports: [TypeOrmModule.forFeature([Wallet, WalletOperation])],
  controllers: [TransactionsController],
  providers: [TransactionsService],
})
export class TransactionsModule {}
