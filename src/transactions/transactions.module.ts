import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TestTable } from './entities/test-table.entity';
import { Wallet } from './entities/wallet.entity';
import { WalletOperation } from './entities/wallet-operation.entity';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';

@Module({
  imports: [TypeOrmModule.forFeature([Wallet, WalletOperation, TestTable])],
  controllers: [TransactionsController],
  providers: [TransactionsService],
})
export class TransactionsModule {}
