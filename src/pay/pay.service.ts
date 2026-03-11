import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, QueryRunner } from 'typeorm';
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
import { Wallet } from './entities/wallet.entity';
import { WalletOperation } from './entities/wallet-operation.entity';

/**
 * Доменный сервис кошелька.
 *
 * Управляет балансом пользователя: пополнение, списание, чтение.
 * Все мутации выполняются в транзакции с pessimistic write lock.
 */
@Injectable()
export class PayService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Пополняет кошелёк пользователя.
   *
   * Идемпотентно по `idempotencyKey` — повторный вызов возвращает
   * кэшированный результат без изменения баланса.
   */
  async topup(dto: TopupDto): Promise<WalletOperationResultDto> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const result = await this.executeTopup(dto, queryRunner.manager);
      await queryRunner.commitTransaction();

      return result;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /** Бизнес-логика topup внутри транзакции. */
  private async executeTopup(
    dto: TopupDto,
    manager: EntityManager,
  ): Promise<WalletOperationResultDto> {
    const existing = await this.findByIdempotencyKey(
      manager,
      dto.idempotencyKey,
    );
    if (existing) {
      return this.toResult(existing.wallet, existing);
    }

    const wallet = await this.findOrCreateWallet(
      manager,
      dto.userId,
      dto.currency,
    );

    wallet.balance = Number(wallet.balance) + dto.amount;
    await manager.save(Wallet, wallet);

    const operation = await manager.save(
      WalletOperation,
      manager.create(WalletOperation, {
        type: 'topup',
        amount: dto.amount,
        reason: dto.reason,
        idempotencyKey: dto.idempotencyKey,
        balanceAfter: wallet.balance,
        wallet,
      }),
    );

    return this.toResult(wallet, operation);
  }

  /** Списывает средства с кошелька. Stub — будет реализован. */
  charge(chargeDto: ChargeDto): WalletOperationResultDto {
    return this.buildStubResult('charge', chargeDto, 0);
  }

  /** Возвращает баланс и последние N операций. Stub — будет реализован. */
  getBalance(getBalanceDto: GetBalanceDto): BalanceResponseDto {
    return {
      userId: getBalanceDto.userId,
      currency: getBalanceDto.currency,
      balance: 0,
      operations: [],
    };
  }

  /** Ищет ранее выполненную операцию по ключу идемпотентности. */
  private async findByIdempotencyKey(
    manager: EntityManager,
    idempotencyKey: string,
  ): Promise<WalletOperation | null> {
    const operation = await manager.findOne(WalletOperation, {
      where: { idempotencyKey },
      relations: ['wallet'],
    });

    return operation;
  }

  /** Находит кошелёк с блокировкой FOR UPDATE или создаёт новый. */
  private async findOrCreateWallet(
    manager: EntityManager,
    userId: string,
    currency: string,
  ): Promise<Wallet> {
    const wallet = await manager.findOne(Wallet, {
      where: { userId, currency },
      lock: { mode: 'pessimistic_write' },
    });

    if (wallet) {
      return wallet;
    }

    const created = manager.create(Wallet, { userId, currency, balance: 0 });
    const saved = await manager.save(Wallet, created);

    return saved;
  }

  /** Маппинг entity → response DTO. Конвертирует decimal-строки в number. */
  private toResult(
    wallet: Wallet,
    op: WalletOperation,
  ): WalletOperationResultDto {
    return {
      userId: wallet.userId,
      currency: wallet.currency,
      balance: Number(wallet.balance),
      operation: {
        type: op.type,
        amount: Number(op.amount),
        reason: op.reason,
        idempotencyKey: op.idempotencyKey,
        createdAt: op.createdAt.toISOString(),
        balanceAfter: Number(op.balanceAfter),
      },
    };
  }

  /** Временная заглушка для формирования DTO без БД. */
  private buildStubResult(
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
