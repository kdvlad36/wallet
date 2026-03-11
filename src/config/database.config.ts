// Для теста порт тут же
const DB_PORT = 3306;

export const databaseConfig = {
  host: process.env.DB_HOST ?? 'localhost',
  port: DB_PORT,
  username: process.env.DB_USER ?? 'app',
  password: process.env.DB_PASSWORD ?? 'app',
  database: process.env.DB_NAME ?? 'wallet',
} as const;

export const databaseUrl = `mysql://${databaseConfig.username}:${databaseConfig.password}@${databaseConfig.host}:${databaseConfig.port}/${databaseConfig.database}`;
