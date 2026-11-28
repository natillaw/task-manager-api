const request = require('supertest');
const prisma = require('../src/config/prisma');
const app = require('../src/app');

/** Vacía todas las tablas entre tests. */
async function resetDb() {
  await prisma.$executeRawUnsafe('TRUNCATE "Task", "Project", "Membership", "Organization", "User" CASCADE');
}

let counter = 0;

/** Registra un usuario con su propia organización y devuelve token + datos. */
async function registerUser(overrides = {}) {
  counter += 1;
  const body = {
    email: `user${counter}@example.com`,
    password: 'password123',
    name: `Usuario ${counter}`,
    organizationName: `Org ${counter}`,
    ...overrides,
  };
  const res = await request(app).post('/auth/register').send(body);
  if (res.status !== 201) throw new Error(`registerUser falló: ${res.status} ${JSON.stringify(res.body)}`);
  return { ...res.body, credentials: body, auth: { Authorization: `Bearer ${res.body.token}` } };
}

/** Añade a `member` (ya registrado) a la organización de `admin` y devuelve un token para esa organización. */
async function joinOrganization(admin, member, role = 'MEMBER') {
  const add = await request(app)
    .post('/organization/members')
    .set(admin.auth)
    .send({ email: member.credentials.email, role });
  if (add.status !== 201) throw new Error(`joinOrganization falló: ${add.status} ${JSON.stringify(add.body)}`);
  const login = await request(app)
    .post('/auth/login')
    .send({ email: member.credentials.email, password: member.credentials.password, organizationId: admin.organization.id });
  return { ...member, token: login.body.token, auth: { Authorization: `Bearer ${login.body.token}` } };
}

async function createProject(user, name = 'Proyecto') {
  const res = await request(app).post('/projects').set(user.auth).send({ name });
  return res.body;
}

module.exports = { app, prisma, request, resetDb, registerUser, joinOrganization, createProject };
