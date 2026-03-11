/** Устанавливает DB_PORT для загрузки database.config в unit-тестах. */
process.env.DB_PORT = process.env.DB_PORT ?? '3306';
