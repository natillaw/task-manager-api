const { execSync } = require('node:child_process');
const { Client } = require('pg');

const url =
  process.env.TEST_DATABASE_URL || 'postgresql://taskmanager:taskmanager@localhost:5432/taskmanager_test';

/** Crea la base de pruebas si no existe (así `docker compose up -d db && npm test` funciona sin pasos manuales). */
async function ensureDatabase() {
  const target = new URL(url);
  const dbName = decodeURIComponent(target.pathname.slice(1));
  if (!/^[\w-]*test[\w-]*$/i.test(dbName)) {
    throw new Error(`La base de pruebas debe llamarse "...test..." (recibida: ${dbName})`);
  }
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (rowCount === 0) await client.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await client.end();
  }
}

// Aplica las migraciones a la base de pruebas antes de correr las suites.
module.exports = async () => {
  await ensureDatabase();
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } });
};
