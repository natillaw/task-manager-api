const env = require('./config/env');
const app = require('./app');
const prisma = require('./config/prisma');

const server = app.listen(env.PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${env.PORT} (docs en /docs)`);
});

// Cierre ordenado: deja de aceptar conexiones, termina las activas y libera la base de datos.
async function shutdown(signal) {
  console.log(`${signal} recibido, cerrando...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
