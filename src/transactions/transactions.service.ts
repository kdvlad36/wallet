import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { QueryFailedError } from 'typeorm';
import { BalanceResponseDto } from '@transactions/dto/balance-response.dto';
import { ChargeDto } from '@transactions/dto/charge.dto';
import { GetBalanceDto } from '@transactions/dto/get-balance.dto';
import { TopupDto } from '@transactions/dto/topup.dto';
import { WalletOperationDto } from '@transactions/dto/wallet-operation.dto';
import { WalletOperationResultDto } from '@transactions/dto/wallet-operation-result.dto';
import { Wallet } from '@transactions/entities/wallet.entity';
import { WalletOperation } from '@transactions/entities/wallet-operation.entity';
import { InsufficientFundsException } from '@transactions/errors/insufficient-funds.exception';
import { LimitExceededException } from '@transactions/errors/limit-exceeded.exception';

const DAILY_CHARGE_LIMIT = 10_000;

/** Код ошибки MySQL при нарушении уникального ключа (ER_DUP_ENTRY). */
const MYSQL_DUPLICATE_ENTRY_ERRNO = 1062;

/**
 * Доменный сервис кошелька.
 *
 * Управляет балансом пользователя: пополнение, списание, чтение.
 * Операции topup и charge выполняются в транзакции с pessimistic write lock.
 */
@Injectable()
export class TransactionsService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Выполняет переданную работу в транзакции.
   * При ошибке — откат; runner всегда освобождается в finally.
   */
  private async runInTransaction<T>(
    work: (manager: EntityManager) => Promise<T>,
    isolationLevel?: 'REPEATABLE READ',
  ): Promise<T> {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction(isolationLevel);

    try {
      const result = await work(runner.manager);
      await runner.commitTransaction();
      return result;
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
  }

  /**
   * Пополняет кошелёк пользователя.
   *
   * Идемпотентно по `idempotencyKey` — повторный вызов возвращает
   * кэшированный результат без изменения баланса.
   */
  async topup(dto: TopupDto): Promise<WalletOperationResultDto> {
    return this.runInTransaction((manager) => this.executeTopup(dto, manager));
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

    const operation = await this.saveWalletOperation(manager, wallet, 'topup', {
      amount: dto.amount,
      reason: dto.reason,
      idempotencyKey: dto.idempotencyKey,
    });

    return this.toResult(wallet, operation);
  }

  /**
   * Списывает средства с кошелька.
   *
   * Идемпотентно по `idempotencyKey`.
   * Проверяет достаточность баланса и дневной лимит списаний.
   */
  async charge(dto: ChargeDto): Promise<WalletOperationResultDto> {
    return this.runInTransaction((manager) => this.executeCharge(dto, manager));
  }

  /** Бизнес-логика charge внутри транзакции. */
  private async executeCharge(
    dto: ChargeDto,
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

    const balance = Number(wallet.balance);
    if (balance < dto.amount) {
      throw new InsufficientFundsException(dto.userId, dto.currency);
    }

    const dailyTotal = await this.getDailyChargeTotal(manager, wallet.id);
    if (dailyTotal + dto.amount > DAILY_CHARGE_LIMIT) {
      throw new LimitExceededException(dto.userId, dto.currency);
    }

    wallet.balance = balance - dto.amount;
    await manager.save(Wallet, wallet);

    const operation = await this.saveWalletOperation(
      manager,
      wallet,
      'charge',
      {
        amount: dto.amount,
        reason: dto.reason,
        idempotencyKey: dto.idempotencyKey,
      },
    );

    return this.toResult(wallet, operation);
  }

  /**
   * Возвращает текущий баланс и последние N операций
   * в обратном хронологическом порядке.
   *
   * Читает баланс и операции в одной read-транзакции
   * для консистентного снимка.
   */
  async getBalance(dto: GetBalanceDto): Promise<BalanceResponseDto> {
    return this.runInTransaction(
      (manager) => this.executeGetBalance(dto, manager),
      'REPEATABLE READ',
    );
  }

  /** Бизнес-логика getBalance внутри транзакции. Кошелёк не мультивалютный — ищем по userId. */
  private async executeGetBalance(
    dto: GetBalanceDto,
    manager: EntityManager,
  ): Promise<BalanceResponseDto> {
    const wallet = await manager.findOne(Wallet, {
      where: { userId: dto.userId },
    });

    if (!wallet) {
      return {
        userId: dto.userId,
        currency: '',
        balance: 0,
        operations: [],
      };
    }

    const operations = await manager.find(WalletOperation, {
      where: { wallet: { id: wallet.id } },
      order: { createdAt: 'DESC' },
      take: dto.limit,
    });

    return {
      userId: wallet.userId,
      currency: wallet.currency,
      balance: Number(wallet.balance),
      operations: this.mapOperationsToDtos(operations),
    };
  }

  /** Маппинг списка операций entity → DTO. */
  private mapOperationsToDtos(
    operations: WalletOperation[],
  ): WalletOperationDto[] {
    return operations.map((op) => this.toOperationDto(op));
  }

  /** Маппинг одной операции entity → DTO. */
  private toOperationDto(op: WalletOperation): WalletOperationDto {
    return {
      type: op.type,
      amount: Number(op.amount),
      reason: op.reason,
      idempotencyKey: op.idempotencyKey,
      createdAt: op.createdAt.toISOString(),
      balanceAfter: Number(op.balanceAfter),
    };
  }

  /** Ищет ранее выполненную операцию по ключу идемпотентности. */
  private async findByIdempotencyKey(
    manager: EntityManager,
    idempotencyKey: string,
  ): Promise<WalletOperation | null> {
    return manager.findOne(WalletOperation, {
      where: { idempotencyKey },
      relations: ['wallet'],
    });
  }

  /** Создаёт и сохраняет запись операции (topup/charge). */
  private async saveWalletOperation(
    manager: EntityManager,
    wallet: Wallet,
    type: 'topup' | 'charge',
    transactionsload: {
      amount: number;
      reason: string;
      idempotencyKey: string;
    },
  ): Promise<WalletOperation> {
    const operation = manager.create(WalletOperation, {
      type,
      amount: transactionsload.amount,
      reason: transactionsload.reason,
      idempotencyKey: transactionsload.idempotencyKey,
      balanceAfter: wallet.balance,
      wallet,
    });
    return manager.save(WalletOperation, operation);
  }

  /** Сумма списаний за текущие календарные сутки (UTC). */
  private async getDailyChargeTotal(
    manager: EntityManager,
    walletId: number,
  ): Promise<number> {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const { total } = await manager
      .createQueryBuilder(WalletOperation, 'op')
      .select('COALESCE(SUM(op.amount), 0)', 'total')
      .where('op.walletId = :walletId', { walletId })
      .andWhere('op.type = :type', { type: 'charge' })
      .andWhere('op.createdAt >= :today', { today })
      .getRawOne();

    return Number(total);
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

    try {
      const created = manager.create(Wallet, { userId, currency, balance: 0 });
      return await manager.save(Wallet, created);
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        return this.findOrCreateWallet(manager, userId, currency);
      }
      throw error;
    }
  }

  private isDuplicateKeyError(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) {
      return false;
    }
    const driverError = error.driverError as { errno?: number } | undefined;
    return driverError?.errno === MYSQL_DUPLICATE_ENTRY_ERRNO;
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
      operation: this.toOperationDto(op),
    };
  }
}
