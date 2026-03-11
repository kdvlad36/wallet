import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Таблица для проверки доступности БД в e2e-тестах.
 * Создаётся через TypeORM synchronize.
 */
@Entity('test_table')
export class TestTable {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 64 })
  value: string;
}
