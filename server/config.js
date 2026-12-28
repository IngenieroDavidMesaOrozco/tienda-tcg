function getPool() {
  if (!config.db.url && (!config.db.database || !config.db.user)) return null;
  if (!pool) {
    pool = config.db.url
      ? mysql.createPool(config.db.url)
      : mysql.createPool({
          host: config.db.host,
          port: config.db.port,
          user: config.db.user,
          password: config.db.password,
          database: config.db.database,
          waitForConnections: true,
          connectionLimit: 5,
          charset: 'utf8mb4'
        });
  }
  return pool;
}
