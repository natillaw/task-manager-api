// Datos de demostración: node prisma/seed.js  (o `npm run db:seed`). Es idempotente.
const bcrypt = require('bcrypt');
const prisma = require('../src/config/prisma');

const DEMO_PASSWORD = 'demo12345';

async function main() {
  if (await prisma.user.findUnique({ where: { email: 'admin@demo.test' } })) {
    console.log('Los datos de demo ya existen; no se hace nada.');
    return;
  }
  const password = await bcrypt.hash(DEMO_PASSWORD, 10);
  const day = 24 * 3600 * 1000;

  const admin = await prisma.user.create({
    data: {
      email: 'admin@demo.test', name: 'Ada Admin', password,
      memberships: { create: { role: 'ADMIN', organization: { create: { name: 'Demo Studio' } } } },
    },
    include: { memberships: true },
  });
  const orgId = admin.memberships[0].organizationId;
  const member = await prisma.user.create({
    data: { email: 'member@demo.test', name: 'Max Member', password, memberships: { create: { role: 'MEMBER', organizationId: orgId } } },
  });

  const web = await prisma.project.create({ data: { name: 'Rediseño del sitio web', organizationId: orgId } });
  const app = await prisma.project.create({ data: { name: 'App móvil v2', organizationId: orgId } });

  await prisma.task.createMany({
    data: [
      { projectId: web.id, title: 'Definir paleta de colores', status: 'DONE', priority: 'LOW', assignedTo: admin.id },
      { projectId: web.id, title: 'Maquetar la página de inicio', status: 'IN_PROGRESS', priority: 'HIGH', assignedTo: member.id, dueDate: new Date(Date.now() + 3 * day) },
      { projectId: web.id, title: 'Optimizar imágenes', status: 'PENDING', priority: 'MEDIUM', dueDate: new Date(Date.now() - 2 * day) },
      { projectId: app.id, title: 'Revisar el flujo de registro', status: 'PENDING', priority: 'HIGH', assignedTo: member.id, dueDate: new Date(Date.now() + 7 * day) },
      { projectId: app.id, title: 'Publicar beta en TestFlight', status: 'PENDING', priority: 'MEDIUM', assignedTo: admin.id },
    ],
  });
  console.log(`Demo creada. Entra con admin@demo.test o member@demo.test, contraseña: ${DEMO_PASSWORD}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
