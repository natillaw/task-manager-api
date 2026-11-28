// Variables de entorno para los tests. Se fuerza una base de datos *de pruebas*:
// los tests vacían las tablas, así que nunca deben apuntar a la base de desarrollo.
const url =
  process.env.TEST_DATABASE_URL || 'postgresql://taskmanager:taskmanager@localhost:5432/taskmanager_test';

if (!/test/i.test(new URL(url).pathname)) {
  throw new Error(`La base de datos de pruebas debe llamarse "...test..." (recibida: ${new URL(url).pathname})`);
}

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = url;
process.env.JWT_SECRET = 'secreto-de-pruebas-0123456789';
process.env.BCRYPT_ROUNDS = '4'; // rápido en tests
process.env.LOG_LEVEL = 'silent';
