const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

function connection(database, connectionUrl) {
  const base = { dialect: 'postgres', logging: false };
  if (!connectionUrl) {
    return {
      ...base, database,
      username: process.env.DB_USER,
      password: process.env.DB_PWD,
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 5432),
    };
  }

  try {
    const url = new URL(connectionUrl);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.pathname.length <= 1) {
      throw new Error();
    }
    const ssl = url.searchParams.get('ssl') === 'true'
      || ['require', 'verify-ca', 'verify-full'].includes(url.searchParams.get('sslmode'));
    return {
      ...base,
      database: decodeURIComponent(url.pathname.slice(1)),
      username: decodeURIComponent(url.username) || undefined,
      password: decodeURIComponent(url.password) || undefined,
      host: url.hostname.replace(/^\[(.*)\]$/, '$1'),
      port: Number(url.port || 5432),
      ...(ssl && { dialectOptions: { ssl: true } }),
    };
  } catch {
    throw new Error('Invalid PostgreSQL connection URL');
  }
}

const urls = {
  development: process.env.DB_URL,
  test: process.env.TEST_DB_URL,
  production: process.env.DB_URL,
};
const names = {
  development: process.env.DB_NAME || 'civiclens',
  test: process.env.DB_NAME_TEST || 'database_test',
  production: process.env.DB_NAME || 'database_production',
};

module.exports = {
  get development() { return connection(names.development, urls.development); },
  get test() { return connection(names.test, urls.test); },
  get production() { return connection(names.production, urls.production); },
};
