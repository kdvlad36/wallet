const getDatabasePort = (): number => {
  const value = process.env.DB_PORT;

  const parsedPort = Number(value);
  return parsedPort;
};

export const databaseConfig = {
  host: process.env.DB_HOST ?? 'localhost',
  port: getDatabasePort(),
  username: process.env.DB_USER ?? 'app',
  password: process.env.DB_PASSWORD ?? 'app',
  database: process.env.DB_NAME ?? 'wallet',
} as const;

export const databaseUrl = `mysql://${databaseConfig.username}:${databaseConfig.password}@${databaseConfig.host}:${databaseConfig.port}/${databaseConfig.database}`;
