import {
  Column,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  VersionColumn,
} from 'typeorm';
import { WalletOperation } from './wallet-operation.entity';

@Entity('wallets')
@Unique('UQ_wallet_user_currency', ['userId', 'currency'])
export class Wallet {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 64 })
  userId: string;

  @Column({ length: 8 })
  currency: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  balance: number;

  @VersionColumn()
  version: number;

  @OneToMany(() => WalletOperation, (op) => op.wallet)
  operations: WalletOperation[];
}
