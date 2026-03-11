import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Wallet } from '@transactions/entities/wallet.entity';

@Entity('wallet_operations')
export class WalletOperation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 8 })
  type: 'topup' | 'charge';

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: number;

  @Column({ length: 255 })
  reason: string;

  @Index('IDX_operation_idempotency', { unique: true })
  @Column({ length: 128 })
  idempotencyKey: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  balanceAfter: number;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => Wallet, (w) => w.operations, { nullable: false })
  wallet: Wallet;
}
