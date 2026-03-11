-- Тестовая БД для e2e: данные тестов не попадают в продовую БД wallet.
CREATE DATABASE IF NOT EXISTS wallet_test
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON wallet_test.* TO 'app'@'%';
FLUSH PRIVILEGES;
